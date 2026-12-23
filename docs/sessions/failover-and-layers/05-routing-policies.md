---
title: "Which Route 53 routing policy fits which job?"

actors: [{id: users, label: "Users", icon: user}, {id: resolver, label: "Resolver", icon: dns}, {id: r53, label: "Route 53", icon: dns}, {id: use1, label: "us-east-1", icon: dc}, {id: aps1, label: "ap-south-1", icon: dc}, {id: euc1, label: "eu-central-1", icon: dc}]
focus: r53
---

:::: beat
The lecturer's example startup has little money and no investors, so everything runs in one AWS **region**: us-east-1, in N. Virginia. A region is one of AWS's geographic areas, such as ap-south-1 in Mumbai, each with its own data centres.

Then the product goes international, with customers in London, Madrid, Lagos, São Paulo, San Francisco, Colombo, Sydney and Tokyo. Every search they make travels to Virginia and back, and one from Sydney crosses the world.

::: fig
<Board src="/boards/L09/policy-simple.jpg" at="0:52:10" caption="The class's routing-policy map, Simple tab: one fixed answer, no checks. Every city's lookup gets us-east-1, Bengaluru's included." />
:::

::: predict
The company now runs regions in us-east-1, eu-central-1 (Frankfurt) and ap-south-1 (Mumbai). Which routing policy fits each need: send every user to the region that answers them fastest; send Europeans to Frankfurt by rule; move a few cities at the edge of Mumbai's area to a neighbouring region without moving whole countries?
:::
::::

## Simple, failover and weighted

