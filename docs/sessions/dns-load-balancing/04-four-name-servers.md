---
title: "Why does Route 53 give every zone four name servers?"

actors: [{id: resolver, label: "Resolver", icon: dns}, {id: tld, label: "TLD server", icon: dns}, {id: auth1, label: "Authoritative server 1", icon: dns}, {id: auth2, label: "Authoritative server 2", icon: dns}]
focus: resolver
---

:::: beat
You create a **hosted zone** for `example.com` in Route 53. A hosted zone is AWS's name for a zone: all the DNS records of one domain ([What decides where a search goes before the load balancer?](./03-before-the-balancer) introduced it). Before you add a single record, Route 53 shows you four names:

- `ns-423.awsdns-52.com`
- `ns-705.awsdns-24.net`
- `ns-1087.awsdns-07.org`
- `ns-1882.awsdns-43.co.uk`

These are your zone's **authoritative servers**: the servers that hold its records and answer for it. The lecturer calls them authoritative name servers. Each name ends in a different **top-level domain** (TLD), the last part of a name: `.com`, `.net`, `.org` and `.co.uk` (strictly, `.co.uk` sits inside `.uk`, but AWS counts it as the fourth).

::: fig
<Board src="/boards/L08/name-servers.jpg" at="0:54:10" caption="The four names, each top-level domain highlighted. At right, one name drawn as a fleet spread over a world map. The board's ns.423 and the corrected 1887 are slips for ns-423 and 1882." />
:::

::: predict
Are these four machines? And why spread them over four TLDs when one would look simpler?
:::
::::

> Each of the four names is a global fleet, not one machine, and the four are kept apart so that one failure leaves the others answering.

## A name, not a box

The word "server" misleads, the lecturer warned. `ns-423.awsdns-52.com` is not one machine in a data centre. It is a logical endpoint: a name with one IPv4 and one IPv6 address behind it, answered by Route 53 servers spread across the world. A **resolver**, the server that looks names up for its users and caches the answers (your ISP's, or Google's 8.8.8.8), sends its question to that address and usually reaches a nearby Route 53 location. How one address can lead to many places is the next unit, [How can one IP address answer from a hundred cities?](./05-anycast-routing)

