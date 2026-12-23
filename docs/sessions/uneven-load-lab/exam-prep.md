---
title: "Exam and assignment prep"
order: 2
---

# Exam and assignment prep

## What to practise

No dashboard assignment came with this class yet. The course's graded lab is separate, and its scenarios, settings and results are yours to work out, so nothing below uses them. Earlier assignments took two forms: multiple-correct questions, where you pick every true statement, and small simulations you work through step by step. The questions below practise this session's ideas in both forms. Each idea's unit:

- **Per-request and per-connection balancing, and the four setups:** [Does your API need a layer 4 or a layer 7 balancer?](/sessions/uneven-load-lab/01-layer-4-or-7)
- **API keys, 429, fixed windows, token buckets, quotas and shared counters:** [How do you stop one partner's bug from starving the others?](/sessions/uneven-load-lab/02-api-gateway)
- **Why addresses change, what a firewall reads, and the NLB in front:** [What address should a partner's firewall allow?](/sessions/uneven-load-lab/03-partner-allow-list)
- **In-flight requests and Little's law, forwards and backwards:** [Why does the slow server hold four times as many requests?](/sessions/uneven-load-lab/04-in-flight)
- **Capacity, utilization and second-by-second queue tables:** [What happens when requests arrive faster than a server finishes?](/sessions/uneven-load-lab/05-queues-grow)
- **Weighted round robin, least requests and least connections, traced by hand:** [Which backend should get the next request?](/sessions/uneven-load-lab/06-next-turn)
- **Two random choices, herding, and what the common balancers default to:** [Why check two random servers instead of all of them?](/sessions/uneven-load-lab/07-two-choices)
- **A proxy's steps, races on the count, deadlines and 502, 503, 504:** [What does an L7 proxy do with every request?](/sessions/uneven-load-lab/08-inside-the-proxy)
- **Readiness, failure streaks, ejection and slow start:** [How can a server pass its health check and still fail searches?](/sessions/uneven-load-lab/09-ready-but-failing)
- **Open and closed load, dropped iterations, repeats and percentiles with failures:** [How do you know one balancing policy really beats another?](/sessions/uneven-load-lab/10-fair-comparison)

## How to read a multiple-correct question

- **Judge each statement on its own.** Any number of them can be true, and one true statement says nothing about its neighbours.
- **Weigh the strength words.** "Can" and "may" are true if it happens at least sometimes. "Always", "never", "guarantees" and "only" need a rule with no exceptions.
- **Name the unit:** requests, connections, calls a second, calls a month, requests in flight right now.
- **Check the units of time:** Little's law needs seconds with "a second", so 200 ms is 0.2 s.

## Common traps

### Choosing a setup

- **Layer 4 is the transport layer.** An NLB carries any TCP or UDP traffic, HTTPS included, without reading it.
- **Decrypting isn't reading.** An NLB with a TLS listener ends TLS but still picks per connection and never routes by path. Only a balancer whose choice uses the request is layer 7.
- **NLB in front of ALB:** the NLB's listener is TCP, the ALB ends TLS and holds the certificate, and AWS keeps the NLB pointed at the ALB's current nodes.
- **A new availability zone on the NLB is a new address.** Send it to the partner before traffic can use it.
- **A classic firewall reads addresses and ports.** The name was used once, in the DNS lookup; it is in no IP or TCP header.

### Rate limits

- **A counter needs a time window,** or it is a lifetime cap.
- **A fixed window lets up to twice the limit through** around a boundary: a full count at the end of one window, another at the start of the next.
- **A token bucket allows a burst up to its size B,** then holds the average to its refill rate r. In any one second after a quiet spell, up to B + r can pass.
- **Per-node counts multiply.** N nodes that each allow r let r × N through; nodes that each allow r ÷ N break when calls don't spread evenly.
- **Read, add, write is three steps.** Two nodes can both read 99 and both write 100. An atomic increment such as Redis `INCR` returns 100 to one and 101 to the other.
- **429 says the client sent too many requests in a given time,** in the class's gateway its own plan's limit; 503 says the server can't take the request now. Both may carry Retry-After.

### In flight and queues

- **In flight is a count at one moment,** not a time. It includes requests waiting in a backend's queue.
- **Little's law uses long-run averages** of a system that keeps up: L = λ × W. A server that falls behind has no steady average.
- **Arrivals and answers are different counts.** In the first 200 ms, a server with 200 ms requests receives many and answers none.
- **Capacity = slots ÷ service time; utilization = arrivals ÷ capacity.** Above 100%, the queue grows by arrivals minus capacity every second: linearly, not exponentially. The wait grows with it and soon dwarfs the work itself.
- **Pipeline fill is not a cold start.** The first response time's worth of silence happens to a warm server too; a cold server runs slower for a while.

### Picking the next backend

- **A weight's share is weight ÷ sum of weights.** The order inside a round is the balancer's own rule; NGINX spreads a heavy server's turns out.
- **The class's games broke ties alphabetically** and let nothing finish. Real balancers break ties at random or in turn.
- **Under steady load, least requests gives every backend the same share only while they are equally fast.** A slow backend holds more in flight, so it gets fewer new requests.
- **Least connections counts connections.** A kept-alive connection counts as one whether it is idle or busy.
- **No balancer asks another for its counts.** Each counts only the requests it sent.
- **Two random choices:** with two different backends drawn, the busiest never wins and the emptiest wins every pair it is in. A balancer that draws with replacement can draw the same backend twice.

### Proxies, health and benchmarks

- **Every request counted in is counted out once,** on every ending: an answer, a refused or reset connection, a passed deadline, a cancellation.
- **Picking and counting in must be one step,** or a burst all picks the same backend. An atomic add on one count doesn't cover the pick.
- **502:** bad or missing response. **503:** can't take it now, from the backend itself or from a proxy with nobody to send to. **504:** the deadline passed. The same code can come from two places.
- **A health check proves only what it calls.** A process-only `/ready` passes while real requests fail.
- **A success resets a failure streak,** so a backend that fails every other request is never ejected by a streak counter.
- **A closed test sends less when the system slows,** and dropped iterations never appear in the latency numbers.
- **Percentiles over all requests include failures,** and fast failures pull them down. Read them beside the success rate.

## Practice questions

**1. In flight under round robin.** A balancer sends 900 searches a second to Backends P, Q and R by round robin. P and Q answer in 20 ms, R in 80 ms. How many searches does each hold in flight on average, and what is the average response time across all searches? A month later R averages 36 in flight at the same rate. What is its response time now?

::: details Answer
- Each gets 300 a second. P: 300 × 0.02 = 6. Q: 6. R: 300 × 0.08 = 24.
- Average response time: (20 + 20 + 80) ÷ 3 = 40 ms, since each backend serves a third of the searches.
- A month later: W = L ÷ λ = 36 ÷ 300 = 0.12 s, so R now takes 120 ms. The traffic didn't change; R got slower.
:::

**2. The same pool under least requests.** Same backends, same 900 searches a second, at the original 20, 20 and 80 ms, now with least requests. Assume, as an idealisation, that the three in-flight counts average the same number L. How many searches a second does each get? What share of searches takes 80 ms, and what is the average response time?

::: details Answer
- By Little's law, rate = L ÷ W. P: L ÷ 0.02 = 50L. Q: 50L. R: L ÷ 0.08 = 12.5L.
- 112.5L = 900, so L = 8. P and Q get 400 a second each and R gets 100, each holding 8 in flight.
- 100 of 900 searches, 1 in 9, take 80 ms, against 1 in 3 under round robin.
- Average: (400 × 20 + 400 × 20 + 100 × 80) ÷ 900 = 24,000 ÷ 900 ≈ 27 ms, against 40 ms.

R gets a quarter of what P gets, the ratio of their speeds, with no weights set. Real servers slow down as they fill, so a measurement would land near these numbers, not on them.
:::

**3. A queue, second by second.** A server has 8 worker slots and a first-in, first-out waiting queue. Each request holds a slot for 200 ms. Requests arrive in waves of 10 every 200 ms, starting at 0, which is 50 a second. What are its capacity and utilization? For the first second, how many arrive and how many are answered, and just before 1 s how many are in slots, waiting and in flight? How many wait just before 2 s and 3 s? Roughly how long does a request that joins the back of the queue at 3 s wait for a slot?

::: details Answer
- Capacity: 8 ÷ 0.2 = 40 a second. Utilization: 50 ÷ 40 = 125%.
- The first wave: 8 start, 2 wait. Each later wave adds 10 while 8 slots free up, so the queue grows by 2 per wave: 4, 6, 8, 10.
- First second: 50 arrive; 8 are answered at each of 200, 400, 600 and 800 ms, 32 in all. Just before 1 s: 8 in slots, 10 waiting, 18 in flight (50 − 32).
- Every later second: 50 arrive and 40 are answered, so the queue grows by 10. Just before 2 s: 20 waiting, 28 in flight. Just before 3 s: 30 waiting, 38 in flight.
- At 3 s, 30 are ahead of it and slots free up at 40 a second: about 30 ÷ 40 = 0.75 s of waiting before its own 0.2 s of work, nearly five times the usual response time. It grows by a quarter of a second every second after that.
:::

**4. Capacity. Pick every correct statement.**

(a) A server with 12 worker slots and a 60 ms service time can finish 200 requests a second.\
(b) A server at exactly 100% utilization never builds a queue, however its arrivals are spread out.\
(c) When 100 requests a second arrive at a server that finishes 80, the queue grows exponentially.\
(d) On a warm server whose requests take 200 ms, the first 200 ms with no answers is a cold start.\
(e) Little's law gives a steady in-flight count only for a system that keeps up over time.\
(f) A server that finishes 80 requests a second and answers 503 at once when 40 are already waiting keeps every queued request's wait for a slot under about half a second.

::: details Answer
(a), (e) and (f).

- (a) Yes. 12 ÷ 0.06 = 200.
- (b) No. Perfectly regular arrivals wouldn't queue, but real arrivals come in clumps, and at 100% any slowdown starts a queue that never drains.
- (c) No. It grows linearly, by 20 a second, and so does each new request's wait.
- (d) No. That is the pipeline filling, and it happens to warm servers too. A cold start is a freshly started server running slower for a while.
- (e) Yes. A server that falls behind has a count that grows without limit.
- (f) Yes. At most 40 are ahead of any queued request, and 80 slots free up a second: 40 ÷ 80 = 0.5 s. Some requests fail fast so the rest finish in reasonable time, as long as the server keeps working at its capacity.
:::

**5. Smooth weighted round robin.** NGINX spreads a heavy server's turns out like this. Each backend keeps a running score, starting at 0. For each pick, add each backend's weight to its score, pick the highest score (the backend listed first wins a tie), then subtract the total of all weights from the winner's score. Weights are P 3, Q 1, R 1. Give the first five picks. Which backend has had how many turns after 12 searches? What would a version that gives each backend its turns in a row do?

::: details Answer
| Pick | Scores after adding weights (P, Q, R) | Goes to | Scores after subtracting 5 |
|---|---|---|---|
| 1 | 3, 1, 1 | P | −2, 1, 1 |
| 2 | 1, 2, 2 | Q (tie with R, Q listed first) | 1, −3, 2 |
| 3 | 4, −2, 3 | P | −1, −2, 3 |
| 4 | 2, −1, 4 | R | 2, −1, −1 |
| 5 | 5, 0, 0 | P | 0, 0, 0 |

- The scores are back to 0, so every round of five goes P, Q, P, R, P.
- After 12 searches, two full rounds plus P and Q: P 7, Q 3, R 2.
- Turns in a row would give P, P, P, Q, R: the same shares, but P takes three searches back to back every round.
:::

**6. The class's least requests game, new numbers.** Nothing ever finishes and ties go alphabetically. P holds 1 in flight, Q 4 and R 2. Who gets each of the next six searches, and what do the counts read after them?

::: details Answer
- 1: P, the fewest (P 2).
- 2: P and R tie at 2; P comes first (P 3).
- 3: R, the fewest (R 3).
- 4: P and R tie at 3; P (P 4).
- 5: R (R 4).
- 6: all three hold 4; P (P 5).

So P, P, R, P, R, P, ending at P 5, Q 4, R 4. From here it rotates Q, R, P like round robin, only because nothing finishes. A real balancer would break those ties at random or in turn.
:::

**7. Two random choices.** Five backends hold V 2, W 5, X 3, Y 8 and Z 4 in flight. The balancer draws two different backends, every pair equally likely, and sends the request to the one with fewer. What is each backend's chance of getting it? If the balancer instead draws twice with replacement, so it can draw the same backend twice, what is Y's chance?

::: details Answer
There are 10 pairs, and a backend wins every pair with a busier partner.

| Backend | In flight | Pairs it wins | Chance |
|---|---|---|---|
| V | 2 | 4 (against W, X, Y, Z) | 40% |
| X | 3 | 3 | 30% |
| Z | 4 | 2 | 20% |
| W | 5 | 1 (against Y) | 10% |
| Y | 8 | 0 | 0% |

With replacement, Y gets it only when both draws are Y: (1 ÷ 5) × (1 ÷ 5) = 4%. Nobody compared all five counts, yet the emptiest gets the most and the busiest almost nothing.
:::

**8. A token bucket.** A partner's bucket holds at most B = 20 tokens and refills at r = 10 a second. It is full after a quiet spell. The partner sends 15 calls at t = 0, 15 at t = 1 s and 40 at t = 2 s, and nothing else. How many pass each time? What would a fixed window of 10 calls per calendar second let through for the same calls?

::: details Answer
- t = 0: 20 tokens, so all 15 pass; 5 left.
- t = 1 s: 5 + 10 refilled = 15, so all 15 pass; 0 left.
- t = 2 s: 10 refilled, so 10 pass and 30 get 429.
- Token bucket: 40 of 70 pass, which is B + 2r over two seconds of refill.
- Fixed window: 10 pass and 5 are refused at t = 0, the same at t = 1 s, then 10 pass and 30 are refused at t = 2 s: 30 of 70.

The bucket let the early bursts through on saved tokens, then held the partner to its refill rate.
:::

**9. Limits on four gateway nodes.** A partner's limit is 200 calls a second, and the gateway runs on 4 nodes. Compare three designs: (A) each node counts in its own memory and allows 200; (B) each node counts in its own memory and allows 50; (C) every node updates one shared counter atomically. How many calls a second pass for partner X, sending 180 a second spread evenly over the nodes; partner Y, sending 180 a second over one kept-open connection that always lands on the same node; and partner Z, sending 600 a second spread evenly?

::: details Answer
| Partner | A: 200 per node | B: 50 per node | C: shared counter |
|---|---|---|---|
| X, 180 even | 180 (45 per node) | 180 (45 per node) | 180 |
| Y, 180 on one node | 180 | 50 | 180 |
| Z, 600 even | 600 (150 per node) | 200 (50 per node) | 200 |

A lets Z through at three times its limit, because no node sees the total. B holds the total only when calls spread evenly, and punishes Y. C is exact for everyone, at the cost of a round trip to the counter on every call.
:::

**10. Rate limits. Pick every correct statement.**

(a) In the class's gateway, a 429 tells a partner that it passed its own plan's limit.\
(b) A token bucket with B = 100 and r = 100 a second never lets more than 100 calls through in any one second.\
(c) Under a limit of 100, two gateway nodes that both read a count of 99 and both write 100 can both let their call through.\
(d) A monthly quota protects the servers from a sudden burst.\
(e) An ALB can verify a JWT itself.\
(f) NGINX's `limit_req` refuses extra requests with 429 unless told otherwise.

::: details Answer
(a), (c) and (e).

- (a) Yes, which also hints that the partner's own code is wrong. Elsewhere a 429 can come from a limit shared by many callers, such as an account-wide limit in Amazon API Gateway.
- (b) No. After a quiet spell, 100 saved tokens plus 100 refilled during the second let up to 200 through.
- (c) Yes. That is a lost update: 101 calls passed and the count says 100. An atomic increment prevents it.
- (d) No. A partner could spend the whole month's quota in a minute. The rate limit protects the servers; the quota enforces the plan.
- (e) Yes. What an ALB doesn't do is per-caller plans and quotas.
- (f) No. It answers 503 unless told to use 429.
:::

**11. Setups. Pick every correct statement.**

(a) An NLB can carry HTTPS traffic.\
(b) An NLB with a TLS listener can send `/orders` and `/search` to different target groups.\
(c) To register an ALB as an NLB's target, the NLB's listener must be TCP.\
(d) Enabling a third availability zone on an NLB adds a third address to its DNS answers.\
(e) An AWS security group rule can allow a domain name.\
(f) With an NLB in front of an ALB, the ALB holds the TLS certificate.\
(g) An ALB keeps the same addresses as long as you don't change its configuration.

::: details Answer
(a), (c), (d) and (f).

- (a) Yes. It passes the encrypted bytes through without reading them.
- (b) No. Ending TLS doesn't make it read HTTP; it still picks per connection.
- (c) Yes. AWS allows only a TCP listener for an ALB target.
- (d) Yes. So send the new address to any partner with an allow list first.
- (e) No. It takes an address range, a prefix list or another security group.
- (f) Yes. The ALB ends TLS and routes by path, as before.
- (g) No. AWS adds and replaces its nodes as traffic changes, and the addresses change with them.
:::

**12. Inside the proxy. Pick every correct statement.**

(a) An atomic add on each backend's count stops a burst of requests from all picking the same backend under least requests.\
(b) A proxy that counts a request out only when an answer arrives makes its backends look busier and busier.\
(c) A proxy that counts every request out twice drives its counts down without limit.\
(d) A 503 the client sees may be the backend's own answer, relayed unchanged.\
(e) A 504 means the backend refused the connection.\
(f) The upstream deadline should be longer than the client's own timeout, so the backend gets every chance to answer.\
(g) After the proxy answers 504, the backend may still finish the request.

::: details Answer
(b), (c), (d) and (g).

- (a) No. The add is safe, but picking and counting in are still two steps, so a burst can read the same counts and pick the same backend. Pick and count in one step, for example under one lock.
- (b) Yes. Every refused connection, passed deadline and cancellation leaves one count behind.
- (c) Yes. Each request adds one and takes away two.
- (d) Yes. A proxy also sends its own 503 when it has no backend to send to, so log which it was.
- (e) No. A 504 means the deadline passed. A refused connection usually becomes a 502, or a 503 in Envoy.
- (f) No. Keep it below the client's timeout, so the proxy can answer with a clear error while the client is still waiting.
- (g) Yes. Giving up doesn't stop the backend, which is why blind retries of orders or payments are dangerous.
:::

**13. A failure streak.** A proxy ejects a backend after 4 failures in a row on real requests, where a 5xx answer, a refused connection and a passed deadline each count as a failure and any 2xx answer resets the streak to 0. An ejection lasts 15 seconds. One backend's answers, in order: 200, 500, 503, deadline passed, 200, 500, refused, 502, 500, 200, where the last 200 belongs to a search sent before the ejection and arrives a second after it. After which answer is it ejected, and does the last 200 bring it back? Would a backend that answers 500, 200, 500, 200 forever ever be ejected? With Envoy's default cap of 10% of hosts ejected at once, in a pool of 3, would Envoy eject it?

::: details Answer
- The streak runs 0, 1, 2, 3, 0, 1, 2, 3, 4: it is ejected after the ninth answer, the 500 that follows the 502.
- No. The last 200 resets the streak, but ejection is about time: the backend stays out of new picks until its 15 seconds pass.
- The alternating backend never is: each 200 resets the streak, so it never passes 1. A detector that compares error rates across backends would catch it.
- Envoy wouldn't eject it with defaults: one host of three is 33%, over the 10% cap. You would raise the cap or switch on `always_eject_one_host`.
:::

**14. Sizing the load generator.** You schedule 600 searches a second with an open-load test, and searches average 50 ms. The generator has 40 virtual users, each running one search at a time. Is that enough? Searches then slow to 200 ms: what does the generator send, and what happens to the rest? What would a closed test with 30 users send at 50 ms and at 200 ms?

::: details Answer
- At 50 ms: 600 × 0.05 = 30 open at once on average, so 40 leaves some room for searches that run long.
- At 200 ms: 600 × 0.2 = 120 would be needed. 40 users can keep only 40 ÷ 0.2 = 200 searches a second going, so 400 a second are dropped iterations: never sent, and missing from every latency number. Flag the run and add virtual users.
- Closed test: 30 ÷ 0.05 = 600 a second at 50 ms, but only 30 ÷ 0.2 = 150 a second at 200 ms. It eases off exactly when the system struggles.
:::

**15. Percentiles with failures.** Two builds of a search service each get 200 requests over 10 seconds. Build X: 185 succeed in 40 ms, 15 succeed in 900 ms, none fail. Build Y: 30 fail with an error in 3 ms, 169 succeed in 40 ms, 1 succeeds in 900 ms. Use nearest rank: sort the times and take position p% of the count, rounded up. Give each build's P95, P99, success rate and successful requests a second. Which served users better?

::: details Answer
- P95 is position 190 and P99 position 198.
- X sorted: positions 1 to 185 at 40 ms, 186 to 200 at 900 ms. P95 = 900 ms, P99 = 900 ms. Success 100%, 20 successful a second.
- Y sorted: 1 to 30 are the 3 ms errors, 31 to 199 are 40 ms, 200 is 900 ms. P95 = 40 ms, P99 = 40 ms. Success 85%, 17 successful a second.
- Y's P95 and P99 are over 20 times lower, and 15% of its requests failed. X served users better. The percentiles alone said the opposite, which is why they go beside the success rate.

Tools such as k6 interpolate between neighbouring positions instead of taking one, so near a boundary between two times they can report a value in between. These numbers keep clear of one, so both methods agree.
:::

**16. Fair comparisons. Pick every correct statement.**

(a) A curl loop through the proxy can show how a policy that reads in-flight counts behaves under load.\
(b) A closed test with a fixed number of users sends less when the system slows down.\
(c) Dropped iterations show up in the percentiles as very slow requests.\
(d) Running the policies in the order X, Y, Y, X helps keep a slow drift from favouring one side.\
(e) Showing only each policy's best run is fair, as long as both policies get the same treatment.\
(f) The load generator alone can count each backend's picks, including searches whose connection to a backend was refused.

::: details Answer
(b) and (d).

- (a) No. It keeps one request in flight, so every backend shows 0 when each pick happens and there is nothing to compare.
- (b) Yes. That is how it hides the slow moments.
- (c) No. They were never sent, so they appear in no latency number. Report them separately.
- (d) Yes. Interleaving, or shuffling the order, spreads drift across both sides.
- (e) No. Show every run. The spread between runs is how you tell a real difference from noise.
- (f) No. It sees only the proxy's front door. A refused search never reached a backend that could label it, so only the proxy knows where it was sent; the proxy must count picks, in-flight work and endings per backend.
:::

**17. Health. Pick every correct statement.**

(a) A readiness check that passes proves that real requests succeed.\
(b) Kubernetes restarts a container whose readiness check fails.\
(c) Adding the shared database to every server's readiness check can take the whole pool out at once.\
(d) A backend whose machine is up but whose process has stopped usually shows up as refused connections.\
(e) Slow start gives a returning backend a small share of new requests that grows over a window.\
(f) Pipeline fill happens only on freshly started servers.

::: details Answer
(c), (d) and (e).

- (a) No. It proves only what it exercises; a process-only check passes while every search fails.
- (b) No. A failed readiness check stops traffic to it; a failed liveness check restarts it.
- (c) Yes. When the database blips, every check fails together, and taking servers out can't fix a dependency they share.
- (d) Yes. Nothing listens on the port. If the machine or its network is gone, connection attempts hang until the deadline instead.
- (e) Yes, so a cold server warms up on light traffic.
- (f) No. It is the first response time's worth of waiting before any answer can come back, on any server.
:::
