---
title: "Interview angle"
order: 1
---

# Interview angle

When a design puts servers behind a load balancer, say these out loud without being asked:

1. **Which balancer, and why that one.** An ALB alone by default; an API gateway in front when limits depend on who is calling; an NLB for fixed addresses, non-HTTP traffic or huge numbers of long-lived connections.
2. **What the balancing rule counts.** Round robin counts turns. Least requests counts unfinished work, which is what piles up on a slow server. Two random choices does the same job across hundreds of servers and many balancers.
3. **How much headroom each server has.** Capacity is worker slots ÷ service time; plan to run well below it at peak, because the wait climbs steeply near 100%.
4. **How you'd notice trouble.** In-flight counts and error rates per backend, P99 read beside the error rate, and health checks that test what a real request needs.

::: details "Three identical servers get the same traffic, but one has four times the requests in flight. Why?"
**Equal arrivals times unequal response times give unequal work. That is Little's law.**

- **The law:** in flight = arrival rate × response time, L = λ × W, averaged over time. At 100 a second, a server that answers in 50 ms holds 5; one that takes 200 ms holds 20.
- **So the slow one is slow,** not overloaded with extra traffic. Round robin balanced arrivals exactly, as it promises; it never looks at how long anything takes.
- **Read it backwards:** W = L ÷ λ. 20 in flight at 100 a second means 200 ms per request, without timing one.
- **What to do:** find out why that server is slow (a bad host, a slow dependency, fewer workers), and meanwhile switch the balancer to a rule that counts in-flight work, so it sends the slow server less.
:::

::: details "Partners call our API. One partner's bug floods it, and the others time out. How do you protect them?"
**Put an API gateway in front of the balancer and limit each partner by key.**

- **Per call:** identify the partner (an API key, plus a credential such as a JWT to prove it), look up its plan, count the call, and refuse extras with 429 Too Many Requests and a Retry-After header. Refused calls never reach the servers.
- **How to count:** a token bucket per partner. It holds up to B tokens and refills at r a second, so it allows bursts up to B and an average of r. A fixed one-second window lets twice the limit through around each boundary.
- **Monthly quotas** are a second, slower counter: they enforce what the partner paid for, while the rate limit protects your servers.
- **Why not the balancer:** routing needs only rules each balancer node keeps alone. A per-partner limit is about the total across all nodes, so it needs shared state, updated atomically (Redis `INCR` for a counter, a short Redis script for a token bucket), at the cost of a round trip per call. Balancers can do simple limits per IP; plans and quotas belong in the gateway.
- **The cheaper variant:** give each of N gateway nodes r ÷ N. It saves the round trip but breaks when a partner's calls don't spread evenly.
:::

::: details "A bank's firewall only allows fixed IP addresses. Our API sits behind an ALB. What do we do?"
**An ALB's addresses change as AWS adds and replaces nodes, so give the bank addresses that don't.**

- **Why the name won't do:** a classic firewall matches addresses and ports in each packet. The name was used once, in the DNS lookup.
- **NLB in front:** one static IPv4 address per availability zone, or Elastic IPs you own. Register the ALB as the NLB's target behind a TCP listener; the ALB still ends TLS and routes by path. The bank allows two or three addresses, once.
- **Alternatives:** AWS Global Accelerator's two static anycast addresses, or an ALB that draws its addresses from your own IPAM pool.
- **The costs:** two balancers to pay for, an extra hop, two sets of health checks and timeouts to debug. Enabling a new availability zone adds an address, so send it to the bank first.
- **Ask first** whether their firewall can allow a domain by reading the TLS SNI. If it can, the ALB alone is enough.
:::

::: details "Round robin or least requests?"
**Least requests when requests vary in cost or servers vary in speed; round robin is fine when they don't.**

- **Round robin** gives each server the same share of new requests. With equal servers and similar requests, that is enough, and it is the ALB's default.
- **Least requests** sends each request to the server with the fewest in flight. The balancer keeps those counts itself, adding one on each send and taking one away on each reply, so it asks nobody.
- **What it buys:** by Little's law, equal in-flight counts mean each server's share follows its speed. A server that turns four times slower gets about a quarter of what the fast ones get, with nobody changing a weight.
- **Weights** are for differences you know in advance, such as a smaller machine or a 5% canary. They can't follow a server that slows down at run time.
- **Measure before you trust it:** real servers slow down as they fill, so check with a fair benchmark.
:::

::: details "We have 500 servers behind 30 balancers. Does least requests still work?"
**Use two random choices: pick two servers at random and send to the one with fewer in flight.**

