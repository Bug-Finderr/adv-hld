---
title: "How can one IP address answer from a hundred cities?"

actors: [{id: res1, label: "Resolver 1", icon: dns}, {id: rs1, label: "Root server 1", icon: dns}, {id: rs2, label: "Root server 2", icon: dns}, {id: res2, label: "Resolver 2", icon: dns}]
---

:::: beat
Dial 100 in Delhi and you reach a police control room in Delhi. Dial the same 100 in Mumbai and you reach one in Mumbai. Nobody gave the two cities different numbers; the phone network sends each call to the nearest room. The lecturer's other example was the toll-free pizza number of the past: one number, and your order reached the nearest outlet.

The class's real case is a **root server**, one of the servers at the top of DNS that tell resolvers who answers for `.com`, `.in` and the rest. `f.root-servers.net` is one of the 13 root server names, and it has one IPv4 address, 192.5.5.241. Resolvers, the servers that look names up for their users, in Tokyo, Amsterdam and New York all send their questions to that address, and each reaches a different machine, usually a nearby one. The figure follows two of them: Resolver 1 in Tokyo and Resolver 2 in Amsterdam.

::: fig
```seq
res1 -> rs1: to 192.5.5.241: com?
rs1 --> res1: ask the .com servers
res2 -> rs2: to 192.5.5.241: com?
rs2 --> res2: ask the .com servers
note rs1,rs2: same address, two cities
```
:::

::: predict
Both resolvers sent their packets to the same address. How did they end up at different machines, and who made that choice?
:::
::::

> With anycast, many sites announce the same address, and internet routing, not the server, decides which site each packet reaches.

## One address, many places