Each record in a Route 53 **hosted zone** (its container for one domain's records) has a **routing policy**: the rule Route 53 uses to pick which record's value to return when a query arrives. Several records can share one name, here `api.example.com`, each pointing at one region's ALB (Application Load Balancer); the policy decides which one each lookup gets.

- **Simple** is the default: one record, one answer, no checks. A simple record can hold several addresses; Route 53 returns all of them in random order and checks none of them ([AWS](https://docs.aws.amazon.com/Route53/latest/DeveloperGuide/routing-policy-simple.html)). This is where the startup begins: cheap, but every user goes to us-east-1, and if it dies, DNS keeps sending everyone there.
- **Failover** has a primary and a secondary, and nobody reaches the secondary until the primary is unhealthy. On the class's map, the lecturer failed the primary and every arc swung to the secondary, then swung back once the primary recovered; in practice cached answers and reused connections delay both swings. [How does Route 53 learn that a whole region is down?](/sessions/failover-and-layers/02-region-down) and [Why do shoppers still get errors after Route 53 fails over?](/sessions/failover-and-layers/03-failover-delay) cover both.
- **Weighted** shares lookups between records in proportion to their weights. It suits canary releases and moving between regions, and it splits lookups, not requests: [Why doesn't a 90/10 weight split requests 90/10?](/sessions/failover-and-layers/04-weighted-split)

None of these three looks at where the user is. The next three do.

## Latency: the region that answers fastest

:::: beat
Companies that run many regions (the class named Google, Booking and JioHotstar) want each user served by the region nearest in network terms. **Latency-based routing** does that. You create one record per region, and for each query Route 53 answers with the region that has the lowest measured network latency from the user's network ([AWS](https://docs.aws.amazon.com/Route53/latest/DeveloperGuide/routing-policy-latency.html)). Latency here means network round-trip time: how long a packet takes to get there and back.

On the class's map, San Francisco goes to us-west-2 (Oregon), São Paulo to us-east-1 rather than Oregon, and Mumbai, Delhi and Bengaluru to ap-south-1.

::: fig
<Board src="/boards/L09/policy-latency.jpg" at="0:59:30" caption="Latency tab: lowest measured network latency wins. The red arrows compare São Paulo's two US regions; the readout shows São Paulo → us-east-1 at 120 ms." />
:::
::::

The lecturer stressed that this "is not on geographical basis", and that's right: the nearest region on a map can be slower, because cables and network routes don't follow the map.

What gets measured is network latency between users' networks and AWS Regions, collected by AWS over time. It is not how fast your servers work, though the lecturer suggested "maybe this server is processing things faster". Two consequences, both from AWS:

- The data reflects traffic to AWS's own data centres, so for servers outside AWS it can be well off.
- Answers shift as networks change: a user sent to Oregon this week might go to Singapore next week.

:::: beat
Health matters here too. Give each latency record a health check, or set **Evaluate Target Health** on each alias record (Route 53 reading the ALB's own view of its servers), and Route 53 skips a region with nothing healthy for the healthy region with the next-best latency ([AWS](https://docs.aws.amazon.com/Route53/latest/DeveloperGuide/dns-failover-complex-configs.html)).

If ap-south-1 fails, its users go to whichever healthy region measures next fastest for them. With these three regions, that is most likely Frankfurt for users in India. The lecturer said they would all go to us-east-1, which happens only if us-east-1 is the healthy region that measures next fastest.

::: fig
```seq
users -> resolver: api.example.com? (from Mumbai)
resolver -> r53: api.example.com?
r53 -> r53: fastest from here: ap-south-1
bad aps1: no healthy servers
r53 --> resolver: eu-central-1, next fastest
resolver --> users: eu-central-1's ALB
users -> euc1: search
```
:::
::::

## Geolocation: rules by place, with a default

:::: beat
**Geolocation routing** answers by where the query comes from, using rules you write per continent, country or US state ([AWS](https://docs.aws.amazon.com/Route53/latest/DeveloperGuide/routing-policy-geo.html)). The class's rules: India to ap-south-1, Europe to eu-central-1, and everyone else to a **default record**, us-east-1. When rules overlap, the smallest area wins, so a rule for one country beats its continent's.

With health checks, an unhealthy record steps aside for the next larger area that matches, then the default. With the class's rules, if ap-south-1 failed, Indian lookups would go to the default, us-east-1. If every matching record is unhealthy, Route 53 answers with the smallest area's record anyway ([AWS](https://docs.aws.amazon.com/Route53/latest/DeveloperGuide/resource-record-sets-values-geo-alias.html)).

The default matters. Bangkok matches no rule, so it gets us-east-1. The lecturer's reasoning: if only 1% of your users are in Japan, a deployment in a Japanese region may not be worth its cost, and they can live with some extra milliseconds. (He said "an entire availability zone in Japan" and "EU East one"; he meant a Japanese region and us-east-1. An availability zone is one of the separate data-centre groups inside a region.)

Without a default, a lookup that matches no rule gets no answer at all, and the name doesn't resolve for that user. The same happens to lookups from addresses Route 53 can't place, which exist even if your rules cover all seven continents.

::: fig
<Board src="/boards/L09/policy-geolocation.jpg" at="1:01:20" caption="Geolocation tab: country and continent rules decide. India → ap-south-1, Europe → eu-central-1, Default → us-east-1. Bangkok (TH) matches no rule, so it gets the default." />
:::
::::

### Rules DNS can't enforce

The lecturer's main reason for geolocation was rules set by governments and contracts. **Data residency** means rules on where data may be stored or processed; India's term is data localisation.

- **RBI's payment data rule.** Since 2018, the Reserve Bank of India has required payment system operators to store payment data only on systems in India ([RBI FAQ](https://www.rbi.org.in/Scripts/FAQView.aspx?Id=130)).
- **GDPR**, the EU's data protection law, restricts moving the personal data it covers out of the European Economic Area unless the destination or the transfer has an approved safeguard. It governs where personal data goes and on what terms; the lecturer's version, that European traffic "can never go to US East one", is stricter than the law.
- **Sports and media rights.** A streaming service licensed to show a match only in some countries has to keep viewers elsewhere out. AWS lists "limit content to only the locations where you have distribution rights" among geolocation's uses.

But DNS only steers; it doesn't enforce. A traveller, a VPN user or anyone using a resolver abroad can get a different answer. Residency is enforced where data is stored and processed, such as which database holds each user's records. Rights are enforced by the app or CDN checking each request, not by which address a lookup returned.

::: fold What the RBI and GDPR rules allow | exceptions, safeguards
**RBI.** Cross-border payments are the exception: their foreign part may be stored abroad, and a copy of their domestic part too, if required. Processing abroad is allowed, but the data must then be deleted there and brought back within one business day or 24 hours, whichever is earlier ([RBI FAQ](https://www.rbi.org.in/Scripts/FAQView.aspx?Id=130)).

**GDPR.** A transfer out of the EEA needs an adequacy decision for the destination, a safeguard such as standard contractual clauses, or one of a few narrow exceptions ([European Commission](https://commission.europa.eu/law/law-topic/data-protection/international-dimension-data-protection/rules-international-data-transfers_en)). Since July 2023, US companies certified under the EU-US Data Privacy Framework count as adequate ([European Commission](https://commission.europa.eu/law/law-topic/data-protection/international-dimension-data-protection/eu-us-data-transfers_en)).
:::

## Geoproximity: nearest, with a border you can move

:::: beat
**Geoproximity routing** sends each query to the nearest of your resources by distance, and lets you give each record a **bias** from -99 to 99 that grows or shrinks its area ([AWS](https://docs.aws.amazon.com/Route53/latest/DeveloperGuide/routing-policy-geoproximity.html)). Geolocation draws borders along countries; geoproximity draws them by distance, and lets you move them. (It works as an ordinary record policy in any hosted zone; only its map view needs Route 53's Traffic Flow editor.)

Route 53 compares biased distances: actual distance × (1 − bias ÷ 100). A bias of +50 halves a region's distance; −50 makes it count as 1.5 times as far.

In class, the lecturer shrank ap-south-1 until it served only Bengaluru, Delhi and Dubai, then grew it until Tokyo joined. Numbers show how. The class's map had no Tokyo region, so Tokyo's nearest was Singapore (ap-southeast-1), about 5,300 km away; Mumbai is about 6,700 km away.

::: fig Tokyo between two regions; Singapore stays at 5,310 km
| Bias on ap-south-1 | Mumbai counts as | Tokyo goes to |
|---|---|---|
| 0 | 6,720 km | Singapore |
| +20 | 5,380 km | Singapore |
| +25 | 5,040 km | Mumbai |
:::
::::

Push the bias to +99 and Mumbai counts as 1% of its real distance, so it wins almost everywhere. Only users very close to another region stay there: Singapore is about 3,900 km from Mumbai, so users within about 40 km of Singapore still go to Singapore. The lecturer said Mumbai could be grown to cover the whole world; at +99 it covers nearly all of it.

That is the lecturer's use: shifting load smoothly across regional borders, a few cities at a time. AWS adds a caution: when many users live near a border, a small change in bias can move a lot of traffic at once, so change it in small steps.

## Choosing, and combining

The three location policies share one blind spot: Route 53 sees the resolver that asks, not the user, unless the resolver passes on a shortened form of the user's address with EDNS Client Subnet. A user of a resolver far from home is placed where the resolver is; [What do you control when you buy a domain?](/sessions/application-layer/05-buying-a-domain) covers this limit in "DNS as the first traffic split".

> Each routing policy answers one question about a lookup; pick the policy whose question matches your problem.

:::: beat
::: fig Which policy for which job
| Policy | The question it answers | Choose it when |
|---|---|---|
| Simple | Where is the service? | One region, no failover |
| Failover | Is the primary healthy? | A standby region (active-passive) |
| Weighted | What share of lookups goes where? | Canary releases, blue-green, moving regions |
| Latency | Which region is fastest from this network, as AWS measures it? | Global users, speed first |
| Geolocation | Which country or continent is this? | Rules by place; always add a default |
| Geoproximity | Which region is nearest, after bias? | Moving borders between regions gradually |
:::

Policies combine. An alias record can point at other records in the same zone, so you can build a tree: latency alias records pick the region, and each points at failover or weighted records inside that region. Turn on Evaluate Target Health on every alias in the tree, including those that point at a balancer, and give the plain records underneath health checks; then Route 53 backs out of a branch that has nothing healthy and tries the region with the next-best latency ([AWS](https://docs.aws.amazon.com/Route53/latest/DeveloperGuide/dns-failover-complex-configs.html)).
::::

::: fold The policies the class skipped | multivalue, IP-based, AZ-affinity
The class stopped at geoproximity. The console offers three more ([AWS](https://docs.aws.amazon.com/Route53/latest/DeveloperGuide/routing-policy.html)).

**Multivalue answer** returns every healthy record, up to eight, picking a random eight for each resolver when there are more. A client whose first address fails can try another. Unlike a simple record with several addresses, each value can have a health check; if none is healthy, Route 53 returns up to eight unhealthy ones anyway. AWS says plainly that it "isn't a substitute for a load balancer".

**IP-based** lets you upload address ranges (CIDR blocks) and map each to an endpoint, for example to send one ISP's users to the region its network reaches best. It matches the resolver's address, or the client subnet if one is sent.

**AZ-affinity** only helps lookups made from inside AWS, through a VPC's resolver: it prefers a record for the asker's own availability zone, then falls back to wider areas up to a global record. Lookups from the internet match only the global record, and get no answer if there isn't one.
:::

::: check Your geolocation rules send India to ap-south-1 and Europe to eu-central-1. A customer from Berlin opens your app on holiday in Goa, on hotel Wi-Fi whose ISP runs an Indian resolver. Which region serves her, and is her data still in Europe?
ap-south-1. Route 53 places the lookup by the resolver (or a client subnet, if one is sent), which is in India; it knows nothing of her nationality or her account. Whether her data stays in Europe depends on where her records are stored and processed: if the Mumbai servers read her records from Frankfurt, her data is processed in India anyway. Had she used a VPN whose DNS lookups also went through a resolver in Germany, she would get eu-central-1. DNS steers; the app's data design enforces.
:::

::: check Your geolocation records cover India and Europe, and you forget the default record. What happens to a shopper in Bangkok whose Thai ISP's resolver asks, and to one whose resolver's address Route 53 can't place?
Both get no answer, so `api.example.com` doesn't resolve for them and the app shows a connection error. A default record (the class's us-east-1) catches every lookup that matches no rule, including addresses Route 53 can't place.
:::

::: check Dubai is about 1,940 km from Mumbai and 4,840 km from Frankfurt. Can a negative bias on ap-south-1 alone move Dubai's lookups to eu-central-1?
No. At −99, Mumbai counts as 1,940 × 1.99 ≈ 3,860 km, still nearer than Frankfurt's 4,840. That fits the class's map, where the shrunken ap-south-1 still kept Dubai. You'd also need a positive bias on eu-central-1, about +21 or more (4,840 × 0.79 ≈ 3,820 km), and that pulls other cities toward Frankfurt too. A geolocation rule for the United Arab Emirates is the precise tool for moving one country.
:::
