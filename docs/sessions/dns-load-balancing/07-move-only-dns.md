---
title: "Why keep GoDaddy and move only your DNS to Route 53?"

actors: [{id: owner, label: "Domain owner", icon: user}, {id: registrar, label: "Registrar", icon: app}, {id: registry, label: "Registry", icon: app}, {id: auth, label: "Authoritative server", icon: dns}, {id: r53, label: "Route 53", icon: dns}, {id: resolver, label: "Resolver", icon: dns}]
focus: registrar
---

:::: beat
A startup's founders bought `example.com` on GoDaddy years ago, long before there was a platform team. Today the shop's search API, `api.example.com`, runs behind an AWS load balancer, and the team wants two things GoDaddy's dashboard doesn't give them: the bare `example.com` answering with the balancer's current addresses, and a way to send 10% of users to a new release first. Someone proposes moving the whole domain to AWS. Someone else says only the DNS needs to move.

::: fig
```seq
resolver -> registry: api.example.com?
registry --> resolver: ask GoDaddy's servers
resolver -> auth: api.example.com?
auth --> resolver: 198.51.100.10, fixed
note registrar: not asked
```
:::

::: predict
What is the least you have to change at GoDaddy to get Route 53's features? And what would moving the whole domain add?
:::
::::

## GoDaddy wears two hats

:::: beat
Three parties do the work behind a domain, as [What do you control when you buy a domain?](/sessions/application-layer/05-buying-a-domain) explains. A **registry** runs a top-level domain: Verisign runs `.com` and its servers. A **registrar** such as GoDaddy sells names and passes each registration to the registry. A **DNS host** runs the **authoritative servers**, the servers that hold a domain's records and answer lookups for it with authority.

The lecturer's point is that GoDaddy plays two of those roles at once, by default:

- **Registrar: ownership and billing.** GoDaddy records that you hold `example.com`, takes the yearly renewal fee, and registers the name with the `.com` registry. Stop paying and the registration lapses; within weeks the name can go to auction or be released, and someone else can end up owning it.
- **DNS host: answering lookups.** GoDaddy also keeps your **zone**, the file of all your domain's records, on its own authoritative servers, named like `ns01.domaincontrol.com` and `ns02.domaincontrol.com`, and gives you a panel to edit basic records: A records, which hold an address, and CNAMEs, which point one name at another.

::: fig
<Board src="/boards/L08/godaddy-two-hats.jpg" at="1:54:20" caption="GoDaddy's two hats: registrar (ownership and billing) and authoritative DNS provider (answering lookups) on domaincontrol.com. Below, before and after delegation: the .com entry first points at GoDaddy's servers, then at Route 53's." />
:::
::::

The two hats are separate jobs that happen to share one account. What joins them is a single entry at the registry: for `example.com`, the names of the servers that answer for it. Change that list and the second hat goes to another company, while the first stays where it is.

> The registrar keeps the name registered and tells the registry which servers answer for it; lookups then go to those servers, never to the registrar.

## When GoDaddy's DNS is enough, and when it isn't

:::: beat
For a personal blog or a static site, GoDaddy's built-in servers work perfectly well, the lecturer said. The site barely changes, traffic is light, and nobody needs DNS to make choices: one A record pointing at one host's IPv4 address does the job for years.

A busy service asks more of DNS than one fixed answer. Route 53, AWS's DNS host, is what the lecturer called "smart DNS": its answer can depend on weights, health checks or where the question comes from. The class's reasons for wanting it:

