---
title: "Why keep a standby copy in a second region?"

actors: [phone, {id: r53, label: "Route 53", icon: dns}, {id: alb2, label: "Secondary ALB", icon: lb}, {id: alb1, label: "Primary ALB", icon: lb}, {id: ba, label: "Backend A", icon: app}, {id: bc, label: "Backend C", icon: app}]
focus: alb2
---

:::: beat
Friday night, the first hour of a big sale. Thousands of shoppers type into the search box, and every search becomes the same request: `GET /search` to `api.example.com`. All of them land in one AWS region in Northern Virginia, where a load balancer spreads them across three identical search servers, Backend A, B and C. Partway through the evening, Backend C crashes.

::: fig
```seq
phone -> alb1: GET /search?q=jacket
alb1 -> bc: search
bad bc: crashed
phone -> alb1: GET /search?q=boots
alb1 -> ba: search
ba --> alb1: results
note alb2: not used yet
```
:::

::: predict
Backend C is gone in the middle of the sale. Does any shopper notice? And what would have to fail before every shopper noticed?
:::
::::

This is the store whose puzzle opened [Why does one server drown when round robin is fair?](/sessions/dns-load-balancing/01-fair-but-slow): on sale night the slowest 1% of searches got much slower, and though round robin gave A, B and C the same 100 searches a second, C held four times as many in flight (sent, not yet answered). That session also showed that before an app can send a search, DNS has to tell it which address to connect to ([What decides where a search goes before the load balancer?](/sessions/dns-load-balancing/03-before-the-balancer)). This unit starts from servers that stop answering altogether, first one, then a whole region.

## One region, three servers

