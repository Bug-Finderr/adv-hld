---
title: "What decides where a search goes before the load balancer?"

actors: [browser, {id: resolver, label: "Resolver", icon: dns}, {id: r53, label: "Route 53", icon: dns}, {id: alb, label: "ALB", icon: lb}, {id: a, label: "Backend A", icon: app}]
focus: r53
---

:::: beat
A shopper's browser sends `GET /search` to `api.example.com`, and the search lands on Backend A. Who decided that? Most people picture one box making the call: the ALB, AWS's Application Load Balancer, choosing between A, B and C. The lecturer called this the "small catch" in that picture. Before the search reaches A, B or C, it has passed through several layers, and each one made a routing decision.

::: fig
```seq
browser -> resolver: api.example.com?
resolver -> r53: api.example.com?
r53 --> resolver: 198.51.100.10
resolver --> browser: 198.51.100.10
browser -> alb: GET /search
alb -> a: GET /search
```
:::

::: predict
How many choices about where this search goes are made before Backend A sees it? Who makes each one?
:::
::::

## One request, several choices

:::: beat
Count the choices from the shopper outward.

1. **DNS**, the Domain Name System that turns names into addresses, picks which addresses the browser may connect to. When a service runs in more than one region, whoever answers the lookup decides which region's balancer this shopper gets. When the answer holds several of that balancer's addresses, the browser picks one of them, as [How do you point a name at a balancer whose IPs keep changing?](./06-alias-records) shows.
2. **Routers** pick the path. Each one sends the packets on to the next hop, as [How does a packet find a server it has never heard of?](/sessions/network-fundamentals/06-hop-by-hop) traces. Where two paths are equally good, many routers split connections between them, keeping each connection on one path.
3. **A layer 4 balancer**, if there is one, picks a server once per connection. It sees addresses and ports, not the request inside.
4. **A layer 7 balancer** such as the ALB reads each HTTP request and picks a server per request. This is the round robin from [Why does one server drown when round robin is fair?](./01-fair-but-slow)

The class's setup has no layer 4 balancer, but many do. Uneven load can start at any of these steps, not only at the last. [What can a balancer see at each layer?](/sessions/failover-and-layers/06-balancer-layers) takes the layers in full; this session stays with the first one.

::: fig Who chooses, and how often
```strip
[DNS] picks a balancer's addresses | once per lookup
[routers] pick a path | at every hop
[layer 4] picks a server | once per connection
[layer 7] picks a server | once per request
> the ALB makes only the last choice
```
:::
::::

## DNS is the first balancer

Before the browser can open a TCP connection to the ALB, it needs the ALB's IP address. People remember names like `api.example.com`; routers move packets by number. DNS turns one into the other, and the server that answers the question decides which addresses the shopper gets. That makes DNS the first load balancer a search meets.

> Before the load balancer picks a server, DNS has already picked the load balancer: the answer to the lookup decides where the shopper can connect.

More than an hour of the class rebuilt DNS from first principles, which [Application layer protocols](/sessions/application-layer/) already covers. Here is each idea in two sentences, with the unit that teaches it.

| Idea | In short |
|---|---|
| Zone | A domain's records are kept together in a **zone**, which the lecturer called a folder: A records hold IPv4 addresses, a CNAME points one name at another name, MX names mail servers, TXT holds text. This zone has nothing to do with an AWS availability zone, as the lecturer warned. Record table: [What do you control when you buy a domain?](/sessions/application-layer/05-buying-a-domain) |
| Resolver | Your browser and operating system hand the lookup to a **recursive resolver**, usually your ISP's (often reached through your home router) or a public one such as Google's 8.8.8.8 or Cloudflare's 1.1.1.1. It does the legwork and keeps the answer for next time. More: [Where does the browser look for amazon.com's address first?](/sessions/application-layer/03-dns-caches) |
| No central table | One directory of every name would carry every lookup on earth, stop every uncached lookup when it failed, and make millions of owners queue to edit it. So the names are split into a hierarchy where each level knows who to ask next. More: [Where does the browser look for amazon.com's address first?](/sessions/application-layer/03-dns-caches) |
| The walk | With nothing cached, the resolver asks a root server, which refers it to the `.com` servers, which refer it to the zone's **authoritative servers**, the ones that hold its records. Only those answer with the address. More: [How does a resolver find amazon.com's address?](/sessions/application-layer/04-dns-hierarchy) |
| Caches | The browser, the operating system, the home router and the resolver may each keep an answer for up to its **TTL** (time to live), a number of seconds that comes with the answer, usually set by the record's owner. Most lookups end at the first cache that has a fresh copy. More: [Where does the browser look for amazon.com's address first?](/sessions/application-layer/03-dns-caches) |

:::: beat
The lecturer pictured the walk as a giant business park: the main gate, the `.com` building's lobby, `example.com`'s reception desk, and finally the room.

::: fig
<Board src="/boards/L08/business-park.jpg" at="1:12:50" caption="The business park: the main gate is the root, the .com lobby the top-level domain (TLD) servers, example.com's reception Route 53, and room 198.51.100.10 the primary ALB. The resolver keeps the answer on a sticky note for its TTL, 60 seconds here." />
:::
::::

## What Route 53 is

