---
title: "Why doesn't a 90/10 weight split requests 90/10?"

actors: [{id: p1, label: "Phone 1", icon: phone}, {id: p2, label: "Phone 2", icon: phone}, {id: resolver, label: "Resolver", icon: dns}, {id: r53, label: "Route 53", icon: dns}, {id: alb1, label: "Primary ALB", icon: lb}, {id: alb2, label: "Secondary ALB", icon: lb}]
focus: r53
---

:::: beat
The outage is over. The store's primary **region** (one of AWS's separate geographic areas), us-east-1 in N. Virginia, is repaired. While it was down, the standby region us-west-2 in Oregon served every search for `api.example.com`. Now both regions are healthy, and the team wants both to work: Route 53 should hand out the primary ALB's addresses 90% of the time and the secondary ALB's 10%. (An ALB, Application Load Balancer, is the balancer in each region that reads every HTTP request.)

You make the change and open the two ALBs' request dashboards.

::: fig
<Board src="/boards/L10/weighted-bars.jpg" at="0:01:10" caption="Shown again at the start of the next class: Route 53 for api.example.com with a weighted routing policy, the secondary alias (us-west-2) at weight 10 and the primary at 90, and the bars everyone expected on the dashboards: 10% and 90%." />
:::

::: predict
Will the secondary ALB's dashboard show 10% of the searches? If not, will it show more or less, and why?
:::
::::

## Failover keeps one region idle

The design so far used **failover**: two failover alias records for `api.example.com` in the `example.com` hosted zone, one per region's ALB. A **hosted zone** is Route 53's container for one domain's records, and an **alias record** points a name at an AWS resource such as an ALB and follows its changing addresses. Route 53 answered with the primary while it was healthy and with the secondary only when it wasn't, as [How does Route 53 learn that a whole region is down?](/sessions/failover-and-layers/02-region-down) showed.

That design is **active-passive**: one region serves (active) while the other waits (passive). During the outage, the region being repaired sat idle; in normal times the standby does. A design where both regions serve at once is **active-active**.

Which record a lookup gets is decided by the record's **routing policy**: the rule Route 53 uses to pick which record's value to return when a query arrives. The lecturer called this what makes Route 53 "smart DNS". GoDaddy's or Namecheap's DNS would answer lookups just as well; routing policies are a main reason teams move their DNS hosting to Route 53, which [Why keep GoDaddy and move only your DNS to Route 53?](/sessions/dns-load-balancing/07-move-only-dns) explains.

## Weighted routing rolls a die for every lookup

