---
title: "How long should resolvers keep your DNS answers?"

actors: [{id: users, label: "Users", icon: user}, {id: resolver, label: "Resolver", icon: dns}, {id: r53, label: "Route 53", icon: dns}, {id: alb, label: "ALB", icon: lb}]
focus: resolver
---

:::: beat
At the end of the class, the lecturer traced one lookup for `stripe.com` from the root down, and three numbers came back in the same few lines of output. Each is a **TTL** (time to live): how many seconds a copy of that answer may be kept before it expires and has to be fetched again.

::: fig One lookup, three TTLs
| Answer | TTL in seconds | About |
|---|---|---|
| Stripe's addresses | 60 | one minute |
| `.com`'s referral to Stripe's name servers | 172,800 | two days |
| The list of root servers | 513,248 | six days |
:::

::: predict
Why would one lookup mix a minute and six days? And who picked each number?
:::
::::

## Who sets each number

:::: beat
Every DNS record carries a TTL, and whoever publishes the record sets it.

- **A zone's owner sets its own records.** Stripe put 60 seconds on the addresses the lecturer got (students in India got 30, which [Why does dig show a different TTL every time you run it?](./09-ttl-countdown) explains), and 43,200 seconds (12 hours) on its own copy of its name server list.
- **A parent sets the delegations it publishes.** A **referral** is the parent's answer that says which servers hold a zone. Verisign, which runs `.com`, gives every `.com` referral two days. The root zone gives its referral to `.com` two days too, and its list of root servers 518,400 seconds, six days.
- **A resolver keeps each answer for that answer's TTL**, counting down. A **resolver** is the server that looks names up for users and caches the answers, such as your ISP's or Google's 8.8.8.8.

So the 513,248 wasn't six days exactly, as the class read it. It was what was left of the root zone's 518,400 in a cache of Cloudflare's resolver, 1.1.1.1, which had most likely fetched the list about 86 minutes earlier: 5.9 days to go.

::: fig
```seq
users -> resolver: api.example.com?
resolver -> r53: api.example.com?
r53 --> resolver: 198.51.100.10, TTL 60
resolver --> users: 198.51.100.10
gap
users -> resolver: another shopper, 20 s later
resolver --> users: from cache, 40 s left
ok resolver: Route 53 not asked
```
:::
::::

Two corrections. A resolver keeps each answer for that answer's own TTL; the lecturer said several times that it keeps the address for 60 seconds, which was only this record's TTL. And name servers don't cache their own zones; they hold them. The 48 hours for `.com` and the 24 to 48 for `example.com`'s name servers, which the lecturer described as those servers caching, are TTLs on referrals that resolvers keep, and his own board put them inside the resolver's cache. (His "cached for four days" near the end was a slip: six days for the root list, two for `.com`.)

Copies live at every layer, in the browser, the operating system, the home router and the resolver, each normally kept no longer than the answer's remaining TTL (a cache may drop a copy sooner, and some software keeps one longer); [Where does the browser look for amazon.com's address first?](/sessions/application-layer/03-dns-caches) walks through them. The layer that matters most here is the resolver, because it is shared. The class's example: two people on the same ISP, and the second one's lookup skips the walk entirely, because the ISP's resolver fetched the answer seconds earlier. One big resolver can serve millions of users, so a TTL you set once decides how long all of them may see an old answer.

## What a short TTL buys, and what it costs

:::: beat
A short TTL buys speed of change. Once a change has reached all your name servers (Route 53 normally takes under a minute), the last cached copy of the old answer disappears at most one TTL later, at every resolver that respects it. That is why a load balancer's name has a 60-second TTL, which AWS fixes. An ALB (AWS Application Load Balancer) is a set of nodes that AWS adds and replaces as traffic changes, and it updates the name's addresses each time, as [How do you point a name at a balancer whose IPs keep changing?](./06-alias-records) explains. "These IP addresses of the load balancers, they change more often," the lecturer said; a resolver holding old node addresses for an hour would keep sending users to nodes that are gone.

::: fig
```seq
alb -> alb: AWS adds a node
note r53: answer now has the new node
users -> resolver: api.example.com?
resolver --> users: old copy, 35 s left
gap
resolver -> r53: copy expired, ask again
r53 --> resolver: new node set, TTL 60
```
:::
::::

:::: beat
What it costs:

