---
title: "Which backend should get the next request?"

actors: [{id: users, label: "Users", icon: user}, lb, {id: a, label: "Backend A", icon: app}, {id: b, label: "Backend B", icon: app}, {id: c, label: "Backend C", icon: app}]
focus: lb
---

:::: beat
Same three search servers, same slow C: Backend A and Backend B answer in 50 ms, Backend C in 200 ms. Round robin gives each the next turn in order, so C keeps getting one search in three and holds 20 **in flight** (sent to it and not yet answered) while A and B hold 5. The load balancer makes a fresh choice for every search. Which rule should it use?

The class played a prediction game for each rule. The first was **weighted round robin** with weights 2, 2 and 1: A and B should get two turns for every one C gets.

::: fig
```seq
users -> lb: searches 1 to 5
note lb: weights A 2, B 2, C 1
note a,b: fast, 5 in flight each
bad c: slow, 20 in flight
```
:::

::: predict
With weights 2, 2 and 1, which backend gets each of searches 1 to 5? And would those weights rescue C?
:::
::::

## Round robin and weighted round robin

:::: beat
**Round robin** gives each backend a turn in a fixed order: A, B, C, A, B, C. **Weighted round robin** gives each backend as many turns per round as its **weight**. With weights 2, 2 and 1, a round has five turns, and the class's visualization interleaves them: A, B, C, A, B. Then the next round starts the same way.

::: fig Weights 2, 2, 1
| Search | Goes to | Turns so far (A, B, C) |
|---|---|---|
| 1 | A | 1, 0, 0 |
| 2 | B | 1, 1, 0 |
| 3 | C | 1, 1, 1 |
| 4 | A | 2, 1, 1 |
| 5 | B | 2, 2, 1 (round 1 ends) |
| 6 | A | 3, 2, 1 |
| 7 | B | 3, 3, 1 |
| 8 | C | 3, 3, 2 |
:::

After 8 searches, A has had 3, B 3 and C 2, which is where the class's game stood.
::::

