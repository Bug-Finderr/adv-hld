---
title: "Interview angle"
order: 1
---

# Interview angle

When a design puts a load balancer in front of servers, say these out loud without being asked:

1. **How clients find the balancer.** For an ALB, by a name, never by copied addresses: a Route 53 alias (at the bare domain or below it) or a CNAME below it, so DNS follows the balancer as AWS changes its nodes.
2. **What you will watch.** P50 and P99 latency per backend, requests in flight, and error rate. Not the average.
3. **What you will do when one server lags.** Find the cause before touching the balancing algorithm.
4. **How long DNS answers live.** Short TTLs on records that steer traffic, long ones on names that rarely change, and which TTLs you can't set at all.

::: details "Round robin sends every server the same traffic, but one of them is drowning. What's going on?"
**Arrivals are equal, work isn't: the slow server holds more requests open at once. Find out why before changing the algorithm.**

- **What the numbers say:** A, B and C each receive 100 searches a second, yet C has 20 in flight against 5 each on A and B. In flight means sent by the balancer and not yet seen to end, including requests waiting in C's queue.
- **Why:** at equal arrival rates, a server that keeps more in flight over time is keeping each request longer. If the 20 against 5 holds steady, C takes about four times as long per search ([Why does the slow server hold four times as many requests?](/sessions/uneven-load-lab/04-in-flight) works it out).
- **Don't swap the algorithm first.** It can hide the cause (a bad build on C that the deploy then rolls to A and B), spread a shared problem (a slowing database) onto A and B, or miss it entirely (sticky sessions keep a heavy client on C whatever the algorithm says).
- **Measure, with A and B as the control group:** P50 and P99, in flight, errors and timeouts per backend; C's CPU, memory, garbage-collection pauses, disk and network; which clients and kinds of query reach C; how fast C's database and cache answer it; what changed on C.
- **Then decide.** If C is broken, fix C. If C is simply slower and must stay, an algorithm that watches in-flight counts sends it less: [Which backend should get the next request?](/sessions/uneven-load-lab/06-next-turn)
:::

::: details "Why do you track P99 instead of the average?"
**The average hides the slow tail, and users meet the tail far more often than 1% of the time.**

