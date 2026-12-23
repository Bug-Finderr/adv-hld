---
title: "What happens when requests arrive faster than a server finishes?"

actors: [{id: users, label: "Users", icon: user}, lb, {id: c, label: "Backend C", icon: app}, queue]
focus: queue
---

:::: beat
Before the break the lecturer left one question hanging: "what is going to be the fate of C?" Backend C holds 20 searches **in flight** (sent to it and not yet answered) while A and B hold 5. Now look inside C.

C runs 20 **worker slots**, each able to work on one search at a time (the lecturer called them worker threads). Each search holds a slot for 200 ms. A search that finds every slot busy joins C's **waiting queue** and gets a slot in arrival order, first in, first out. This is C's own waiting line inside the server, not a message queue like Kafka. The load balancer keeps sending C 100 searches a second.

::: fig
```seq
users -> lb: 300 searches a second
lb -> c: 100 a second, one every 10 ms
note c: 20 worker slots, 200 ms each
note queue: C's waiting line, first in first out
```
:::

::: predict
From 0 to 200 ms, how many searches arrive at C, and how many does C answer?
:::
::::

## Arrivals and answers are different counts

20 arrive and none are answered. The balancer sends one every 10 ms, so 20 arrive in the first 200 ms. Each takes 200 ms, so the first answer comes exactly at 200 ms. (A window in this unit runs up to just before its end time, so that answer belongs to the next window.) When the lecturer asked this, a student answered "1": that is C's first answer, which comes only at the 200 ms mark, not the number that arrived. Keep the two counts apart and the rest of this unit is arithmetic.

Three terms carry it:

- **Service time:** how long one search holds a slot, 200 ms here. It equals the response time when nothing waits.
- **Capacity:** how many searches a second the server can finish. Capacity = slots ÷ service time = 20 ÷ 0.2 s = 100 a second.
- **Utilization:** arrival rate ÷ capacity, the share of C's capacity the traffic asks for (queueing texts also call it traffic intensity). For C, 100 ÷ 100 = 100%: every slot busy all the time. Above 100% the slots can't get any busier; the extra work piles up in the queue. A dashboard meter of how busy the slots are stops at 100%, so read overload from the arrival rate and the queue, not from that meter.

The class's visualization sends searches in **waves** of 20 every 200 ms instead of one every 10 ms. It's the same 100 a second with the same averages, and easier to count.

## 20 slots: busy, but keeping up

:::: beat
Count second by second. In the first second, five waves of 20 arrive: 100 searches. The first wave finishes at 200 ms, the second at 400 ms, and so on. The fifth wave, which arrived at 800 ms, is still in its slots just before 1 s and finishes at the start of the next second. So C answers 80 in the first second and carries 20 over.

From then on, each second C finishes the 20 carried over plus four new waves: 100 in, 100 out, 20 always in slots, nobody waiting. In flight settles at 20, which is Little's law again: in flight = arrival rate × time per search = 100 a second × 0.2 s ([Why does the slow server hold four times as many requests?](/sessions/uneven-load-lab/04-in-flight)).

::: fig C with 20 slots: 100 arrive a second; counts at each second's end, 20 in slots
| Second | Answered | Waiting | In flight |
|---|---|---|---|
| 0 to 1 | 80 | 0 | 20 |
| 1 to 2 | 100 | 0 | 20 |
| 2 to 3 | 100 | 0 | 20 |
| later | 100 | 0 | 20 |
:::
::::

:::: beat
The 80 in the first second is the **pipeline filling**: every search takes 200 ms, so the first 200 ms can't produce any answers. The visualization labels that second FILL. It is not a cold start, which is what the lecturer called it. A **cold start** is a freshly started server running slower than usual for a while, with empty caches and a runtime still warming up; [How can a server pass its health check and still fail searches?](/sessions/uneven-load-lab/09-ready-but-failing) comes back to it. Pipeline fill happens on a perfectly warm server.

::: fig
<Board src="/boards/L10/capacity-20-slots.jpg" at="1:10:20" caption="C with 20 slots at t = 5 s: 20 of 20 busy, 0 waiting; 80 answered in the first second, then 100 in and 100 out every second." />
:::
::::

## 16 slots: the queue grows every second

:::: beat
Now give C 16 slots instead of 20. Capacity drops to 16 ÷ 0.2 = 80 a second. Arrivals stay at 100 a second, because the balancer doesn't know C changed. (The lecturer first said 80 were sent, then corrected it to 100.)

The first wave of 20 finds only 16 free slots, so 4 wait. From then on, every 200 ms, 16 slots free up and 20 more searches arrive. The searches already waiting take free slots first, oldest first, so the queue grows by 4 with every wave and the newest searches wait longest.

::: fig
```seq
lb -> c: first wave, 20 searches
note c: 16 start in the slots
c -> queue: 4 wait
note queue: 4 more with every wave
```
:::
::::

:::: beat
In the first second, 16 searches finish at each of 200, 400, 600 and 800 ms: 64 answered. C ends the second with 16 in slots and 20 waiting, 36 in flight. Every later second it answers 80, its capacity, while 100 arrive, so the queue grows by 20.

::: fig C with 16 slots: 100 arrive a second; counts at each second's end, 16 in slots
| Second | Answered | Waiting | In flight |
|---|---|---|---|
| 0 to 1 | 64 | 20 | 36 |
| 1 to 2 | 80 | 40 | 56 |
| 2 to 3 | 80 | 60 | 76 |
| 3 to 4 | 80 | 80 | 96 |
| 4 to 5 | 80 | 100 | 116 |
:::
::::

