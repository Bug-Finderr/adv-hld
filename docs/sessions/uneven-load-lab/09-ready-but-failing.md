---
title: "How can a server pass its health check and still fail searches?"

actors: [{id: users, label: "Users", icon: user}, {id: px, label: "L7 proxy", icon: lb}, {id: a, label: "Backend A", icon: app}, {id: b, label: "Backend B", icon: app}, {id: c, label: "Backend C", icon: app}]
focus: c
---

:::: beat
A shop's search runs on three servers, Backend A, B and C, behind an **L7 proxy**: a layer 7 reverse proxy you run yourself, such as Envoy or NGINX, that reads each request and picks a backend for it. At 9 pm a new release rolls out. On C, the new build starts and opens its port, but its search index, the 6 GB file every search reads, fails to load: the build runs out of memory halfway through.

C's readiness endpoint, `/ready`, was written to answer 200 OK as soon as the process runs. It touches nothing else. So `/ready` answers 200 every time the proxy asks, while every real search on C fails within 3 ms with 500 Internal Server Error.

::: fig
```seq
px -> c: GET /ready
c --> px: 200 OK
ok c: check passes
users -> px: search "rain jacket"
px -> c: GET /search
bad c: no index loaded
c --> px: 500, in 3 ms
px --> users: error
```
:::

::: predict
The proxy calls `/ready` on each backend every 5 seconds and takes a backend out after 2 failed checks in a row. When does it take C out? What would notice the problem?
:::
::::

## A check proves only what it touches

