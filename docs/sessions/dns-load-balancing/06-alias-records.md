---
title: "How do you point a name at a balancer whose IPs keep changing?"

actors: [browser, {id: resolver, label: "Resolver", icon: dns}, {id: r53, label: "Route 53", icon: dns}, {id: alb, label: "ALB", icon: lb}]
focus: r53
---

:::: beat
The class's searches go through an ALB, AWS's Application Load Balancer, over Backend A, B and C. Now imagine an earlier version of that setup, when `example.com`'s DNS still lived at GoDaddy, where the domain was bought.

In March, someone on the team ran `dig`, a command-line tool that asks DNS a question and prints the answer, on the ALB's AWS name, `search-alb-1234567890.us-east-1.elb.amazonaws.com`. It gave two addresses, 198.51.100.10 and 203.0.113.11. They typed both into GoDaddy as A records (address records) for `api.example.com`. Searches worked for months.

Then, on sale night, some shoppers' searches hang and time out. Others work. Nobody touched DNS.

::: fig
```seq
browser -> resolver: api.example.com?
resolver --> browser: 198.51.100.10, 203.0.113.11
browser -x alb: connect 198.51.100.10
bad alb: no node there any more
browser -> alb: connect 203.0.113.11
```
:::

::: predict
What should the record for `api.example.com` hold instead: newer addresses, a name, or something else?
:::
::::

> Point the name at the balancer's name, never at its addresses; a Route 53 alias does that and still answers with plain addresses.

## Why an ALB's addresses change

:::: beat
An **ALB** is a layer 7 balancer: it reads each HTTP request and picks a backend for it. It is not one machine. It is a set of **nodes**, at least one in each **availability zone** (AZ) you enable, and an ALB needs two or more AZs. An AZ is one or more data centres inside an AWS region with their own power and network; [Why keep a standby copy in a second region?](/sessions/failover-and-layers/01-standby-region) covers regions and AZs.

What AWS gives you is a name in `elb.amazonaws.com`, not addresses. As traffic changes, AWS scales the balancer, adding and replacing nodes, and updates that name's answer to point at the current nodes. The answer carries a TTL (time to live, how long a resolver may keep it) of 60 seconds, so that addresses "can be remapped quickly in response to changing traffic" ([ELB docs](https://docs.aws.amazon.com/elasticloadbalancing/latest/userguide/how-elastic-load-balancing-works.html#request-routing)). The lecturer's words: the load balancer "automatically adds and removes nodes with new IP addresses during traffic spikes".

::: fig What the A records held, and what the ALB had become
```strip
[GoDaddy A records, March] 198.51.100.10 | 203.0.113.11
[ALB nodes, sale night] !198.51.100.10 | 203.0.113.11 | *203.0.113.21 | *203.0.113.22
> one copied address now leads nowhere; the two new nodes aren't in the record at all
```
:::
::::

So the March copy went stale on the night it mattered most. Traffic grew, AWS replaced one node and added two, and the static record kept handing out an address with no node behind it. A released address goes back to AWS and can later belong to someone else's server. The two new nodes, meanwhile, got only the traffic that arrived through the ALB's own name.

Ports have nothing to do with it. An A record holds only an address, and the ALB's port is set by its **listener**, the rule for which port and protocol it accepts (443 for HTTPS), whatever happens to its nodes. The lecturer said at 1:49:42 that a restarted application might come back on a different port; that happens to processes on one machine, but it isn't why an ALB's addresses change.

## A, CNAME or alias?

:::: beat
An **A record** is an address record: a name and an IPv4 address (AAAA holds IPv6). It is not short for "alias", as the lecturer said at 0:40:42. It holds whatever you typed, which is exactly the March problem.