:::: beat
All four names hold your whole zone. When you change a record, Route 53 copies the change to all its locations, normally within 60 seconds ([Route 53 FAQ](https://aws.amazon.com/route53/faqs/)). The class drew this as a pool of name servers that all read one hosted zone.

Route 53 also writes the four names into your zone itself, as its **NS record** (name server record), next to an **SOA record** that holds the zone's settings. AWS advises leaving both alone ([AWS](https://docs.aws.amazon.com/Route53/latest/DeveloperGuide/SOA-NSrecords.html)). AWS calls the four a **delegation set**; this site says name server set.

::: fig
<Board src="/boards/L08/route53-ns-pool.jpg" at="0:57:40" caption="A query for api.example.com reaches a pool of name servers that all read the same hosted zone. The board lists three of the zone's four names." />
:::
::::

Compare a small company that runs its own DNS. It might rent two virtual machines and call them `ns1` and `ns2`. There a name really is a box. Two is the floor: DNS and registration rules require at least two servers per zone, and RFC 2182 recommends three, on different networks and in different places, so that one failure can't take them all ([RFC 2182 §3.1, §5](https://www.rfc-editor.org/rfc/rfc2182.html#section-5)). A managed DNS host such as Route 53 or Cloudflare turns each name into a fleet instead.

That holds for every customer: Route 53 serves every public zone from locations around the world, and you don't choose them. The lecturer said an India-only service such as Swiggy could keep its DNS servers in India alone. A company running its own servers could do that; on Route 53 the question doesn't arise, and an Indian resolver usually reaches a nearby location anyway.

## How a resolver uses the four

:::: beat
When a resolver asks a `.com` server about `example.com`, the reply is a **referral**: "I don't hold that zone; ask these servers", listing all four names.

The resolver then picks one. Most favour whichever has answered fastest before; AWS found in 2014 that about 80% of resolvers did, while others picked at random ([AWS](https://aws.amazon.com/blogs/architecture/a-case-study-in-global-fault-isolation/)). If the one it picked doesn't reply in time, it asks another.

::: fig
```seq
resolver -> tld: example.com?
tld --> resolver: ask these 4 servers
resolver -x auth1: api.example.com?
note resolver: no reply: try the next
resolver -> auth2: api.example.com?
auth2 --> resolver: ALB's address, TTL 60
```
:::
::::

So one name's trouble costs a resolver a timeout, not the zone. Resolvers still try every name now and then, but send more of their questions to the fast ones, so a slow name soon gets few ([RFC 9199 §3.1.1](https://www.rfc-editor.org/rfc/rfc9199.html#section-3.1.1)). It is the same idea as several backends behind a load balancer, except that the client, here the resolver, does the failing over.

The answer in the figure is the address of the class's ALB, AWS's Application Load Balancer. Its **TTL** (time to live) is how many seconds the resolver may keep it; [How do you point a name at a balancer whose IPs keep changing?](./06-alias-records) explains why a balancer's address gets only 60.

## Why four top-level domains?

The reason is availability, and it starts with a gap in the referral. (The lecturer promised it at 0:49:30 and didn't come back to it.)

A referral names servers; it doesn't always carry their addresses. The `.com` servers' referral for `example.com` carries the address of the `.com` name only, as **glue**: an address sent along with a referral. (The glue fold in [How does a resolver find amazon.com's address?](/sessions/application-layer/04-dns-hierarchy) shows the same pattern for Amazon.)

So to find the address of `ns-705.awsdns-24.net`, a resolver has to go through the `.net` servers. Each of your four names leans on a different TLD's servers. If one TLD's servers stopped answering, a resolver with nothing cached couldn't look up the name under it, but it could still look up the other three.

The [Route 53 FAQ](https://aws.amazon.com/route53/faqs/) gives availability as the reason, and AWS spelled it out in [a 2014 post](https://aws.amazon.com/blogs/architecture/a-case-study-in-global-fault-isolation/): the four TLDs have three operators, since Verisign runs both `.com` and `.net`, so during any one operator's outage at least two of your four names keep working.

:::: beat
The same post describes a second layer. AWS calls all its name servers under one TLD a **stripe**: a `.com` stripe, a `.net` stripe, a `.org` stripe and a `.co.uk` stripe. Every zone gets one name from each stripe. Each Route 53 location typically serves only one stripe, so your four names are answered from four different sets of locations.

That covers failures that have nothing to do with TLDs. If the network path from a resolver to its nearest location breaks, or a bad software release stops a location answering, the other three names usually lead somewhere else. Some locations serve more than one stripe, so this cuts the shared failures rather than ruling them out. AWS rolls out software one stripe at a time for the same reason.

::: fig What one failure takes out, for example.com (each location serving one stripe)
| Failure | Names a resolver can still use |
|---|---|
| The `.org` servers stop answering, nothing cached | The `.com`, `.net` and `.co.uk` names |
| The path to the nearest `.net`-stripe location breaks | The other three, from other locations |
| A bad Route 53 release reaches one stripe | The three stripes it hasn't reached |
| The `.com` servers stop answering | Only those it already knows from cache: the referral to `example.com` itself comes from `.com` |
:::
::::

The last row is the limit. Four TLDs protect the names of your servers, not your own domain's TLD. A resolver that cached `.com`'s referral earlier can keep using it for up to two days; [How long should resolvers keep your DNS answers?](./08-choose-a-ttl) explains where that number comes from.

::: fold Why your four aren't your neighbour's four | shuffle sharding
Route 53 hosts millions of zones. If they all shared the same four names, an attack that floods one customer's name servers would hit every customer.

Instead, AWS arranged its capacity into 2,048 virtual name servers and gives every domain a **shuffle shard** of four of them, with no domain sharing more than two with any other ([AWS Builders' Library](https://aws.amazon.com/builders-library/workload-isolation-using-shuffle-sharding/)). When an attacker floods one domain, its four virtual servers take the hit. Any neighbour shares at most two of them, so it keeps at least two that are fine, and its resolvers move there.

That is why your numbers look random: they are your shard. A company with many domains that wants the same four names on all of them, for example to give them its own branded name server names, can ask for a **reusable delegation set**, which is shared on purpose ([Route 53 FAQ](https://aws.amazon.com/route53/faqs/)).
:::

## Copy all four, exactly

The four names only matter once the `.com` registry, which runs the `.com` servers, lists them for your domain. At your registrar, the company you bought the domain from, you replace the old name servers with all four. [What do you control when you buy a domain?](/sessions/application-layer/05-buying-a-domain) has the steps, and [Why keep GoDaddy and move only your DNS to Route 53?](./07-move-only-dns) has the reasons for moving only the DNS hosting. Listing only two would still work, but a resolver starting from the `.com` referral would then have two names to fall back on instead of four.

The class's four names aren't made up. They are Stripe's real set: in the class's `dig +trace stripe.com` at 2:11:19, the `.com` servers referred the trace to exactly these four, "across four independent top level domains", as the lecturer read it. The class borrowed them for its `example.com`; a real new zone would get its own four. [Why does dig show a different TTL every time you run it?](./09-ttl-countdown) reads that trace line by line.

::: check At noon, `ns-1087.awsdns-07.org` stops answering everywhere. The other three are fine. What do users of `example.com` notice?
Almost nothing. A resolver that picks that name waits for its timeout, then asks one of the other three, so a few lookups take a little longer. Resolvers then send it fewer questions until it recovers. Anyone holding a cached answer isn't affected at all, and nothing is lost, because all four hold the whole zone.
:::

::: check Your zone is `example.in`, hosted on Route 53 with the same four names. Verisign's `.com` and `.net` servers go down, and a resolver has nothing cached. Can it still find `api.example.in`?
Yes. The `.in` servers, which Verisign doesn't run, still refer it to all four names. It can't look up the `.com` and `.net` names, but `.org` and `.co.uk` still answer, so it reaches `ns-1087.awsdns-07.org` or `ns-1882.awsdns-43.co.uk` and gets the answer, a little slower. For `example.com` the same outage would stop new lookups, because the referral itself comes from `.com`.
:::

::: check A startup runs its own DNS on two virtual machines, `ns1` and `ns2`, both in one Mumbai data centre. What is the weakness, and how do Route 53's four avoid it?
One power cut or network failure in that data centre takes out both, and the zone stops answering once cached copies expire. RFC 2182 asks for servers on different networks and in different places, three for most zones. Route 53's four names are each a global fleet, sit under four TLDs with three operators, and are mostly served from different sets of locations, so one failed site, network path, release or TLD leaves some of them answering.
:::
