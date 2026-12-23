---
title: "What does P99 latency show that the average hides?"

actors: [{id: users, label: "Users", icon: user}, {id: alb, label: "ALB", icon: lb}, {id: a, label: "Backend A", icon: app}, {id: c, label: "Backend C", icon: app}]
focus: users
---

:::: beat
The sale-night pager said search P99 latency had spiked. You open two numbers for the same hour, last Friday and tonight. Average search latency went from 45 ms to 52 ms, barely a bump. P99 went from 120 ms to 380 ms, more than three times as slow.

**Latency** is how long one request takes, from the moment it is sent until its answer arrives. The lecturer asked the class: if you see that, are you going to panic?

::: fig Search latency, same hour
| | Last Friday | Tonight |
|---|---|---|
| Average | 45 ms | 52 ms |
| P50 | 40 ms | 41 ms |
| P99 | 120 ms | 380 ms |
:::

::: predict
The average moved by 7 ms. Is anyone actually suffering tonight? Roughly what share of searches, and what share of shoppers?
:::
::::

## Sort, then count

:::: beat
A **percentile** answers one question: if you line up every request from fastest to slowest, how slow is the one at a given position? Take every search in a time window, sort them by how long each took, and count from the fast end.

- **P50**, the median: half the searches finish within this time.
- **P99**: 99% of searches finish within this time, and the slowest 1% take this long or longer. It marks where the slow end begins.
- **Tail latency** is that slow end: P99, P99.9 and the slowest request of all.

By hand, with ten searches sorted: 31, 33, 35, 36, 38, 40, 41, 45, 52 and 900 ms. A simple rule, the **nearest rank**, takes the value at position p% of the count, rounded up. P50 is position 5 of 10, so 38 ms. P90 is position 9, so 52 ms. The average is about 125 ms: slower than nine of the searches and far faster than the tenth. It describes no search at all.

::: fig Ten searches, sorted
```strip
[ms] 31 | 33 | 35 | 36 | *38 | 40 | 41 | 45 | *52 | 900
> P50 is the 5th value, 38 ms; P90 is the 9th, 52 ms; the average, about 125 ms, matches none of them
```
:::
::::

One huge outlier drags the average up. A few slow requests among many do the opposite: they move it only a little. Take 1,000 searches where 980 take 40 ms and 20 take 400 ms. The average is about 47 ms, a 7 ms rise that reads like noise. P99 is position 990, which lands among the 20 slow ones: 400 ms, ten times the typical search. That is the shape of the opening dashboard: a P99 that triples while the average and P50 hardly move means the slow end got much slower while the typical search did not.

