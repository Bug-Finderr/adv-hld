---
title: "Where does the browser look for amazon.com's address first?"

actors: [browser, {id: router, label: "Home router", icon: router}, {id: resolver, label: "Resolver", icon: dns}, {id: auth, label: "Authoritative server", icon: dns}]
focus: resolver
---

:::: beat
The class started with a URL: you type `www.amazon.com` and press Enter. Before your laptop can open a connection, it needs the server's IP address, because routers move packets by number, not by name. Turning a name into an address is the job of the **Domain Name System (DNS)**.

The lecturer asked who your laptop contacts first to get that address. The first answer from the class was "the ISP". As the lookup went on, students also guessed ICANN, the body that coordinates the internet's names and numbers.

::: fig
```seq
browser -> browser: browser cache? miss
browser -> browser: OS cache? miss
browser -> router: www.amazon.com?
router -> router: own cache? miss
router -> resolver: www.amazon.com?
resolver -> resolver: own cache? miss
resolver -> auth: ask the owner
```
:::

::: predict
Is the first stop your ISP, ICANN, or something closer? And why would anyone design it that way?
:::
::::

## Four caches, nearest first

:::: beat
The first stop is much closer: the browser itself. Every stop below keeps recent answers, and each answer comes with a **TTL** (time to live): a number of seconds, set by whoever runs the name, after which the copy has expired and must be fetched again.

