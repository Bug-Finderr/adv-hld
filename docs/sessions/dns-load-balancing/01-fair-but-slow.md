---
title: "Why does one server drown when round robin is fair?"

actors: [{id: users, label: "Users", icon: user}, {id: alb, label: "ALB", icon: lb}, {id: a, label: "Backend A", icon: app}, {id: b, label: "Backend B", icon: app}, {id: c, label: "Backend C", icon: app}]
focus: c
---

:::: beat
It is Friday evening during a big sale, the kind Flipkart runs for its Big Billion Days. You are on call, and your pager goes off: **search P99 latency has spiked**. P99 is the time within which 99% of searches finish, so a spike means the slow end of searches got much slower. [What does P99 latency show that the average hides?](./02-p99-latency) takes the number apart.

Search runs on the setup the class used all session. Route 53, Amazon's DNS service, answers for `api.example.com` and points shoppers at a load balancer in a primary region, with a standby balancer and search pool in a secondary region in case the first one fails. Behind the primary balancer sit three search servers: Backend A, Backend B and Backend C. They are identical machines, with the same CPU, the same memory and the same code.

::: fig
<Board src="/boards/L08/sale-night.jpg" at="0:26:10" caption="Sale night: search P99 spikes. Route 53 answers for api.example.com with a primary and a secondary alias, each to a regional ALB; the primary's search pool is A, B and C. P99 counts searches, not users, as the next unit explains; the board says users." />
:::

::: predict
The balancer hands out searches in turn: A, B, C, A, B, C. You open the dashboard. What do you expect it to show, and what would you change first?
:::
::::

## Taking turns

:::: beat
A **load balancer** spreads requests across interchangeable servers, as [Why is adding app servers easy but splitting a database hard?](/sessions/scaling-consistent-hashing/06-stateless-or-stateful) explains. Here it is an **ALB**, AWS's Application Load Balancer. It works at layer 7: it reads each HTTP request and picks a server for that request alone.

Its rule is **round robin**. The first search goes to A, the second to B, the third to C, then back to A, so over a busy second each server gets about a third of the searches. Round robin is the ALB's default ([AWS](https://docs.aws.amazon.com/elasticloadbalancing/latest/application/edit-target-group-attributes.html#modify-routing-algorithm)). It also offers least outstanding requests and weighted random, which [Which backend should get the next request?](/sessions/uneven-load-lab/06-next-turn) compares.

::: fig
```seq
users -> alb: search 1
alb -> a: search 1
users -> alb: search 2
alb -> b: search 2
users -> alb: search 3
alb -> c: search 3
users -> alb: search 4
alb -> a: search 4
```
:::

A **region** is one of AWS's geographic areas, such as us-east-1 in Northern Virginia or ap-south-1 in Mumbai, each a group of data centres. The secondary region sits idle until the primary fails, which [Why keep a standby copy in a second region?](/sessions/failover-and-layers/01-standby-region) covers. This unit stays inside the primary region.
::::

## What the dashboard shows

:::: beat
You open the dashboard (Grafana, CloudWatch, whatever your team uses) and expect one server flooded with extra traffic. That is the usual story when one machine struggles. It is not what you see.

| | Backend A | Backend B | Backend C |
|---|---|---|---|
| New searches per second | 100 | 100 | 100 |
| Searches in flight | 5 | 5 | 20 |

The first row is round robin doing its job: an equal share, 100 new searches a second each. The second row is the one the lecturer cared about. C holds four times as many searches in flight as A or B.

::: fig
<Board src="/boards/L08/round-robin-in-flight.jpg" at="0:38:30" caption="Round robin on the primary ALB: 100 new searches per second to each of A, B and C, yet 5, 5 and 20 searches in flight, with C circled." />
:::
::::

A search is **in flight** from the moment the balancer sends it to a backend until the balancer sees it end: the answer comes back, the backend returns an error, or the balancer gives up waiting. Searches still waiting in the backend's queue, not yet started, count too. The lecturer called these "searches in flight"; AWS calls the same count **outstanding requests**. The balancer can keep this count itself, because every search goes out through it and every answer comes back through it.

Mind the units. New searches per second is a rate, counted over time. In flight is a count at one moment, like the number of people standing in a queue right now.

## The checkout lanes

:::: beat
The lecturer's picture: a supermarket such as DMart with three checkout counters, A, B and C. A staff member at the entrance sends shoppers to them in strict rotation: the first to A, the second to B, the third to C, the fourth to A. Every counter gets the same number of shoppers a minute. Yet when you walk past, A and B each have 5 people in line and C has 20.