A balancer learns which servers are up by calling a small endpoint on each one on a schedule and taking a server out after a few failures in a row; [Why is adding app servers easy but splitting a database hard?](/sessions/scaling-consistent-hashing/06-stateless-or-stateful#how-does-the-load-balancer-know-who-is-alive) shows how, with the defaults of an ALB (AWS's Application Load Balancer). Route 53 can then judge a whole region by the ALB's view of its servers: [How does Route 53 learn that a whole region is down?](/sessions/failover-and-layers/02-region-down).

Now the prediction. The proxy never takes C out. C's `/ready` answers 200 on every check, so C stays in rotation for as long as the bug lasts, and every search sent there fails. Nothing is wrong with the health checking itself. It asked "does C answer `/ready`?", and C does.

A check proves only what it exercises. C's check proves that the process runs, that its port accepts connections and that its HTTP code answers. It says nothing about the index, the disk, the memory, the database behind C, or how long a real search takes.

Kubernetes separates two questions ([probes](https://kubernetes.io/docs/concepts/configuration/liveness-readiness-startup-probes/)), and the words are worth borrowing:

- **Liveness**: is the process still running, or stuck? If the check fails a set number of times in a row, Kubernetes restarts the container.
- **Readiness**: should this server get traffic right now? If the check fails, Kubernetes stops routing traffic to it, without restarting it. Readiness checks keep running for the server's whole life, not just at start.

C is alive but not ready, and its readiness check can't tell.

:::: beat
The fix for C is to make `/ready` check what this server needs to answer a search: answer 200 only once the index has loaded, and perhaps run one tiny search against it. Stick to what belongs to this server alone: its index, its disk, its memory.

Don't add the shared database to every server's check. With this proxy's checks, every 5 seconds and 2 failures to take a server out, a 20-second database blip fails every server's checks within the same few seconds, and the balancer has nobody left to send to. An ALB in that state **fails open**: it sends to all its servers anyway. Taking servers out can't fix a dependency they all share.

::: fig What each version of /ready proves
| `/ready` does | Proves | Misses |
|---|---|---|
| Answers 200 at once | The process runs and answers HTTP | Everything else |
| Answers 200 once the index has loaded | The index is in memory | A slow disk, bad queries, load |
| Runs one tiny search | That one query works right now | Other queries; slowness under load |
| Also queries the shared database | The database answered this time | Fails on every server at once when the database blips |
:::
::::

Even a good check is a sample: one small request every few seconds, the same one each time. Real traffic is thousands of different searches a second. A failure that hits only some queries, or only shows under load, passes the check.

> A health check proves the endpoint it calls; only real traffic proves the requests you care about.

## Four ways a backend goes wrong

The lecturer listed what the class would do to a backend: "we'll make it slow, we'll make it fail, we'll make it cold start, we'll make it stop". Each looks different from the proxy, which sees only the requests it forwards and how each one ends. [What does an L7 proxy do with every request?](/sessions/uneven-load-lab/08-inside-the-proxy) covers how a proxy reports each ending, as 502, 503 or 504.

:::: beat
Compare each fault with what a `/ready` that checks only the process would show.

::: fig What the proxy can observe
| Fault | What real searches show | What a process-only `/ready` shows |
|---|---|---|
| Slow | Right answers, late: response times climb, so each search stays in flight (sent, not yet answered) longer | 200; the check does no search |
| Failing | Error answers, such as 500 or 503, often within milliseconds | 200 |
| Cold, just started | Right answers, but slower than usual and fewer at once, for a while | 200 as soon as the process runs |
| Stopped | Connection refused at once if the machine is up but nothing listens on the port; connection attempts that hang until the deadline if the machine or its network is gone | Fails within a few checks |
:::

Of these four, only a stopped backend fails a process-only check: the first check after it stops fails, and the proxy takes it out once enough checks in a row have failed. For the other three, the evidence is in the proxy's own records: for each backend, how long each request took and how it ended.
::::

**Cold** here means a freshly started server that runs slower while it warms up. It is not the start-up gap in [What happens when requests arrive faster than a server finishes?](/sessions/uneven-load-lab/05-queues-grow), where the first 200 ms bring no replies because the first searches haven't finished yet. That gap, the pipeline filling, happens to a warm server too.

## Let real traffic vote

A check the proxy sends on its own is an **active** health check. The other kind is **passive**: the proxy watches the answers to the requests it is already forwarding, and needs no extra traffic. Envoy calls a backend that keeps failing an **outlier**, and taking it out of the picks an **ejection** ([outlier detection](https://www.envoyproxy.io/docs/envoy/latest/intro/arch_overview/upstream/outlier)).

:::: beat
The idea, for each backend:

1. Count failures in a row on real requests: 5xx answers, refused or broken connections, and requests that ran past the **upstream deadline**, the time the proxy allows a backend to answer. A good answer resets the count to 0.
2. When the count reaches a threshold, eject the backend: stop picking it for new requests. Requests already sent there finish or hit their deadline.
3. After a **cooldown**, a set wait, make the backend eligible again.

After C's bad release, the 500s arrive within seconds, so C would be out of the picks long before anyone opened a dashboard.

::: fig A streak of failures, threshold 5
```strip
[C answers] 500 | 500 | 500 | 500 | *500
[streak] 1 | 2 | 3 | 4 | *5
> the fifth failure in a row ejects C; one 200 anywhere would have reset the streak to 0
```
:::
::::

The threshold and the cooldown are a trade-off. Eject after too few failures and a short blip, or one bad query that fails on every server, removes a healthy backend and pushes its share onto the others. Wait for too many and more users get errors before the proxy reacts.

Passive checks also need traffic: a backend that gets no requests is never judged, and each ejection costs some real users a failure first. That is why Envoy lets you run both kinds together: active checks notice a stopped server even when no real request has failed on it yet, and passive ones catch what the active check can't see.

What if every backend gets ejected? A proxy with nothing left to pick has two options. It can answer 503 Service Unavailable itself. Or it can ignore its own verdicts and spread requests over every backend anyway, betting that its checks are what's broken. Envoy does that by default once fewer than half its hosts are available, its [panic threshold](https://www.envoyproxy.io/docs/envoy/latest/intro/arch_overview/upstream/load_balancing/panic_threshold), and an ALB does it when every target fails its checks.

::: fold Envoy's version, and two surprises | 5 in a row, 10% cap, active checks
Envoy's defaults, from its [outlier detection reference](https://www.envoyproxy.io/docs/envoy/latest/api-v3/config/cluster/v3/outlier_detection.proto) (read on 23 Dec 2026):

- 5 consecutive 5xx answers trigger an ejection at once, if the cap below allows it. Unless you tell it to keep them apart, connection failures and timeouts count in the same streak.
- An ejection lasts 30 seconds times the number of times in a row the host has been ejected, up to 300 seconds, so a host that keeps failing stays out longer each time. While it stays healthy, the multiplier shrinks back.
- Every 10 seconds a sweep brings back the hosts whose time is up.
- At most 10% of a cluster's hosts may be ejected at once, counting the one about to go. One host of three is 33%, so with three backends Envoy's defaults eject nobody unless you raise the cap or switch on `always_eject_one_host`.

One more default matters for C. If active health checks run too, a passing check brings an ejected host straight back and clears its failure counts. A `/ready` like C's, which passes while searches fail, would undo each ejection within seconds; Envoy's docs warn about exactly this case, and `successful_active_health_check_uneject_host: false` turns it off.
:::

::: fold NGINX's passive checks | max_fails, fail_timeout, what counts
NGINX's open-source edition has only passive checks, built into its upstream module ([NGINX](https://nginx.org/en/docs/http/ngx_http_upstream_module.html#max_fails)). By default, one failed attempt (`max_fails=1`) within 10 seconds (`fail_timeout=10s`) marks a server unavailable for the next 10 seconds. Each NGINX worker process keeps its own count unless the upstream group has a shared memory `zone`, so one worker can stop using a server while the others still send to it.

What counts as a failed attempt comes from `proxy_next_upstream` ([NGINX](https://nginx.org/en/docs/http/ngx_http_proxy_module.html#proxy_next_upstream)). Errors and timeouts while connecting, sending the request or waiting for the answer's headers always count. A 500, 502, 503, 504 or 429 answer counts only if you list it there. So with the defaults, NGINX keeps sending searches to C after the bad release: C answers quickly, just with 500s. And a server alone in its group is never marked unavailable at all.
:::

::: fold Failing only some of the time | success rate, failure percentage
A streak counter misses a backend that fails every other search, because each success resets the streak. Envoy has two more detectors that judge hosts at each 10-second sweep instead. Success-rate detection compares each host's success rate with the rest of the pool and ejects the ones far below it; by default it runs only when at least 5 hosts each got at least 100 requests in the interval. Failure-percentage detection ejects a host whose failures reach a set share, 85% by default, and is switched off unless you enable it. Both need at least 5 hosts by default, so with three backends neither runs, and the streak counter is what you have.
:::

## Slow start: a small share first

A backend that has just started, or just come back, is often cold. Its caches are empty, so every lookup goes to disk or the database. Its runtime hasn't warmed up: a Java server's compiler hasn't yet turned the busiest code into fast machine code. Its connection pools are empty, so it opens fresh TCP and TLS connections to everything it depends on. Give it a full share at once and its first seconds of work can pile up into a queue and timeouts, though a minute later it would cope fine.

**Slow start** gives a returning backend a small share of new requests and grows it over a window until the share is normal. With weighted round robin ([Which backend should get the next request?](/sessions/uneven-load-lab/06-next-turn)), that means its weight starts low and climbs.

The course's lab repo offers both ideas, passive ejection and slow start, as optional extensions. This unit gives the ideas; building them, choosing their settings and measuring them are the learner's own work.

::: fold Slow start in Envoy and NGINX | window, aggression, when it helps
Envoy's [slow start](https://www.envoyproxy.io/docs/envoy/latest/intro/arch_overview/upstream/load_balancing/slow_start) works with its round robin, least request and weighted round robin policies. You set the length of the window and an "aggression" that shapes the climb: at 1.0 the weight grows in a straight line, from a floor of 10% of the host's weight by default. Without active health checks, a host enters slow start when it joins the cluster; with them, when it passes its checks and turns healthy. NGINX offers `slow_start` only in its paid edition.

Envoy's docs add two warnings. Slow start suits a few new hosts joining hosts that are already warm, as in a scale-up; when every host is new, as in a fresh deployment, there are no warm hosts to carry the rest. And with little traffic per host, or very many hosts, a host in slow start may get almost nothing for a while and then jump.
:::

::: check A server fails every other search: 500, 200, 500, 200, and so on. Its `/ready` answers 200. Does a "5 failures in a row" ejection rule ever remove it? What could?
No. Each 200 resets the streak, so it never passes 1. Half its searches fail while both the active check and the streak counter stay happy. A detector that compares backends could catch it: a success rate of 50% against the pool's 100% stands out, as in Envoy's success-rate detection, given enough hosts and requests. A per-backend error rate on a dashboard shows it too.
:::

::: check Every server's `/ready` runs a query against the shared database. The balancer checks every 5 seconds, gives each check 2 seconds to answer, and takes a server out after 2 failures. The database stalls for 20 seconds. What happens to the pool, and what should `/ready` check instead?
Every server's next check waits on the stalled database and fails within about 7 seconds (up to 5 until the check, then 2 waiting), and its second check fails 5 seconds after that. So the balancer marks the whole pool unhealthy within about 12 seconds, well before the stall ends. It then either has nobody to send to and answers with errors, or fails open and sends to everyone anyway, which makes the check pointless. Taking servers out could not fix the database. Keep `/ready` to what belongs to each server alone, such as its index being loaded, and let the database's trouble show up in error rates instead.
:::

::: check A search server restarts and gets its full share at once. Its health check passes, yet its first 30 seconds of searches are much slower than its peers'. Is this the pipeline filling or a cold start, and what helps?
A cold start. Pipeline fill is only the first response time's worth of waiting before any reply can come back, and it happens to warm servers too. Thirty seconds of slow searches is the server warming its caches, runtime and connection pools. Slow start helps: give it a small share and grow it over a window, so it warms up on light traffic.
:::
