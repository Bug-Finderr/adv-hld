---
title: "What do you control when you buy a domain?"

actors: [{id: owner, label: "Domain owner", icon: user}, {id: registrar, label: "Registrar", icon: app}, {id: registry, label: "Registry", icon: app}, {id: auth, label: "Authoritative server", icon: dns}, {id: resolver, label: "Resolver", icon: dns}, {id: users, label: "Users", icon: user}]
focus: auth
---

:::: beat
The lecturer asked: you want to buy `example.com`; what is the sequence of events? A student answered: "Go to GoDaddy. Purchase simply. They handle everything." The lecturer called it a very good layman's answer and asked for the engineer's version. (The class's purchase is a thought experiment: `example.com` is [reserved for documentation](https://www.iana.org/domains/reserved) and can't be bought.)

::: fig
```seq
owner -> registrar: buy example.com
registrar -> registry: free? register it
registry --> registrar: yours for a year
users -> resolver: example.com?
resolver -> registry: example.com?
registry --> resolver: no servers listed
bad resolver,users: nothing loads
```
:::

::: predict
You've paid. You type the name into a browser. What loads, and what is still missing?
:::
::::

> Buying a domain rents one entry in a registry's list; your records live on whichever servers that entry names.

## Four parties behind one purchase

:::: beat
GoDaddy runs neither `.com` nor `.in`, the lecturer pointed out; it is a broker that talks to the organisations that do. Four parties are involved. ICANN sets the rules for generic TLDs such as `.com`, and IANA, run by an ICANN affiliate, manages the root zone. The other three do the work:

- A **registry** runs a top-level domain (TLD): the list of every name registered under it, which registrar manages each and until when, and the TLD servers that point resolvers onward. `.com` is run by a private company, Verisign, under a contract with ICANN. `.in` is run by NIXI, the National Internet Exchange of India, a not-for-profit set up under India's IT ministry; names under `gov.in` are reserved for the Indian government.
- A **registrar** such as GoDaddy sells names to the public, keeps your details as the holder, and passes each registration to the registry.
- A **DNS host** runs your **authoritative servers**, the servers that hold your records and answer for your name. The registrar is often your DNS host too, but needn't be.

Amazon Route 53 and Cloudflare are DNS hosts. CloudFront, which the transcript has the lecturer calling a name server provider, is Amazon's CDN (content delivery network).

::: fig Who does what
| Party | Does | Examples |
|---|---|---|
| ICANN and IANA | ICANN sets the rules for generic TLDs and accredits registrars; IANA manages the root zone | Global nonprofits |
| Registry | Runs one TLD's list and its servers | Verisign for `.com`, NIXI for `.in`, the Government of Anguilla for `.ai` |
| Registrar | Sells names, talks to registries | GoDaddy; Route 53 sells names too |
| DNS host | Runs the authoritative servers with your records | The registrar's own, Route 53, Cloudflare |
:::
::::

Money flows up: a registration or renewal normally pays the registry a fee, even when you buy through GoDaddy, and the registrar usually adds its own margin.