::: fold How real tools compute percentiles | nearest rank, interpolation, buckets
Tools differ in small ways. Some take the nearest rank, as above; others interpolate between the two neighbouring values, so P50 of the ten searches might read 39 ms instead of 38. Over many requests the methods usually agree closely; they can still differ a lot when there is a big jump in times right at the percentile's position, such as 40 ms next to 1,000 ms. Monitoring systems rarely keep every request's time; they count requests into latency buckets and estimate the percentile from the counts, so the answer is only as precise as the bucket edges. AWS's CloudWatch accepts any percentile as a statistic, such as p99 or p99.9, on the response-time metric of an ALB (AWS's Application Load Balancer) ([AWS](https://docs.aws.amazon.com/elasticloadbalancing/latest/application/load-balancer-cloudwatch-metrics.html#metric-statistics)).
:::

## Requests, not shoppers

:::: beat
P99 is worked out over requests: it marks where the slowest 1% of searches begin, which is not the same as the slowest 1% of shoppers. The lecturer read the spike as the slowest 1% of shoppers staring at a spinner. The reach can be much wider, because each shopper searches again and again: a new term, a filter, the next page.

If every search has the same 1 in 100 chance of landing in that slowest 1%, independently of the others, a shopper who makes *n* searches meets at least one with probability 1 − 0.99^n. Twenty searches gives about 18%; a hundred gives 63%.

::: fig
```seq
users -> alb: search 1
alb -> a: search 1
a --> alb: 40 ms
users -> alb: search 2
alb -> c: search 2
bad c: 900 ms
c --> alb: answer
note users: one slow search spoils the visit
```
:::

| Searches by one shopper | Chance at least one is in the slowest 1% |
|---|---|
| 1 | 1% |
| 5 | 5% |
| 20 | 18% |
| 100 | 63% |
::::

So a P99 spike can reach far more than 1% of shoppers. Real slow searches cluster (on one server, one kind of query), so the true share can be higher or lower, and only per-shopper numbers tell you which. Jeff Dean and Luiz Barroso made the same argument about a page that asks many servers at once: if each of 100 servers is slow one time in 100, 63% of pages wait for at least one slow answer ([The Tail at Scale](https://research.google/pubs/the-tail-at-scale/), Communications of the ACM, 2013). That is why large services watch P99 and beyond, not the average.

> The average hides the slow tail; P99 marks where the slowest 1% of requests begin, and a shopper who makes many requests lands there often.

## Dashboard traps

:::: beat
**Percentiles can't be averaged.** Dashboards often show P99 per server or per minute, and it is tempting to average them into one number for the pool or the hour. Take two servers, A and B, with 1,000 searches each. All of A's take 40 ms, so A's P99 is 40 ms. In both cases in the table, more than 1% of B's searches take a full second, so B's P99 is 1,000 ms, and the average of the two P99s is 520 ms.

The real P99 of all 2,000 searches differs. In the first case only 15 of the 2,000 are slow, under 1%, so the pool's P99 is still 40 ms. In the second, 50 are slow, more than 1%, so it is 1,000 ms. Same two P99s, same average, opposite answers: the average of percentiles tells you nothing about the percentile of the whole.

::: fig Two servers, 1,000 searches each
| B's searches | B's P99 | Average of the two P99s | Real P99, all 2,000 |
|---|---|---|---|
| 985 at 40 ms, 15 at 1,000 ms | 1,000 ms | 520 ms | 40 ms |
| 950 at 40 ms, 50 at 1,000 ms | 1,000 ms | 520 ms | 1,000 ms |
:::

To combine them, keep counts instead. A **histogram** records how many requests fell into each latency bucket (0 to 50 ms, 50 to 100 ms and so on). Give every server the same buckets, add the counts bucket by bucket across servers or minutes, then estimate the percentile from the total; it is as precise as the bucket edges ([Prometheus](https://prometheus.io/docs/practices/histograms/)).
::::

**A small window gives a noisy P99.** With fewer than 100 requests in a window, nearest-rank P99 is simply the slowest request, so one unlucky search decides it. A per-server P99 over a quiet 10-second window jumps around; widen the window before you trust it.

**Fast errors flatter the tail.** A server that fails at once answers in a millisecond, so errors can pull percentiles down while the service gets worse. Read P99 beside the error rate; [How do you know one balancing policy really beats another?](/sessions/uneven-load-lab/10-fair-comparison) shows how.

## What would prove what is wrong with C?

:::: beat
The lecturer's second question: before anyone touches the algorithm, which signals would prove what is happening on C? A and B are identical machines that behave, which makes them the control group. Compare C with them on every row of the table. A search is **in flight** from when the balancer sends it until the balancer sees it end, including time spent waiting in the backend's queue ([Why does one server drown when round robin is fair?](./01-fair-but-slow)).

::: fig Signals to compare
| Where to look | Signal | What it tells you |
|---|---|---|
| Each backend | P50, P99, searches in flight, searches received, error and timeout rate | Whether C is slower than A and B, and whether the typical search is slow or only the slow end |
| C's machine | CPU, memory, garbage-collection pauses, disk, network | Whether C is short of something |
| Inside C | C's own metrics: time a search waits in C's queue vs time C spends working on it | Whether C is swamped or each search just takes longer |
| What C receives | Searches by client and by kind of query | One client or one heavy kind of search landing on C |
| What C depends on | How fast its database, cache and other services answer C | A slow database replica or an empty cache behind C |
| What changed | Deploys, config changes, instance type, availability zone | Why C differs from A and B |
:::

**Garbage collection** is a language runtime (Java's, Go's) reclaiming memory the program no longer uses; some of its phases pause the program, and a long pause stalls every search in that server process at once. An **availability zone** is one of the separate data-centre groups inside an AWS region.
::::

Reading the signals together narrows the cause:

- **C's P50 is high too.** The typical search on C is slow, not just a few. Look at C's machine, what it depends on and its latest deploy.
- **C's P50 matches A's, but its P99 is far higher.** The typical search on C is fine and its slow end is much worse. Look for what the slow ones share: a client, a kind of query, a pause that hits everything at once.
- **C's CPU is maxed while A and B idle.** First find which process is using it. If it is the search server, either each search costs C more than its twins (heavier queries, a different instance type, a build with a slower code path), or something inside the process, such as garbage collection or a stuck thread, is eating the CPU.

::: fold Per-server numbers on AWS | CloudWatch, access logs
The ALB's CloudWatch metrics split by target group (a named set of servers the ALB sends requests to) and availability zone, not by server ([AWS](https://docs.aws.amazon.com/elasticloadbalancing/latest/application/load-balancer-cloudwatch-metrics.html)). For numbers per server, turn on the ALB's access logs, which are off by default. Each line records the client's address (or a proxy's, if one sits in front), the server that handled the request and how long that server took ([AWS](https://docs.aws.amazon.com/elasticloadbalancing/latest/application/load-balancer-access-logs.html)).

That time runs from the balancer sending the search until the server starts answering, so it includes time spent waiting in C's queue; only C's own metrics can split waiting from working. A line shows -1 instead of a time when the balancer couldn't hand the request to a server, or the server didn't answer before the timeout. Leave those out of the latency numbers and count them with the errors. AWS writes these logs on a best-effort basis, so a few requests may be missing.
:::

Measure, find the cause, and only then decide whether the balancing algorithm is even the problem.

::: check In one minute C answers 200 searches: 196 take 40 ms and 4 take 2 seconds. What are the average and the P99?
The average is (196 × 40 + 4 × 2,000) ÷ 200 = 79.2 ms. For P99, the nearest rank is 99% of 200 = position 198. Sorted, positions 1 to 196 are the fast searches and 197 to 200 the slow ones, so P99 is 2,000 ms. An average of 79 ms looks almost normal while 2% of searches take two seconds.
:::

::: check Backend A's P99 is 60 ms and Backend C's is 900 ms, each over the same number of searches. A dashboard tile says "pool P99: 480 ms". What went wrong, and how do you get the real number?
480 ms is exactly the average of 60 and 900, so the tile very likely averaged the two percentiles; check how it computes the number. An average of percentiles doesn't tell you the pool's percentile, and the two P99s alone can't give the pool's P99. It lies somewhere between 60 and 900 ms, and where depends on how C's and A's searches are spread, not just on their P99s. To get it, add the two servers' latency histograms bucket by bucket and estimate P99 from the total, or compute it exactly from every search's time.
:::

::: check C's P50 matches A's, its P99 is ten times A's, and its CPU sits at 30%. Where do you look first?
The typical search on C is normal and its slow end is far worse. C seems to have CPU to spare, which hints that the slow searches are waiting rather than computing; check the per-core numbers too, since one busy core can be the limit while the average reads 30%. Pull the slow searches from the balancer's access logs and look for what they share: one client, one kind of query. Then check what C waits on, such as a slow database replica or a disk, and whether C changed recently. None of this needs the algorithm touched.
:::