- **What P99 is:** sort a window's requests by time; 99% finish within P99, and the slowest 1% take that long or longer.
- **Why the average misleads:** 980 searches at 40 ms and 20 at 400 ms average 47 ms, which reads like noise. P99 is 400 ms, ten times the typical search.
- **Requests, not users:** a shopper who makes 20 searches meets at least one in the slowest 1% about 18% of the time, and 100 searches 63% of the time (1 − 0.99^n, if slow searches strike independently). A page that waits on many servers has the same problem ([The Tail at Scale](https://research.google/pubs/the-tail-at-scale/)).
- **Dashboard traps:** percentiles can't be averaged across servers or minutes; add latency histograms bucket by bucket and read the percentile from the total. A window with few requests gives a noisy P99. Fast errors pull percentiles down, so read P99 beside the error rate.
:::

::: details "How do clients reach your load balancer? Can you give us its IP address?"
**Give them a name. An ALB's addresses change whenever AWS adds or replaces its nodes.**

- **What an ALB is:** a set of nodes, at least one in each availability zone you enable, behind a name in `elb.amazonaws.com` whose answer AWS updates with a 60-second TTL.
- **Copying its addresses into A records** works until AWS replaces a node. Then some clients connect to an address with no node behind it, and new nodes get no traffic through your name.
- **A CNAME** to the ALB's name follows it, but DNS forbids a CNAME at the bare `example.com`.
- **A Route 53 alias** works at the bare domain too. Route 53 looks the ALB up itself and answers with plain A records holding its current addresses. Queries to AWS targets are free, the TTL is the ALB's 60 seconds, and `dig` can't tell it from an A record.
- **An answer can hold several addresses**, and the client picks one. Good clients try the next quickly if the first fails; others hang, which is why a stale record hurts some users and not others.
- **If a partner's firewall needs fixed addresses,** an ALB alone can't give them: [What address should a partner's firewall allow?](/sessions/uneven-load-lab/03-partner-allow-list)
:::

::: details "What TTL would you put on api.example.com?"
**Short where the answer must change quickly, long where it rarely does, and say which ones aren't yours to set.**

- **What short buys:** after a change, the last old copy expires within one TTL at every resolver that respects it.
- **What short costs:** more queries reach the DNS host (billed per query, except aliases to AWS resources), more users wait on a fresh lookup, and if the DNS host goes down, names start failing sooner.
- **This record:** if it is an alias to the ALB, the TTL is 60 seconds, fixed by AWS. Names that point at other names can keep long TTLs, as Airbnb's does: an hour on the name people type, 20 seconds on the CDN records at the end of the chain.
- **A planned move:** lower the TTL at least one old TTL ahead, switch, raise it again, and keep the old server running a while for clients that keep answers too long.
- **During a failover** the TTL is only one of three clocks, with the health check and open connections: [Why do shoppers still get errors after Route 53 fails over?](/sessions/failover-and-layers/03-failover-delay)
:::

::: details "What happens if your DNS provider goes down? How is DNS itself kept up?"
**A managed DNS host gives each zone four names, each served by a worldwide fleet, and cached answers keep working until they expire.**

- **Four names:** Route 53 gives every public hosted zone four name servers. Resolvers pick one and try another on a timeout, so one name's trouble costs a few lookups a little time, not the zone.
- **Each name is a fleet:** its addresses are announced from many locations by anycast. Route 53 serves each of the four from mostly separate locations and gives every zone its own shard of four, so an attack on one customer's names leaves its neighbours at least two that work.
- **Four TLDs:** the names sit under `.com`, `.net`, `.org` and `.co.uk`, so one TLD's outage leaves names under the others reachable. That protects your name servers' names, not your own domain's TLD.
- **If every name fails:** a record with a 60-second TTL starts failing within about a minute; longer TTLs survive while copies last. Some resolvers serve expired copies when name servers don't answer, but you can't count on it.
- **Running your own DNS:** RFC 2182 recommends at least three servers on different networks and in different places, not two machines in one data centre.
:::

::: details "How can 8.8.8.8 be one address all over the world? Would you put your API behind anycast?"
**Many sites announce the same address, and each router keeps its best route. It suits short exchanges, not load-aware balancing or long connections.**

- **Unicast** is one address, one place. **Anycast** announces the same address from many sites over BGP; routing, not the server, decides which site each packet reaches, usually but not always the nearest on a map.
- **Where it's used:** the 13 root server names, TLD servers, managed DNS such as Route 53, public resolvers, CDNs and AWS Global Accelerator's two static addresses.
- **Limits:** it doesn't see load, so a busy site keeps its users until routes change. A route change mid-connection can send TCP packets to a site with no record of the connection, which resets it. A site that dies while still announcing its route swallows its catchment's traffic until the route is withdrawn.
- **For an API:** short requests over a provider that runs anycast well, such as a CDN or Global Accelerator, are fine. For long-lived connections such as WebSockets, hand each client a unicast address for one site, through DNS steering or a first short request.
:::

::: details "We want Route 53's features. Should we transfer the domain from GoDaddy too?"
**No. Change the name servers at GoDaddy and leave the registration where it is.**

- **GoDaddy wears two hats:** registrar (ownership, billing, renewal) and DNS host (answering lookups). They are joined only by the list of name servers the `.com` registry publishes for your domain.
- **NS delegation:** create a hosted zone, then replace GoDaddy's name servers with Route 53's four at GoDaddy. From then on the `.com` servers refer resolvers to Route 53.
- **Why not transfer:** the registrar is never asked during a lookup, so moving it changes who bills you, not who answers. The name may belong to founders or legal, sit at a corporate registrar with a registry lock, and a transfer takes days and, under ICANN's rules in December 2026, can be refused within 60 days of registration or the last transfer.
- **With live traffic:** copy every record first, MX and TXT included, keep both hosts identical, and expect resolvers to keep the old `.com` referral for up to two days.
- **Keep paying GoDaddy:** if the registration lapses, the name stops leading to Route 53 however healthy the hosted zone is.
:::

::: details Twist: "Set the TTL to 1 second, so failover is instant."
**It doesn't make failover instant, and it makes every lookup costlier.**

- **You may not be able to:** an alias to an ALB always answers with the ALB's 60 seconds.
- **The other clocks:** the health check has to notice the failure first, open connections keep going to the old place, and some software keeps answers longer than the TTL; Chrome keeps a successful lookup for at least 60 seconds.
- **The costs:** every busy resolver that honours it asks about once a second, users wait on lookups far more often, and if the name servers become unreachable the name fails within seconds.
- **What helps instead:** health-checked failover records, a TTL around 60 seconds, and clients that reconnect when a request fails: [Why do shoppers still get errors after Route 53 fails over?](/sessions/failover-and-layers/03-failover-delay)
:::

::: details Twist: "Every backend's P99 looks fine, but the product page, which calls 30 services, is slow."
**The page waits for its slowest call, so the tails of 30 calls add up.**

- **The arithmetic:** if each call independently has a 1% chance of being slower than its own P99, a page meets at least one such call 1 − 0.99^30 ≈ 26% of the time.
- **Measure the page itself:** track the page's own P99, not only each backend's.
- **Shrink the exposure:** fewer calls on the path the user waits for, calls in parallel rather than one after another, and timeouts on each.
- **Cut the tail directly:** The Tail at Scale describes hedged requests: when a reply is late, send the same read to another replica and use whichever answers first.
:::