- **More queries reach your DNS host.** A busy resolver asks about once per TTL for each name. With 10,000 busy resolvers, a 60-second TTL means about 14.4 million queries a day; at Route 53's standard rate of USD 0.40 per million, about USD 5.80 a day. A 1-second TTL means 60 times as many. Alias queries to AWS resources, such as an ALB, are free ([pricing](https://aws.amazon.com/route53/pricing/)).
- **More users wait for a lookup.** When a copy expires, the next user behind that resolver waits while it asks again: one round trip to your name servers if the resolver still has the referral to them, more if that expired too.
- **More dependence on your DNS host.** If all your name servers stop answering, a name with a 60-second TTL starts failing within about a minute for most users, while with a day-long TTL, users whose copies haven't expired yet keep working, for up to a day. Some resolvers serve an expired copy when the name servers don't answer ([RFC 8767](https://www.rfc-editor.org/rfc/rfc8767.html)), which softens this, but you can't count on it.

A long TTL is the reverse on every line.

::: fig Short or long
| | 60 seconds | One day |
|---|---|---|
| A change reaches everyone | Within a minute | Within a day |
| Queries to your DNS host | Many | Few |
| Users waiting on a lookup | Often | Rarely |
| Your name servers go down | Failures within a minute | Unexpired copies keep working, up to a day |
:::
::::

> A TTL trades how fast a change reaches everyone against how often everyone has to ask, so the records you expect to change get short ones.

The 60-second clock is **expiry**: the copy's time runs out and the next lookup fetches a fresh one. **Eviction** is a full cache throwing something out to make room. Expiry is the only **invalidation**, retiring an out-of-date copy, that DNS has: nothing tells resolvers to drop an answer early, so once it is handed out, you can't recall it, and it may be kept until its TTL ends. The lecturer called the clock "cache invalidation or eviction". The caching units cover both: [What could go wrong if cached copies just expire?](/sessions/caching-sharding/06-expiry) and [What do you throw out when the cache is full?](/sessions/caching-sharding/04-the-cache-is-full-what-do).

## What real sites choose

:::: beat
After class the lecturer looked up a few real names. The class mostly saw countdowns from resolver caches; the table gives the configured values, read from each site's own name servers on 23 December 2026 (for the blog, the highest value the class saw, most likely its full setting).

::: fig
<Board src="/boards/L08/ttl-tour.jpg" at="2:21:40" caption="news.ycombinator.com at a TTL of 1. www.airbnb.com: a CNAME with 2,440 seconds left, a second CNAME at 38, then Akamai edge addresses at 20." />
:::

| Name | TTL | What it points at |
|---|---|---|
| `news.ycombinator.com` | 1 | One address |
| An ALB behind a Route 53 alias | 60, fixed by AWS | Nodes that change with traffic |
| `hotstar.com` | 60 | Its four addresses |
| A personal blog | 1,800 | A small site's hosting |
| `www.airbnb.com` | 3,600 (the class saw 2,440 left) | A CNAME into Akamai's CDN, whose addresses carry 20 |
| `stripe.com`'s name servers, Stripe's copy | 43,200 | Four Route 53 servers |
| Any `.com` referral | 172,800 | The domain's name servers |
| The root server list | 518,400 | Thirteen root identities |
::::

Airbnb shows the pattern. The name people type is a **CNAME**, a record that says "ask about that other name instead", and it points at a name, not an address, so it rarely needs to change and can be kept for an hour. The steering happens at the end of the chain, where Akamai's records last 20 seconds and Akamai picks which edge server each user gets ([When is a CDN worth paying for?](/sessions/caching-sharding/02-cdn-worth-it)). Short TTLs go on the record that changes; the stable names above it keep long ones.

Hacker News sits at the other end. The lecturer read its 1-second TTL as aiming for a near-instant switch to a standby machine if its one server dies; he said himself he hadn't checked, so treat it as his guess. What a 1-second TTL certainly means: every busy resolver that honours it asks Hacker News's name servers about once a second instead of once a minute, and a quieter resolver almost always finds its copy expired, so its users wait on a fresh lookup. Software on the user's side may not follow it anyway: Chrome treats a successful lookup in its own cache as fresh for at least 60 seconds, whatever the TTL ([Chromium source](https://chromium.googlesource.com/chromium/src/+/main/net/dns/host_resolver_manager_job.cc)).

## Planning a change around the TTL

:::: beat
A TTL looks backwards: a copy fetched just before you lower it still carries the old, long TTL. So lower it at least one old TTL before a planned change, make the change, and raise it again afterwards. Keep the old server running for a while after the switch, because some apps and devices keep answers longer than the TTL allows. [Where does the browser look for amazon.com's address first?](/sessions/application-layer/03-dns-caches) works one move through in its first check.

::: fig A move at 22:00, TTL 14,400 (four hours)
```strip
[day before] *lower TTL to 300
[18:00] the lower TTL must be live by now
[22:00] switch the address
[about 22:06] every old copy has expired; the next lookup gets the new address
[next day] raise TTL again
```
:::
::::

Some TTLs aren't yours to lower. The `.com` referral stays at two days whatever you do, which is why moving DNS hosts needs an overlap ([Why keep GoDaddy and move only your DNS to Route 53?](./07-move-only-dns)), and an alias to an ALB stays at 60 seconds. For an unplanned change, a region failing, the TTL is only one of three clocks, with the health check and connections that stay open; [Why do shoppers still get errors after Route 53 fails over?](/sessions/failover-and-layers/03-failover-delay) adds them up.

::: check Your API's ALB sits behind a Route 53 alias record. A teammate wants to cut its TTL to 5 seconds so failover is faster. What happens?
They can't. For an alias to a load balancer, Route 53 answers with the balancer's own TTL, 60 seconds, and the record has no TTL to edit. Even if they could, failover would still wait on the health check that notices the failure and on clients that keep using connections they already have open, which no TTL touches.
:::

::: check A record's TTL is 14,400 seconds. You lower it to 300 at 20:00 and move the server at 22:00. Until when can users still reach the old server through a resolver that respects TTLs?
Until about 23:59. A resolver that fetched the record at 19:59, a minute before you lowered it, got the old TTL of four hours and keeps that copy until 23:59, long after the move. Lowering it at 18:00 or earlier would have meant every such copy expired by 22:00, and the new 300 would have moved everyone behind such resolvers within five minutes of the switch.
:::

::: check `news.ycombinator.com` has a TTL of 1 second. Name two costs of that, and one problem it doesn't solve.
Costs: busy resolvers ask its name servers about every second, so query volume (and any per-query bill) is far higher than with 60; users wait on lookups more often; and if the name servers become unreachable, the name starts failing within seconds, because hardly any resolver holds a live copy. It doesn't solve open connections: a browser already connected to a dead server keeps trying it until the connection fails, whatever the TTL. Nor does it beat software with its own floor, such as Chrome's 60 seconds.
:::