::: fold Who can buy .in, the .ai story, how many TLDs | NIXI, Anguilla, IANA
**Buying `.in` from abroad.** People outside India can register `.in` names, but NIXI requires an ID check (e-KYC) from every registrant and a declared business connection or purpose in India from foreign ones ([NIXI §4.4.12, §4.4.15](https://www.registry.in/s3-assets/raa_28042022.pdf)). The lecturer said someone from any country can buy them.

**The `.ai` story.** `.ai` is Anguilla's country code. Anguilla is a British overseas territory in the Caribbean, and the AI boom made its `.ai` fees EC$87 million in 2023, just over 20% of its government's revenue, up from about 5% before ([IMF](https://www.imf.org/en/news/articles/2024/05/15/cf-an-ai-powered-boost-to-anguillas-revenues)). The lecturer called it the main source of revenue; a fifth is the dated figure.

**How many TLDs.** IANA's list had 1,435 in December 2026 ([IANA](https://data.iana.org/TLD/tlds-alpha-by-domain.txt)), and ICANN's 2026 application round is expected to add more over the coming years. The lecturer estimated 2,000 to 3,000.
:::

## What happens when you click Buy

:::: beat
**Availability is checked at the registry.** GoDaddy asks Verisign whether the name is taken, using a protocol built for registrars ([EPP, RFC 5731](https://www.rfc-editor.org/rfc/rfc5731.html#section-3.1.1)), and registers it if it is free. (The transcript at 1:14:04 says "if it is not available, get it reserved"; the lecturer meant available.)

**A DNS lookup can't tell you a name is free.** A student suggested checking through a DNS resolver instead. But a registered name with no servers set, or one put on hold, is simply absent from the TLD's DNS, so the lookup says "no such name" about a name someone owns. To check whether a name is registered, through which registrar and until when, use a registration lookup such as [ICANN's](https://lookup.icann.org/); the holder's own details are often hidden.

**A registration is a lease.** You hold the name for a term, 1 to 10 years for `.com`, and must renew it ([ICANN](https://www.icann.org/resources/pages/domain-name-renewal-expiration-faqs-2018-12-07-en)). There is no certificate, only the registration record: the registry notes the name, its registrar and its expiry date, and the registrar notes who you are. The lecturer said the term is written "in the certificate".

**The name alone is not a website.** Right after buying, as the lecturer stressed, no record points your name at a server of yours, and you may not have a server to point it at yet. (Many registrars park a new name on their own servers with a placeholder page, so you may see that instead of an error.)

::: fig
<Board src="/boards/L02/domain-registrar-dns.jpg" at="1:17:20" caption="The first drawing: buy example.com, GoDaddy checks with Verisign, then registers the DNS record on its own name server." />
:::
::::

In the class's first drawing, the registrar is also the DNS host. GoDaddy creates your records on its own name servers, then tells Verisign which servers those are. Read it backwards and it is the walk from [How does a resolver find amazon.com's address?](./04-dns-hierarchy): the `.com` servers refer resolvers to GoDaddy's servers, which hold the address.

## Moving your records to Route 53

:::: beat
The second drawing keeps the three parties apart: GoDaddy as registrar, Verisign as registry, Amazon Route 53 as DNS host. These are [AWS's steps](https://docs.aws.amazon.com/Route53/latest/DeveloperGuide/migrate-dns-domain-inactive.html) for a new name with no traffic yet; [Why keep GoDaddy and move only your DNS to Route 53?](/sessions/dns-load-balancing/07-move-only-dns) gives the reasons to keep the registrar and what changes for a live site.

1. In Route 53, create a **hosted zone** for `example.com`. Route 53 assigns it four name servers, for reasons [Why does Route 53 give every zone four name servers?](/sessions/dns-load-balancing/04-four-name-servers) explains.
2. Add your records there. Several names can share one address: on the board, `example.com` and `shop.example.com` point at the same IP. (The board also lists `ex.com` there. A separate domain needs its own hosted zone, though it can point at the same IP.)
3. At GoDaddy, replace the name servers with Route 53's four.
4. GoDaddy sends the change to Verisign, and the `.com` servers start referring resolvers to Route 53.

::: fig
```seq
owner -> auth: create zone, add records
auth --> owner: your 4 name servers
owner -> registrar: use these 4 servers
registrar -> registry: update example.com
resolver -> registry: example.com?
registry --> resolver: ask Route 53's servers
resolver -> auth: example.com?
auth --> resolver: address, TTL
```
:::
::::

:::: beat
Route 53 never checks with Verisign that you own the name, and nobody verifies a certificate; the lecturer described both, and drew the check as an arrow from Route 53 up to Verisign. A hosted zone counts only once the registry's entry points at it (step 4), and normally only the registrar, acting for the name's holder, changes that entry.

The lecturer got one detail right that people often miss: the registry stores your name servers' **names**, such as `ns-264.awsdns-33.com`, not their addresses, because a provider can move its servers behind a name. The exception is glue: if your name servers sit inside your own domain, the registry must also hold their addresses, and it often sends them for servers elsewhere under the same TLD too, as [How does a resolver find amazon.com's address?](./04-dns-hierarchy) explained.

::: fig
<Board src="/boards/L02/domain-registration.jpg" at="1:29:30" caption="A hypothetical purchase (example.com is reserved for documentation). The records live in Route 53 at a.b.c.d. The arrow from the name server up to Verisign is the lecturer's ownership check, which does not happen." />
:::

These are the records you set in the zone:

| Record | Holds | Example |
|---|---|---|
| A | An IPv4 address | `example.com` to `192.0.2.10` |
| AAAA | An IPv6 address | `example.com` to `2001:db8::10` |
| CNAME | "This name is an alias for that one" | `www.example.com` to `example.com` |
| MX | Where the domain's email goes | A mail provider's servers |
| TXT | Free text: ownership proofs, email sender rules (SPF) | `"v=spf1 ..."` |
| NS | The zone's name servers | Route 53's four |
| SOA | The zone's settings, including how long to cache a "no" | One per zone |

A CNAME can't sit on the bare `example.com`, because that name must hold the zone's NS and SOA records and a CNAME can't share a name with other records. Route 53's alias records and Cloudflare's CNAME flattening work around this; [How do you point a name at a balancer whose IPs keep changing?](/sessions/dns-load-balancing/06-alias-records) shows aliases at work.
::::

## DNS as the first traffic split

:::: beat
Why spend an hour on DNS in a system design course? The lecturer's answer: it is the first place traffic gets distributed. An authoritative server can hold several addresses for one name and choose which to give each resolver. His example: servers in Delhi, Mumbai and Bengaluru, with Route 53 sending lookups from the north to Delhi, the west to Mumbai and the south to Bengaluru.

Route 53 calls these **routing policies** ([AWS](https://docs.aws.amazon.com/Route53/latest/DeveloperGuide/routing-policy.html)), and the choice matters for this example:

- **Geolocation** matches the user's continent, country or US state, so it can't tell Lucknow from Chennai.
- **Geoproximity** takes each site's location and answers with the nearest, which fits three Indian cities. A **bias** grows or shrinks one site's share ([AWS](https://docs.aws.amazon.com/Route53/latest/DeveloperGuide/routing-policy-geoproximity.html)).
- **Latency** routing uses measured latency to AWS Regions, so it can only tell sites apart by the AWS Region each one is tagged with.
- **Health checks** work with any of these: Route 53 stops handing out an address whose check fails, as long as a healthy one remains ([AWS](https://docs.aws.amazon.com/Route53/latest/DeveloperGuide/dns-failover-types.html)). The **failover** policy adds a standby site that answers only while the main one is down.

[Which Route 53 routing policy fits which job?](/sessions/failover-and-layers/05-routing-policies) compares every policy, weighted included.

::: fig Geoproximity with three sites
| Lookup from | Answer |
|---|---|
| Lucknow | Delhi |
| Pune | Mumbai |
| Chennai | Bengaluru |
| Chennai, via a resolver in Delhi that hides the user's subnet | Delhi |
| Anywhere, while Mumbai fails its health check | Delhi or Bengaluru |
:::
::::

Three limits. First, Route 53 sees the **resolver's** address, not the user's. A resolver can pass on a shortened form of the user's address, the **EDNS Client Subnet** option ([RFC 7871](https://www.rfc-editor.org/rfc/rfc7871.html)); Route 53 [uses it when present](https://docs.aws.amazon.com/Route53/latest/DeveloperGuide/routing-policy-edns0.html). Google Public DNS [sends it](https://developers.google.com/speed/public-dns/docs/ecs) to servers that support it; Cloudflare's 1.1.1.1 [deliberately doesn't](https://developers.cloudflare.com/1.1.1.1/faq/), for privacy.

Second, answers are cached for their TTL (time to live, the seconds a copy may be kept). When Mumbai fails, users who already hold its address keep trying it until their copy expires. A short TTL such as 60 seconds moves people faster, at the cost of more lookups. [Why do shoppers still get errors after Route 53 fails over?](/sessions/failover-and-layers/03-failover-delay) counts every clock a failover waits on.

Third, DNS can't balance individual connections. Everyone who shares a cached answer reuses it until the TTL runs out, so DNS can't follow each server's load, and how fast it reacts depends on caches you don't control. A site with several servers usually puts its own load balancer in front of them, to spread connections across them and stop sending to a dead one as soon as its health checks fail, about a minute with AWS's default settings. The lecturer said of DNS routing, "You don't even need a load balancer here"; that holds for choosing the site, not for the servers inside it.

::: fold Owning a TLD, brand disputes and reading the rules | ICANN, UDRP, INDRP, RFCs
**Creating a TLD.** A student asked whether anyone can create one. Not by buying a name: an organisation applies to ICANN, in one of its application rounds, to become the registry for a new TLD. ICANN's 2026 round closed on 12 August 2026 with more than 1,600 applications ([ICANN](https://www.icann.org/en/announcements/details/icann-2026-round-closes-with-more-than-1600-new-gtld-applications-13-08-2026-en)), and the evaluation fee alone was USD 227,000 per application ([ICANN](https://newgtldprogram.icann.org/en/application-rounds/round2/2026-round-general/faqs/how-much-will-it-cost-to-apply-for-a-new-gtld)). A successful applicant takes on the registry's duties but can hire an approved back-end provider to run the technical side ([Applicant Guidebook](https://newgtldprogram.icann.org/sites/default/files/documents/new-gtld-program-2026-round-applicant-guidebook-current-en.pdf)).

**Brand disputes.** The lecturer's example: `scaler.in` may be free to register, but Scaler could claim it back and you might pay its legal fees. He added that people used to buy brand names to resell them. A brand owner can take such a name, but not automatically. Under ICANN's UDRP, which covers `.com` and the other generic TLDs, it must prove all three: the name is identical or confusingly similar to its mark, you have no right or legitimate interest in the name, and you registered it and use it in bad faith. The panel can only cancel the name or transfer it ([UDRP ¶4](https://www.icann.org/resources/pages/policy-2012-02-25-en)). For `.in`, NIXI's INDRP asks for similar proof but accepts registration *or* use in bad faith, and its arbitrator may also award costs ([INDRP](https://www.registry.in/domaindisputeresolution)), so the lecturer's warning that you might pay the brand's legal fees has a basis there.

**Where the rules live.** The lecturer pointed students to RFCs (Requests for Comments), the documents that define DNS, TCP, HTTP and most internet protocols. Read them with care. Each has a status, such as Internet Standard, Proposed Standard, Informational, Experimental or Historic, and later RFCs can update or replace it ([IETF](https://www.ietf.org/process/rfcs/)). DNS's core RFC 1034 is an Internet Standard that 19 later RFCs update, including the ones behind negative caching, glue and serving stale records; its [RFC Editor page](https://www.rfc-editor.org/info/rfc1034) lists them and any errata. Who may register which names is set mainly by ICANN's and each registry's policies, not by RFCs.
:::

::: check You build every record in Route 53 but forget step 3 at GoDaddy. What do users see, and what does Route 53 see?
Users see whatever GoDaddy's servers hold, because the `.com` servers still refer resolvers there. Route 53 receives no queries for your zone from ordinary lookups. Nothing breaks until you delete the records at GoDaddy; then the name stops resolving, though Route 53 has everything.
:::

::: check Your Mumbai site dies at 14:00. Route 53's health checks mark it unhealthy at 14:01, and the record's TTL is 300 seconds. When have users moved to another site?
New lookups get Delhi or Bengaluru from 14:01. A resolver that fetched Mumbai's address just before then keeps serving it until about 14:06, so by then every resolver that respects the TTL hands out Delhi or Bengaluru. Some apps and devices hold answers longer than the TTL, and an app with a connection already open to Mumbai keeps trying it until that connection closes, so expect a tail. A lower TTL shortens the wait at the cost of more lookups.
:::

::: check A friend runs a DNS lookup on a name you want, gets "Non-existent domain", and says it's free. Why might the registrar still refuse it?
That answer only says DNS has no such name right now. A name can be registered with no name servers set, put on hold by its registry or registrar, or deleted but still in its redemption period, and in each case it is absent from DNS yet not free. Only the registry's records decide, and the registrar's availability check asks the registry.
:::