:::: beat
Replace the two failover records with two **weighted** alias records of the same name and type: the primary ALB with weight 90, the secondary with weight 10. For each query it answers, Route 53 picks one record with probability weight ÷ sum of weights ([AWS](https://docs.aws.amazon.com/Route53/latest/DeveloperGuide/routing-policy-weighted.html)): 90 ÷ 100 for the primary, 10 ÷ 100 for the secondary. In the lecturer's words, it rolls a die.

The rules worth knowing:

- Weights run from 0 to 255, and only their ratio matters: 9 and 1 behave exactly like 90 and 10.
- Weight 0 stops new answers for a record, with two exceptions: if every record with a weight above 0 is unhealthy, Route 53 turns to the zero-weighted ones (a record with no health check and no Evaluate Target Health always counts as healthy); and if every record has weight 0, they all get equal shares. To stop a record for good, delete it.
- Weighted records can carry health checks, or **Evaluate Target Health** on an alias (Route 53 reading the ALB's own view of its servers). An unhealthy side is then skipped and the other gets every answer, so weighted routing fails over too. If every side is unhealthy, Route 53 answers as if all were healthy.

Each roll covers one lookup. In the slice, the same resolver asks twice, a minute apart, and gets a different answer each time.

::: fig
```seq
p1 -> resolver: api.example.com?
resolver -> r53: api.example.com?
r53 -> r53: roll: secondary (1 in 10)
r53 --> resolver: secondary ALB, TTL 60
resolver --> p1: secondary ALB
p1 -> alb2: 100 searches
note resolver: 60 s later its copy expires
p2 -> resolver: api.example.com?
resolver -> r53: api.example.com?
r53 --> resolver: primary ALB, TTL 60
resolver --> p2: primary ALB
p2 -> alb1: 1 search
```
:::
::::

## Lookups are split, requests are not

:::: beat
In class, students answered "yes" and "mostly": roughly 90/10, maybe not exact. The lecturer said the bars will be noticeably off, and asked why. His first guess was that the secondary had absorbed a burst of traffic; the arithmetic below is the real explanation, and it was his next step.

Route 53 decides once per lookup. What the client does with the answer is up to the client. Take 100 lookups that land exactly on the odds: 10 get the secondary and 90 get the primary. Now suppose the 10 who got the secondary are heavy users, each sending 100 searches on that one answer, and the 90 who got the primary each send one search and leave.

::: fig Weights count lookups, the dashboard counts searches
| Answer | Lookups × searches each | Searches |
|---|---|---|
| Secondary, weight 10 | 10 × 100 | 1,000 |
| Primary, weight 90 | 90 × 1 | 90 |
| Secondary's share | 10% of lookups | 92% |
:::
::::

The secondary served 1,000 of the 1,090 searches, about 92%, on a 10% weight, and Route 53 did its job exactly: one answer in ten was the secondary. As the lecturer put it, Route 53 "cannot control how many times you call".

> Route 53's weights split the answers it gives, not the requests that follow them.

## One answer can carry a whole city

:::: beat
The class's example used single clients. Real lookups are lumpier, because most queries reach Route 53 from a **resolver**: the DNS server that looks names up for you, run by your ISP, your office or a public service such as 8.8.8.8. A resolver keeps each answer for its **TTL** (time to live, the seconds a copy may be kept; 60 s for an alias to an ALB) and hands that copy to everyone behind it, as [Where does the browser look for amazon.com's address first?](/sessions/application-layer/03-dns-caches) showed. A big public resolver address is many machines with separate caches ([Why does dig show a different TTL every time you run it?](/sessions/dns-load-balancing/09-ttl-countdown)), so "one resolver" here means one of those caches.

So one query from a big ISP's resolver can stand for a minute of searches from thousands of shoppers, while a query from a five-person office stands for a handful. Route 53 counts each as one roll of the die. Browsers and operating systems keep their own copies too (the lecturer: "your browser is also caching the DNS"). And an app sending over an open connection doesn't need the name again, the third clock in [Why do shoppers still get errors after Route 53 fails over?](/sessions/failover-and-layers/03-failover-delay)

::: fig
```seq
resolver -> r53: api.example.com?
r53 --> resolver: secondary ALB, TTL 60
resolver --> p1: secondary ALB
p1 -> alb2: 100 searches
p2 -> resolver: api.example.com?
resolver --> p2: cached secondary, 40 s left
note r53: never hears of Phone 2
p2 -> alb2: 100 more searches
```
:::
::::

Over a long window, with traffic spread across many independent resolvers and clients, the lumps average out and the bars drift toward 90/10. Over a minute, or when a few big resolvers carry most of the traffic, they can be far off in either direction. Weights hold for lookups, over time; requests follow clients and caches.

::: fold When you need requests split 90/10 | ALB weighted target groups
Weight inside the region, where the balancer sees every request. A **target group** is the set of servers behind one service, and an ALB **listener rule** matches requests (say, path `/search`) and says where they go. A rule can forward to several target groups, each with a weight from 0 to 999, and the ALB applies the weights to the requests it receives ([AWS](https://docs.aws.amazon.com/elasticloadbalancing/latest/application/rule-action-types.html#forward-actions)). Two groups at 90 and 10 get very close to 90% and 10% of the searches.

Two catches. It only splits traffic that has already reached that ALB, so it can't choose which region's ALB a shopper connects to. And if one weighted group has no healthy servers, the ALB doesn't move its share to the other group on its own.
:::

## What weights are good for

:::: beat
Weights are for releases and migrations, not for exact shares. The class's example is a **canary release**: a new version goes to a small share of users first, and to everyone only once it has proved itself. Here the new version is a new search index. It passed in development and staging, but production always differs, so the team deploys it only to us-west-2, which already gets 10% of lookups. They watch it for a few days, fix what breaks, raise the weight step by step, and finally deploy it to us-east-1 too. If the index is broken, about one lookup in ten leads to it, not every one.

(The lecturer called the two regions "two availability zones" here. An availability zone is one or more data centres inside a region; these are two whole regions.)

::: fig A canary by DNS weight
| Step | Weights, us-east-1 / us-west-2 | New index runs in |
|---|---|---|
| Before | 90 / 10 | nowhere |
| Canary | 90 / 10 | us-west-2 |
| Widen | 50 / 50 | us-west-2 |
| Done | 90 / 10 | both regions |
:::
::::

The lecturer said the damage can't exceed the 10% exposed. What stays near 10% is the share of lookups, and a canary by DNS weight has four limits:

- **The share is of lookups.** The share of searches can be far above or below it, as the 1,000 against 90 example showed. In any one minute a big resolver can send its whole city to the canary.
- **Whole networks move together.** Everyone behind one resolver cache lands on the same side for a TTL, so the canary group is a set of networks, not a random sample of shoppers.
- **Shoppers can switch sides.** A later lookup is a fresh roll, so over days of watching far more than a tenth of shoppers meet the new index at least once: a shopper who gets ten fresh answers has about a 65% chance (1 − 0.9¹⁰). If the two indexes give different results, the same person sees both.
- **Rolling back isn't instant.** Cached answers and reused connections keep some shoppers on the canary for a while, the same clocks as the outage. Rolling the index back inside us-west-2 fixes everyone already there at once.

The other use the lecturer named is a **blue-green deployment** between regions: two full environments, the current one (blue) and the new one (green). Traffic moves from blue to green, here by moving the weights from 100/0 through 90/10 and 50/50 to 0/100, and blue keeps running so you can move back. AWS's [blue/green whitepaper](https://docs.aws.amazon.com/whitepapers/latest/blue-green-deployments/update-dns-routing-with-amazon-route-53.html) describes the same pattern and the same catch: a rollback waits for DNS caches.

Weights also do steady work. [What does Hotstar do when a CDN or a server struggles?](/sessions/video-streaming/10-steer-between-cdns) shows JioHotstar keeping at least about 5% of traffic on each working CDN, so its caches stay warm and its DNS paths stay in use, ready to take load back at once. The same reasoning applies to a standby region: a small nonzero weight keeps it exercised by real traffic, which an idle failover region is not.

::: check Route 53 answers 20 lookups with the secondary and 80 with the primary. Each client that got the secondary sends 5 searches; each that got the primary sends 50. What share of searches reaches the secondary?
20 × 5 = 100 searches at the secondary and 80 × 50 = 4,000 at the primary, so 100 ÷ 4,100, about 2.4%, from 20% of the lookups. Route 53 still split the lookups exactly 20/80; the clients decided the rest.
:::

::: check You set 50/50 between two regions. In one minute only two resolvers ask: a big ISP's, with 40,000 searches behind it that minute, and an office's, with 200. What can the two dashboards show for that minute?
Each resolver gets one answer for the whole minute. If both draw the same region, it gets all 40,200 searches and the other gets none. If they split, the region the ISP's resolver drew gets about 99.5%. No outcome shows 50/50. Over many minutes and many resolvers, the average moves toward 50/50.
:::

::: check The new index in us-west-2 (weight 10) starts returning wrong results, and you set its weight to 0 at once. Why do some shoppers still get it for a while, and when could Route 53 send new lookups there again?
Route 53 takes up to about a minute to spread the change to all its servers ([AWS](https://docs.aws.amazon.com/Route53/latest/DeveloperGuide/resource-record-sets-editing.html)). Resolvers keep the answer they already hold until its 60 s TTL runs out, browsers keep their own copies, and apps keep reusing open connections to the secondary ALB, so the canary drains over a couple of minutes or more, not instantly. And a zero-weighted record still gets answers if every record with a weight above 0 turns unhealthy and it is healthy itself, or has no health check of any kind. The faster fix is to roll the index back inside us-west-2, which helps everyone already there at once.
:::
