---
title: "Cheat sheet"
order: 3
---

# Cheat sheet

## Choosing a setup

| Topic | Remember |
|---|---|
| Layer 7 vs layer 4 | Layer 7 (ALB) ends the connection, reads each request and picks a server per request. Layer 4 (NLB) picks per TCP connection or UDP flow and never reads the request. You choose these two; layer 3 belongs to network engineers |
| ALB alone | The default for HTTP APIs and microservices: listener rules send `/search` and `/orders` to their target groups, a routing algorithm picks inside each group (round robin by default), TLS ends at the ALB |
| NLB alone | Non-HTTP protocols (raw TCP sensors, UDP), very many long-lived connections, fixed addresses. Carries HTTPS too, unread. A TLS listener decrypts but still never routes by path |
| Per-connection cost | Connections differ in length and traffic, and a new server gets only new connections, so load can be uneven |
| Rule of thumb | Start with the ALB alone; add a layer only for a feature you need. Each extra balancer is a bill, a hop, and health checks and timeouts to debug |

## API gateways and rate limits

| Topic | Remember |
|---|---|
| API gateway | In front of the ALB: identify the caller (API key, plus a JWT or similar to prove it), look up the plan, count the call, refuse extras with 429. Amazon API Gateway, Kong |
| 429 | Too Many Requests (RFC 6585): the client sent too many requests in a given time; behind a per-caller gateway, its own limit. May carry Retry-After, in seconds or a date |
| Fixed window | One count per second, reset each second. Lets up to twice the limit through around a boundary |
| Token bucket | Holds up to B tokens, refilled at r a second; each call takes one; empty means 429. Bursts up to B, average r. Full bucket under a flood: empty after B ÷ (sent − r) seconds, then only r pass |
| Quota | A second, slower counter, such as 500 calls a month. The rate limit protects servers; the quota enforces the plan |
| Why not the ALB | Routing needs only rules each node holds alone. A per-caller limit is about the total across nodes: a credential store and a shared counter, a round trip per call |
| Shared counter | Read, add, write must be one step: two nodes reading 99 both pass. Redis `INCR` is atomic. A shared token bucket's refill, cap and take must be one step too (a Redis script) |
| Per-node limits | r ÷ N per node saves the round trip and breaks when calls spread unevenly. Envoy: local (per process) and global (shared service) rate limits |
| Balancers can limit | NGINX `limit_req` (503 by default), Envoy, AWS WAF rate-based rules on an ALB. Plans and quotas stay in the gateway |
| Retrying well | Exponential backoff, jitter, a cap on attempts, honour Retry-After |

## Fixed addresses for a partner

| Topic | Remember |
|---|---|
| ALB addresses move | AWS adds and replaces nodes as traffic changes; the DNS answer follows with a 60 s TTL. A partner who copied addresses from `dig` breaks intermittently |
| Why not the name | A packet's IP and TCP headers carry only the address and port 443. iptables, hardware firewalls and security groups match addresses or CIDR blocks (198.51.100.0/24 = 256 addresses) |
| Domain-aware firewalls | Some read the TLS SNI or HTTP Host (AWS Network Firewall domain lists) or re-resolve on a schedule. Then the ALB alone is enough |
| NLB in front | One static IPv4 per availability zone, or your own Elastic IPs. ALB registered by ARN in a target group of type `alb`, behind a TCP listener. The ALB still ends TLS and routes by path |
| New zone | Adds a new address: allocate it, send it, wait for the partner's list, then enable the zone |
| Alternatives | Global Accelerator: two static anycast addresses. ALB with an IPAM pool: one CIDR, but falls back to AWS addresses if the pool runs dry |

## In flight and queues

| Topic | Remember |
|---|---|
| In flight | Sent to a backend and not yet ended (answer, error, given up), counted at one moment. Includes the backend's queue. AWS: outstanding requests; Envoy: active requests |
| Little's law | L = λ × W: in flight = arrival rate × response time, as long-run averages. 100/s × 0.05 s = 5; 100/s × 0.2 s = 20. Backwards: W = L ÷ λ |
| The puzzle | Round robin balances arrivals, not work. Equal λ times unequal W gives unequal L; one search in three lands on the slow server, so it sets the tail |
| Capacity | Worker slots ÷ service time. 20 slots at 200 ms: 100 a second; 16: 80; 12: 60 |
| Utilization | Arrival rate ÷ capacity. At 100%, any slowdown starts a queue; plan peak well below it |
| Over capacity | The queue grows by arrivals minus capacity every second, linearly (16 slots: 20, 40, 60, 80, 100). The wait grows with it, soon dwarfing the work: 100 waiting at 80 a second is 1.25 s before a 0.2 s search starts, and 0.25 s more every second |
| Pipeline fill | No answers for the first response time, on any server. Not a cold start, which is a fresh server running slower for a while |
| Random arrivals | Queues form below 100%. Simplest model (M/M/1): response time = 1 ÷ (capacity − arrival rate): twice the work at 50%, ten times at 90% |
| Ways out | Send that server less, add capacity, or shed load: a bounded queue that answers 503 at once |