:::: beat
AWS splits its infrastructure into **regions**, separate geographic areas built to fail independently, such as us-east-1 in Northern Virginia or us-west-2 in Oregon. Each region holds at least three **availability zones (AZs)**: each one or more data centres with their own power and network, up to about 100 km from the others ([AWS](https://docs.aws.amazon.com/whitepapers/latest/aws-fault-isolation-boundaries/availability-zones.html)), named with a letter such as us-east-1a ([AWS](https://docs.aws.amazon.com/global-infrastructure/latest/regions/aws-availability-zones.html)). The lecturer called region codes "numbers given to availability zones and regions"; us-east-1 names a region, and its zones add a letter.

The store's search servers live in us-east-1. The servers that run one service form a **target group**: A, B and C are the search target group, which the lecturer also called the search backend pool. Orders run on a group of their own, so each service gets its own servers and can grow on its own.

In front of both groups sits an **ALB**, AWS's Application Load Balancer, which reads each HTTP request (it works at layer 7, the application layer). A **listener rule** on the ALB matches the path and picks the group: `/search` goes to the search group, `/orders` to the orders group. Then the group's routing algorithm picks one server inside it.

::: fig Two choices per search
```strip
[listener rule] *GET /search -> search group | GET /orders -> orders group
[search group] Backend A | Backend B | Backend C
[orders group] Orders 1 | Orders 2
> the rule picks the group; the algorithm picks the server inside it
```
:::
::::

An ALB target group offers three algorithms: round robin (the default), least outstanding requests and weighted random ([AWS](https://docs.aws.amazon.com/elasticloadbalancing/latest/application/edit-target-group-attributes.html#modify-routing-algorithm)). The lecturer also listed weighted round robin, which an ALB doesn't offer. Which algorithm copes with a slow server is the subject of [Which backend should get the next request?](/sessions/uneven-load-lab/06-next-turn).

## One dead server is routine

:::: beat
Back to the crash. The ALB sends each server a **health check**, a small test request, on a schedule. After a couple of failed checks in a row it takes C off its list and splits every search between A and B. Searches that went to C before then failed; everyone after that is served. With AWS's default settings, a server that stops answering stays on the list for roughly 35 to 65 seconds, as [Why is adding app servers easy but splitting a database hard?](/sessions/scaling-consistent-hashing/06-stateless-or-stateful#how-does-the-load-balancer-know-who-is-alive) works out. In the lecturer's words, "it's not the end of the world".

It works only if A and B have room for C's share. The lecturer's rule was that servers never run at 90 to 100% of what they can take; they keep a buffer for bursts. Put numbers on it with the puzzle's rate: 100 searches a second each, 300 in all. Without C it is 150 each. So each server must be able to handle 150 a second, which means that on a normal night it runs at 100 of 150, about two thirds of its capacity. That spare third is not waste: it is the price of one crash, paid in advance.

::: fig Headroom for one crash
| Servers up | Searches a second, each | Load, if each can take 150 |
|---|---|---|
| A, B, C | 100 | 67% |
| A, B | 150 | 100% |
:::
::::

Zones protect this setup from smaller disasters too. In a real deployment A, B and C sit in different availability zones, and an ALB must itself run in at least two ([AWS](https://docs.aws.amazon.com/elasticloadbalancing/latest/userguide/how-elastic-load-balancing-works.html#availability-zones)), so a power cut in one data centre costs one server, not three.

## When the whole region goes

:::: beat
Now the bad night. Someone pushes a bad configuration to the regional ALB, and A, B and C all go down together. That was the lecturer's example, and he added that "it has happened historically at multiple companies". Zones don't help here: a mistake in something the whole region shares reaches every zone at once.

AWS has had such nights itself. On 28 February 2017, a team member running a routine command to take a few Amazon S3 servers out of service in us-east-1 entered one input wrong, and far more servers were removed than intended. S3 in that region stopped serving requests. Reads, listings and deletes were fully back after 3 hours 41 minutes, new uploads after 4 hours 17 minutes. Other AWS services in the region that rely on S3 were hit too, such as launching new EC2 servers and AWS Lambda ([AWS's summary](https://aws.amazon.com/message/41926/)).

The lecturer's planning rule was Murphy's law: anything that can go wrong will go wrong. (His aside was Interstellar, whose Murph is named after it.) So the store plans for losing us-east-1. It runs a second copy of the search stack in us-west-2, Oregon, with its own ALB, its own search target group, and its own copy of the data searches need. On a normal night that copy serves nobody. One region serves while the other waits: that is **active-passive**. When both regions serve shoppers, it is **active-active**.

::: fig
<Board src="/boards/L09/two-regions.jpg" at="0:12:40" caption="The class's store: Route 53 for api.example.com, a primary alias to the us-east-1 (N. Virginia) regional ALB over A, B and C, and a secondary alias to the us-west-2 (Oregon) ALB and its own pool. Murphy's law in the corner." />
:::
::::

> Spare servers inside a region survive one crash; surviving the loss of a region takes a second region and one name that can point at either.

## One name, two answers

:::: beat
The two ALBs have different addresses. Shoppers' browsers and apps, the lecturer said, shouldn't need to know two URLs and switch when one stops answering. Every app would carry its own failover logic, each phone would decide on its own evidence, and changing the plan would mean shipping a new app. The switch belongs in the one place every app already asks: DNS.

Route 53, AWS's DNS service, keeps the store's records in a **hosted zone**, its container for one domain's records, here `example.com`. In it the store creates two **failover alias records** for the same name, `api.example.com`. The primary points at the us-east-1 ALB, the secondary at the us-west-2 ALB. Route 53 answers each lookup with the primary while the primary is healthy, and with the secondary only when it isn't. How Route 53 decides that is the next unit, [How does Route 53 learn that a whole region is down?](/sessions/failover-and-layers/02-region-down). (The shopper's resolver, which sits between the phone and Route 53, joins the story there too.)

::: fig
```seq
phone -> r53: api.example.com?
note r53: primary healthy
r53 --> phone: primary ALB's addresses
phone -> alb1: GET /search
gap
note alb1,bc: region down
phone -> r53: api.example.com?
r53 --> phone: secondary ALB's addresses
phone -> alb2: GET /search
```
:::
::::

Each of the two is an **alias record**: Route 53's own kind of record, which points a name at an AWS resource such as an ALB and answers with that resource's current addresses. An ALB's addresses change as AWS adds and replaces the machines behind it, so a fixed address record would go stale; [How do you point a name at a balancer whose IPs keep changing?](/sessions/dns-load-balancing/06-alias-records) explains why.

The board calls them "2 A records". They are two alias records of type A for one name, and Route 53 never returns both: each answer comes from exactly one of them. That answer can still hold several addresses, because an ALB is a set of nodes, at least one in each zone it runs in, and AWS's DNS returns one or more of their addresses ([AWS](https://docs.aws.amazon.com/elasticloadbalancing/latest/userguide/how-elastic-load-balancing-works.html#request-routing)).

That also settles the class's `dig stripe.com`, which returned three addresses that the lecturer called "three different load balancers". The three arrived in one answer for one name, so they are not two regions taking turns. They may be one balancer's nodes in three zones, but nothing in the output says so.

::: fold How warm is the standby? | data, capacity, pilot light, warm standby
A standby is only as good as what it holds. **Data:** searches in Oregon need the search index there too, kept current by copying every change across. A copy kept only in the failed region is lost with it, the same lesson [What survives if the whole server is destroyed?](/sessions/replication-cap-quorums/04-destroyed-server) teaches for one machine. **Capacity:** when the primary fails, every shopper ends up in Oregon as their apps reconnect, so a standby sized for a tenth of the traffic falls over. (Why some arrive later is [Why do shoppers still get errors after Route 53 fails over?](/sessions/failover-and-layers/03-failover-delay).)

AWS's disaster-recovery guide names four strategies, from cheapest and slowest to recover to costliest and fastest ([AWS](https://docs.aws.amazon.com/whitepapers/latest/disaster-recovery-workloads-on-aws/disaster-recovery-options-in-the-cloud.html)):

| Strategy | In the second region beforehand | To take traffic |
|---|---|---|
| Backup and restore | Backups of data, code and configuration | Rebuild everything, then restore the data |
| Pilot light | A live copy of the data and the core setup; app servers off | Switch servers on and scale out |
| Warm standby | A smaller but working copy of everything | Scale up; it can serve at once |
| Multi-site active/active | A full copy already serving its own users | Nothing; the others absorb the load |

The class's design, an ALB and servers already running in Oregon and waiting, is active-passive: a warm standby if it is smaller than the primary, and what AWS calls a hot standby if it is full size. The same guide warns that failing over automatically on health checks has a cost: a false alarm moves everyone for nothing, so many teams start a regional failover by hand and automate only the steps behind the button.
:::

::: check A search group has four servers, each at 70% of what it can handle on a normal night. One crashes. Do the other three cope?
Barely. The load is 4 × 70% = 2.8 servers' worth, which is about 93% each on three servers, with little room left for a burst. To survive one loss, n servers can run at most at (n − 1) ÷ n each: 75% for four, two thirds for three. And for the 35 to 65 seconds before health checks remove the dead one, round robin still sends it about a quarter of the searches, and those fail.
:::

::: check Why not spread A, B and C over three availability zones and skip the second region?
Do spread them: zones protect against losing one data centre to a power cut, a cooling failure or a cut cable, and they cost little. But anything the whole region shares, such as a bad configuration or a regional service failing the way S3 did in 2017, hits every zone at once. Only a second region with its own copy of the data survives that. The price is a second stack and keeping its data current.
:::

::: check An app team wants to ship both ALBs' addresses inside the app and switch after three failed searches. What goes wrong?
ALB addresses change as AWS replaces nodes, so addresses baked into the app go stale. Each phone decides on its own evidence, so one on a bad network flips to Oregon while the region is fine. And any change, such as moving traffic back or adding a region, needs every user to update the app. Two failover records behind one name keep the decision in one place, Route 53, where one change reaches everyone, though apps pick it up at different times.
:::