- **A balancer whose addresses change.** An ALB (AWS Application Load Balancer) is a set of nodes that AWS adds and replaces as traffic changes, so its addresses change too, and A records copied into GoDaddy go stale. Route 53's **alias record** points at the ALB itself and follows it, even at the bare `example.com`. A CNAME at any DNS host, pointing `api.example.com` at the ALB's AWS name, follows it too, but a CNAME can't sit on the bare name. [How do you point a name at a balancer whose IPs keep changing?](./06-alias-records) has the details.
- **A canary.** The class's example: JioHotstar rolls a new feature out to 10% of its users first, a **canary** release. Route 53's weighted records answer 90% of lookups with the current deployment and 10% with the new one. Weights split lookups, not users or requests, so the share that reaches the new release can be far from 10%; [Why doesn't a 90/10 weight split requests 90/10?](/sessions/failover-and-layers/04-weighted-split) works out why. (A canary for a single feature is more often a switch inside the app; DNS weights fit when the whole deployment differs, such as a new region or a new version of the stack.)
- **Failover.** Route 53 can stop handing out a region's address when its health check fails, as [How does Route 53 learn that a whole region is down?](/sessions/failover-and-layers/02-region-down) shows.
- **Latency or location routing.** Users in different places get different regions; [Which Route 53 routing policy fits which job?](/sessions/failover-and-layers/05-routing-policies) compares the options.

::: fig What the answer has to do
| Need | The answer must | In Route 53 |
|---|---|---|
| A blog on one host | Stay the same for years | A record; any DNS host can do this |
| Follow an ALB | Change when AWS changes the nodes | Alias record (a CNAME works below the bare name) |
| A 10% canary | Differ between lookups | Weighted records |
| Skip a dead region | Change when a health check fails | Failover records with health checks |
| Send users to a near region | Depend on where the question comes from | Latency, geolocation, geoproximity |
:::
::::

The lecturer's list was about GoDaddy's basic DNS. Other DNS hosts with steering, such as Cloudflare or NS1, would serve as well, and some offer records that follow any hostname even at the bare name, such as Cloudflare's CNAME flattening. What ties this class to Route 53 is the rest of its stack on AWS: Route 53's alias records follow AWS resources directly, and their queries are free.

## Why not move the registration too?

:::: beat
The lecturer's next question: if Route 53 is the better DNS host, why not transfer the whole domain to AWS and keep everything in one place? Route 53 sells names too, so you could. His answer: "You don't gain anything by moving your domain registrar."

- **The registrar is never on the lookup path.** A resolver (the server that looks names up for users and caches the answers) asks the `.com` servers, which the registry runs, and then the domain's DNS host. Nobody asks the registrar anything during a lookup. Moving the registration changes who bills you, not who answers or how fast.
- **Someone else owns the name.** Founders, marketing or legal often bought it years ago, and renewal, billing and legal disputes stay with those teams. Large companies keep their names at corporate registrars (the transcript's "mark monitor" is MarkMonitor, one of them) and add a **registry lock**: the registry refuses changes, including to the name servers, until an extra manual check with the registrar confirms them ([Verisign](https://www.verisign.com/resources/registrar-resources/registry-lock)). That guards against hijacking, where an attacker points a domain's name servers at their own.
- **A transfer is slow and can be blocked.** The two registrars hand the name over through the registry, which can take days, and the rules let a registrar refuse a transfer for weeks after some changes, such as a new registration.

::: fig
```strip
[asked on a lookup] Resolver -> .com servers (registry) -> DNS host
[never asked] Registrar
> moving the registration changes who bills you, not who answers
```
:::
::::

ICANN only writes those rules; the registrars and the registry do the work, and 60 days is a lock that applies in some cases, not how long a transfer takes. The class said a transfer means you "need to talk to ICANN, which takes 60 days". Even AWS's own guide for a domain that's in use lists moving the registration as an optional late step, after the DNS has moved.

::: fold Transfer rules in detail | ICANN, 60 days, 30 days
The old registrar has five days to object to a transfer before the registry approves it anyway. ICANN's [Transfer Policy](https://www.icann.org/resources/pages/transfer-policy-2024-02-21-en), as it stood in December 2026, also lets a registrar refuse a transfer within 60 days of the name's registration or its last transfer, and requires a 60-day transfer lock after the registered holder changes, unless the holder opted out first.

ICANN adopted changes in June 2026 that, once they take effect, set the first two windows at 30 days and drop the lock after a change of holder. Check the current policy before planning around a number.
:::

## NS delegation: the one change you make

:::: beat
What the lecturer recommended instead is **NS delegation** (name server delegation): keep the registration where it is and change only the list of name servers it publishes.

In Route 53 you create a **hosted zone** for `example.com`, AWS's name for a zone, and add your records. Route 53 gives the zone four name servers ([Why does Route 53 give every zone four name servers?](./04-four-name-servers)). At GoDaddy you replace the `domaincontrol.com` names with those four, and GoDaddy sends the change to the `.com` registry. The steps are in [What do you control when you buy a domain?](/sessions/application-layer/05-buying-a-domain); here what matters is who does what.

::: fig One-time setup
```seq
owner -> r53: create zone, add records
r53 --> owner: your 4 name servers
owner -> registrar: use these 4 servers
registrar -> registry: update example.com
note registrar: billing, renewal stay here
note auth: no longer asked
```
:::
::::

:::: beat
From then on, every lookup that misses the caches goes the new way. The `.com` servers refer resolvers to Route 53, and GoDaddy's DNS table is ignored; GoDaddy's [help page](https://www.godaddy.com/en/help/edit-my-domain-nameservers-664) says that with your own name servers set, the zone lives with your new DNS provider, not in your GoDaddy account. GoDaddy keeps the registration and the bill; Route 53 answers with the ALB's current address.

The lecturer's analogy: GoDaddy is the phone carrier you pay once a year to keep your business number. Route 53 is a smart receptionist. NS delegation keeps the number on GoDaddy's bill while telling the phone network, `.com`, to put every call through to Route 53's receptionist instead of GoDaddy's basic answering machine.

::: fig Every later lookup
```seq
resolver -> registry: example.com?
registry --> resolver: ask Route 53's 4 servers
resolver -> r53: api.example.com?
r53 --> resolver: 198.51.100.10, TTL 60
note auth: not asked
note registrar: not asked
```
:::
::::

The analogy has one limit worth knowing. A phone network forwards calls; `.com` forwards nothing. It tells the resolver which servers to ask, and the resolver asks them itself, then caches that referral, so the next lookup for any name in `example.com` skips `.com` altogether.

::: fold Moving a domain that already has traffic | NS TTL, overlap, rollback
On a quiet domain the switch is the whole job. On a busy one it isn't instant, because resolvers have cached the old delegation. The `.com` referral carries a **TTL** (time to live: how many seconds a copy may be kept) of 172,800 seconds, two days, set by the registry, not by you. A resolver that fetched it just before the switch can keep sending questions to GoDaddy's servers for up to two days, so the old answers have to stay right for that long. What GoDaddy's servers answer in that time is up to GoDaddy, and its help page says the zone is no longer in your account once you switch, so ask the old host before you switch how long it keeps serving the zone. AWS's guide for [a domain that's in use](https://docs.aws.amazon.com/Route53/latest/DeveloperGuide/migrate-dns-domain-in-use.html) is built around the two days:

1. **Copy every record first**, ideally as a zone file exported from the old host, except the old host's own NS and SOA records: Route 53 creates its own, and its zone-file import skips those. Include MX and TXT: without the MX record, mail to your domain can go astray or bounce while the website works fine, so nobody notices for a day.
2. **Lower the NS records' TTL** in Route 53's zone, and in the old host's zone if it lets you (AWS suggests 60 to 900 seconds). Each zone keeps its own copy of its NS records, apart from the `.com` referral, and resolvers may use either; [Why does dig show a different TTL every time you run it?](./09-ttl-countdown) shows both in one trace. If the domain uses **DNSSEC** (signatures that let resolvers check an answer is genuine), also remove its **DS record** (the registry's pointer to the zone's signing key) now. AWS's guide says signing can't be on at two providers at the same time, so resolvers must stop expecting the old host's signatures before the switch. Then wait out the old TTLs, two days for the referral.
3. **Switch the name servers** at GoDaddy, and change nothing in either zone during the overlap, so a resolver on either side gets the same answers.
4. **Watch traffic**, email included. If it slows or stops, AWS says to put the old name servers back first, then find what went wrong. Resolvers that cached the new `.com` referral may keep asking Route 53 for up to two days, so fix Route 53's records too.
5. **Raise the NS TTL again** (AWS suggests 172,800) once traffic looks right.

With DNSSEC, the last step is to turn on signing in Route 53 and publish its new DS record, once traffic has settled. AWS's guide gives the details.
:::

::: check A month after the switch, GoDaddy's DNS servers go down for an hour. GoDaddy's account pages keep working. What do shoppers notice?
Nothing. Every resolver that has picked up the new delegation asks Route 53, so GoDaddy's DNS servers are no longer on any lookup path. GoDaddy still wears only the registrar hat for `example.com`, and that hat is used for renewals and name server changes, not for answering lookups.
:::

::: check The card on the company's GoDaddy account expires, and nobody renews `example.com`. Route 53's hosted zone is untouched. What breaks?
Possibly everything. When a registration lapses, the registrar can point the name at its own parking servers, or the registry can drop it from the `.com` zone, and either way resolvers stop being sent to Route 53, though every record is still there. Within weeks the name can go to auction or be released, and someone else can end up owning it. The registrar hat is what keeps the name in the `.com` zone at all.
:::

::: check A teammate says Route 53's weighted routing only works if AWS is the registrar, so the domain should be transferred first. What's wrong with that plan?
Weighted routing needs Route 53 to be the DNS host, nothing more, and NS delegation does that with one change at GoDaddy plus the wait for caches. A transfer adds days of work, can be refused within 60 days of the name's registration or last transfer, and puts nothing new on the lookup path.
:::