## Picking the next backend

| Topic | Remember |
|---|---|
| Round robin | Each backend in turn. Counts turns, never time |
| Weighted round robin | Turns in proportion to weight: 2, 2, 1 gives A, B, C, A, B per round. For known differences (8, 8, 4 CPUs; a 5% canary). Can't follow a server that slows at run time. NGINX's smooth version spreads a heavy server's turns out |
| Least requests | Fewest in flight wins. The balancer counts its own sends and replies, asking nobody. Equal counts mean shares follow speed: 133, 133 and 33 a second instead of 100 each on the class's servers, average 100 ms down to about 67 ms |
| Ties | The class's games: alphabetical, nothing finishing, so it ends up rotating. Real balancers break ties at random or in turn |
| Least connections | Fewest open connections. Suits layer 4 and long sessions; drifts from least requests when HTTP connections are reused |
| Least requests at scale | Scans every backend on every pick, and herds: balancers with partial views all pick the same emptiest backend at once |
| Two random choices | Draw two backends, send to the one with fewer in flight. Constant work, the busiest never wins against a different backend, balancers herd far less |
| Why two | n requests on n servers: one random pick leaves the busiest about ln n ÷ ln ln n; two picks about ln ln n ÷ ln 2. A third pick gains only a constant |
| Defaults | NGINX: weighted round robin; `least_conn`; `random two least_conn`. HAProxy: `random` with 2 draws since 3.3. Envoy: round robin; least request draws 2 when weights are equal. ALB: round robin, least outstanding requests, weighted random |

## Inside an L7 proxy

| Topic | Remember |
|---|---|
| Reverse proxy | Talks to clients as if it were the service and forwards to its upstreams. Envoy, NGINX, HAProxy; Go has `httputil.ReverseProxy` for the forwarding |
| Six steps | Accept, pick a backend, count it in flight, forward with an upstream deadline, relay the answer or turn the failure into an error, count it out. Record backend, time and ending |
| Lost update | "count + 1" is read, add, write: two requests reading 5 both write 6. Use a lock or an atomic counter |
| Pick then count | Separate steps let a burst all pick the same backend. Make them one step; never hold a lock while waiting on a backend |
| Count out | On every ending: answer, refused or reset, deadline passed, cancelled, proxy error. Missed: the count only grows. Twice: it falls without limit |
| Upstream deadline | Long enough for healthy answers (AWS: set at the latency percentile you can accept cutting off), shorter than the client's own timeout |
| After giving up | The backend may still finish. Retry only what is safe to repeat |
| 502, 503, 504 | 502: invalid or no response (ALB: refused or reset). 503: can't take it now, from the backend or a proxy with no backend (Envoy: also refused). 504: deadline passed. Log which side sent it |

## Health and benchmarks

| Topic | Remember |
|---|---|
| A check proves what it calls | A process-only `/ready` passes while every search fails. Check what this server needs (its index, disk, memory), not a shared database |
| Liveness, readiness | Liveness fails: restart it. Readiness fails: stop sending traffic, keep it running |
| Four faults | Slow: response time and in-flight climb. Failing: quick error answers. Cold: slower and fewer at once for a while. Stopped: refused connections or hangs until the deadline |
| Passive outlier detection | Count each backend's failures in a row on real requests; eject it from new picks for a cooldown; a success resets the streak. Misses a backend that fails every other request |
| Envoy's defaults | 5 consecutive 5xx; 30 s × times ejected in a row, up to 300 s; sweep every 10 s; at most 10% of hosts out (none of 3 without `always_eject_one_host`). A passing active check un-ejects unless turned off |
| Nobody left | Answer 503, or ignore the verdicts and use everyone: Envoy's panic threshold, an ALB failing open |
| Slow start | A returning backend's share starts small and grows over a window. Envoy: round robin and least request, a window and an aggression |
| Closed vs open | Closed: fixed users who wait for replies, so the test eases off when the system slows (coordinated omission). Open: a fixed arrival rate, k6's constant-arrival-rate. A curl loop keeps one request in flight |
| Generator | Needs rate × response time requests open at once. Can't start one on schedule: a dropped iteration, missing from every latency number |
| Fair fight | Same rate, query mix, deadlines and machines; warm-up outside the measurement window; one change; several interleaved repeats, all shown; per-backend counts from the proxy |
| Percentiles | Over all requests, failures included: fast errors pull P95 and P99 down. Report success and error rates, successful requests a second, timeouts and dropped iterations beside them |
