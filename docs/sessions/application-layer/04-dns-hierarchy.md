---
title: "How does a resolver find amazon.com's address?"

actors: [browser, {id: resolver, label: "Resolver", icon: dns}, {id: root, label: "Root server", icon: dns}, {id: tld, label: "TLD server", icon: dns}, {id: auth, label: "Authoritative server", icon: dns}]
focus: resolver
---

:::: beat
A **resolver** is the server that looks up names for its users and caches the answers; [Where does the browser look for amazon.com's address first?](./03-dns-caches) covered the caches in front of it. Say yours has just restarted, so its cache is empty, and your browser asks it for `amazon.com`. This time nobody nearby has the answer. The resolver has to find it from scratch.

::: fig
```seq
browser -> resolver: amazon.com?
resolver -> root: amazon.com?
root --> resolver: ask the .com servers
resolver -> tld: amazon.com?
tld --> resolver: ask amazon's servers
resolver -> auth: amazon.com?
auth --> resolver: address, TTL
resolver --> browser: address
```
:::

::: predict
The root servers sit at the top of DNS. Why doesn't the first server the resolver asks simply reply with amazon.com's address?
:::
::::

> Each server in the chain answers only for the names it was handed; for a name it handed on to other servers, it sends the resolver one level down.

## Three questions, two referrals, one answer

:::: beat
The resolver asks the same question, "amazon.com?", three times, one level further down each time. Each server either answers (with the address, or "no such name") or sends a **referral**: "I don't know, but these servers do."

1. A **root server** knows only who runs each top-level domain (TLD), such as `.com` or `.in`. It replies: ask the `.com` servers, here are their names. The resolver knows the root servers' addresses before it starts, from a **root hints** file that IANA publishes ([IANA](https://www.iana.org/domains/root/files)).
2. A **TLD server** for `.com` knows, for each `.com` domain whose owner has set name servers, which servers hold its records. It doesn't know the sites' own addresses; the only addresses it holds belong to some name servers, as glue (below). On the class's board it sat at the placeholder address `x.y.z.t` and replied with `a.b.c.d`.
3. The **authoritative server** for `amazon.com`, at `a.b.c.d` on the board, holds the actual records and answers with authority. Its answer carries a **TTL** (time to live): how many seconds anyone may keep a copy.

The board shows the resolver talking to each server itself. The root never forwards the question to the TLD server, and the TLD server never forwards it on. The browser's query was **recursive**: it asked the resolver to do the whole job and hand back the final answer. The resolver's queries were **iterative**: each server returned whatever it knows ([RFC 1034 §4.3.1](https://www.rfc-editor.org/rfc/rfc1034.html#section-4.3.1)). Many resolvers now tell each server only as much of the name as it needs, asking the root about `com` rather than `amazon.com` ([RFC 9156](https://www.rfc-editor.org/rfc/rfc9156.html)); the referrals come back the same.

::: fig
<Board src="/boards/L02/dns-hierarchy.jpg" at="1:28:40" caption="The resolver asks the root, then the TLD server at x.y.z.t, then the authoritative server at a.b.c.d; both addresses are placeholders. Google's resolver 8.8.8.8 is boxed at left, root operators top left, TLDs and their operators at right." />
:::
::::

The real `amazon.com`, checked in December 2026: the `.com` servers referred the resolver to four servers, `ns-264.awsdns-33.com`, `ns-521.awsdns-01.net`, `ns-1447.awsdns-52.org` and `ns-1707.awsdns-21.co.uk`. They belong to Amazon Route 53, a DNS hosting service, the kind [What do you control when you buy a domain?](./05-buying-a-domain) sets up; [Why does Route 53 give every zone four name servers?](/sessions/dns-load-balancing/04-four-name-servers) explains the four.

## Thirteen roots, two thousand servers

There are 13 root server *identities*, `a.root-servers.net` to `m.root-servers.net`, run by 12 organisations ([IANA's list](https://www.iana.org/domains/root/servers)). The lecturer called them 13 root servers.

::: fold Who runs the 13 roots | operators, Cogent
The lecturer listed operators including ICANN, Verisign, NASA, the University of Southern California, the University of Maryland, the Internet Systems Consortium and two US military bodies. The transcript's "Cognizant" is Cogent, which runs one of them. Verisign runs two identities, which is why 13 need only 12 organisations. Netnod, RIPE NCC and the WIDE Project complete the twelve.
:::

Each identity's addresses (one IPv4, one IPv6) are announced from many places at once, which is called **anycast**. Internet routing delivers your packet to one of those places, usually a nearby one, where nearby means closest as the internet's routing sees it, not always closest on a map ([ICANN](https://www.icann.org/en/icann-acronyms-and-terms/root-server-instance-en)). In December 2026 the 13 identities had 2,058 instances between them ([root-servers.org](https://root-servers.org/)). [How can one IP address answer from a hundred cities?](/sessions/dns-load-balancing/05-anycast-routing) covers anycast in full.

A student asked how they maintain consensus. They don't vote. IANA checks and approves every change to the **root zone**, the file that lists every TLD and its servers. Verisign, as root zone maintainer, builds and signs that file and sends it to all twelve operators ([Verisign](https://www.verisign.com/what-we-do/root-zone-maintainer/)). Each operator serves the same file from every instance.

The root zone changes often. The instances agree because every change ships as a new version of that one file, though right after a release some may briefly still serve the previous one. The lecturer put it down to TLD data rarely changing.

Most TLDs fall into two kinds, as the class listed: **generic** ones such as `.com`, `.org` and `.edu`, and **country-code** ones, one or more per country or territory, such as `.in`, `.us`, `.pk` (the class's `songs.pk`) and `.ai`. Country codes are usually two letters, though India also has `.भारत` in Devanagari.

## Zones, not domains

:::: beat
A server is authoritative for a **zone**, the part of the namespace one set of servers answers for. The zone's owner can hand any part of it to other servers, which is called **delegation**, and authority stops at that cut ([RFC 1034 §4.2](https://www.rfc-editor.org/rfc/rfc1034.html#section-4.2)). Big companies often give a team its own zone this way, on its own servers. The class's picture, one authoritative server holding every name under `amazon.com` (shop, seller, customer, sale), is the case with no delegation.

Amazon does this. When checked, asking `amazon.com`'s servers for `www.amazon.com` returned an alias to a name inside `47cf2c8c9-frontier.amazon.com`. Asking them for that name returned a referral: that zone had four servers of its own. `sell.amazon.com` was delegated the same way.

::: fig
```seq
resolver -> auth: www.amazon.com?
auth --> resolver: alias: tp.47cf2c8c9-frontier
resolver -> auth: tp.47cf2c8c9-frontier?
auth --> resolver: referral: its own servers
note resolver,auth: authority stops at the cut
```
:::
::::

:::: beat
A referral names servers, not addresses. That is a chicken-and-egg problem when a zone's servers live inside the zone they serve: to find `ns1.example.com`'s address you would ask `example.com`'s servers, which include `ns1.example.com`. So the parent sends their addresses along with the referral. Those addresses are **glue** ([RFC 9471](https://www.rfc-editor.org/rfc/rfc9471.html)).

::: fig
```seq
resolver -> tld: example.com?
tld --> resolver: ask ns1.example.com, at 192.0.2.53
note resolver: that address is glue
resolver -> auth: example.com?
auth --> resolver: address, TTL
```
:::

Glue is a delivery hint for reaching the next servers, never an answer. The authoritative address of `ns1.example.com` lives in `example.com`'s own zone, and resolvers trust glue less than that answer ([RFC 2181 §5.4.1](https://www.rfc-editor.org/rfc/rfc2181.html#section-5.4.1)).
::::

::: fold Which servers get glue | in-domain, sibling, unrelated
It depends on where the named servers sit.

- **In-domain** servers, inside the zone being delegated, can't be reached without glue, so the parent must send it.
- **Sibling** servers sit in another zone under the same parent. The parent usually sends their glue too, to save the resolver a lookup.
- **Unrelated** servers sit outside the parent's zone, such as under another TLD, and get no glue. The resolver looks up their addresses separately, or uses ones it has cached.

Amazon's referral from `.com`, checked in December 2026:

| Server named | Glue sent? |
|---|---|
| `ns-264.awsdns-33.com` | Yes: a sibling, also under `.com` |
| `ns-521.awsdns-01.net` | No: unrelated |
| `ns-1447.awsdns-52.org` | No: unrelated |
| `ns-1707.awsdns-21.co.uk` | No: unrelated |
:::

## Aliases and shortcuts

A **CNAME** record says "this name is an alias; ask about that one instead". On getting one, the resolver starts again with the target name ([RFC 1034 §3.6.2](https://www.rfc-editor.org/rfc/rfc1034.html#section-3.6.2)). If the same server holds the target, it usually sends both in one reply. If the target sits in another zone, the resolver needs that zone's answer: from its cache if it has one, otherwise by finding that zone's servers and asking them, another lookup. Many sites alias into a content delivery network's domain. When checked, `www.irctc.co.in` pointed into Akamai's `edgekey.net`, so a resolver with nothing cached goes on to the `.net` servers. (A CDN, from [When is a CDN worth paying for?](/sessions/caching-sharding/02-cdn-worth-it), is a network of servers near users.)

A CNAME and its target are separate records, each cached for its own TTL. When checked, `www.amazon.com`'s CNAME had a TTL of 1,800 seconds, and the name it points to had 60. Amazon can change where that name leads every minute without touching the CNAME. (Route 53's alias records are a different thing despite the name: they answer with the target's own addresses and TTL, as [How do you point a name at a balancer whose IPs keep changing?](/sessions/dns-load-balancing/06-alias-records) shows.)

:::: beat
Resolvers cache referrals too, and that is the big shortcut. The root's referral to `.com` has a TTL of 172,800 seconds, two days ([root zone](https://www.internic.net/domain/root.zone)), so after one `.com` lookup the resolver can go straight to the `.com` servers for up to two days. Once it knows `amazon.com`'s servers, it asks them directly. Whatever name it is resolving, alias target or not, it starts from the closest zone whose servers it has cached ([RFC 1034 §5.3.3](https://www.rfc-editor.org/rfc/rfc1034.html#section-5.3.3)).

::: fig Cost of one lookup, at 30 ms per trip
| The resolver has cached | It still asks | Added time |
|---|---|---|
| Nothing but the root hints | Root, TLD, authoritative | About 90 ms |
| The `.com` servers | TLD, authoritative | About 60 ms |
| `amazon.com`'s servers | Authoritative | About 30 ms |
| The answer | Nobody | About 0 |
:::

The table assumes each server is 30 ms from the resolver; root and TLD servers are anycast and usually close, and the browser-to-resolver trip comes on top. A cross-zone alias adds its own rows. A resolver that has just started also asks a root server once for the current list of roots, one more trip.
::::

The lecturer estimated that 90 or 99% of lookups are answered by the caches on your own device and router, before the resolver is even asked. That is his estimate, not a measurement, but the cold walk really is rare: a busy resolver usually has the TLD servers and popular names cached.

::: fold Watch the walk yourself | dig +trace, Resolve-DnsName
`dig +trace amazon.com` (macOS and Linux) does the walk from your own machine. It asks your resolver for the list of root servers, and for any name server's address a referral leaves out, then queries a root server, a `.com` server and one of Amazon's servers itself, printing each reply. Each block ends with a line starting `;; Received` that names the server that replied. Read it top to bottom: the root's block lists `com.` NS records, a referral; the `.com` block lists `amazon.com`'s four servers; the last block holds the answer.

On Windows PowerShell, take each step by hand: `Resolve-DnsName amazon.com -Server 198.41.0.4 -NoRecursion -TcpOnly` asks `a.root-servers.net`, and you repeat with an address from each referral. Keep `-TcpOnly`: without it the `.com` step can come back as "DNS server failure". Some networks answer every port 53 query themselves, whatever address you ask; if a root server seems to give you a final answer instead of a referral, that is what is happening.

What this proves: the delegation chain at that moment. What it can't: it walks the chain itself instead of using your resolver's cached answers, so it shows a cold walk, not what your resolver did for you.
:::

::: check All of a shop's name servers stop answering at noon. Its address record has a TTL of 300 seconds. Who notices first, and who might barely notice?
Users with no cached copy, in their browser, device or resolver, get an error as soon as their resolver has tried each name server and given up. Everyone else keeps getting the address until their copy expires, at most five minutes later. The root and TLD servers can't help: they only know which servers to ask. Some resolvers serve expired records while the authoritative servers are down ([RFC 8767](https://www.rfc-editor.org/rfc/rfc8767.html) suggests keeping them for 1 to 3 days), so their users may barely notice. That is why a zone keeps several name servers on separate networks.
:::

::: check You run `example.com` on your own name servers. Which of your changes need an update at the `.com` servers, and which never reach them?
Only changes to the delegation itself, such as moving to different name servers, changing the address of a name server inside `example.com` (the registry holds its glue), or replacing your key-signing key if you use DNSSEC. You make those through your registrar, as in [What do you control when you buy a domain?](./05-buying-a-domain) Every other record lives only on your own servers, so you can add hosts or change addresses as often as you like without telling `.com`. Were it otherwise, every change by every owner of well over a hundred million `.com` names would pass through Verisign, the central table that [Where does the browser look for amazon.com's address first?](./03-dns-caches) ruled out.
:::

::: check A minute ago your resolver resolved `www.amazon.com`, following the alias into the zone Amazon delegated to a separate set of four servers. Now a user asks for a different name inside that same delegated zone. Which servers does the resolver ask?
Only the delegated zone's own servers. It cached the referral to them a minute ago, so it skips the root, the `.com` servers and `amazon.com`'s servers, and the alias plays no part this time. If that referral had expired, it would start one level up, at `amazon.com`'s servers, which it still has cached. Nothing about the new name sends it back to the root.
:::
