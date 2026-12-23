---
title: "What does an L7 proxy do with every request?"

actors: [{id: users, label: "Users", icon: user}, {id: px, label: "L7 proxy", icon: lb}, {id: a, label: "Backend A", icon: app}, {id: b, label: "Backend B", icon: app}, {id: c, label: "Backend C", icon: app}]
focus: px
---

:::: beat
A shopper searches for running shoes. The search reaches a layer 7 proxy that your team runs itself, in front of Backend A, Backend B and Backend C. Envoy, NGINX and HAProxy do this job, and it is the kind of proxy the course's lab repo asks you to build. Hundreds of searches pass through it every second, many of them at the same moment.

::: fig
```seq
users -> px: GET /search?q=running+shoes
note px: what happens here?
px -> b: search
b --> px: results
px --> users: 200 OK, results
```
:::

::: predict
What must the proxy do between receiving the search and answering it? And which of those steps, if it were skipped now and then, would cause no error at all, only trouble hours later?
:::
::::

## Six steps for every request

A **reverse proxy** is a server that clients talk to as if it were the service. It passes each request to one of the servers behind it and relays the answer back. (A forward proxy, such as an office's web proxy, works for the clients; a reverse proxy works for the servers.) The servers behind it are its **upstreams**, the word Envoy and NGINX use.

:::: beat
The lecturer walked through what the proxy does with each request. Spelled out, with why each step matters:

1. **Accept** the search. The proxy ends the shopper's connection and reads the request, as an ALB does in [Does your API need a layer 4 or a layer 7 balancer?](/sessions/uneven-load-lab/01-layer-4-or-7). Because it reads every request, it can pick a backend for every request.
2. **Pick a backend** with a policy, such as round robin, least requests or two choices ([Which backend should get the next request?](/sessions/uneven-load-lab/06-next-turn), [Why check two random servers instead of all of them?](/sessions/uneven-load-lab/07-two-choices)).
3. **Count it in flight.** Add one to that backend's count of requests sent and not yet answered. Least requests and two choices read this number, and [Why does the slow server hold four times as many requests?](/sessions/uneven-load-lab/04-in-flight) shows it piling up on a slow backend.
4. **Forward with an upstream deadline:** send the search on, and decide how long to wait for the answer.
5. **Relay the answer as it arrives, or turn the failure into an error** the shopper's app can understand.
6. **Count it out.** Take one away from the same backend's count as soon as the attempt with that backend ends, however it ended.

Alongside these, the proxy **records** each request for its operators: which backend, how long it took, and how it ended. Without that record, nobody can answer the question this page ends on: whose failure was it?

::: fig One search, six steps
```seq
users -> px: GET /search
note px: 1 accept, 2 pick B
note px: 3 count B +1
px -> b: 4 forward, deadline set
b --> px: results
px --> users: 5 relay 200 OK
note px: 6 count B -1; log: B, 48 ms, ok
```
:::

The course's lab repo (folder `lecture-01-load-balancing`) asks you to build such a proxy in Go and benchmark it, and the lecturer allowed AI help because the goal is that you learn. Go's standard library already has [`httputil.ReverseProxy`](https://pkg.go.dev/net/http/httputil#ReverseProxy) for the forwarding. This unit teaches the ideas; the building is yours.
::::

## Two searches, one counter

:::: beat
The proxy handles many searches in parallel, and two of them can start on the same backend at the same moment. "count = count + 1" looks like one step, but it is three: read the count, add one, write it back. Two searches can interleave those steps.

::: fig Two searches pick Backend A at once
```seq
users -> px: search 1
users -> px: search 2
note px: search 1 reads A's count: 5
note px: search 2 reads A's count: 5
note px: search 1 writes 6
bad px: search 2 writes 6
px -> a: search 1
px -> a: search 2
note a: 7 in flight, count says 6
```
:::

Both read 5, both write 6. Backend A now holds 7 searches, but its count says 6: one change was lost. This is a **lost update**. When both searches finish, each takes one away, and the count reads 4 while A holds 5. Nothing ever corrects it. Each later race shifts the count again, in either direction once the subtractions race too, and only luck makes two errors cancel. A backend whose count drifts down looks emptier than it is and draws extra work; one whose count drifts up looks busy and gets starved.
::::

The fix is to make read, add and write one step that nothing can split. The lecturer said the count goes up "under a mutex lock" because "you want the updates to be atomic." A **lock** (a mutex) lets one search at a time run the guarded steps while the others wait their turn. An **atomic counter** makes each add or subtract look indivisible to every other request: nobody ever sees the count halfway through a change.

There is a second race with the same shape. Least requests reads the counts, picks the smallest, then adds one to it. If picking and counting are separate steps, a burst of searches can all read the same counts and all pick the same backend before any of them counts in: the herd from [Why check two random servers instead of all of them?](/sessions/uneven-load-lab/07-two-choices), inside one proxy. It is the check-then-act shape of [Why would IRCTC sell the same seat twice?](/sessions/replication-cap-quorums/03-double-booked-seat), where two shards each check that the same seat is free and both sell it. Making the pick and the count one step closes the gap.

::: fold Lock or atomic counter? | mutex, atomic, waiting
An atomic add protects one number, which is enough when a change touches a single count. Picking and counting in touches several: read A's, B's and C's counts, choose, add one. A lock can guard all of that as one step.

Whichever you use, every read and every change of the same count must go through it. A count that is read under a lock in one place and changed with no protection, or with a different kind, in another is still a race.

While one search holds a lock, every other search waits, so keep the guarded steps short. Never hold it while waiting for a backend's answer; that would make every search in the proxy wait for the slowest backend in turn.
:::

## Count out on every ending

A search does not always end with an answer. It can end five ways:

- the backend answers, with results or with its own error;
- the connection to the backend is refused or reset;
- the upstream deadline passes;
- the shopper gives up (closes the app, or the app's own timer fires), so the proxy sees the request **cancelled**: the shopper's connection closes, or on HTTP/2 just that request's stream is reset;
- the proxy itself fails partway, for example while writing the answer back.

> Every request the proxy counts in must be counted out, however it ends.

:::: beat
Suppose the proxy counts out only when an answer arrives. Nothing breaks at once. But every other ending leaves one count behind. If one search in 100 is cancelled, a backend taking 100 searches a second leaks a count every second: after an hour, its count includes 3,600 searches that ended long ago. Any policy that reads the count then believes that backend is busy, even when it is idle. (The lecturer said "decrease the in-flight time" here; what goes down is a count.)

::: fig A cancelled search leaves its count behind
```seq
users -> px: search
note px: count B +1
px -> b: search
note users: shopper closes the app
note px: cancelled, no answer to relay
bad px: count B never drops
```
:::

The opposite slip, counting out twice for one search, drives a count down instead. Count each search out exactly once.
::::

## A deadline on every upstream call

:::: beat
Without a deadline, a backend that hangs (a stuck thread, a full disk, a lock that is never released) holds the search for as long as it hangs, which can be minutes. The shopper waits, and the count stays up, because the search hasn't ended. An **upstream deadline** is how long the proxy waits for the backend before giving up on that attempt. When it passes before the backend has answered, the proxy stops waiting, answers the shopper with an error, and counts the search out.

::: fig Backend C hangs; a 2-second deadline ends the wait
```seq
users -> px: search
note px: count C +1
px -> c: search, deadline 2 s
note c: stuck
bad px: 2 s pass, no answer
px --> users: 504 Gateway Timeout
note px: count C -1; log: C, 2,000 ms, deadline
```
:::
::::

Two limits set it:

- **Not too short.** The deadline is a bet on how slow a healthy answer can be. Amazon's engineers pick the share of healthy calls they can accept cutting off, such as 1 in 1,000, and set the timeout at that percentile of the called service's latency, its P99.9. When slow answers sit close to typical ones, they add some padding ([Timeouts, retries, and backoff with jitter](https://builder.aws.com/content/3EumjoZascWd1oZiEgL8ORlv3qE/timeouts-retries-and-backoff-with-jitter); percentiles are explained in [What does P99 latency show that the average hides?](/sessions/dns-load-balancing/02-p99-latency)).
- **Not too long.** It must sit below the client's own timeout, so the proxy answers first. If the shop's app waits 5 seconds for results, a proxy that gives the backend 2 seconds still has time to send a clear error while the app is listening. With a deadline longer than the app's patience, the app gives up first and shows a generic failure, and the proxy's clear error reaches nobody.

Giving up doesn't always stop the backend. Unless the backend notices the abandoned call and stops, a search the proxy gave up on may finish a moment later, its work wasted. For a search that is harmless, and repeating it is safe. For an order or a payment, the proxy can't know whether it happened, so a blind retry might do it twice ([Why can one tap on Pay charge you twice?](/sessions/network-fundamentals/02-pay-twice)).

## 502, 503 or 504: whose failure was it?

Three status codes from [RFC 9110](https://www.rfc-editor.org/rfc/rfc9110.html#name-server-error-5xx) cover a proxy's failures:

- **502 Bad Gateway:** the proxy got an invalid response from the server behind it. Many proxies also send it when the connection is refused or reset before any answer.
- **503 Service Unavailable:** the server can't handle the request right now, because of overload or maintenance, and may say when to try again in a Retry-After header. A backend can send it about itself; a proxy sends its own when it has no backend to send to.
- **504 Gateway Timeout:** the proxy didn't get a timely response from the server behind it. The deadline passed.

The trap is that one code can come from two places. A 503 may be Backend B's own answer, which the proxy relays unchanged, or the proxy's own. And proxies disagree on the edges: AWS's ALB answers 502 when a target refuses the connection, while Envoy answers 503 for the same failure. So the code the shopper sees can't tell you what happened. The record can, if it keeps for every search which backend was picked, how long it took, and how it ended: an answer with the backend's own code, refused, reset, deadline passed, or cancelled by the client.

::: fold How the ALB and Envoy label their failures | ALB metrics, Envoy flags
The [ALB's troubleshooting guide](https://docs.aws.amazon.com/elasticloadbalancing/latest/application/load-balancer-troubleshooting.html) lists what makes the balancer produce each code itself: 502 when a target answers a connection attempt with a reset (TCP RST) or returns a malformed response, 503 when a target group has no registered targets, and 504 when it can't connect within 10 seconds or the target goes quiet past the idle timeout. It counts these separately from the errors targets send: `HTTPCode_ELB_5XX_Count` for its own, `HTTPCode_Target_5XX_Count` for the targets', which it forwards unchanged.

Envoy writes a short flag into each access-log line ([response flags](https://www.envoyproxy.io/docs/envoy/latest/configuration/advanced/substitution_formatter)): `UF`, upstream connection failure, with a 503; `UH`, no healthy upstream, with a 503; `UT`, upstream request timeout, with a 504. Two 503s, two different causes, one flag apart.
:::

::: check Backend A's count is 7. Two searches pick A at the same moment and both run "count = count + 1" without a lock. What can the count end at? Then both searches finish and count out correctly. What does it read, and how many searches is A really holding?
It ends at 9 if one search reads after the other writes, or at 8 if both read 7 before either writes: a lost update. In the bad case, after both count out it reads 6 while A holds 7 searches, the same as before they arrived. The count is now one too low for good, and every later race can shift it further.
:::

::: check A proxy counts out in its "answer received" step and again in its "request finished" cleanup, so every search through it is counted out twice. It runs least requests. What happens over the next minute?
Every search now lowers its backend's count by one overall: +1 in, -2 out. The counts stop meaning anything and fall without limit, fastest on whichever backend has finished the most searches. Least requests picks that backend again, which lowers its count further, so small differences feed on themselves. In a quick simulation of three equal backends taking 300 searches a second at about 50 ms each, run when this page was written, one backend was getting nearly every search within a second, and nothing in the proxy reported an error.
:::

::: check Your proxy answered a shopper with 504, but Backend C's own log shows the search finished 300 ms later with results. What happened, and would it be safe to send that request again?
The upstream deadline passed before Backend C answered, so the proxy gave up, answered 504 and counted the search out. Backend C didn't stop and finished the work anyway, which was wasted. Sending a search again is safe, because searching twice changes nothing, though it adds work to a backend pool that may already be struggling. Sending an order again isn't: the proxy can't tell whether the first attempt went through, so a blind retry could place it twice.
:::