- **Browser cache.** Browsers keep their own list of recent lookups. A hit ends the search.
- **Operating system cache.** Not every lookup comes from a browser. The lecturer's example: `ping amazon.com` in a terminal also needs an address, and there is no browser involved. Windows, macOS and many Linux setups keep a cache that every program shares.
- **Home router.** Many home routers answer DNS questions themselves, keeping a cache and passing on what they can't answer. Your laptop's network settings often list the router, at an address like 192.168.1.1, as its DNS server. The lecturer promised a command to show this; the fold at the end of this unit has it.
- **Recursive resolver.** The first stop outside your home, and the first that needs the internet. A **resolver** is a server that finds answers on your behalf and caches them for everyone who uses it. Only when it misses does it ask the servers that hold the real records, a walk that [How does a resolver find amazon.com's address?](./04-dns-hierarchy) follows.

The lecturer's rule holds at every stop: a name that was never looked up and a name whose TTL has run out look the same. Both are a **miss**, and the lookup moves on. A few resolvers keep an expired copy as a fallback, for when the fresh lookup fails or takes too long ([RFC 8767](https://www.rfc-editor.org/rfc/rfc8767.html)).

::: fig
<Board src="/boards/L02/dns-cache-chain.jpg" at="1:24:00" caption="The class's chain: browser, OS, router and resolver caches, with a miss between each. The red cross rules out ICANN/IANA as the place that holds the answer." />
:::
::::

This order is one common setup, not a law. As the lecturer noted, modern browsers often look names up themselves instead of asking the operating system, so a name can sit in the browser's cache and not the OS's. With **secure DNS** set to a provider such as Cloudflare or Google, the browser sends its questions encrypted over HTTPS straight to that provider's resolver, so the OS cache and the router never see them ([how Chrome decides](https://chromium.googlesource.com/chromium/src/+/main/net/dns/README.md)).

On the wire, a DNS question normally travels over UDP to port 53: one small question in one packet, one small answer back, and if either is lost the asker simply asks again. Every DNS server must also speak TCP. A client switches to it when a UDP answer comes back cut short for being too big, and may use it for any query ([RFC 7766 §5](https://www.rfc-editor.org/rfc/rfc7766.html#section-5)). The two transports are compared in [Why does one lost packet freeze a video call?](./02-video-call-freeze).

## Who runs your resolver

:::: beat
When your laptop joins a network, the router hands it an address and the DNS server to use (DHCP, covered in [Network fundamentals](/sessions/network-fundamentals/)). At home that is often the router itself, which passes questions on to your ISP's resolver. You can override it with a public resolver such as Google's `8.8.8.8`, boxed on the class's board, or Cloudflare's `1.1.1.1`.

Why run a fast resolver and give it away free? The lecturer's answer: slow lookups make the whole internet feel slow. A customer on an expensive plan who waits for every page blames the ISP and switches plans; nobody blames DNS. Tech companies such as Google and Cloudflare want you online and using their services, so they run resolvers too.

The resolver is also a **policy point**: whoever runs it decides which names get a real answer. Cloudflare runs `1.1.1.2`, which blocks names linked to malware, and `1.1.1.3`, which also blocks adult sites ([1.1.1.1 for Families](https://developers.cloudflare.com/1.1.1.1/setup/)). Schools, companies and ISPs filter names the same way. A filter in a resolver binds only the people who use that resolver, so a network that needs its rule to hold also has to block other resolvers.

::: fig
```seq
browser -> router: www.amazon.com?
router -> resolver: www.amazon.com?
note resolver: ISP's, 8.8.8.8 or 1.1.1.1
resolver --> router: address, TTL
router --> browser: address, TTL
```
:::
::::

## Why ICANN keeps no master table

:::: beat
Students guessed ICANN because ICANN and IANA (the Internet Assigned Numbers Authority, run by an ICANN affiliate) coordinate the internet's names and numbers. They keep the rules and hand out large blocks of addresses (the fold at the end of this section has the details). ICANN also runs one of the root servers, where a resolver with nothing cached starts its search, but a root server only points the way to the servers for `.com` and the like ([How does a resolver find amazon.com's address?](./04-dns-hierarchy)). Nobody keeps a table of every name and its address.

So why not have ICANN keep one big table of every name and its address, as the board drew? The lecturer gave three reasons. Every lookup on the internet would hit it. That needs enormous infrastructure, which nonprofit bodies can't fund. And if it went down, every name on the internet would stop resolving: a **single point of failure**, the "SPF" on the board.

A student suggested sharing the table with DNS providers. The lecturer's reply: then who is the single source of truth when two copies disagree?

::: fig
<Board src="/boards/L02/dns-central-table.jpg" at="0:54:10" caption="The central table the class rejected: ICANN/IANA holding every URL and IP. The 8.8.8.8 beside google.com is a stand-in; it is Google's resolver, not google.com's address. SPF here means single point of failure, not the email record of the same name." />
:::

DNS answers that question with two moves you will meet again across system design. First it **splits** the names. Each owner runs its own part of the namespace, called a **zone**: `amazon.com`'s records live with Amazon, on servers that hold them with authority, its **authoritative servers**. So each zone has one source of truth, its owner. Then it **copies**. Each zone sits on several servers so one failure doesn't take it down, and resolvers cache answers near users. A copy can be stale, but normally only for as long as the owner's TTL allows. Splitting data so each piece has one home is what sharding does, and keeping copies on several machines is replication; [Caching and sharding](/sessions/caching-sharding/) and [Replication, CAP and quorums](/sessions/replication-cap-quorums/) build on both.
::::

> DNS has no master table: it splits the names among many owners, then copies their answers into caches close to you.

::: fold Who hands out addresses | IANA, regional registries, private ranges
IANA hands large blocks of addresses to five regional registries, such as APNIC for Asia and the Pacific, which pass them on to ISPs ([IANA](https://www.iana.org/numbers)). The private ranges, such as 10.x.x.x and 192.168.x.x, are reserved by a standard ([RFC 1918](https://www.rfc-editor.org/rfc/rfc1918.html)) for use inside any home or office. Your laptop's private address comes from your home router, and the router's own 192.168.x.1 is usually the manufacturer's default. The lecturer credited IANA's rules for both. IANA did reserve the ranges, but the addresses inside them are picked by your router and its maker.
:::

## Caching a "no"

:::: beat
Resolvers also cache "that doesn't exist", so a flood of typos doesn't hammer anyone's servers. There are two kinds of "no", and they cover different things ([RFC 2308](https://www.rfc-editor.org/rfc/rfc2308.html)).

- **NXDOMAIN**: the name does not exist at all, for any record type. When checked in December 2026, `seller.amazon.com`, one of the subdomains drawn in class, got this answer: the board's subdomains were illustrations.
- **NODATA**: the name exists but has no record of the type asked for. The response code is NOERROR, with no record of that type in the answer. When checked, `www.swiggy.com` had website addresses but no MX record (MX names the servers that take a domain's email), so a mail server asking for its MX got NODATA.

How long is a "no" kept? Both kinds of answer normally carry the zone's **SOA** record (start of authority: the zone's settings); a "no" without one shouldn't be cached at all. The resolver keeps the "no" for the smaller of two numbers: the SOA record's own TTL and its last field, MINIMUM ([RFC 2308 §5](https://www.rfc-editor.org/rfc/rfc2308.html#section-5)). For `swiggy.com` those were 900 and 86,400 seconds, so a resolver could keep the "no MX" for up to 15 minutes. A resolver may also apply its own cap; RFC 2308 suggests one to three hours as a sensible default for it.

::: fig What each cached "no" covers
| | NXDOMAIN | NODATA |
|---|---|---|
| Response code | NXDOMAIN | NOERROR, empty answer |
| Means | No such name | The name exists, not this type |
| Cached against | The name | The name and the type |
| Later question about another type | Also "no" | Unaffected, answered as usual |
| Kept for | min(SOA TTL, MINIMUM) | min(SOA TTL, MINIMUM) |
:::
::::

Scope is the part people miss. A cached NXDOMAIN answers every later question about that name, whatever the type. A cached NODATA covers only that name and that type; the name's other record types are looked up and cached as usual.

::: fold Three finer points | names below, aliases, referrals
- **Names below a missing name.** Resolvers that follow [RFC 8020](https://www.rfc-editor.org/rfc/rfc8020.html) can also answer "no" for any name below a cached NXDOMAIN: if `old.example.org` doesn't exist, neither does `x.old.example.org`.
- **Aliases.** Everything above is for a name that isn't an alias. When the name you asked about is an alias, the "no" describes the end of the alias chain.
- **Referrals.** A **referral** from a server higher up, which the next unit meets, also says NOERROR with an empty answer. It carries NS records, "ask these servers", where a real "no" normally carries the SOA.
:::

::: fold Investigate your own DNS | ipconfig, nslookup, dig
Each step says what its output proves and what it can't.

1. **Find your resolver.** Windows: `ipconfig /all`, the "DNS Servers" line. macOS: `scutil --dns`. Linux: `resolvectl status`. A 192.168.x.1 address is usually your router. This shows what your operating system asks. It can't show what your browser asks: with secure DNS set to its own provider, the browser goes elsewhere.
2. **See who answered.** `nslookup amazon.com` prints the server it asked first, then "Non-authoritative answer": the reply came from a resolver, not from Amazon's own servers. It may have come from the resolver's cache or from a fresh walk; the output doesn't say which. On Windows and macOS, nslookup skips the OS cache and asks the resolver directly; on many Linux systems the server it asks is the OS's own caching stub at 127.0.0.53.
3. **Look inside the OS cache.** On Windows, `ipconfig /displaydns` lists every cached name with its remaining "Time To Live", and `Resolve-DnsName www.amazon.com -CacheOnly` answers from that cache alone. Open a new site in your browser and check at once. If the name is missing, the browser probably looked it up without the OS; if you waited, the entry may simply have expired. This shows the OS cache only.
4. **The browser's view.** Chrome's `chrome://net-internals/#dns` has a lookup box and a "Clear host cache" button. Its lookup goes through Chrome's resolver the normal way: it answers from the cache when it can and looks the name up when it can't, and the result doesn't say which. So an answer there doesn't prove the name was cached before.
5. **Watch a TTL.** `dig www.amazon.com` (macOS, Linux) or `Resolve-DnsName www.amazon.com` (Windows PowerShell) shows each record's remaining TTL. A smaller number on a second run suggests a cache answered. A big public resolver runs many caches behind one address, so the number can jump instead of counting down: three queries to Cloudflare's resolver (`1.1.1.1`) a few seconds apart in December 2026 showed 23, 40 and 38 seconds left on Amazon's address. `www.amazon.com` is a CNAME, so the first line dig prints is that CNAME record, with its own TTL of about 30 minutes; the address is the last line. A TTL reading is a clue that some cache answered, never proof of which one, and none of these commands shows the router's cache. [Why does dig show a different TTL every time you run it?](/sessions/dns-load-balancing/09-ttl-countdown) reads these numbers in full.
6. **Ask for a "no".** `dig seller.amazon.com` shows `status: NXDOMAIN`; `dig www.swiggy.com MX` shows `status: NOERROR` with `ANSWER: 0`. Both put an SOA record in the authority section. Live data changes, so your results may differ from December 2026's.
:::

::: check You're moving a site to a new server. Its address record has a TTL of 3,600 seconds, and you switch it at noon. Why do some users still reach the old server at 12:40, and what should you have done the day before?
Caches along the way fetched the old answer before noon and may keep it for up to an hour: a resolver that looked it up at 11:59 serves the old address until about 12:59. The day before, lower the TTL to something like 60 seconds, at least one old TTL ahead of the move, so caches that honour the TTL drop the old address within a minute of the switch; raise it again afterwards. Keep the old server running until the old TTL has passed, because some clients hold answers longer than they should. [How long should resolvers keep your DNS answers?](/sessions/dns-load-balancing/08-choose-a-ttl) covers choosing the TTL itself.
:::

::: check At 9:58 a tester's phone asks for a `beta` name under your domain that you haven't created yet. At 10:00 you add its address. Your zone's SOA has a TTL of 3,600 and a MINIMUM of 900. When does the tester's resolver find the new address?
Around 10:13. At 9:58 it cached NXDOMAIN for the smaller of 3,600 and 900 seconds, and until that expires it says "no such name" for every record type of that name. The phone's own cache may hold the "no" as well. Resolvers that never asked find the address at once. Create names before you announce them, or keep MINIMUM small.
:::

::: check Chrome opens a site fine, but `ping` for the same name in a terminal says the host can't be found. How can both be true?
They took different paths. Chrome may have used its own cache or secure DNS to a public resolver; `ping` asks the operating system, which asks the network's resolver. If that resolver blocks the name, or the OS cached an earlier "no", `ping` fails while Chrome works. Browser, OS, router, resolver is one common order, not a rule.
:::