:::: beat
How the turns are spread out is a design choice. The simplest version gives each backend its turns in a row, A, A, B, B, C, which bunches load. NGINX's **smooth weighted round robin** spreads a heavy backend's turns out instead; for weights 2, 2 and 1 it gives A, B, C, A, B, the same order as the visualization ([source](https://github.com/nginx/nginx/blob/master/src/http/ngx_http_upstream_round_robin.c)). The visualization broke ties alphabetically. That is its own rule, not a standard one.

::: fig
<Board src="/boards/L10/turn-weighted.jpg" at="1:17:00" caption="The class's weighted round robin game: weights 2, 2 and 1, a round of A B C A B; search 8 goes to C, which has now had 2 turns to A's and B's 3." />
:::
::::

Weights are for differences you know in advance:

- **Unequal machines.** A and B have 8 CPUs each and C has 4: weights 2, 2 and 1 send C half as much as each of the others.
- **Canary releases.** Put a new version on one server and give it a small weight, say 5% of searches, with the other 95% going to the rest. If its errors rise, only about 1 search in 20 fails. (The class said 90% and 5%; the shares must add to 100.)

These weights split requests, because the balancer picks a backend for each one. Route 53's weights split DNS lookups instead, which is why [Why doesn't a 90/10 weight split requests 90/10?](/sessions/failover-and-layers/04-weighted-split) has to ask its question.

## Weights are a guess made in advance

Weights 2, 2 and 1 would help C. At 300 searches a second, C would get 60 a second instead of 100 and hold 12 in flight instead of 20 (by Little's law, 60 × 0.2 s), while A and B take 120 each and hold 6.

But that only works because someone guessed. C isn't a smaller machine: it became slow on sale night, for reasons nobody configured, and a weight is set ahead of time by a person. To match C's real speed you would have to notice it slowed, work out by how much (four times), set weights 4, 4 and 1, and set them back when C recovers. Weighted round robin still counts turns. It never looks at how the servers are doing.

What the balancer can look at is already in its hands: each backend's in-flight count, the searches it has sent there that haven't ended yet. The count goes up when it sends a search and down when that search ends.

## Least requests counts unfinished work

**Least requests** sends each new request to the backend with the fewest in flight. AWS's ALB calls it **least outstanding requests**. Envoy has a policy named least request, but by default it compares only two backends drawn at random, the idea of [Why check two random servers instead of all of them?](/sessions/uneven-load-lab/07-two-choices)

:::: beat
The class's second game started from A 3, B 1 and C 2 in flight, with ties going alphabetically and, to keep it simple, nothing ever finishing.

::: fig Least requests, nothing finishing
| Search | In flight before (A, B, C) | Goes to | Why |
|---|---|---|---|
| 1 | 3, 1, 2 | B | fewest |
| 2 | 3, 2, 2 | B | ties with C, alphabetical |
| 3 | 3, 3, 2 | C | fewest |
| 4 | 3, 3, 3 | A | three-way tie |
| 5 | 4, 3, 3 | B | ties with C |
| 6 | 4, 4, 3 | C | fewest |
| 7, 8, 9 | 4, 4, 4 | A, B, C | now it rotates |
:::

After search 9 all three hold 5, and from there it rotates exactly like round robin. The lecturer stopped at that point: "after a while it will become round robin again, 5, 5, 5".
::::

:::: beat
That rotation comes from the game's two rules: nothing finishes, and ties go alphabetically. With searches finishing at real speeds, least requests looks like round robin only while the backends are equally fast. When C is slow, its count runs ahead, so least requests sends it less, as the next section shows.

Real balancers break ties at random or in turn. Always picking A on a tie would send A everything whenever traffic is light, since every count is then 0.

::: fig
<Board src="/boards/L10/turn-least.jpg" at="1:13:50" caption="Least requests in the class's game: A had 3 in flight, B 1 and C 2, so search 1 went to B (the cards show the counts after it)." />
:::
::::

## Least requests on the slow C

:::: beat
Now let searches finish at their real speeds, A and B in 50 ms and C in 200 ms, with 300 searches a second arriving in total. Whenever C's count runs ahead, C stops getting new searches until A and B catch up, so the three counts stay close to equal. As an approximation, say they average the same number, L.

Little's law, from [Why does the slow server hold four times as many requests?](/sessions/uneven-load-lab/04-in-flight), turns equal counts into rates: rate = L ÷ W, where L is the average number in flight and W is how long each search takes, in seconds. A and B each take L ÷ 0.05 = 20L searches a second, and C takes L ÷ 0.2 = 5L. Together 45L = 300, so L is about 6.7.

::: fig Same 300 searches a second, two rules
| | Round robin | Least requests |
|---|---|---|
| A: searches a second, in flight | 100, 5 | about 133, 6.7 |
| B: searches a second, in flight | 100, 5 | about 133, 6.7 |
| C: searches a second, in flight | 100, 20 | about 33, 6.7 |
| Share of searches that take 200 ms | 1 in 3 | 1 in 9 |
| Average response time | 100 ms | about 67 ms |
:::

C now gets about a quarter of what A gets, the ratio of their speeds, and nobody configured it. That is roughly the split weights 4, 4 and 1 would give, found by the balancer on its own. The counts are only roughly equal at any moment, so a step-by-step simulation lands close to these numbers, not exactly on them. The average follows from the shares: 8 searches in 9 take 50 ms and 1 takes 200 ms, so (8 × 50 + 200) ÷ 9 is about 67 ms.
::::

> Round robin counts turns; least requests counts unfinished work, and unfinished work is what piles up on a slow server.

This is an idealised picture. It assumes C's 200 ms doesn't change with load and that A and B have room for 133 a second each. Real servers slow down as they fill, so measure before you trust the arithmetic. The direction is what to remember: a balancer that counts unfinished work sends less to whichever backend is slow right now, and more again when it recovers.

The balancer doesn't ask the backends for these counts. The lecturer first said it would have to ask every server, then corrected himself: "the load balancer can maintain a counter because it is sending the request". It adds one when it sends a search to a backend and subtracts one when that search ends. Keeping that counter right while thousands of searches run at once is harder than it sounds; [What does an L7 proxy do with every request?](/sessions/uneven-load-lab/08-inside-the-proxy) covers it. And with hundreds of servers behind many balancers, picking the single emptiest backend every time brings new problems, which [Why check two random servers instead of all of them?](/sessions/uneven-load-lab/07-two-choices) solves.

## Least connections counts something else

**Least connections** sends each new connection to the backend with the fewest open connections. It is common at layer 4 and for long sessions, where one connection is one unit of work: HAProxy's manual recommends its `leastconn` for very long sessions such as database or LDAP connections, and not for short HTTP sessions ([HAProxy](https://docs.haproxy.org/dev/configuration.html#4.2-balance)). The lecturer set it aside as "not very relevant because it is on L4".

A layer 4 balancer picks per connection ([Does your API need a layer 4 or a layer 7 balancer?](/sessions/uneven-load-lab/01-layer-4-or-7)), so connections are what it can count. For HTTP, a connection count drifts away from a request count once connections are reused: a phone's kept-alive connection counts as one whether it sits idle or carries a search every second.

::: fold What an ALB offers | round robin, least outstanding requests, weighted random
AWS's ALB sets the algorithm per target group ([AWS](https://docs.aws.amazon.com/elasticloadbalancing/latest/application/edit-target-group-attributes.html#modify-routing-algorithm)):

| Algorithm | What it does | When to pick it |
|---|---|---|
| Round robin, the default | Each healthy target in turn | Requests cost about the same and targets are about as powerful (AWS's advice) |
| Least outstanding requests | The target with the fewest requests in progress | Requests vary in cost, or targets vary in power (AWS's advice) |
| Weighted random | A healthy target at random | You want anomaly mitigation, an option you turn on that sends less to a target whose error rate stands out from the rest |

Catches from the same page: slow start, a gentle ramp for newly added targets, works only with round robin. Sticky sessions send a returning client to the same target, bypassing the algorithm after its first request, and can't be combined with weighted random.
:::

::: check Least requests, nothing finishing, ties alphabetical. A holds 2 in flight, B 4 and C 2. Who gets the next four searches?
A (now 3), then C (now 3), then A again, since A and C tie at 3 and A comes first (now 4), then C (now 4). All three hold 4, and from there it rotates A, B, C like round robin.
:::

::: check Two backends behind least requests share 200 requests a second. X answers in 40 ms and Y in 160 ms. Roughly how many a second does each get? What would round robin give?
Assuming equal average in-flight counts L, X takes L ÷ 0.04 = 25L and Y takes L ÷ 0.16 = 6.25L. Together 31.25L = 200, so L is 6.4: X gets about 160 a second and Y about 40, each holding 6.4. Round robin sends 100 to each, so X holds 4 and Y holds 16. The average response time is 100 ms under round robin and (160 × 40 + 40 × 160) ÷ 200 = 64 ms under least requests, in this idealised model.
:::

::: check A layer 4 balancer, such as HAProxy in TCP mode, uses least connections. Phones each hold one connection open for an hour; most sit idle, but a few send searches nonstop. Why can one server be overloaded while holding no more connections than the others?
Least connections counts connections, not work. An idle connection and a busy one count the same, so a server that happens to hold a few of the nonstop phones does far more work at an equal count. A layer 7 balancer using least requests would count the searches themselves and see the difference.
:::
