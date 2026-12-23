---
title: "How do you know one balancing policy really beats another?"

actors: [{id: gen, label: "Load generator", icon: worker}, {id: px, label: "L7 proxy", icon: lb}, {id: a, label: "Backend A", icon: app}, {id: b, label: "Backend B", icon: app}, {id: c, label: "Backend C", icon: app}]
focus: gen
---

:::: beat
Your L7 proxy, a layer 7 reverse proxy in front of Backend A, B and C, can now pick backends with two different policies, and you want to know which one sale night needs. So you start it with the first policy and run a loop in a terminal: curl sends a search, waits for the answer, sends the next, 1,000 times. Then you switch policies, run the loop again, and compare the two average times.

::: fig
```seq
gen -> px: search 1
px -> a: search 1
a --> px: answer
px --> gen: answer 1
gen -> px: search 2
px -> b: search 2
b --> px: answer
px --> gen: answer 2
note gen: sends the next only after the answer
```
:::

::: predict
However many searches this loop sends, there is one thing it can never create. What is it, and why would the two policies need it to behave differently?
:::
::::

## One at a time is not load

The lecturer's point about this test: curl sends one request after another, so it only ever has one request in flight, and it is concurrency, many requests open at once, that creates in-flight load. A request is **in flight** from the moment the proxy sends it to a backend until it ends.

Little's law, from [Why does the slow server hold four times as many requests?](/sessions/uneven-load-lab/04-in-flight), says in-flight requests = arrival rate × response time. The loop never has more than one search in flight, so the response time caps its rate at 1 ÷ response time. At 50 ms a search the loop sends at most 20 searches a second, while sale night sent 300.

So no backend ever holds more than one search, and no queue forms anywhere. Every pick happens while each backend has 0 in flight, so a policy that reads in-flight counts has nothing to compare. The test can't produce the one condition the policies were built to handle.

## Closed load and open load