:::: beat
**Route 53** is AWS's DNS hosting service. It is an authoritative service: it answers for the zones its customers put on it, from DNS servers all over the world. Route 53 is not a central phone book that everyone on the internet uses. Other domains have their own authoritative servers elsewhere, and resolvers reach Route 53 only for names whose owners host them there. The lecturer called it a central phone book used by everyone on AWS, though the class itself rejected any central directory later the same evening.

A **hosted zone** is AWS's name for a zone on Route 53 ([AWS](https://aws.amazon.com/route53/faqs/)); the class uses one, `example.com`. The lecturer's description: "think of it like a file. It's not a server". You add records to it, such as `www.example.com` and `cdn.example.com`, and Route 53's servers read it to answer.

::: fig
```seq
resolver -> r53: api.example.com?
r53 -> r53: read hosted zone
note r53: pick the answer by policy
r53 --> resolver: 198.51.100.10, TTL 60
```
:::

How can one service answer from everywhere? Each zone gets four name servers, and each name is backed by a worldwide fleet; [Why does Route 53 give every zone four name servers?](./04-four-name-servers) and [How can one IP address answer from a hundred cities?](./05-anycast-routing) explain both halves.
::::

What makes Route 53 "smart DNS", in the lecturer's phrase, is that its answer can depend on who is asking and what it knows: the asker's location, network latency to each AWS region, health checks, or weights. These rules are its **routing policies**, compared in [Which Route 53 routing policy fits which job?](/sessions/failover-and-layers/05-routing-policies)

Latency routing compares AWS regions, not **availability zones** (the separate data-centre groups inside a region), using latency data AWS gathers over time ([AWS](https://docs.aws.amazon.com/Route53/latest/DeveloperGuide/routing-policy-latency.html)); the lecturer described it as choosing between availability zones.

Three more facts the class listed, each worth getting right:

- **It answers for servers anywhere.** An A record can hold any public IPv4 address (an AAAA record holds IPv6), on Google Cloud, in your own data centre or on a laptop at home. AWS says Route 53 "can also be used to route users to infrastructure outside of AWS" ([AWS](https://aws.amazon.com/route53/faqs/)).
- **It hosts mail records; it doesn't carry mail.** An **MX record** tells other mail servers where to deliver mail for `example.com`. Route 53 stores and serves that record; mail servers do the delivery. The lecturer said Route 53 "handles email routing".
- **Private hosted zones** answer only queries from inside the private AWS networks you associate them with, each a **VPC** (virtual private cloud). A record like `db.example.com` can point your servers at a database's private address without anyone outside seeing it ([AWS](https://docs.aws.amazon.com/Route53/latest/DeveloperGuide/hosted-zones-private.html)).

Route 53 also sells domains and runs health checks; this session uses it as a DNS host.

## Back to sale night

:::: beat
The class's setup puts two records for `api.example.com` in one hosted zone, `example.com`: a primary alias pointing at the primary region's ALB and a secondary alias pointing at the standby's. Route 53 answers with the primary's address while that region is healthy. How it learns a region is down, and how long the switch takes, is [How does Route 53 learn that a whole region is down?](/sessions/failover-and-layers/02-region-down) What an alias record is, and why this setup uses one for the ALB, is [How do you point a name at a balancer whose IPs keep changing?](./06-alias-records)

::: fig
```seq
resolver -> r53: api.example.com?
note r53: primary healthy, answer its ALB
r53 --> resolver: 198.51.100.10
resolver --> browser: 198.51.100.10
browser -> alb: GET /search
alb -> a: round robin picks A
```
:::

So by the time a search reaches the ALB, DNS has already chosen the region, and with it the balancer. The ALB's round robin only chooses among A, B and C. The rest of this session looks at that first choice: how DNS answers from everywhere, what it can and can't balance, and how long its answers last.
::::

::: check Your search lands on Backend A. List the choices made on the way, in order, and who made each one.
First DNS: Route 53 answered the lookup with the primary region's ALB, the resolver passed that answer on (or served a copy it already held), and if the answer held several of the ALB's addresses, the browser picked one. Then the routers between you and AWS each chose the next hop. Then the ALB, a layer 7 balancer, chose A for this one request by round robin. The class's setup has no layer 4 balancer; if it had one, it would have chosen a server for the whole connection before the ALB saw anything.
:::

::: check A teammate says: "We moved to Route 53, so now all DNS lookups on the internet go through AWS." Fix the sentence.
Route 53's public DNS servers answer only for the zones hosted on it, such as `example.com`. Lookups for other domains go to whichever authoritative servers those owners chose. Resolvers, such as your ISP's or 8.8.8.8, do the lookups for users and ask whichever servers the hierarchy points to. A correct version: "Lookups for our names now end at Route 53's servers."
:::

::: check Which of these can Route 53 do for `example.com`? (a) Send shoppers in Europe to a European region's ALB. (b) Deliver mail to your team's inboxes. (c) Answer `db.example.com` only for your own servers inside AWS. (d) Point `www` at a server in your own data centre.
(a) Yes, with geolocation routing, which matches the continent or country Route 53 works out from the asker's address. Latency routing would often send Europeans to Europe too, but it picks the region with the lowest measured network latency, so it guarantees nothing about where they land. (b) No: it hosts the MX record that tells mail servers where to deliver, but the mail servers do the delivering. (c) Yes, with a private hosted zone associated with your VPC. (d) Yes: an A record can hold any public IPv4 address, inside AWS or not.
:::
