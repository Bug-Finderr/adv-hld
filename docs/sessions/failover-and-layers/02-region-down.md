---
title: "How does Route 53 learn that a whole region is down?"

actors: [{id: p1, label: "Phone 1", icon: phone}, {id: p2, label: "Phone 2", icon: phone}, {id: resolver, label: "Resolver", icon: dns}, {id: r53, label: "Route 53", icon: dns}, {id: alb1, label: "Primary ALB", icon: lb}, {id: bb, label: "Backend B", icon: app}]
focus: r53
---

:::: beat
The class traced two shoppers on the same network. At t = 0 s, shopper 1 searches for a jacket. Before the app can open any connection to AWS, it needs an address for `api.example.com`, so it asks its resolver. At t = 20 s, shopper 2, on the same ISP, searches for boots. At that same moment, deep inside us-east-1, Backend A, B and C all crash.

::: fig
```seq
p1 -> resolver: api.example.com? (t = 0 s)
resolver -> r53: not cached, ask
r53 --> resolver: primary ALB, TTL 60 s
resolver --> p1: primary ALB's addresses
p1 -> alb1: GET /search?q=jacket
alb1 -> bb: /search rule, search group
p2 -> resolver: api.example.com? (t = 20 s)
resolver --> p2: from cache, 40 s left
bad bb: crashed at t = 20 s
```
:::

::: predict
Route 53 never sees a single search, only the odd lookup that gets past the resolver. How could it find out that us-east-1 can no longer serve searches?
:::
::::

## Two shoppers, one lookup

:::: beat
Shopper 1's app asks a **resolver**, the server that looks names up on behalf of a whole network (usually the ISP's, or a public one such as 8.8.8.8) and keeps a copy of each answer. Nobody on this resolver has looked the store up in the last minute, so it has no copy. That is a **cache miss**, and it only means the resolver has to go and ask; the lecturer said "the DNS lookup is going to fail", but nothing fails. The resolver finds its way down the DNS tree to Route 53, a walk the class skipped and [How does a resolver find amazon.com's address?](/sessions/application-layer/04-dns-hierarchy) follows.

Route 53 finds the two failover records in the `example.com` hosted zone, sees that the primary is healthy, and answers with the primary ALB's addresses and a **TTL** (time to live) of 60 seconds: the resolver may reuse the answer for a minute. Only now does the app open a connection to the ALB and send the search. The ALB's listener rule matches `/search`, picks the search target group, and round robin picks Backend B.

Shopper 2 asks the same resolver 20 seconds later. It still holds shopper 1's answer, with 40 seconds left, and hands it straight back. Route 53 never hears of shopper 2. That is the job of the caches in [Where does the browser look for amazon.com's address first?](/sessions/application-layer/03-dns-caches): most lookups never reach the authoritative server at all.

So Route 53 sees only the lookups that miss every cache on the way, and not one search. Whatever tells it that a region is down has to come from somewhere else.
::::

## The ALB finds out first

:::: beat
A, B and C crashed inside us-east-1, not in Route 53 and not in the ALB. What notices is the ALB, because it keeps checking its targets. On a schedule, each ALB node sends every server a small HTTP request, its **health check**, and expects a 200 back. A dead server fails it. After a set number of failures in a row, the ALB marks that server unhealthy and stops sending it searches.