:::: beat
Normally an address leads to one place. That is **unicast**: one address, one network interface, wherever it sits. **Anycast** gives the same address to many sites at once ([RFC 4786](https://www.rfc-editor.org/rfc/rfc4786.html)). Every F-root site holds 192.5.5.241 and answers as if it were the only one.

The choice happens in routing. Networks tell each other which blocks of addresses they can deliver to, using **BGP** (Border Gateway Protocol), the protocol that holds the internet's networks together. Many F-root sites each announce the block holding 192.5.5.241, so a router hears several routes to it and keeps one. Its operator's policy comes first. Among routes the policy treats as equal, the shortest wins, usually the one that crosses the fewest networks. (An operator can pad its route to make it look longer on purpose.) Hop by hop, as in [How does a packet find a server it has never heard of?](/sessions/network-fundamentals/06-hop-by-hop), each packet follows those choices to one site.

::: fig What a router in Tokyo might hold for 192.5.5.241 (illustrative)
| Route to the block | Networks to cross | Kept? |
|---|---|---|
| Towards the Tokyo site | 2 | Yes, the shortest |
| Towards the Singapore site | 3 | No |
| Towards the Amsterdam site | 5 | No |
:::
::::

So "nearest" means nearest as routing sees it: often the closest site on a map, but not always. A cheap transit deal can make a far site look shorter, and two users in one city on different ISPs can reach different sites. Like the phone network, the servers don't choose; the network in between does. In the lecturer's words, "every replica for a given root letter advertises the exact same IP addresses".

How many replicas: in December 2026 the root server system had 2,058 instances, run by 12 organisations under 13 names ([root-servers.org](https://root-servers.org/)). The lecturer said "well over 1,000 instances", which holds, and "dozens of thousands of physical servers", a figure no operator publishes. [How does a resolver find amazon.com's address?](/sessions/application-layer/04-dns-hierarchy) covers the roots themselves.

## The class's proof: ask who answered

:::: beat
Normal answers look the same from every site, so the class asked a special question. A DNS question has a class; nearly all use IN, for internet. The old CHAOS class is reused for questions about the server itself, and `hostname.bind` asks the server that answers to name itself ([RFC 4892](https://www.rfc-editor.org/rfc/rfc4892.html)).

The lecturer, in Europe, ran it against `f.root-servers.net` and got `AMS.cf.f.root-servers.org`: Amsterdam. Students in Bengaluru ran the same command and got `BLR`. Same server name, two sites.

::: fig
<Board src="/boards/L08/chaos-amsterdam.jpg" at="2:07:20" caption="The CHAOS hostname.bind query to f.root-servers.net, answered by the Amsterdam instance. The lecturer read out this answer at 2:04:42." />
:::
::::

On 23 December 2026 the same question from a laptop in India got `BOM.cf.f.root-servers.org`, Mumbai. The answer proves which instance answered that one question. It doesn't prove the next question goes there too: RFC 4892 itself warns that two queries to one address may reach different servers. The fold at the end has the commands.

## Where anycast is used

Anywhere a service wants one fixed address that is close to everyone:

- **The 13 root server names.** Each name's addresses are announced from many sites, which is how 13 names cover the world.
- **TLD servers**, which answer for a top-level domain such as `.com`. The class noted that `.com`'s servers work the same way. Verisign, which runs `.com` and `.net`, announces `b.gtld-servers.net` over BGP from small sites it hosts inside other networks ([Verisign](https://www.verisign.com/what-we-do/regional-internet-resolution-service/)).
- **Managed DNS.** Route 53 answers from "a global anycast network" ([Route 53 FAQ](https://aws.amazon.com/route53/faqs/)), so each of your zone's four names has addresses served from many locations ([Why does Route 53 give every zone four name servers?](./04-four-name-servers)). Cloudflare's DNS does the same.
- **Public resolvers.** 1.1.1.1 and 8.8.8.8 are each one address served from many sites. Each site is several machines, which matters when you read `dig` output in [Why does dig show a different TTL every time you run it?](./09-ttl-countdown)
- **CDNs**, which bring cached content close to users ([When is a CDN worth paying for?](/sessions/caching-sharding/02-cdn-worth-it)).
- **AWS Global Accelerator**, which gives you two static anycast IPv4 addresses in front of your load balancers ([AWS](https://docs.aws.amazon.com/global-accelerator/latest/dg/introduction-how-it-works.html)). [What address should a partner's firewall allow?](/sessions/uneven-load-lab/03-partner-allow-list) weighs it for partners that allow-list addresses.

## What anycast can't do

**It doesn't see load.** A site's **catchment**, the networks whose best route leads to it, stays the same however busy the site gets. Mumbai on a cricket final night keeps its users; load alone never moves them. They move only when routes change, because the operator changes what Mumbai announces or a network along the way changes its own routes. RFC 4786 says plainly that balancing load between anycast sites "is typically difficult to achieve" ([§3.1](https://www.rfc-editor.org/rfc/rfc4786.html#section-3.1)).

**A route change can break a connection.** TCP keeps a connection's state on the one machine at each end ([What does "connection established" actually mean?](/sessions/network-fundamentals/08-connection-state)). If routes shift mid-connection and the next packets reach a different site, that site has never heard of the connection. It resets the connection or drops its packets, and the connection breaks ([RFC 7094 §3.1](https://www.rfc-editor.org/rfc/rfc7094.html#section-3.1)). A typical DNS question and answer over UDP is one small packet each way, done in milliseconds, so a route change rarely lands in the middle of one. That is why anycast suits DNS so well ([RFC 4786 §4.1](https://www.rfc-editor.org/rfc/rfc4786.html#section-4.1)). Routes change rarely enough that CDNs run TCP over anycast too; the longer a connection lives, the more it is exposed.

:::: beat
**A broken site can keep its traffic.** If a site's DNS service dies while its routers still announce the address, packets from its catchment keep arriving there and get no answer. So operators tie the announcement to the service's health: a failed site withdraws its route ([RFC 4786 §4.4.1](https://www.rfc-editor.org/rfc/rfc4786.html#section-4.4.1)). Even then, routers around the world need time to agree on the new best routes; in AWS's tests, such events caused about 5 minutes of disruption ([AWS, 2014](https://aws.amazon.com/blogs/architecture/a-case-study-in-global-fault-isolation/)).

::: fig When one site fails
```seq
res1 -> rs1: com?
bad rs1: service down, route still announced
res1 -x rs1: com? (retry)
note rs1: route withdrawn
res1 -> rs2: com?
rs2 --> res1: ask the .com servers
```
:::

**The address doesn't say who answered.** Every site replies from the same address. To learn which site you reached, you need an identity question such as `hostname.bind`.
::::

## Anycast or DNS steering?

:::: beat
Both send users to different places, from opposite ends. DNS steering hands different addresses to different resolvers: Route 53 picks each answer by a routing policy, such as the asker's location or measured latency ([Which Route 53 routing policy fits which job?](/sessions/failover-and-layers/05-routing-policies)). Anycast hands everyone the same address and lets routing decide where it leads.

::: fig DNS steering or anycast
| | DNS steering | Anycast |
|---|---|---|
| Who chooses | The authoritative server, per lookup | Routers, per packet |
| What differs between users | The address in the answer | Where one address leads |
| Moves users when | Health checks or weights change; cached answers then take about one TTL (their time to live) to expire, and some clients keep them longer | Routes change, plus seconds to minutes for routers to agree |
| Knows about the user | The resolver's address, sometimes part of the user's | Nothing; it only follows routes |
| Sees server load | Only through health checks | No |
:::

Big services use both. Route 53's own name servers are anycast, and the answers they give can still depend on who asks. When one of the class's shoppers looks up `api.example.com`, anycast carries the resolver's question to a nearby Route 53 location, and a routing policy picks which ALB (AWS's Application Load Balancer) the reply's addresses belong to.
::::

::: fold See which copy answers you | dig, nslookup, CHAOS
On macOS or Linux:

```sh
dig +short CHAOS TXT hostname.bind @192.5.5.241
dig +short CHAOS TXT hostname.bind @193.0.14.129
dig +short CHAOS TXT id.server @1.1.1.1
```

On Windows:

```sh
nslookup -class=chaos -type=txt hostname.bind 192.5.5.241
nslookup -class=chaos -type=txt hostname.bind 193.0.14.129
nslookup -class=chaos -type=txt id.server 1.1.1.1
```

192.5.5.241 is F-root's IPv4 address and 193.0.14.129 is K-root's. Asking by name instead may go over IPv6, a different address with its own routes. `id.server` is the newer, software-neutral spelling of the same question; not every server answers both. Run from a laptop in India on 23 December 2026:

| Asked | Answer | Site |
|---|---|---|
| F-root | `BOM.cf.f.root-servers.org` | Mumbai |
| K-root | `ns1.in-mai.k.ripe.net` | Mangalore |
| 1.1.1.1 | `maa03` | Chennai |

One laptop, three operators, three nearby sites. The codes are city codes: BOM is Mumbai, MAA is Chennai. [root-servers.org](https://root-servers.org/) lists every root site with these names. Your results depend on your network and will change. What this proves: which site answered each of these questions. What it can't: that your resolver's own queries, which leave from the resolver's network rather than yours, reach the same sites.
:::

::: check On a cricket final night, an anycast DNS provider's Mumbai site runs hot while its Chennai site is quiet. Why doesn't anycast move some Mumbai users to Chennai by itself?
Routing decides who reaches which site, and routers know routes, not load. Mumbai's catchment stays the same however busy it gets. Users move only when routes change: the operator can withdraw or lengthen Mumbai's route for some networks, or a network along the way can change its own routes, and then routers need time to agree on the new best routes. Load-aware choices need something that measures load, such as DNS steering with health checks or a load balancer.
:::

::: check A team serves a long-lived WebSocket chat from five cities behind one anycast address, with no shared connection state. Users report disconnects at random moments, more on long sessions. What is happening?
When a route somewhere on the internet changes, packets of an open TCP connection can start reaching a different site. That site has no record of the connection, so it resets it or drops its packets. Short exchanges such as DNS rarely notice; a session open for hours is far more likely to see a route change, which fits the pattern here. To confirm it, log which site served each connection before it dropped. A common fix is to keep long connections off anycast: hand each client a unicast address for one site, through DNS steering or a short first request over anycast that replies with the address to connect to.
:::

::: check Your laptop asks F-root for `hostname.bind` and gets `BOM`. Does that show your resolver's root queries go to Mumbai?
No. The answer names the site that received your laptop's packet. Your resolver, say 8.8.8.8, sends its own queries from its own network, which can have different routes and reach a different site. And even your next query could land elsewhere, as RFC 4892 warns. The test shows which site answered one query at one moment.
:::
