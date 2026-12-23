---
title: "Uneven load and the L7 proxy lab"
date: "2026-12-22"
part: "queue"
summary: "When to put an API gateway or an NLB in front, why a slow server piles up unfinished work and then a queue, which balancing rule sends it less, and the ideas behind the graded L7 proxy lab."
---

## You'll be able to

- Say whether a workload needs a layer 7 balancer that picks a server for every request or a layer 4 one that picks for every connection, and choose between the class's four setups.
- Explain why per-partner limits belong in an API gateway in front of the balancer, work a token bucket by hand, and say why the count must be shared and changed atomically.
- Give a partner's strict firewall addresses that never change, with an NLB in front of the ALB, and say why a classic firewall can't allow a name.
- Use Little's law to show why a server four times slower holds four times as many requests in flight, even when round robin is perfectly fair.
- Work out a server's capacity and utilization from its worker slots and service time, and how fast its queue grows once arrivals pass capacity.
- Trace round robin, weighted round robin and least requests by hand, and show why only a rule that counts unfinished work sends a slow server less.
- Explain why two random choices beat checking every server when hundreds sit behind many balancers, and what NGINX, HAProxy, Envoy and the ALB use by default.
- List what an L7 proxy does with every request, why its in-flight count must change atomically and drop on every ending, and tell 502, 503 and 504 apart.
- Explain how a server can pass its health check while failing real requests, and what passive outlier detection and slow start add.
- Set up a fair comparison of two balancing policies: a fixed arrival rate, a warm-up, repeats, dropped iterations, and percentiles read beside the error rate.

## The story so far

[DNS as a load balancer](/sessions/dns-load-balancing/) set a puzzle on a big sale night. Round robin gives Backend A, B and C exactly 100 searches a second each, yet C holds 20 searches in flight while A and B hold 5, and P99 latency shows the cost. [Region failover and balancers at every layer](/sessions/failover-and-layers/) then followed a search through the balancers it meets, from routers to a layer 4 balancer that pins connections and a layer 7 one that reads every request, and ended on why load can still be uneven at every layer.

This class closes the three on load balancing. It starts with the setups you choose as a software engineer: an ALB alone, an API gateway in front, an NLB alone, or an NLB in front of an ALB. Then it solves the puzzle: unfinished work and Little's law, what happens when requests arrive faster than a server finishes, and the rules that pick the next backend. The class's own examples run through it: a logistics partner whose bug retries 500 times a second, a delivery company's firewall, a cold-storage warehouse's temperature sensors, three prediction games on the lecturer's visualization, and a supermarket with 100 checkout lanes. It leans on stateless servers and health checks from [WebRTC, scaling and consistent hashing](/sessions/scaling-consistent-hashing/).

## The lab

The class walked through the course's lab repo (folder `lecture-01-load-balancing`): a layer 7 proxy in Go that you build and benchmark yourself, graded outside the dashboard. The lecturer allowed AI help, since the goal is that you learn, and the marking was still to be agreed when the class ended. [What does an L7 proxy do with every request?](/sessions/uneven-load-lab/08-inside-the-proxy), [How can a server pass its health check and still fail searches?](/sessions/uneven-load-lab/09-ready-but-failing) and [How do you know one balancing policy really beats another?](/sessions/uneven-load-lab/10-fair-comparison) teach the ideas it needs. Building it, running it and explaining its results are your own work, so no page here gives its answers.

No dashboard assignment came with this class. [Exam and assignment prep](/sessions/uneven-load-lab/exam-prep) practises the session's ideas in the forms earlier assignments took. The next class came after the holidays.
