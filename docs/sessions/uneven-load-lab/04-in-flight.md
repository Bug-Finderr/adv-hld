---
title: "Why does the slow server hold four times as many requests?"

actors: [{id: users, label: "Users", icon: user}, lb, {id: a, label: "Backend A", icon: app}, {id: b, label: "Backend B", icon: app}, {id: c, label: "Backend C", icon: app}]
focus: c
---

:::: beat
Back to sale night. A load balancer spreads shoppers' searches over three search servers, Backend A, Backend B and Backend C, with round robin: each in turn. Each server receives exactly 100 searches a second. Yet the dashboard shows A with 5 searches in flight, B with 5 and C with 20. [Why does one server drown when round robin is fair?](/sessions/dns-load-balancing/01-fair-but-slow) set up this puzzle; this unit works it out.

::: fig
```seq
users -> lb: 300 searches a second
lb -> a: 100 a second
lb -> b: 100 a second
lb -> c: 100 a second
note a: 5 in flight
note b: 5 in flight
bad c: 20 in flight
```
:::

::: predict
All three get the same 100 searches a second. Where do C's extra 15 come from?
:::
::::

## What the balancer counts

A search is **in flight** from the moment the balancer sends it to a backend until the balancer sees it end: the answer arrives, an error comes back, or the balancer stops waiting. Searches sitting in a backend's waiting line count too. AWS calls the same count **outstanding requests**; Envoy calls them **active requests**.

In the lecturer's words, "your load balancer does not check how many requests it fired; it tracks how many are in flight." A count of searches sent only ever grows. The in-flight count goes up when a search leaves and down when it ends, so it tells you how much unfinished work each backend has right now.

It is a count at one moment, not a time. The lecturer called it "in-flight time" and described it as how long the balancer waits for the reply. That wait is the response time, a different quantity, and this unit needs both:

- The **arrival rate**, written λ (lambda), is how many searches reach a backend each second: 100 for each server here.
- The **response time**, written W, is how long one search takes from send to answer. The class gave A and B 50 ms and C 200 ms.

## Follow the first 250 ms

:::: beat
The class traced it on a timeline, with arrivals spaced perfectly evenly to keep the sums simple. 100 searches a second then means one every 10 ms, or 10 every 100 ms, as the lecturer worked out with the class. Search 1 arrives at 0 ms, search 2 at 10 ms, search 21 at 200 ms.

On A, search 1 finishes at 50 ms, just as search 6 arrives. From then on, every time a search arrives, an older one finishes, so A always holds 5. B is the same.

C receives its own searches at the same moments, one every 10 ms, but nothing finishes for 200 ms. Its count climbs by one every 10 ms: 6 at 50 ms, 11 at 100 ms, 16 at 150 ms. At 200 ms search 1 finally comes back as search 21 arrives, and from then on C holds 20. By 200 ms, B has answered 16 searches and C has answered 1.

::: fig In flight, counted just after each moment
| Time | Sent to each so far | A in flight | C in flight |
|---|---|---|---|
| 0 ms | 1 | 1 | 1 |
| 50 ms | 6 | 5 | 6 |
| 100 ms | 11 | 5 | 11 |
| 150 ms | 16 | 5 | 16 |
| 200 ms | 21 | 5 | 20 |
| 250 ms | 26 | 5 | 20 |
:::
::::

:::: beat
The "sent" column is the same for A and C at every moment. In flight is simply sent minus answered, so the whole gap comes from the answers: A's come back after 50 ms, C's after 200 ms.

The class watched the same race on its visualization: one bar per search on a timeline, stopped at 201 ms.

::: fig
<Board src="/boards/L10/inflight-timeline.jpg" at="0:48:40" caption="The class's timeline at 201 ms: each bar is one search, green once answered. It draws only 20 searches per backend, so it shows 4, 4 and 19; with searches still arriving the counts are 5, 5 and 20, as its Little's law line says." />
:::
::::

## Little's law: L = λ × W

:::: beat
The visualization printed a formula that the lecturer never named. It is **Little's law**, proved by John Little in 1961 ([his 50-year retrospective](https://doi.org/10.1287/opre.1110.0940)). In L = λ × W, L is the average number in flight, λ the arrival rate and W the average response time. Work it for the class's servers: 100 a second × 0.05 s = 5 for A and B, and 100 a second × 0.2 s = 20 for C.