The ALB sends the checks and the servers answer them. The lecturer first put it the other way round, servers that "stop sending the health checks", then described the ALB probing them. Servers reporting in on their own, heartbeats, are a different design, compared in [Why is adding app servers easy but splitting a database hard?](/sessions/scaling-consistent-hashing/06-stateless-or-stateful#how-does-the-load-balancer-know-who-is-alive).

In the class, all three were marked unhealthy by t = 30 s, ten seconds after the crash. With AWS's default settings, a check every 30 seconds with 5 seconds to answer and two failures in a row, a server that goes silent leaves the list roughly 35 to 65 seconds after it dies (a little sooner if its connections are refused at once); the class's 10 seconds assumes tighter settings.

That gap costs searches. At 1,000 searches a second, the round figure on the class's outage board, every second between the crash and the flip is about 1,000 failed searches, so detection alone at 35 to 65 seconds costs 35,000 to 65,000 of them. Checking every 5 seconds, the shortest interval an ALB allows ([AWS](https://docs.aws.amazon.com/elasticloadbalancing/latest/application/target-group-health-checks.html#health-check-settings)), shrinks the gap, but then a server that is slow for a moment looks dead more often. The next unit calls this gap the health-check clock.

If only C had died, the lecturer pointed out, Route 53 "wouldn't flip regions at all": the ALB would quietly stop sending to C. What matters at the region level is whether a group has any healthy server left. At t = 30 s the search group has none.

::: fig
<Board src="/boards/L09/outage-flip.jpg" at="0:24:00" caption="The outage board: A, B and C crossed out, with health-check arrows to the regional ALB; t = 20 s and t = 30 s; Evaluate Target Health; the hosted zone's primary alias marked unhealthy." />
:::
::::

## Evaluate Target Health

:::: beat
The link between the two is a setting on both failover alias records: **Evaluate Target Health**. With it on, Route 53 judges each alias by the health of the ALB it points at, and it takes that health from the ALB's own view of its targets.

The rule ([AWS](https://docs.aws.amazon.com/Route53/latest/DeveloperGuide/resource-record-sets-values-failover-alias.html#rrsets-values-failover-alias-evaluate-target-health)): the ALB counts as healthy only if every target group that has targets has at least one healthy target. A group with only unhealthy targets makes the whole ALB unhealthy, and Route 53 answers with the secondary. An empty group is skipped while another group is healthy; only an ALB whose groups are all empty counts as unhealthy for that reason ([AWS](https://repost.aws/knowledge-center/load-balancer-marked-unhealthy)). The lecturer's summary: "unhealthy simply means that there are zero healthy targets".

For failover alias records the setting isn't optional: AWS's API requires it to be on ([AWS](https://docs.aws.amazon.com/Route53/latest/APIReference/API_ResourceRecordSet.html#Route53-Type-ResourceRecordSet-Failover)). On a plain alias outside a failover pair you can leave it off, and then, with no other check attached, Route 53 treats the alias as healthy no matter what the ALB holds ([AWS](https://docs.aws.amazon.com/Route53/latest/DeveloperGuide/health-checks-how-route-53-chooses-records.html)). The lecturer said that without it Route 53 would still check whether the ALB exists; it checks nothing.

::: fig What Route 53 sees through the ALB
| Search group | Orders group | ALB, so Route 53 answers |
|---|---|---|
| C dead | all up | healthy, primary |
| all dead | all up | unhealthy, secondary |
| all up | all dead | unhealthy, secondary |
| all up | empty | healthy, primary |
:::
::::

Look at the third row. The rule covers every target group on the ALB, and in the class's design searches and orders share one ALB. So a bad orders release that fails every orders health check also sends all searches to Oregon, though search was fine. If that isn't what you want, give each service its own ALB and its own failover records.

You can also make the ALB give up sooner. A target group's health settings can demand a minimum count or percentage of healthy targets for DNS failover; Route 53 then treats a group below that bar as unhealthy ([AWS](https://docs.aws.amazon.com/elasticloadbalancing/latest/application/load-balancer-target-groups.html#target-group-health)). With a minimum of two, losing B and C already moves shoppers to Oregon, before A drowns under three servers' worth of searches.

## The flip changes an answer, not a route

:::: beat
From the moment Route 53 sees the primary as unhealthy, every lookup that reaches it gets the secondary ALB's addresses instead. Route 53 needs a little time of its own to pick up the ALB's change, on top of the health checks.

The lecturer first said Route 53 would "start sending the request" to the secondary, and stopped himself: "Does Route 53 ever forward your request? No." Searches never pass through Route 53. Each app sends them straight to whichever ALB address it holds.

> Route 53 never carries a search; all it can change is the address it gives the next resolver that asks.

::: fig
```seq
note bb: dead since t = 20 s
note alb1: 0 healthy targets
note r53: primary unhealthy
p2 -> resolver: api.example.com?
resolver -> r53: copy expired, ask
r53 --> resolver: secondary ALB, TTL 60 s
resolver --> p2: secondary ALB's addresses
```
:::
::::

Meanwhile the primary ALB is still running and still accepting connections. With every search target unhealthy, it **fails open**: it sends requests to all of them anyway, in case the health checks themselves are what's broken ([AWS](https://docs.aws.amazon.com/elasticloadbalancing/latest/application/target-group-health-checks.html)). With crashed servers that only produces errors, so anyone whose search still reaches us-east-1 gets a 5xx response.

Whether shoppers actually leave us-east-1 after the flip is a separate question, and the next unit's: [Why do shoppers still get errors after Route 53 fails over?](/sessions/failover-and-layers/03-failover-delay)

::: fold Route 53's own health checks | endpoint, calculated, CloudWatch alarm
The lecturer said Route 53 has no health checks of its own. It has several kinds ([AWS](https://docs.aws.amazon.com/Route53/latest/DeveloperGuide/dns-failover-determining-health-of-endpoints.html)):

- **Public endpoint checks.** Checkers in locations around the world send HTTP, HTTPS or TCP requests to an address or name every 30 or 10 seconds. The endpoint counts as healthy while more than 18% of checkers say it is, so a network problem that cuts off a few checkers can't fail it.
- **Private endpoint checks** send the same kinds of requests from a source inside your own AWS network (VPC), and turn unhealthy after a set number of failures in a row, 3 by default.
- **Calculated checks** combine others: healthy while at least a set number of their child checks (up to 255) are.
- **CloudWatch alarm checks** follow a metric, such as an error rate, and turn unhealthy when the metric's data meets the alarm's condition.

They suit endpoints Route 53 can't judge through an alias, such as servers in your own data centre. For an alias to an ALB, AWS says to use Evaluate Target Health and not to create Route 53 checks for the instances behind the balancer, whose own checks already cover them ([AWS](https://docs.aws.amazon.com/Route53/latest/DeveloperGuide/resource-record-sets-values-failover-alias.html#rrsets-values-failover-alias-evaluate-target-health)). You may attach a Route 53 check to an alias as well; then both must pass.
:::

::: check Only Backend C crashes. Does Route 53 send anyone to us-west-2?
No. The search group still has two healthy targets, so the ALB counts as healthy and Route 53 keeps answering with the primary. The ALB stops sending to C after its health checks fail, and A and B take C's share. Only if you set a DNS failover minimum of three healthy targets would losing C alone flip the region.
:::

::: check The orders team ships a bad build, and every orders server fails its health check. Search is fine. What happens to searches?
They move to Oregon too. With Evaluate Target Health, any target group with only unhealthy targets makes the whole ALB unhealthy, so Route 53 answers every lookup for `api.example.com` with the secondary. Searches that worked a minute ago now depend on us-west-2 being ready. Separate ALBs and failover records per service would have kept search where it was.
:::

::: check A bad release goes out to both regions at once and breaks search: every search server in us-east-1 and us-west-2 fails its health checks and its real searches. What does Route 53 answer, and what do shoppers get?
Both failover records are unhealthy, so Route 53 has no basis to choose and answers with the primary ([AWS](https://docs.aws.amazon.com/Route53/latest/DeveloperGuide/health-checks-how-route-53-chooses-records.html)). The primary ALB fails open and sends every search to its failing servers, so shoppers get 5xx errors. A second region protects against one region failing, not against one mistake shipped to both; releasing to one region at a time is what keeps the other clean.
:::