A **CNAME** (canonical name record) points one name at another: "ask about that name instead". The class's example made `docs.example.com` a nickname for `docs-lb.example.com`. A CNAME from `api.example.com` to the ALB's name would follow every change, because resolvers look the ALB's name up fresh each time their copy expires. There are two catches. A CNAME can't sit at the **zone apex**, the bare `example.com` (the table in [What do you control when you buy a domain?](/sessions/application-layer/05-buying-a-domain) explains why). And the resolver has a second name to look up, as [How does a resolver find amazon.com's address?](/sessions/application-layer/04-dns-hierarchy) shows in its section on aliases.

An **alias record** is Route 53's own extension to DNS. You store the target, such as the ALB, and when a query arrives, Route 53 looks the target up itself and answers with plain A records holding its current addresses ([AWS](https://docs.aws.amazon.com/Route53/latest/DeveloperGuide/resource-record-sets-choosing-alias-non-alias.html)).

::: fig
<Board src="/boards/L08/hosted-zone.jpg" at="0:54:50" caption="The class's hosted zone. The api record stores the primary ALB as its target; 198.51.100.10 is the kind of address an answer carries, not what the record holds. The board's CNAME target ends in .net; the lecturer said docs-lb.example.com." />
:::
::::

:::: beat
Follow one lookup. Route 53 holds the alias; the resolver never sees the ALB's AWS name.

::: fig
```seq
browser -> resolver: api.example.com?
resolver -> r53: api.example.com?
r53 -> r53: look up the ALB
r53 --> resolver: 3 A records, TTL 60
resolver --> browser: all three
browser -> alb: connect 203.0.113.11
```
:::

Four things follow from AWS's rules:

- **It works at the apex**, so `example.com` itself can point at the ALB.
- **Queries to AWS targets are free**; standard and CNAME queries are billed ([AWS](https://docs.aws.amazon.com/Route53/latest/DeveloperGuide/resource-record-sets-choosing-alias-non-alias.html#resource-record-sets-choosing-alias-non-alias-comparison)).
- **You can't set its TTL.** The answer takes the target's, 60 seconds for a load balancer ([Route 53 FAQ](https://aws.amazon.com/route53/faqs/)).
- **From outside it looks like an A record.** `dig` shows type A; the alias is visible only in the Route 53 console or API. That is probably why the class treated the two as one.
::::

The catch is the other way round: an alias exists only inside Route 53, and only for AWS targets or another record in the same zone. GoDaddy's DNS can't make one. Some other hosts have their own versions, such as Cloudflare's CNAME flattening. Needing aliases is one reason to move a domain's DNS hosting, as [Why keep GoDaddy and move only your DNS to Route 53?](./07-move-only-dns) explains.

::: fold CNAME or alias, side by side | apex, cost, TTL, dig
| | CNAME | Alias (Route 53) |
|---|---|---|
| Points at | Any name, at any DNS host | Selected AWS resources, or a record of the same type in the same hosted zone |
| At the zone apex | No | Yes, in most cases |
| Answers | The target's name; the resolver looks it up next | The target's records directly: its addresses, for an ALB |
| Matches query types | Every type asked for that name | Only its own type, such as A or AAAA |
| TTL | Yours; the target's own record has its own | The target's; 60 s for a load balancer |
| Route 53 charge | Billed; twice if the target is also in Route 53 | Free for AWS targets |
| `dig` shows | CNAME, then the target's records | The target's type: A or AAAA for an ALB |
| Works outside Route 53 | Yes | No |

Source: AWS's [alias vs CNAME comparison](https://docs.aws.amazon.com/Route53/latest/DeveloperGuide/resource-record-sets-choosing-alias-non-alias.html#resource-record-sets-choosing-alias-non-alias-comparison). For an ALB that serves IPv6 too, you make two alias records with the same name, one A and one AAAA.
:::

## Several addresses in one answer

Amazon's DNS servers "return one or more IP addresses", those of the balancer's nodes, and "the client determines which IP address to use" ([ELB docs](https://docs.aws.amazon.com/elasticloadbalancing/latest/userguide/how-elastic-load-balancing-works.html#request-routing)). Clients differ in how they use the list:

- **Some go one at a time.** They try one address and wait for it to fail before trying the next, or never try the next at all.
- **Some overlap their tries.** Modern browsers start the next attempt after a short delay while the first is still pending; the standard suggests 250 ms as a default ([RFC 8305 §4, §5](https://www.rfc-editor.org/rfc/rfc8305.html#section-4)).

Resolvers and DNS servers may also shuffle the order between answers, so different shoppers start at different nodes.

That difference is why only some shoppers failed on sale night. A client that moves on quickly loses a fraction of a second on the dead address. One that waits out a full connection timeout, or never tries the second address, hangs.

The class saw several addresses live. When the lecturer ran `dig +trace stripe.com`, Stripe's own name servers answered with three A records at a 60-second TTL; students in India got two at 30 seconds. [Why does dig show a different TTL every time you run it?](./09-ttl-countdown) reads why the answers differ. Nothing in a DNS answer says what sits behind the addresses, and an ALB can have more than one node per zone as AWS scales it. At 2:12:19 the lecturer offered "one load balancer node per availability zone" for Stripe's three; that is a guess, as his "might be" signalled.

::: fold Even across nodes, uneven across servers | cross-zone, target groups
An even split across nodes isn't an even split across servers. With **cross-zone balancing**, each node spreads requests over the targets in every AZ; without it, only over those in its own AZ. An ALB always has it on at the balancer level, but you can turn it off for a target group (the set of servers behind one rule). In AWS's own example, DNS sends each of two AZ nodes half the traffic; with cross-zone off, the AZ with 2 targets gives each 25% while the AZ with 8 gives each 6.25% ([ELB docs](https://docs.aws.amazon.com/elasticloadbalancing/latest/userguide/how-elastic-load-balancing-works.html#cross-zone-load-balancing)). [Why can load still be uneven at every layer?](/sessions/failover-and-layers/10-still-uneven) puts that beside the other layers.
:::

## The aliases in the class's design

The class's `api.example.com` uses two alias records in one hosted zone: a primary to the ALB in the main region and a secondary to the ALB in the standby region. Both follow their ALB's nodes as above. Which one Route 53 hands out, and when it switches, is [How does Route 53 learn that a whole region is down?](/sessions/failover-and-layers/02-region-down)

Some clients can't use a name at all, such as a partner whose firewall allows only fixed addresses. An ALB has none to give; [What address should a partner's firewall allow?](/sessions/uneven-load-lab/03-partner-allow-list) covers the fix.

::: check Your `api.example.com` is a CNAME to the ALB's AWS name, and it works. Marketing wants the bare `example.com` to reach the same ALB. Why can't you add a CNAME there, and what do you create instead?
The zone apex must hold the zone's NS and SOA records, and a CNAME can't share its name with any other record, so DNS forbids a CNAME at `example.com`. In Route 53 you create an alias record at the apex, type A (plus a second one of type AAAA if the ALB serves IPv6), with the ALB as its target. Route 53 answers it with the ALB's current addresses, at no query charge.
:::

::: check A teammate runs `dig` on `api.example.com`, sees "A 203.0.113.11" with TTL 60, and says someone typed a fixed A record. How do you check, and where does the 60 come from?
An alias shows as type A in `dig`, so the output can't tell them apart. Look at the record in the Route 53 console or list it with the API, which shows whether it is an alias and its target. If it is an alias to the ALB, the 60 is the load balancer's own TTL: an alias to an AWS resource takes the target's TTL, and you can't change it. But a TTL seen through a resolver may be a countdown, what is left of a longer value, so a typed A record with a TTL of 300 could also show 60; ask a Route 53 name server directly to see the full value.
:::

::: check In the March story, would a shorter TTL on the GoDaddy A records have saved sale night?
No. The TTL only controls how long resolvers keep a copy of the record, and the record itself was wrong: refreshing it every second still hands out 198.51.100.10 and leaves out the new nodes. The fix is to stop storing addresses, with a CNAME to the ALB's name or, at the apex, a Route 53 alias. Once resolvers' copies of the old records expire, new lookups follow the ALB's nodes within about its 60-second TTL, though some clients keep answers longer and open connections stay on the node they reached.
:::