:::: beat
The queue grows linearly: 20 more every second, the 100 arriving minus the 80 served. The lecturer said it grows exponentially; it doesn't.

What hurts is each search's wait. At 5 s, a new search finds 100 ahead of it. C frees 80 slots a second, so it waits about 100 ÷ 80 = 1.25 s before its 0.2 s of work: roughly seven times its normal response time. A minute in, 1,200 are waiting and a new search waits about 15 s.

::: fig
<Board src="/boards/L10/capacity-16-slots.jpg" at="1:13:00" caption="C with 16 slots: the queue grows by 4 with each wave of 20; 64 answered in the first second, then 80 a second, while the waiting line grows 20, 40, 60, 80, 100." />
:::
::::

> When arrivals outpace capacity, the queue grows by the difference every second, and every new request waits behind it.

There is no steady in-flight count for Little's law here, because C never keeps up. Callers hit their timeouts and give up, but unless C drops searches nobody is waiting for, it keeps working through them, and the queue grows until the server runs out of memory.

## Utilization is the number to watch

:::: beat
Utilization ties the two cases together. With 20 slots, C runs at 100%. With 16, the traffic asks for 100 ÷ 80 = 125%: the slots are busy all the time and the extra quarter piles up. Above 100%, the queue grows by arrival rate minus capacity every second, with no end.

::: fig C at 100 searches a second
| Slots | Capacity | Utilization | Queue each second |
|---|---|---|---|
| 20 | 100 a second | 100% | stays at 0 |
| 16 | 80 a second | 125% | grows by 20 |
:::

Even 100% is a knife edge. C with 20 slots has no spare room: if its searches get 10% slower, 220 ms each, its capacity falls to about 91 a second and the queue starts growing by about 9 a second. A server running at exactly 100% is one hiccup away from a growing queue.

There are three ways out:

- **Send less to that server.** The balancer can see C's in-flight count climbing and give it fewer new searches: [Which backend should get the next request?](/sessions/uneven-load-lab/06-next-turn) and [Why check two random servers instead of all of them?](/sessions/uneven-load-lab/07-two-choices)
- **Add capacity:** more slots, if the machine has the CPU and memory to run them, or more servers.
- **Shed load:** refuse some work quickly instead of queueing it all (the second fold below).
::::

::: fold Why queues form even below 100% | random arrivals, M/M/1
The class's arrivals were perfectly regular, so even 99% busy would mean no waiting. Real arrivals come in clumps: three searches in the same millisecond, then a gap. A clump finds the slots busy and waits, even when the average leaves room.

The simplest model of this, called M/M/1 (one slot, arrivals at random moments, and service times that vary at random around their average; formally Poisson arrivals and exponential service times), gives an average response time of 1 ÷ (capacity − arrival rate), as long as arrivals stay below capacity ([derivation](https://arxiv.org/pdf/1307.2968)). For a server that finishes 10 a second, 100 ms of work on average:

| Arrivals a second | Utilization | Average response time |
|---|---|---|
| 5 | 50% | 200 ms, twice the work itself |
| 8 | 80% | 500 ms |
| 9 | 90% | 1 s, ten times |
| 9.9 | 99% | 10 s |

More slots soften the curve, but its shape stays: flat for a long way, then a wall near 100%. Plan servers to run with headroom at peak, not at 100%.
:::

::: fold A bounded queue | load shedding, 503
A server can cap its waiting line. When the line is full, it refuses new work at once with **503 Service Unavailable**, optionally with a `Retry-After` header saying when to try again ([RFC 9110](https://www.rfc-editor.org/rfc/rfc9110.html#name-503-service-unavailable)). The refused caller learns in milliseconds instead of waiting 15 seconds for an answer it would have given up on. Size the cap so a full line still clears before callers give up; then the searches already queued finish in time. The trade is deliberate: some requests fail fast so the rest succeed.
:::

::: check C drops to 12 slots, still 200 ms per search, still 100 arriving a second. What does the first second look like, and how fast does the queue grow after it?
Capacity is 12 ÷ 0.2 = 60 a second. The first wave leaves 8 waiting, and the queue grows by 8 with every wave after it. In the first second C answers 12 at each of 200, 400, 600 and 800 ms, 48 in all, and ends with 12 in slots, 40 waiting and 52 in flight. After that it answers 60 a second while 100 arrive, so the queue grows by 40 a second: 80, 120, 160. The lecturer said "even worse" and stopped; this is how much worse.
:::

::: check A server has 8 worker slots and each request takes 50 ms. What is its capacity, and its utilization at 120 requests a second? Then each request slows to 80 ms. Now what?
Capacity is 8 ÷ 0.05 = 160 a second, so 120 a second is 75%. At 80 ms, capacity falls to 8 ÷ 0.08 = 100 a second, utilization is 120%, and the queue grows by 20 every second, so new requests wait longer and longer. Nothing about the traffic changed.
:::

::: check A dashboard shows a server answering 80 requests a second, flat, while its in-flight count rises by 20 every second. Is the server healthy?
You can't tell yet whether something inside it broke, but it is overloaded either way. Answers stay flat while unfinished work piles up: requests arrive 20 a second faster than it answers them, and the gap is a growing queue. Looking only at answers per second, it seems fine. Next, check its service time and how many workers are actually up: a slow dependency or lost workers would cut capacity in exactly this way. Meanwhile, send it less, add capacity, or shed load.
:::