- **Least requests at this scale** compares 500 counts on every pick, and worse, it herds: each balancer sees only its own requests, and when one server looks emptiest to all of them (a new server, or one that just cleared a backlog), all 30 pile onto it at once.
- **Two random choices** reads two counts whatever the pool size. The busiest server loses every comparison against a different server, and different balancers mostly draw different pairs, so they herd far less.
- **The maths:** with n requests on n servers, one random pick leaves the busiest with about ln n ÷ ln ln n; two picks cut it to about ln ln n ÷ ln 2. The second pick is the big win; a third adds only a constant.
- **What ships:** Envoy's least request policy draws two by default when weights are equal, HAProxy's `random` draws two, and NGINX has `random two least_conn`. The ALB doesn't offer it.
:::

::: details "How many worker threads does each search server need?"
**Enough to cover arrival rate × service time, with headroom on top.**

- **Capacity** = worker slots ÷ service time. 20 slots at 200 ms finish 100 searches a second.
- **Utilization** = arrival rate ÷ capacity. At exactly 100% there is no room for a hiccup: 10% slower searches and the queue starts growing.
- **Above 100%,** the queue grows by arrivals minus capacity every second, linearly, and each new request waits behind all of it. 100 a second into 80 a second of capacity adds 20 a second; after 5 seconds a new search waits 1.25 s before its own work starts.
- **Below 100%,** random arrivals still queue. In the simplest model, the response time is twice the work at 50% busy and ten times at 90%. So plan peak load well below capacity.
- **When it overflows anyway:** send that server less, add capacity, or shed load with a bounded queue and a fast 503.
:::

::: details "All our health checks pass, but users are getting errors from one server. How?"
**A health check proves only the endpoint it calls.**

- **Liveness vs readiness:** a readiness check should answer "can this server serve real requests now?" A `/ready` that answers 200 as soon as the process runs passes even when, say, the search index failed to load.
- **Make it check what the server needs:** its own index, disk and memory. Not a shared database: when it stalls for longer than the checks take to react, every server fails together and the balancer has nobody left, or fails open.
- **Let real traffic vote:** passive outlier detection counts each backend's failures in a row on real requests and ejects it from new picks for a cooldown. Envoy's defaults: 5 consecutive 5xx, 30 s base ejection, at most 10% of hosts ejected at once.
- **Know its blind spots:** a streak counter misses a server that fails every other request, so watch per-backend error rates too, and a passing active check can bring an ejected host straight back unless you turn that off.
- **After a restart,** slow start gives the cold server a small share that grows, so it warms up on light traffic.
:::

::: details "How would you test whether a new balancing policy is actually better?"
**Send the same load at a fixed rate to both, and count failures as well as speed.**

- **Open load:** requests arrive on schedule whatever happened to the earlier ones, as real shoppers do (k6's constant-arrival-rate executor). A fixed number of users, each waiting for its reply, eases off exactly when the system struggles and hides the slow moments.
- **Size the generator:** it needs rate × response time requests open at once. When it can't start a scheduled request, that is a dropped iteration; flag the run.
- **Keep it fair:** same rate, query mix, deadlines and machines; a warm-up kept out of the measurement window; one change at a time; several repeats, interleaved, all shown.
- **Read P99 with the failures:** errors that come back in milliseconds pull percentiles down. Report success rate, error rate, successful requests per second, timeouts and per-backend counts beside P95 and P99.
:::

::: details Twist: "Now you write the proxy yourself. What must it get right?"
**Every request it counts in must be counted out, exactly once, however it ends.**

- **The steps:** accept, pick a backend, add one to its in-flight count, forward with an upstream deadline, relay the answer or turn the failure into an error, take one away. Record which backend, how long and how it ended.
- **Counting safely:** "count + 1" is a read, an add and a write, so two requests at once can lose an update. Picking the least loaded backend and counting it in must also be one step, or a burst all picks the same backend. Use a lock or atomic operations, and never hold a lock while waiting on a backend.
- **Every ending:** an answer, a refused or reset connection, a passed deadline, a client that gave up. Miss one and that backend's count only grows; count one twice and it falls without limit.
- **The deadline** sits below the client's own timeout, so the proxy answers first. A request the proxy gave up on may still finish on the backend, so don't blindly retry anything that isn't safe to repeat.
- **Whose failure:** 502 for a bad or missing response, 503 for "can't take it now" (from the backend or from a proxy with nobody to send to), 504 for a passed deadline. The same code can come from two places, so the log has to say which.
:::