::: fig Little's law on the class's servers
| Backend | λ | W | L = λ × W |
|---|---|---|---|
| A | 100 a second | 0.05 s | 5 |
| B | 100 a second | 0.05 s | 5 |
| C | 100 a second | 0.2 s | 20 |
:::

> In-flight requests equal arrival rate times response time, so a backend four times slower holds four times as many.

It holds for any system that keeps up over time, whatever the arrival pattern or the order of service, as long as you compare long-run averages. Units must match: requests per second times seconds gives requests.

The law works in three directions:

- **Predict a count:** rate and response time give the in-flight count, as above.
- **Infer a response time:** W = L ÷ λ. A balancer that sees C averaging 20 in flight at 100 a second knows C takes 0.2 s per search, without timing a single one.
- **Size a pool:** a server works on requests in **worker slots**, each holding one request at a time. Here use the time a request spends in a slot, its **service time**, instead of W, which also counts any time spent waiting. Arrival rate × service time is how many slots are busy at once on average, so a server needs at least that many. Nothing waits on C, so its service time is the full 0.2 s and it needs at least 20, which is why its worker slots decide its fate in [What happens when requests arrive faster than a server finishes?](/sessions/uneven-load-lab/05-queues-grow)
::::

::: fold Little's law beyond balancers | pools, counters, traps
Fresh examples, same law:

| System | λ | W | L |
|---|---|---|---|
| A database connection pool | 2,000 queries a second | 5 ms | 10 connections busy on average |
| A checkout counter | 2 shoppers a minute | 3 minutes | 6 shoppers at the counter or in its line |
| An API with a 300 ms backend | 50 requests a second | 0.3 s | 15 requests open at once |

Two traps. L, λ and W are long-run averages, so a one-second burst can hold far more than L. And the system must keep up: if arrivals outrun what a server can finish, the count grows without limit and there is no steady average to compute. The next unit is about exactly that case.
:::

## Round robin balances arrivals, not work

So the puzzle has a plain answer. Round robin hands out turns, and turns are arrivals: every backend gets the same λ. But the work a backend holds is λ × W, and W differs. Equal rates times unequal times give unequal work.

Nothing is wrong with round robin's arithmetic. It does exactly what it promises, the same number of new searches to each server. It just never looks at how long anything takes.

The cost shows in two places. Of the 30 searches in flight across the three servers, two thirds sit on C. And in these simplified numbers one search in every three lands on C and takes four times as long, so the slow end of the latency spread is C's. [What does P99 latency show that the average hides?](/sessions/dns-load-balancing/02-p99-latency) explains why that slow end, the tail, matters more than the average. (The average here is (50 + 50 + 200) ÷ 3 = 100 ms, twice what A and B alone would give.)

One more thing to notice: the balancer already knows all of this. Every search goes out through it and every answer comes back through it, so it can keep each backend's in-flight count without asking anyone. Round robin ignores that count; [Which backend should get the next request?](/sessions/uneven-load-lab/06-next-turn) uses it. Requests that cost different amounts are also one of the reasons collected in [Why can load still be uneven at every layer?](/sessions/failover-and-layers/10-still-uneven)

::: check A backend answers in 80 ms on average and receives 50 requests a second. How many are in flight on average? A week later, at the same rate, it averages 12. What changed?
50 × 0.08 = 4 in flight. At an average of 12, Little's law run backwards gives W = 12 ÷ 50 = 0.24 s: the average response time has tripled. The traffic didn't change, so requests are spending longer on that server. Why is the next question; [What does P99 latency show that the average hides?](/sessions/dns-load-balancing/02-p99-latency) lists the signals to check.
:::

::: check Over a steady hour, backends X and Y each average 9 in flight. X receives 300 requests a second and Y receives 60. Which is slower, and by how much?
Y. X averages 9 ÷ 300 = 0.03 s, 30 ms per request; Y averages 9 ÷ 60 = 0.15 s, 150 ms. Y is five times slower on average. Equal in-flight counts don't mean equal speed: you need the rate as well.
:::

::: check C still gets 100 searches a second, but its searches slow from 200 ms to 300 ms. Where does its in-flight count settle, and what does round robin do about it?
At 100 × 0.3 = 30, provided C can work on 30 at once (the next unit shows what happens when it can't). Round robin does nothing: it keeps sending C one search in three, because it counts turns, not unfinished work. A rule that reads the in-flight count would notice.
:::