:::: beat
The loop is an extreme case of a **closed model**: a fixed number of users, each waiting for its reply before sending the next request. The other kind is an **open model**: requests arrive at a set rate whatever happened to the earlier ones. k6, the load generator the class used, supports both ([open and closed models](https://grafana.com/docs/k6/latest/using-k6/scenarios/concepts/open-vs-closed/)).

A closed test backs off exactly when the system struggles. Take 30 users and searches that take 0.1 s: by Little's law they send 30 ÷ 0.1 = 300 searches a second. If searches slow to 0.5 s, the same 30 users send only 60 a second. Real shoppers don't wait for each other: 300 a second keep arriving, and they queue. The closed test eases off and records too few of the bad moments. Gil Tene named this **coordinated omission**, and k6's docs use the term; the fold below works an example.

An open test keeps the schedule. k6's [constant-arrival-rate executor](https://grafana.com/docs/k6/latest/using-k6/scenarios/executors/constant-arrival-rate/) starts a fixed number of iterations every second, however the system responds, as long as it has a free virtual user to run them (next section). Here each iteration is one search. For comparing balancing policies that is the model that resembles sale night, because shoppers keep arriving whether or not the last search was answered.

::: fig Open load at 300 a second
```seq
gen -> px: search 1, at 0 ms
gen -> px: search 2, at 3 ms
gen -> px: search 3, at 7 ms
px -> a: search 1
px -> b: search 2
px -> c: search 3
note gen: next search on schedule, answered or not
```
:::
::::

## The generator needs room too

:::: beat
k6 sends requests from **virtual users**: each runs one iteration at a time, here one search. Little's law sizes the pool. To keep a rate R going while each search takes W seconds, R × W must be open at once on average; k6's own docs give 30 a second at 1 s each as needing 30 virtual users. Search times vary, so leave room above that average.

At 300 a second and 0.1 s per search, that is 30 busy at a time. If searches slow to 2 s, it is 600. A generator with 80 virtual users can then keep only 80 ÷ 2 = 40 searches a second going. The other 260 scheduled each second have no free user to run them, so k6 never sends them and counts each as a **dropped iteration** ([dropped iterations](https://grafana.com/docs/k6/latest/using-k6/scenarios/concepts/dropped-iterations/)).

::: fig 80 virtual users, scheduled at 300 a second, steady state
| Each search takes | Open at once needed | Sent per second | Dropped per second |
|---|---|---|---|
| 0.1 s | 30 | 300 | 0 |
| 0.2 s | 60 | 300 | 0 |
| 2 s | 600 | 40 | 260 |
:::
::::

Dropped searches appear in no latency number, so a run with drops measured a gentler load than the one you asked for. Flag it, and don't compare it with a run that had none. k6's docs read the timing: drops from the start usually mean too few virtual users; drops that begin partway through often mean the system slowed down, so each search holds its virtual user longer. The generator's own machine counts too: if it runs out of CPU, the test measures the generator.

## A fair fight

A comparison is fair when the only difference between the two sides is the thing you are testing.

:::: beat
- **Same everything else.** Both policies get the same offered rate, the same mix of queries, the same deadlines at the client and at the proxy, the same backends in the same state and the same machines.
- **Warm up, then measure.** The first seconds of any run include opening connections, filling caches and warming runtimes. Run a warm-up first and measure in a separate window after it, so neither policy pays for start-up.
- **Repeat.** Run each policy several times and show every run, not the best one. Interleave the runs and vary the order, such as X, Y, Y, X, or shuffle it, so a slow drift, such as a busy neighbour on the same host, doesn't always favour one side. If one policy's runs spread as widely as the gap between the two policies, the test hasn't shown a difference yet. The exception: runs made back to back in pairs that show the same winner by a steady margin every time.
- **Count per backend.** The generator sees only the proxy's front door. Even if backends label their answers, it can't see how many searches each backend held at once, or which backend a refused or timed-out search was sent to. Only the proxy knows every pick and every ending, so it has to count them.

::: fig The shape of a fair comparison
| Keep the same | Change | Record |
|---|---|---|
| Offered rate, query mix, deadlines, backends, machines, warm-up and measurement windows | One thing: the policy | Every run, not only the best; dropped iterations; per-backend picks and endings |
:::
::::

## Read percentiles with the failures

A **percentile** such as P99 is the time that 99% of requests finish within; [What does P99 latency show that the average hides?](/sessions/dns-load-balancing/02-p99-latency) builds it from first principles. Taken over all requests, it mixes successes and failures, and a failure that comes back in 2 ms counts as a fast request.

:::: beat
Take two runs of 1,000 searches each against two different setups. X answers every search: 980 in 50 ms and 20 in 800 ms. Y fails 100 searches with an error in 2 ms, answers 895 in 50 ms and 5 in 800 ms.

Sort each run. For X, position 990 falls among the 20 slow searches, so P99 is 800 ms. For Y, the 100 errors fill positions 1 to 100, and only positions 996 to 1,000 are slow, so position 990 is a 50 ms success and P99 is 50 ms. Y's P99 is 16 times lower, and one search in ten failed.

::: fig Same load, two setups
| | X | Y |
|---|---|---|
| Searches sent | 1,000 | 1,000 |
| Failed, in 2 ms | 0 | 100 |
| Succeeded in 50 ms | 980 | 895 |
| Succeeded in 800 ms | 20 | 5 |
| P95 | 50 ms | 50 ms |
| P99 | 800 ms | 50 ms |
| Error rate | 0% | 10% |
:::
::::

Not every failure is fast: a search cut off at its deadline fails at the slow end and pushes percentiles up. Either way, a percentile alone can't say which setup served shoppers better, so read P95 and P99 next to the success rate, the error rate and the per-backend counts. In k6, `http_req_duration` times every request, failed ones included. The end-of-test summary adds an `expected_response:true` row for the ones that succeeded (status 200 to 399 unless you change it), and `http_req_failed` is the share that failed ([k6 metrics](https://grafana.com/docs/k6/latest/using-k6/metrics/reference/), [end-of-test summary](https://grafana.com/docs/k6/latest/results-output/end-of-test/)).

> A load test for sale night has to keep sending at the shoppers' rate and count what failed, or it measures the test instead of the system.

The course's lab repo asks for a comparison of this kind. Running it, and working out what its numbers say, is the learner's own work.

::: fold Where the slow moments go | coordinated omission
A system answers every search in 20 ms, except once in a 60-second test, when it stalls for 2 seconds.

A closed test with one user sends 50 searches a second while things are fast, 2,900 in the 58 good seconds. During the stall it sends one search, which takes 2 s. That is 2,901 searches with one slow one, so P99 is 20 ms. The stall is a single data point.

An open test at the same 50 a second sends 3,000 searches, if the generator has room for 100 at once. 100 of them arrive during the stall and wait for it to end: the first about 2 s, the last almost no time. The slowest 1%, 30 searches, all arrived in the stall's first 0.6 s, so P99 is about 1.4 s.

Same system, same stall: 20 ms against 1.4 s. The closed test didn't lie about any search it sent; it stopped sending exactly when sending would have hurt.
:::

::: check You want 800 searches a second, and searches take 0.1 s on average. How many must the generator hold open at once? If it has 50 virtual users, what happens?
By Little's law, 800 × 0.1 = 80 at once on average, plus room for searches that run long. With 50 virtual users it can keep at most about 50 ÷ 0.1 = 500 searches a second going; the other 300 or so scheduled each second become dropped iterations. Every number from that run describes 500 a second, not 800, so flag it, give the generator more virtual users and run it again.
:::

::: check A closed test with 20 users sends 400 searches a second while searches take 50 ms. Then searches slow to 0.5 s. What rate does it send now, and what would an open test at 400 a second have shown?
20 ÷ 0.5 = 40 searches a second, a tenth of before, so the test eases off just when the system struggles. An open test keeps sending 400 a second, so by Little's law in-flight searches climb toward 400 × 0.5 = 200, and queues form wherever capacity runs short. That is what shoppers would have met.
:::

::: check Three runs each, no errors in any. Policy X's P99s: 310, 290 and 420 ms. Policy Y's: 300, 330 and 280 ms. Does Y beat X?
Not yet. The ranges overlap: X's runs span 290 to 420 ms and Y's 280 to 330 ms, and without the 420 ms run X's other two sit right among Y's. The difference may be noise. Find out what happened in that run, add repeats in alternating order, and check the per-backend counts. Y's narrower spread is a lead to test, not a verdict.
:::