Why? The lecturer's answer: "because C is slow". Shoppers reach C as often as the other counters, but each takes longer to get through, so at any moment more of them are inside C's lane. On the balancer, that lane is the in-flight count.

::: fig
```seq
alb -> a: search 1
alb -> b: search 2
alb -> c: search 3
a --> alb: done
b --> alb: done
alb -> a: search 4
alb -> b: search 5
alb -> c: search 6
a --> alb: done
b --> alb: done
note c: 3 and 6 still in flight
```
:::
::::

So here is the puzzle as the class left it. Round robin is being perfectly fair: every server gets 100 searches a second. Yet C has four times as much unfinished work piled up, and shoppers feel it in P99 latency.

> Round robin makes arrivals equal, not work, so find out why one server is slow before you change how requests are shared.

## Don't touch the algorithm yet

The first instinct, which came up in class: round robin "is not using any brain". It just goes A, B, C, so swap in something smarter. The lecturer's warning was that changing the algorithm before you know what is wrong with C "can backfire badly". Three ways it can:

- **It hides the cause.** Suppose a new build reached C first in a rolling deploy, or C's disk is failing, or C is a virtual machine sharing its physical host with another customer's busy one. A smarter algorithm sends C less work, the graph calms down, and the cause is still there. The same build then reaches A and B with the next step of the deploy.
- **It spreads the trouble.** Suppose the cause is shared: the database all three servers read from is slowing down, and C just shows it first. Moving C's work onto A and B slows them too.
- **It misses the cause.** The lecturer suggested one client might be bombarding C. If the ALB has sticky sessions turned on, the algorithm picks a server for a client's first request only, and the client's later requests go to that same server ([AWS](https://docs.aws.amazon.com/elasticloadbalancing/latest/application/edit-target-group-attributes.html#modify-routing-algorithm)). A new algorithm never gets to move them.

The servers are equal in CPU, memory and code, so something else differs: C's machine, the work it gets, what it depends on, or what changed on it. In the lecturer's words, you don't yet have all the cards in front of you, and until you do you can't make the decision.

## Two questions to answer first

The lecturer closed the puzzle with two questions:

1. How can A, B and C each receive exactly 100 searches a second, yet C end up with four times as many in flight?
2. Before anyone touches the algorithm, which signals on the dashboard would prove what is wrong with C?

The second is the subject of [What does P99 latency show that the average hides?](./02-p99-latency) For the first, the short answer: averaged over time, the number in flight equals the arrival rate times how long each search stays in flight. So if C keeps four times as many in flight minute after minute, at the same rate as A and B, each of its searches takes about four times as long; one snapshot can't prove that, since searches arrive in bursts. [Why does the slow server hold four times as many requests?](/sessions/uneven-load-lab/04-in-flight) works it out step by step.

The class then tests both ideas in a graded lab: the course's lab repo has you build a small layer 7 proxy in front of A, B and C, introduced in [What does an L7 proxy do with every request?](/sessions/uneven-load-lab/08-inside-the-proxy)

One more catch from the class. We picture the ALB as the one thing that decides where a search goes. By the time a search reaches it, other choices have already been made, which [What decides where a search goes before the load balancer?](./03-before-the-balancer) traces.

::: check The dashboard shows 100 new searches a second to each of A, B and C, and 5, 5 and 20 in flight. A colleague says "C is getting more traffic." Are they right?
No. C receives exactly the same 100 searches a second. What C has more of is unfinished work at that moment. If the gap lasts while the rates stay equal, C's searches are taking longer to finish. A rate (per second) and a count in flight (right now) measure different things, and confusing them sends you looking for extra traffic that isn't there.
:::

::: check A search is waiting in C's queue and hasn't started. Another search on C just came back with an error. Which of the two count as in flight?
Only the one in the queue. The balancer sent it and hasn't seen it end, so it counts, even though C hasn't touched it yet. The one that came back with an error has ended: a failed answer is still an answer, so it leaves the count. A search the balancer gave up waiting for leaves the count too.
:::

::: check A teammate wants to swap round robin for a smarter algorithm tonight, before anyone looks at C. Give two ways that can go wrong.
Any two of these. It can hide the cause: if a new build or a failing disk made C slow, C gets less work and looks fine while the fault stays, and the build may roll on to A and B. It can spread the trouble: if C is only the first to feel a shared problem, such as a slowing database, its work moves onto A and B and slows them too. It can miss the cause: with sticky sessions, one heavy client keeps going to the server it first landed on, whatever the algorithm says.
:::
