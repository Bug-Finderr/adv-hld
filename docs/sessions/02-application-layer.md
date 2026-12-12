---
title: Application layer protocols
description: How TCP recovers lost bytes, why calls use UDP, how DNS turns a name into an IP, why HTTP went from 1.1 to 2 to 3, and how WebSockets let a server push.
outline: [2, 2]
---

# Session 2: Application layer protocols

5 Nov 2026 · about 65 minutes of reading

**You'll be able to**

- Work out TCP sequence and acknowledgement numbers by hand, including what happens when one segment is lost.
- Say when to pick UDP over TCP, and explain what actually makes a live video call over TCP freeze.
- Trace a DNS lookup from browser cache to authoritative name server, and explain who owns each step.
- Explain head-of-line blocking at the application layer (HTTP/1.1) and the transport layer (HTTP/2), and how HTTP/3 removes the second.
- Choose between polling, server-sent events and WebSockets for a live feature, and explain why WebSockets are not peer-to-peer.

**The story so far.** [Session 1](./01-network-fundamentals) built the stack: an app hands data down through transport, network and link layers (encapsulation), and the server unwraps it on the way up (decapsulation). The first hour of this lecture goes deeper into TCP and UDP; the rest climbs to the protocols your code actually talks: DNS, HTTP/1.1, HTTP/2, HTTP/3 and WebSockets. In Bitebuddy terms: how a customer's phone finds Bitebuddy's servers, fetches the menu page fast, and gets live "your rider is 2 minutes away" updates.

## How does the server know which bytes went missing?

A customer in Pune taps **Place order**. The request is about 400 bytes of JSON, so TCP sends it as four 100-byte segments (small numbers to keep the arithmetic easy). The first segment takes a slow route through the internet and arrives last. The server receives segments 2, 3 and 4 first.

**Predict first:** segments 2, 3 and 4 are sitting at the server. Should its acknowledgement say "got them"?

No. It replies to each one, but every reply still asks for segment 1's first byte. To see why, you need to know what TCP numbers actually count.

### Every byte has a number

During the three-way handshake each side picks a random starting number, its **initial sequence number (ISN)**. Random, so that numbers from an old connection on the same ports can't be mistaken for this one. From then on, TCP numbers **bytes, not packets**:

- A segment's **sequence number** is the number of its first byte.
- The next segment's sequence number is this one's plus its payload size. A segment starting at 51 with 100 bytes is followed by one starting at 151.
- Each segment's header carries its own sequence number; the receiver adds this segment's payload length to know where the next one should start. Nothing tells it the next segment's size, and it doesn't need to know.

The lecture said the TCP header carries the segment's size. It doesn't: the receiver works the payload length out from the IP header's total length minus the IP and TCP header sizes. The TCP header does hold the source port (a temporary one your OS picked for this connection), the destination port (443 for HTTPS) and a checksum, as in [Session 1](./01-network-fundamentals).

On the board the client picked 50 and the server picked 81:

```mermaid
sequenceDiagram
  participant C as Phone
  participant S as Bitebuddy server
  C->>S: SYN, seq=50
  S->>C: SYN+ACK, seq=81, ack=51
  C->>S: ACK, seq=51, ack=82
  Note over C,S: Connection open. First data byte from the phone is 51
```

**An acknowledgement number means "I have every byte before this one; send me this one next."** `ack=51` says "I have everything up to 50, give me 51". Here 50 was the SYN itself, not a data byte: a SYN uses up one sequence number. An ACK never means "I received segment X" and it never lists what is missing.

::: warning The board's numbering was off by one
The lecture said the first data byte would be 52 "because 51 has been sent". In real TCP, the SYN and the FIN each use up one sequence number, but a plain ACK uses none. The third handshake packet carries seq 51 and consumes nothing, so the first data byte is also 51. Assignments test exactly this arithmetic.
:::

### The worked example

Four segments of 100 bytes start at 51, 151, 251 and 351. Segment 51 is delayed.

| Arrives | Server now holds | ACK sent | Why |
|---|---|---|---|
| seq 151 | 151 to 250 (buffered) | 51 | Still waiting for byte 51 |
| seq 251 | 151 to 350 (buffered) | 51 | Same. A repeat like this is a *duplicate ACK* |
| seq 351 | 151 to 450 (buffered) | 51 | Same again |
| seq 51 (resent) | 51 to 450, no gaps | 451 | Jumps straight past everything buffered |

Three things to notice:

1. **Out-of-order data is normally kept, not thrown away.** It sits in the receive buffer, unopened, until the gap is filled. Only then does TCP hand the bytes up to the app, in order. The lecture added the limit: if the buffer runs out of room, the receiver may drop what it buffered, and those bytes have to be sent again.
2. **The retransmission reuses the same sequence number (51).** Sequence numbers name bytes, so the same bytes get the same numbers.
3. **The cumulative ACK jumps from 51 to 451** once the hole is plugged. With enough buffer space, segments 151 to 351 are never resent.

Out-of-order arrivals get an ACK straight away, so the sender learns about the gap fast. When data arrives in order, the receiver may wait briefly and acknowledge every second segment at once (a *delayed ACK*), which the lecture mentioned: "it acknowledges based on some time duration". And the roles flip when the server answers: while it sends the HTML back, the phone is the receiver sending ACKs.

If the last segment had been 101 bytes instead of 100, the final ACK would be 351 + 101 = 452. Start plus size, every time.

<Board src="/boards/L02/tcp-cumulative-ack.jpg" at="0:26:20" caption="The lecture's version with first byte 3: the server keeps asking for 3, then for 403, and the next ACK is 403 plus that segment's size x." />

### How does the sender know to resend?

Two triggers, both standard TCP:

- **Timeout**: no ACK covering the data within the retransmission timer (around a few hundred ms to 1 s, adjusted from measured round trips).
- **Fast retransmit**: three duplicate ACKs for the same number make the sender resend at once without waiting for the timer.

The lecture only described the plain "keep asking" behaviour. Modern TCP also negotiates **SACK** (selective acknowledgement): the receiver keeps the cumulative ACK at 51 but adds a note "I also have 151 to 450", so the sender resends only the hole. SACK is advice, not a promise: a receiver short of memory may still drop data it reported, so the sender keeps a copy until the cumulative ACK covers it.

**How big is a segment?** An Ethernet frame carries at most about 1,500 bytes (the MTU). After 20 bytes of IP header and 20 of TCP header, about 1,460 bytes of data fit in one segment. So 3,200 bytes of data go as roughly 1,460 + 1,460 + 280. Only the last segment is usually smaller.

### A connection is not a wire

Recap from Session 1 that the lecture repeated: "connection established" means both machines have agreed on numbers and are ready to accept each other's data. **No path is reserved.** Each packet is routed on its own, and two consecutive packets can take different routes, which is exactly why segment 51 arrived last. Routers pick routes with two families of algorithms: link-state ones built on Dijkstra's shortest path (OSPF, used inside a network) and distance-vector ones built on Bellman-Ford (RIP). Between networks the internet runs BGP, a path-vector cousin of the second family. You don't need the algorithms for this course, only the consequence: arrival order is not send order.

::: details Check yourself: a client's ISN is 7,000. It sends 300 bytes of data after the handshake. What is the sequence number of the first data byte, and what ACK does the server send once all 300 arrive?
First byte: 7,001 (the SYN used 7,000). ACK: 7,001 + 300 = 7,301.
:::

::: details Check yourself: segments of different sizes start at 5,000 (200 bytes), 5,200 (300 bytes), 5,500 (100 bytes) and 5,600 (400 bytes). Both 5,200 and 5,600 are lost. What ACK does the receiver send once 5,200 is resent and arrives?
5,600. The resend fills bytes 5,200 to 5,499, and 5,500 to 5,599 was already buffered, so the ACK jumps to the next hole at 5,600. It moves to 6,000 only when that segment is resent too.
:::

::: details Check yourself: in Session 1 a TCP segment got an IP header and then a MAC header. Which of those three headers holds the sequence number, and which one changes at every router?
The TCP header holds the sequence number; routers never touch it. The MAC header is rewritten at every hop, because MAC addresses only identify the next device on the local link.
:::

<Done id="L02-u1" />

## Why does one lost packet freeze a video call?

Bitebuddy adds a "call your rider" button with video. A customer and a rider are on a call. One packet carrying a fraction of a video frame is dropped somewhere in the network. The rider's picture freezes, then jumps ahead.

**Predict first:** TCP has a three-way handshake and UDP doesn't. Is that the main reason video calls avoid TCP?

No, and the lecturer flagged this as a common interview mistake.

### What actually hurts

Apply the previous unit. Video is a stream of images plus audio, cut into small packets. Packet 1 arrives and is played. Packet 2 is lost. Packets 3 and 4 arrive fine, but TCP holds them in the buffer and keeps acknowledging 2. **Nothing after the gap reaches the app until packet 2 is resent and arrives.**

<Board src="/boards/L02/video-call-stall.jpg" at="0:33:50" caption="Packets 3 and 4 arrive but the receiver keeps sending ACK 2. Everything waits until 2 is resent at the bottom. The board treats each packet as one byte, so ACK 2 simply means packet 2." />

This is **head-of-line blocking** (HOL blocking): one missing item at the front of the line holds up everything behind it, even items that are ready. For a file download that is exactly right. For a live call it is wrong twice over: the frames behind the gap are frozen, and the resent packet arrives too late to be worth showing.

```mermaid
sequenceDiagram
  participant R as Rider phone
  participant C as Customer phone
  R->>C: Packet 1
  Note right of C: Shown
  R-xC: Packet 2 lost
  R->>C: Packet 3
  R->>C: Packet 4
  Note right of C: TCP: 3 and 4 held, screen frozen
  R->>C: Packet 2 resent
  Note right of C: 2, 3, 4 released at once, picture jumps
```

**Worked example.** Video at 30 frames a second means a new frame every 33 ms. Say the round trip is 100 ms. The earliest TCP can repair a loss is about one round trip after the gap is noticed (fast retransmit), and after a timeout it can be 200 ms to 1 s. At 33 ms a frame, a 200 ms stall freezes about 6 frames; a 1 s timeout freezes about 30.

Now the handshake: it costs one round trip, about 100 ms in this example, once, before the call starts. Over a 45-minute call that is nothing. (The lecture said "a few microseconds"; it is really tens to hundreds of milliseconds, but the conclusion holds for long calls. For short web requests those round trips do add up, which is why HTTP/3 later attacks them.)

**TCP is slow for live media because of its retransmit-and-wait reliability, not because of its handshake.**

### UDP: send and forget

UDP keeps only the basics: source port, destination port, length, checksum. No handshake, no sequence numbers, no acknowledgements, no retransmission. Whatever arrives goes straight to the app.

| | TCP | UDP |
|---|---|---|
| Connection setup | Three-way handshake | None, just send |
| Delivery | Retransmits losses; delivers everything or reports the connection failed | Best effort, losses stay lost |
| Order | Bytes handed up in order | Whatever order they arrive |
| Lost packet effect | Everything behind it waits | Only that packet is missing |
| Good for | Web pages, APIs, payments, chat | Live video, voice, games, DNS lookups |

With UDP, packet 2 is simply gone. The app shows frames 3 and 4 on time and the picture glitches for a moment instead of freezing. (Video frames often build on earlier ones, so a loss can smear a few later frames too; the call app decides how to hide it.) Real call apps (WebRTC, covered in [Session 4](./04-hld-fundamentals-2)) run their media over UDP and add their own lighter repair, such as asking again only for packets that can still arrive in time.

UDP's speed still depends on the network. If the link is congested, latency is high whatever protocol you use; UDP only removes the waiting that TCP adds on top.

::: tip When UDP is wrong
Use UDP only when losing some data is acceptable. A food order, a payment or a chat message must arrive complete and in order, so they use TCP (or, as you'll see in the HTTP/3 unit, UDP with reliability rebuilt on top).
:::

::: details Check yourself: a multiplayer game sends player positions 20 times a second over TCP. A packet is lost. What does the player see?
Every update behind the lost one is held until it is resent, then they all apply at once: the game freezes, then other players teleport. With UDP the game skips one stale position and uses the next one, 50 ms later.
:::

::: details Check yourself: why is "TCP's handshake is slow" a weak answer for a 45-minute video call?
The handshake happens once before any media flows and costs about one round trip. The real cost is that every lost packet stalls all later data until it is resent, and that repeats throughout the call.
:::

::: details Check yourself: from Session 1, which layer adds the port numbers, and do UDP packets have them too?
The transport layer adds source and destination ports, and both TCP and UDP carry them. Ports are how the receiving machine knows which app gets the data.
:::

<Done id="L02-u2" />

## What happens before your phone knows Bitebuddy's IP address?

A customer types `bitebuddy.in` and hits enter. Before any TCP handshake can start, the phone needs an IP address: routers move packets by number, not by name.

**Predict first:** the very first place the phone looks for the IP. Your ISP? ICANN? Something closer?

Something much closer: the browser itself.

### The cache chain

The **Domain Name System (DNS)** maps names to IP addresses. Lookups check the nearest, fastest copy first:

```mermaid
flowchart TD
  B["Browser cache"] -->|miss| O["OS cache"]
  O -->|miss| R["Home router cache"]
  R -->|miss| V["Recursive resolver: ISP, 8.8.8.8 or 1.1.1.1"]
  V -->|miss| H["Walk the hierarchy: root, TLD, authoritative"]
```

- **Browser cache.** Browsers keep their own DNS cache (Chrome lets you query it at `chrome://net-internals/#dns`).
- **OS cache.** Not every lookup comes from a browser: `ping bitebuddy.in` in a terminal also needs an IP. The operating system caches answers for all programs. Modern browsers often resolve on their own, so a name can be in one cache and not the other.
- **Router cache.** Most home routers act as a small DNS forwarder with a cache. Your laptop's network settings often list the router as its DNS server.
- **Recursive resolver.** The first step that needs the internet. Your ISP hands your device its resolver's address when you connect; you can override it with a public one such as Google's `8.8.8.8` or Cloudflare's `1.1.1.1`. Why do ISPs and tech giants run resolvers for free? Because slow lookups make the whole internet feel slow, and customers blame their ISP or stop using the app, not DNS.

Every cached answer carries a **TTL** (time to live) set by the domain's owner, say 300 seconds. After that the entry is treated as a miss. A miss and an expired entry are the same thing to the lookup.

DNS queries normally travel over **UDP port 53**: one small question, one small answer, and if it is lost the client simply asks again. (TCP is used when answers are too large.)

### Why not one big table at ICANN?

ICANN and its IANA function set the rules of the internet's names and numbers. It would seem natural for them to keep the master list of every name and IP. They don't, and by design: every lookup on the internet would hit them, they'd need enormous infrastructure, and if they went down, the whole internet would stop resolving names. **A central table would be a single point of failure, so DNS splits the data into a hierarchy where each level knows only who to ask next.**

### Walking the hierarchy

On a resolver cache miss, the resolver asks three kinds of servers in turn. Each one either answers or sends a **referral**: "I don't know, but these servers do."

```mermaid
sequenceDiagram
  participant P as Phone
  participant V as Resolver
  participant Root as Root server
  participant T as TLD server for .in
  participant A as bitebuddy.in name server
  P->>V: IP of bitebuddy.in?
  V->>Root: IP of bitebuddy.in?
  Root-->>V: Referral: ask the .in servers, here are their names and IPs
  V->>T: IP of bitebuddy.in?
  T-->>V: Referral: ask ns-1.awsdns.example and friends
  V->>A: IP of bitebuddy.in?
  A-->>V: A record 13.200.10.5, TTL 300
  V-->>P: 13.200.10.5
```

1. **Root servers** know only where each top-level domain (TLD) lives. The resolver knows the root servers' addresses from a built-in "root hints" file.
2. **TLD servers** (`.in`, `.com`, `.org`) know which name servers are in charge of each domain under them. They don't know `bitebuddy.in`'s IP.
3. The **authoritative name server** for `bitebuddy.in` holds the real records for the domain and all its subdomains: `bitebuddy.in`, `api.bitebuddy.in`, `partners.bitebuddy.in`.

The phone asks one question and gets one final answer (a *recursive* query). The resolver does the legwork by asking each level itself (*iterative* queries).

<Board src="/boards/L02/dns-hierarchy.jpg" at="1:28:40" caption="Resolver on the left: root returns the .com servers, the TLD returns the authoritative server a.b.c.d, which lists amazon.com and its subdomains. Root operators top left, TLD owners on the right." />

**Root servers in numbers.** There are 13 root server *identities* (a.root-servers.net to m.root-servers.net), run by 12 organisations, including Verisign (which runs two), the University of Southern California's ISI, Cogent, the University of Maryland, NASA, the Internet Systems Consortium, two US military bodies, Netnod, RIPE NCC, ICANN and the WIDE Project. Each identity is copied to many sites and reached by *anycast* (the same IP announced from many places, so you reach the nearest), about 2,000 instances worldwide. They all serve the same small root zone, which rarely changes. (The lecture said "Cognizant"; the operator is Cogent.)

### Two things the board didn't show

**Referrals give names, plus "glue".** A TLD's referral names the name servers (NS records). If those servers live inside the domain they serve, say `ns1.bitebuddy.in`, the resolver could never look them up without already knowing them, so the parent also sends their IPs as **glue records**. Glue is a delivery hint from the parent, not an authoritative answer for anything. If the name servers live elsewhere (`ns-1.awsdns.example`), there is no glue, and the resolver may have to resolve that name first.

**CNAMEs are aliases.** Bitebuddy wants `www.bitebuddy.in` to reach the same servers as `bitebuddy.in`, so it makes `www` a **CNAME** (alias) for `bitebuddy.in`. A lookup for `www` gets "that's an alias for bitebuddy.in", and the resolver continues with a lookup for `bitebuddy.in`. Here both names live on the same name server, so it usually returns the alias and the address together in one answer. When an alias points into a different domain, the resolver has to resolve the target there too, starting from whatever it already has cached. Either way the alias and the address are separate records, each cached for its own TTL, so changing the server's IP never requires touching the alias.

**Worked example.** A first lookup with a cold resolver, about 30 ms to each server: root 30 + TLD 30 + authoritative 30 = 90 ms, plus the phone to resolver trip. The next customer on the same ISP gets it from the resolver's cache in a few ms. The lecturer's estimate: the vast majority of lookups end in one of the caches, so the full walk is rare.

::: details Check yourself: why does the root server not simply return bitebuddy.in's IP?
It doesn't have it. Root servers only hold the list of TLDs and their name servers. Holding every domain would recreate the central table DNS is designed to avoid.
:::

::: details Check yourself: what breaks if the authoritative server for bitebuddy.in goes down while resolvers still hold cached answers with 1 hour left on the TTL?
Nothing at first: users behind those resolvers keep getting the cached IP. As TTLs expire, lookups start failing. Domains therefore use several name servers, usually in different networks.
:::

::: details Check yourself: Session 1 said 192.168.x.x addresses are private. Could an authoritative server answer bitebuddy.in with 192.168.1.20 for public users?
It could publish it, but it would be useless: private addresses are not routable on the internet, so every customer's phone would try a device on its own home network.
:::

<Done id="L02-u3" />

## Who controls bitebuddy.in, and how can DNS steer Delhi users to Delhi servers?

Bitebuddy's founders want the domain `bitebuddy.in`. They pay a website a few hundred rupees and get it. But "buying a domain" touches four different organisations, and engineers get asked how they fit together.

**Predict first:** when you buy a `.com` on GoDaddy, does GoDaddy own the `.com` list?

No. GoDaddy is a shop. The list belongs to someone else.

### Who owns what

| Role | What it does | Examples |
|---|---|---|
| ICANN / IANA | Coordinates the root zone, allocates IP blocks, keeps protocol numbers | One global body |
| Registry (TLD operator) | Runs a TLD's database and its name servers | Verisign for `.com`, NIXI for `.in`, Anguilla's government for `.ai` |
| Registrar | Sells names to the public and talks to registries for you | GoDaddy, Namecheap, Route 53's registration service |
| DNS host | Runs the authoritative name servers holding your records | Registrar's own DNS, Amazon Route 53, Cloudflare |

IANA's rules also reserve address ranges: `10.x.x.x` and `192.168.x.x` are private and never appear on the public internet (Session 1).

Registries earn a fee on every registration and renewal, which pays for their servers. The registrar adds its own margin on top, so the price you pay grows with each layer between you and the registry. Some TLDs are government-run: **NIXI** (National Internet Exchange of India) runs `.in`, and `gov.in` is reserved for the Indian government. `.com` is run by a private company, Verisign. The lecture's favourite story: `.ai` is the country code of **Anguilla**, a small British territory in the Caribbean. The AI boom made `.ai` fees about a fifth of its government's revenue in 2023, according to the IMF, up from around 5% before the rush.

There are about 1,400 TLDs today (IANA's list had 1,435 when this was written; the lecture's "2,000 to 3,000" is high). Anyone can register most TLDs, not just residents. But registering someone else's brand to resell it (cybersquatting) is a losing game: dispute processes let the brand owner take the name back.

A student asked whether you could create your own TLD. That is a different thing from registering a name under one: an organisation applies to ICANN to become the registry for a new TLD (like `.bitebuddy`) during ICANN's occasional application rounds, pays a fee in the hundreds of thousands of dollars, and must then run the registry itself. Buying `bitebuddy.in` is just renting one entry in NIXI's list.

Where are the rules written down? In **RFCs** (Requests for Comments), the public documents that define DNS, TCP, HTTP and nearly every other internet protocol. When two sources disagree about how a protocol behaves, the RFC wins.

### The registration flow

```mermaid
sequenceDiagram
  participant You as Bitebuddy
  participant G as Registrar
  participant N as .in registry
  participant R as Route 53
  You->>G: Is bitebuddy.in free? Buy it for 2 years
  G->>N: Check and register bitebuddy.in
  N-->>G: Registered to you until 2028
  You->>R: Create hosted zone for bitebuddy.in
  R-->>You: Your 4 name servers: ns-1, ns-2, ns-3, ns-4
  You->>R: Add record: bitebuddy.in A 13.200.10.5
  You->>G: Set name servers to Route 53's 4
  G->>N: Update NS records for bitebuddy.in
  Note over N: .in servers now refer resolvers to Route 53
```

Pause after the third arrow. The name is yours until 2028, but open `bitebuddy.in` in a browser and nothing loads: no name server holds an address for it yet, and there is no server to reach anyway. **Registering a name gives you the right to use it, not a website.** The next steps fix that. One zone can also point several names at the same server: `bitebuddy.in` and `order.bitebuddy.in` can both hold A records for 13.200.10.5.

Read it bottom up and you get the lookup from the last unit: the registry's TLD servers point at Route 53, and Route 53 holds the A record. If you use the registrar's own DNS, the registrar does the middle steps for you, which is the "just use GoDaddy, they handle everything" answer.

<Board src="/boards/L02/domain-registration.jpg" at="1:29:30" caption="GoDaddy registers example.com with Verisign; the records live in Route 53 (a.b.c.d); Verisign's entry points to that name server." />

::: warning The lecture simplified two steps
It said Route 53 checks with Verisign that you own the domain and "verifies your certificate". It doesn't: you create a hosted zone, Route 53 gives you name server names, and you set those at your registrar, which tells the registry. And a registration is a time-limited lease (1 to 10 years), not a certificate. The lecture was right that registries store name server *names* (like `ns-123.awsdns-45.com`) rather than raw IPs, because the provider's IPs can change behind the name.
:::

### What goes in your zone

The records you'll actually set:

| Record | Means | Bitebuddy example |
|---|---|---|
| A | Name to IPv4 address | `bitebuddy.in` to `13.200.10.5` |
| AAAA | Name to IPv6 address | `bitebuddy.in` to `2406:da1a::5` |
| CNAME | This name is an alias for another name | `www.bitebuddy.in` to `bitebuddy.in` |
| MX | Where email for the domain goes | `bitebuddy.in` to a mail provider's servers |
| NS | These servers are authoritative for the zone | The four Route 53 servers |
| SOA | Zone metadata, including how long to cache "no such record" | One per zone |

**Negative answers are cached too.** Two different "no" answers exist:

- **NXDOMAIN**: the name does not exist at all (`biteebuddy.in`, a typo).
- **NODATA**: the name exists but has no record of the type asked. Bitebuddy hasn't set up email yet, so a mail server asking for the MX record of `bitebuddy.in` gets, from Bitebuddy's authoritative server, response code NOERROR with an empty answer and the zone's SOA record attached. The website keeps working, because its A record is untouched.

Don't confuse NODATA with a referral. A referral from a root or TLD server also says NOERROR with an empty answer, but it attaches NS records ("ask these servers"). The SOA is what marks a real "no".

Resolvers cache both kinds of "no" for a time taken from the zone's SOA record, so a flood of typo lookups doesn't hammer your name servers. A cached "no MX record" only covers MX; it says nothing about other record types for the same name.

### DNS as the first load balancer

Why spend an hour of a design course on DNS? Because **DNS is the first place traffic gets distributed, before any load balancer sees a request.** An authoritative server can hold several IPs for one name and choose which to return. Bitebuddy runs servers in Delhi, Mumbai and Bengaluru, and wants a lookup from the north to get the Delhi IP, the west Mumbai, the south Bengaluru. The lecture named Route 53 for this. The right Route 53 feature is **geoproximity routing**: you give each set of servers its latitude and longitude, and Route 53 answers with the closest one. (Its *geolocation* routing only goes down to continent, country or US state, so it can't split India by city, and *latency* routing only chooses between AWS regions.)

```mermaid
flowchart LR
  Q["Lookup: bitebuddy.in"] --> A["Authoritative DNS, geo routing"]
  A -->|"from Lucknow"| D["Delhi servers"]
  A -->|"from Pune"| M["Mumbai servers"]
  A -->|"from Chennai"| B["Bengaluru servers"]
```

Two limits worth knowing: the server usually sees the *resolver's* address, not the user's, so a user on a far-away resolver may be misrouted (resolvers that support the *EDNS client subnet* extension pass along a shortened version of the user's address, which helps); and cached answers keep pointing at a region until their TTL expires. Within each region you still need load balancers; DNS only picks the region. [Session 8](./08-load-balancing) covers the rest.

::: details Check yourself: Bitebuddy moves its DNS from the registrar's servers to Route 53 but forgets to update the name servers at the registrar. What do customers see?
The old setup keeps working (or keeps failing) as before. The .in TLD servers still refer resolvers to the registrar's name servers, so Route 53's records are never asked for.
:::

::: details Check yourself: an email-testing tool reports "bitebuddy.in has no MX record". Does that mean the domain doesn't exist?
No. If the domain didn't exist, the answer would be NXDOMAIN and the website would be unreachable too. "No MX record" is NODATA: the name exists, it just has no mail record yet.
:::

::: details Check yourself: the Basics page separated latency from throughput. Which one does geo routing mainly improve for a customer in Chennai?
Latency. Sending them to Bengaluru instead of Delhi shortens every round trip. Throughput comes from how many servers each region has, which geo routing doesn't change.
:::

<Done id="L02-u4" />

## Why did web pages load in pieces on HTTP/1.1?

Paradise Kitchen's menu page on Bitebuddy's website needs one HTML file, two CSS files, three JavaScript files and 40 dish photos. That's 46 requests, not one.

**Predict first:** loading amazon.com once in a browser triggers how many HTTP requests? 1, 3, or about 90?

About 90. The lecturer opened Chrome's DevTools Network tab during class: the Amazon homepage fired 88 to 95 requests (HTML, CSS, scripts, fonts, icons, tracking calls), all to port 443, and many more were served from cache. Try it yourself: open DevTools, Network tab, reload any big site and read the request count at the bottom.

Why so many? CSS and JavaScript *can* be written inline inside the HTML, which would save requests. Developers split them into separate files anyway, so each part is easier to debug, maintain and reuse (separation of concerns). The page needs at least three fetches, HTML, CSS and JS, plus every image, icon and font.

### One request at a time per connection

HTTP/1.1 is a **text-based** protocol: the request line and headers are plain readable text.

```text
GET /menu/42 HTTP/1.1
Host: bitebuddy.in
Accept: text/html
```

Over one TCP connection, HTTP/1.1 delivers **one response at a time, in request order.** In practice browsers go further and keep one request outstanding per connection: they send the HTML request, then wait until the entire HTML response has arrived before sending the CSS request on that connection. A slow or large first response holds back everything behind it.

This is **head-of-line blocking at the application layer**: HTTP's own rules, not TCP's, make the second response wait. The lecture's picture of what the user sees: plain HTML first, then the page suddenly gets styled when the CSS lands, then becomes clickable when the JS lands, then images pop in one by one. The lecturer's picture: an airport queue where the person in front is still hunting for their passport while you stand ready with DigiYatra done, and the gate won't let you past.

<Board src="/boards/L02/http11-hol.jpg" at="1:52:00" caption="One connection between the purple lines: the HTML request goes over, the HTML response comes back, and CSS and JS (below the board) wait their turn." />

```mermaid
sequenceDiagram
  participant B as Browser
  participant S as Server
  Note over B,S: One TCP connection, no pipelining
  B->>S: GET /menu.html
  S-->>B: menu.html, 60 KB, slow to generate
  B->>S: GET /style.css
  S-->>B: style.css
  B->>S: GET /app.js
  S-->>B: app.js
```

### The workarounds, and why they fell short

- **Persistent connections (keep-alive)** are the default in HTTP/1.1: one connection serves many requests in a row, so you don't pay a new handshake per file. They don't fix the waiting.
- **Pipelining** lets the client send several requests without waiting. But the server must send responses **in the same order** as the requests. If `/menu.html` takes 2 seconds to build and `/style.css` takes 5 ms, the CSS response still waits behind the HTML. Browsers turned pipelining off because of this and buggy proxies.
- **Parallel connections** are what browsers actually do: about 6 TCP connections per site, each with its own handshake, socket and buffers on both ends. More work for the OS and the server, which is the lecture's point that HTTP/1.1 is "inefficient".

That's also why real pages didn't render strictly one file after another, as the lecture's picture suggested: about six files were in flight at once per site. Six is a browser choice, not a protocol limit.

**Worked example.** 46 small files, 100 ms round trip, assume each file takes about one round trip.

- One connection: 46 × 100 ms = 4.6 s.
- Six connections: 46 ÷ 6 ≈ 8 rounds × 100 ms = 0.8 s, plus setting up six connections (TCP and TLS handshakes, roughly 2 round trips each, done in parallel).

### How does the browser know where a response ends?

On a reused connection, the receiver must know where one response stops and the next begins. HTTP/1.1 has three ways:

- **`Content-Length: 5120`**: the body is exactly 5,120 bytes.
- **`Transfer-Encoding: chunked`**: for bodies whose size isn't known up front (a big report being generated on the fly). The body goes out in chunks, each prefixed with its size, ending with a zero-size chunk. The connection stays reusable.
- **Closing the connection**: the body ends when the connection closes. Works, but the connection can't be reused.

A sender must never send both `Content-Length` and `Transfer-Encoding` in one message; mismatches between the two are a classic attack (request smuggling). Some responses never have a body regardless of headers, such as `204 No Content`.

::: details Check yourself: one open HTTP/1.1 connection, no pipelining, 100 ms round trip (50 ms each way), tiny files. The HTML takes 300 ms to generate, the CSS 10 ms. The browser asks for the HTML at time 0. When does the CSS finish arriving? And if the CSS had gone on a second, already-open connection at time 0?
One connection: the HTML request arrives at 50 ms, is ready at 350 ms and is back at 400 ms. Only then does the CSS request go out: there at 450, ready at 460, back at 510 ms. Second connection: 50 + 10 + 50 = 110 ms. The CSS spent 400 ms waiting on HTTP's ordering, not on the network.
:::

::: details Check yourself: if parallel connections help so much, why did browsers stop at about 6 per site instead of opening 46?
Every connection costs handshakes, a socket and buffers on both ends, and its own slow start while TCP probes the network. Dozens per user would overload servers and make connections compete with each other for bandwidth. Six was the compromise.
:::

::: details Check yourself: using the Basics page's numbers, why do six parallel connections help a page of many small files more than a faster server would?
Small files are dominated by latency (round trips), not by server work. A faster server shaves milliseconds of compute; parallel connections cut the number of sequential round trips from 46 to about 8.
:::

<Done id="L02-u5" />

## How does HTTP/2 send everything over one connection, and why can it still stall?

Bitebuddy's menu page moves to HTTP/2. Now all 46 requests share a single connection. On good Wi-Fi the page is noticeably faster. On a crowded train with patchy 4G, it sometimes freezes completely for a moment, worse than before.

**Predict first:** if HTTP/2 lets requests share one connection without waiting, what could still make *all* of them wait?

Something below HTTP. Hold that thought.

### Change 1: binary framing

HTTP/2 keeps the same meaning (methods, status codes, headers, bodies) but changes how it travels. Every message is split into **frames**: small binary units with a fixed 9-byte header saying the frame's length, type (HEADERS, DATA, SETTINGS, WINDOW_UPDATE and others) and which **stream** it belongs to. Binary fields are faster to parse than text and take less space.

Headers are also compressed with **HPACK**. Common headers sit in a numbered table both sides know, so `:method: GET` goes over the wire as a single small number instead of text, and headers repeated on every request (cookies, user agent) are sent once and then referred to by index. The lecturer's illustration was "GET = 0, POST = 1, PUT = 2, so 2 bits instead of several characters"; HPACK's real table differs, but the idea is the same: agree on a dictionary, send indices.

::: warning What binary framing does not do
The lecture suggested HTTP/2 removes JSON serialisation (turning an object into text to send, and parsing it back on arrival). It doesn't: the frames are binary, but the body inside them is whatever you send, and a JSON API still sends JSON text. Binary bodies come from a different choice, such as gRPC's Protocol Buffers, which happens to run on HTTP/2.
:::

### Change 2: streams and multiplexing

Each request-response pair gets its own **stream** with a number (streams the client opens are odd: 1, 3, 5...). Because every frame is labelled with its stream, frames from different streams can be **interleaved** on one connection: a bit of HTML, a bit of CSS, a bit of JS, more HTML. This is **multiplexing**. Within one stream, frames stay in order. Across streams, DATA frames (the bodies) can be mixed freely; the one rule is that a request's or response's headers go out as one unbroken block, with no other stream's frames in the middle.

<Board src="/boards/L02/http2-multiplexing.jpg" at="2:05:30" caption="Three streams (HTML red, CSS green, JS yellow) interleaved on one connection: HTML 1, CSS 100, HTML 2, JS 300." />

The numbers inside the boxes are the board's illustration. A real HTTP/2 frame carries only its stream ID, with no per-stream sequence number: frames of one stream are in order because TCP delivers all bytes in order. A frame can also span two TCP segments.

So if the 2 KB JSON for the menu is ready while a 5 MB photo is halfway out, the server can slip the JSON's frames in between the photo's and the JSON finishes first. **HTTP/2 removed application-layer head-of-line blocking: no request waits for another request's response.** One connection replaces six, with one handshake.

### Flow control per stream

A fast server could flood a slow phone. HTTP/2 has **flow control windows** at two levels: one per stream and one for the whole connection. The sender may only send DATA frames while both windows have room; the receiver grants more room with WINDOW_UPDATE frames.

**Worked example.** Follow the windows as the server sends a dish photo on stream 1 and the menu JSON on stream 3. The phone starts by granting 16,000 bytes on the connection and 16,000 on each stream.

| Step | Stream 1 window | Stream 3 window | Connection window |
|---|---|---|---|
| Start | 16,000 | 16,000 | 16,000 |
| Server sends 10,000 bytes of photo | 6,000 | 16,000 | 6,000 |
| Server sends 6,000 bytes of JSON | 6,000 | 10,000 | 0 |
| Phone sends WINDOW_UPDATE for the connection, +20,000 | 6,000 | 10,000 | 20,000 |
| Server sends the rest: 6,000 photo, 10,000 JSON | 0 | 0 | 4,000 |

At step 3 the JSON stream still has 10,000 bytes of credit but can send no more body bytes, because the connection window is empty. At the last step the connection has 4,000 left, but neither stream can use it until the phone grants them stream credit. **Each DATA frame needs room in both windows; the smaller one decides.**

Only DATA frames count against the windows. HEADERS frames and the WINDOW_UPDATE frames themselves don't, so a stream with a zero window can still send its headers.

### The catch: TCP can't see streams

Streams exist only inside HTTP/2. **TCP below sees one byte stream** and numbers it with its own sequence numbers. It has no idea which bytes are HTML and which are JS.

So when one TCP segment carrying a few JS frames is lost, TCP does what unit 1 described: it holds every later byte, including complete HTML and CSS frames, until that segment is resent.

```mermaid
flowchart LR
  subgraph H2["HTTP/2: three streams"]
    H["HTML frames"]
    C["CSS frames"]
    J["JS frames"]
  end
  H2 --> T["TCP: one ordered byte stream"]
  T --> L["Segment with JS lost"]
  L --> W["HTML and CSS bytes behind it wait too"]
```

This is **head-of-line blocking at the transport layer**. HTTP/1.1 blocked at the HTTP level; HTTP/2 moved the blocking down into TCP. And because everything now rides one connection, one loss stalls the whole page, whereas with HTTP/1.1's six connections a loss stalled only one sixth of it. That's the crowded-train freeze: **on lossy networks HTTP/2 can be slower than HTTP/1.1.**

::: details Check yourself: is TCP head-of-line blocking still possible with HTTP/2 when no packet is ever lost?
Yes. A segment that takes a slower route is enough, as in this page's opening example. Until it arrives, TCP holds every segment behind it, whichever streams they belong to, even though everything eventually arrives. Loss makes the stall longer because the gap waits for a resend.
:::

::: details Check yourself: the lost segment only held bytes of a tiny favicon. Why can't HTTP/2 tell TCP to skip it and deliver the rest?
TCP offers one ordered byte stream with no idea where frames begin or end, and no way to hand up bytes past a gap. Skipping is impossible without replacing TCP, which is what HTTP/3 does.
:::

::: details Check yourself: Session 1's encapsulation puts an HTTP/2 frame inside a TCP segment inside an IP packet. Which header carries the stream ID, which carries the sequence number TCP orders by, and why does that matter?
The stream ID is in the HTTP/2 frame header, which to TCP is just payload. The sequence number is in the TCP header. TCP orders and repairs using only its own header, so it cannot treat streams separately, however HTTP/2 labels them.
:::

<Done id="L02-u6" />

## How does HTTP/3 stop one lost packet from stalling every stream?

A Bitebuddy rider is tracking a pickup on the app while moving from the restaurant's Wi-Fi onto 4G, on a network that drops 2% of packets. With HTTP/2 over TCP, every drop freezes everything, and moving from Wi-Fi to 4G kills the TCP connection outright.

**Predict first:** the problem is TCP's retransmit-and-wait, which lives in every operating system's kernel. Can you fix it while keeping TCP?

No. If you use TCP you get its in-order delivery, everywhere, always.

### Leave TCP, keep reliability

The class polls showed the instinct: "reliable means TCP", "HTTP runs on TCP", "UDP can't be reliable". HTTP/3 breaks all three. It runs over **UDP**, with a new protocol called **QUIC** on top that rebuilds reliability, but per stream:

- Every piece of data carries its **stream ID** and its **offset** (position) within that stream.
- Each packet has a **packet number**, which is never reused. If a packet is lost, its data is sent again in a *new* packet with a new number.
- The receiver acknowledges with ranges ("got packets 1 to 9 and 11 to 20"), and the sender works out what to resend.
- **A gap holds up only the stream it is in.** Other streams are handed to the app as soon as their bytes are in order.
- One packet can carry bytes from several streams. Lose it, and every stream with bytes in it waits for the repair; streams with nothing in it carry on.

<Board src="/boards/L02/http3-quic.jpg" at="2:33:20" caption="HTML, CSS and JS frames get a sequence number and stream ID before going down to plain UDP; reassembly and repair happen at the top, per stream." />

The board's single "sequence number" is really two numbers in QUIC. By now you have met four different numberings, and exam questions like to mix them up:

| Number | What it identifies |
|---|---|
| TCP sequence number | A byte's position in the connection's one shared byte stream |
| HTTP/2 stream ID | Which request-response a frame belongs to (no position) |
| QUIC stream offset | A byte's position within its own stream |
| QUIC packet number | One particular transmission; a resend gets a new one |

```mermaid
flowchart LR
  subgraph Old["HTTP/2 stack"]
    A1["HTTP/2"] --> B1["TLS"] --> C1["TCP, in the OS kernel"] --> D1["IP"]
  end
  subgraph New["HTTP/3 stack"]
    A2["HTTP/3"] --> B2["QUIC: streams, loss recovery, TLS 1.3 built in"] --> C2["UDP"] --> D2["IP"]
  end
```

**Worked example.** The rider's app has three streams open: the order details, the map tiles and the customer's photo. Packet 40 is lost; it carried the next bytes of both the order details and the photo. Packets 41 and 42, carrying only map tiles, arrive.

- Map tiles: nothing missing in that stream, delivered to the app right away.
- Order details and photo: both wait for their missing bytes. Any later bytes of those streams sit in a buffer for that stream only.
- The lost bytes go out again in a new packet, say packet 45, never as "packet 40 again". They keep their stream offsets, so each stream slots them back in place.
- The loss still tells QUIC's congestion control that the network is struggling, so the whole connection may send a little slower. Independence is about delivery, not about bandwidth.

::: warning The lecture called QUIC an application-layer protocol
More precisely, QUIC is a transport protocol that runs in user space (inside the browser or server program) on top of UDP, instead of inside the OS kernel like TCP. The lecturer's point stands: the reliability work moved up out of the kernel, where it could be redesigned.
:::

### Bonus features that fall out of the redesign

- **Faster setup.** TCP plus TLS 1.3 needs a round trip for TCP and another for TLS before the first request. QUIC combines them into one.
- **0-RTT on repeat visits.** If the phone has talked to the server before, it can send its first request in the very first flight, before any reply (zero round trips of waiting). The server may refuse 0-RTT, and the client then resends the request normally.
- **The 0-RTT catch: replay.** An attacker who copies that first flight can send it again, so 0-RTT must only carry requests that are safe to repeat. `GET /menu` is fine; `POST /orders` is not (two biryani orders).
- **The 0-RTT catch: weaker forward secrecy.** *Forward secrecy* means that if a server's secret leaks next year, traffic someone recorded today still can't be decrypted. 0-RTT data is encrypted with a key carried over from the earlier visit, so it has less of this protection than data sent after the handshake.
- **Connection migration.** TCP identifies a connection by source IP, source port, destination IP and destination port. When the rider's phone moves from Wi-Fi to 4G, the IP changes and the TCP connection is dead. QUIC identifies connections by a **connection ID** inside each packet, so the server can recognise the rider's packets from the new address. It first checks the new path (a quick challenge and response) to make sure the address is real. This works if the server supports migration, the new network lets QUIC through and the connection hasn't timed out. Then the streams survive, with perhaps a brief slowdown while congestion control adapts.

### How HTTP/3 uses QUIC

- Each request-response pair gets its own bidirectional QUIC stream.
- Connection-wide settings travel on separate one-way **control streams**.
- HTTP/3 relies on QUIC for delivery and retransmission; it has no repair mechanism of its own.
- Methods and status codes are unchanged: `GET` is still `GET`.
- Header compression changes from HPACK to **QPACK**. HPACK assumed headers arrive in order, which only TCP guarantees. With QPACK, a stream can still be briefly blocked if its headers refer to a dictionary entry that hasn't arrived yet. Each side limits how many streams may be blocked this way, and streams that don't use that entry carry on.

Browsers learn a site supports HTTP/3 from a response header (`Alt-Svc`) or DNS, and fall back to HTTP/2 over TCP when a network blocks UDP. (The lecture's "TCP is rarely used" is overstated; a large share of web traffic is HTTP/3 today, and the rest still uses TCP.)

| | HTTP/1.1 | HTTP/2 | HTTP/3 |
|---|---|---|---|
| Transport | TCP | TCP | QUIC over UDP |
| Format | Text | Binary frames | Binary frames |
| Requests per connection at once | 1, or several queued with pipelining | Many (streams) | Many (streams) |
| Response-order blocking (HTTP level) | Yes | No | No |
| Transport-layer HOL | Per connection | Whole connection | Only streams with bytes in the lost packet |
| Header compression | None | HPACK | QPACK |
| Survives network change | No | No | Can, by connection ID |

::: details Check yourself: QUIC runs on UDP, and UDP doesn't retransmit. So can HTTP/3 lose a menu file?
No. QUIC detects the loss and resends the data in a new packet. UDP being unreliable only means QUIC has to do the reliability itself.
:::

::: details Check yourself: is it safe to send "POST /orders" as 0-RTT data?
No. 0-RTT data can be replayed, and placing an order twice charges the customer twice. Only safe-to-repeat requests like loading a menu belong in 0-RTT.
:::

::: details Check yourself: Session 1 showed a home router's NAT giving your phone a public port. The router reboots and your phone's traffic leaves from a new public port. Which can survive, a TCP connection or a QUIC connection?
The QUIC connection, assuming the server supports it and the connection hasn't timed out. TCP identifies the connection by IPs and ports, so to the server the new port is a stranger and the old connection is dead. QUIC finds the connection by its connection ID, checks the new path, and carries on.
:::

<Done id="L02-u7" />

## How does a chat message reach the other phone without being asked for?

A customer types "please ring the bell, don't knock" in the chat with the rider. The rider's phone should show it within a couple of seconds. The rider's phone didn't ask for anything; the message has to arrive on its own.

**Predict first:** a chat needs low latency. Should Bitebuddy's chat run over UDP?

No. Live chat needs every message, in order. Over plain UDP the customer's "don't knock" could simply vanish, or "ok" and "wait, wrong gate" could arrive swapped. That is TCP's job. The question is how the *server* can start a conversation, since in plain HTTP the client always asks first (the Basics page's rule).

### Option 1: keep asking (polling)

The rider's app could call `GET /messages?since=...` every 3 seconds. Most calls return nothing. With 50,000 riders online that is about 16,700 requests a second, almost all empty, and a message still waits up to 3 seconds. Long polling (the server holds the request open until something arrives) cuts the waste but still needs a new request after every message.

### Option 2: one response that never ends (server-sent events)

The customer's order screen only needs updates *from* the server: "accepted", "picked up", "2 minutes away". With **server-sent events (SSE)** the browser makes one ordinary HTTP request, and Bitebuddy keeps the response open, writing a new small text event each time the order changes. If the connection drops, the browser reconnects by itself and can say which event it saw last. It is plain HTTP, so it passes through proxies easily. The limit: it is one-way. A chat on SSE would still need a separate HTTP request for every message the rider sends back.

### Option 3: a permanent, two-way connection (WebSocket)

A **WebSocket** is a long-lived connection on which **either side can send at any moment**. The classic version, and the one the lecture showed, starts life as an ordinary HTTP/1.1 request over TCP asking to switch protocols:

```mermaid
sequenceDiagram
  participant A as Rider app
  participant S as Chat server
  Note over A,S: TCP handshake, then TLS for wss
  A->>S: GET /chat, Upgrade: websocket, Sec-WebSocket-Key
  S-->>A: 101 Switching Protocols, Sec-WebSocket-Accept
  Note over A,S: No more HTTP on this connection, only WebSocket frames
  S-)A: "please ring the bell"
  A-)S: "ok, 2 min away"
  S-)A: order status: picked up
```

- `ws://` is plain; `wss://` is WebSocket over TLS (secured), which is what real apps use. Open WhatsApp Web, DevTools, Network tab, and you'll see a `wss://` connection with `101` and `Upgrade` in its headers.
- After the 101 response, the connection carries **WebSocket frames**, not HTTP. Messages can be split into fragments; small control frames (ping, pong, close) may be slipped between the fragments of a larger message.
- **The client must mask every frame it sends, and the server must not mask its frames**, even over `wss`. Masking means scrambling the frame's bytes with a fresh random 4-byte key that travels in the frame header, so the server can unscramble them. It stops a malicious page from choosing the exact bytes on the wire, making its traffic look like HTTP to old proxies and poisoning their caches.
- It is **full duplex**: both sides send whenever they want. **It is still TCP underneath, so a lost segment still stalls every message behind it.**
- Newer standards can also run a WebSocket as one stream inside an HTTP/2 connection, or inside HTTP/3 over QUIC. Each WebSocket is still a single ordered stream, so a gap still stalls the messages behind it.

<Board src="/boards/L02/websocket.jpg" at="2:48:00" caption="Both phones keep a WebSocket to the server (wss). 'Hi' goes up one connection and down the other, under 3 to 5 seconds, all over TCP." />

The lecture's flow for a chat app, with one correction: opening the chat window makes a normal REST call to load the history ("get all messages in this conversation"), and the app opens its WebSocket with a separate upgrade request (the lecture tied the upgrade to the first message; in practice apps open it when the screen or app starts). When the app is closed there is no WebSocket, so the server sends a push notification through Apple's or Google's notification service instead. Notifications can be stale: in class, a sender deleted a message after the notification went out, and the notification could still show the old text (students reported WhatsApp now updates it to "message deleted"). Tapping a notification opens the app, which fetches fresh data, so the chat screen is the source of truth.

| | Short polling | Long polling | Server-sent events | WebSocket |
|---|---|---|---|---|
| Who can send | Client asks | Client asks, server answers late | Server to client only | Both, any time |
| Wasted requests | Many | Few | None | None |
| Bitebuddy use | Rarely-changing data | Fallback | Live order status feed | Rider chat, live tracking |

### Not peer-to-peer

**A WebSocket connects a client to a server, never two phones to each other.** The customer's message goes up the customer's WebSocket to Bitebuddy's server, gets stored, then goes down the rider's WebSocket. Peer-to-peer means devices exchange data directly, as BitTorrent does when you download from another user (a "seeder") instead of from a central server. The lecturer said candidates often get this wrong in interviews. WebRTC, which can connect two devices directly for calls, is in [Session 4](./04-hld-fundamentals-2).

### Why not WebSocket over UDP?

Asked in class. Two reasons: chat needs reliable, ordered delivery, which UDP doesn't give; and a WebSocket needs a *connection*, meaning both ends have recorded each other's address and port and agreed to accept data at any time, which UDP never sets up. Raw UDP is the problem, not UDP itself: a WebSocket over HTTP/3 does travel in UDP packets, because QUIC on top supplies the reliable, ordered connection.

::: details Check yourself: Session 1 covered NAT. Why can't Bitebuddy's server simply open a new connection to the rider's phone whenever a message arrives?
The phone sits behind NAT (often the mobile carrier's) and has no public address and port the server can reach. NAT only lets in traffic belonging to connections the phone opened itself. So the phone opens the WebSocket and keeps it open, and the server pushes down that.
:::

::: details Check yourself: Bitebuddy's chat server starts masking the frames it sends to riders "for extra safety". What happens?
The riders' apps should close the connection. The protocol forbids servers from masking, and a compliant client treats a masked frame from the server as an error. Masking is the client's job only.
:::

::: details Check yourself: reuse unit 6. A rider's WebSocket carries chat and live location updates. One TCP segment is lost. What happens to the location updates behind it?
They wait. WebSocket runs over a single TCP connection, so transport-layer head-of-line blocking applies exactly as in HTTP/2.
:::

<Done id="L02-u8" />

## Interview angle

Two places this session pays off in a design interview. First, the opening "what happens when a user opens the app" walk-through: DNS (with geo routing as the first load-balancing step), TCP and TLS setup, then HTTP. Second, any real-time feature (chat, live tracking, notifications): say which transport, which protocol, and how the server pushes. Name the trade-off out loud: reliability and order (TCP) versus timeliness (UDP), and where head-of-line blocking appears.

::: details "Why do video calls use UDP? TCP has a slow handshake, right?"
The handshake is one round trip, once. The real problem is TCP's reliability: a lost packet holds every later packet until it is resent, so the video freezes, and the resent frame is too late to show anyway. UDP delivers what arrives and the call skips a frame instead.
:::

::: details "Walk me through what happens when a user types bitebuddy.in."
Browser, OS and router caches; then the recursive resolver's cache; on a miss, the resolver asks a root server (referral to .in), the .in TLD server (referral to our name servers), and our authoritative server, which can return the nearest region's IP. Then TCP and TLS handshakes, then HTTP requests for the page and its assets.
:::

::: details "HTTP/2 multiplexes requests. Why did anyone need HTTP/3?"
HTTP/2 removed blocking at the HTTP level but put every stream on one TCP connection, and TCP delivers bytes strictly in order. One lost segment stalls all streams. HTTP/3 runs over QUIC on UDP, which orders data per stream, so a loss stalls only the streams that had bytes in the lost packet. It also gets faster setup and can survive network changes.
:::

::: details "Is a WebSocket peer-to-peer? How would you scale chat to a million riders?"
No, it's client to server; messages are relayed by the server. Each server holds a large number of long-lived connections, so you need to know which server holds the recipient's connection (a registry of user to server) and a way to pass messages between servers (a message bus). If the recipient is offline, store the message and send a push notification.
:::

::: details "The constraints changed: your Mumbai region goes down, and your geo DNS records have a 24-hour TTL. What happens?"
Resolvers that cached the Mumbai IP keep sending users there for up to a day, so western India sees an outage even though Delhi and Bengaluru are healthy. Fix: short TTLs (like 60 seconds) on routing records, health checks so DNS stops handing out dead regions, and a load balancer or anycast layer in front that can fail over without waiting for caches.
:::

## Exam and assignment prep

The assignment for this session is multiple-correct MCQs, and it goes beyond what the board showed. It tests:

- **TCP arithmetic**: SYN and FIN use one sequence number each, a plain ACK uses none; cumulative ACKs; buffering out-of-order data; SACK; retransmissions reuse sequence numbers.
- **DNS**: referrals from root and TLD, glue versus authoritative answers, CNAME chasing with separate TTLs, NXDOMAIN versus NODATA and negative caching.
- **HTTP/1.1**: persistent connections, pipelining's in-order responses, Content-Length versus chunked versus close-delimited bodies.
- **HTTP/2**: interleaved frames, one shared TCP sequence space, HPACK, stream and connection flow-control windows.
- **HOL blocking**: application layer (HTTP/1.1) versus transport layer (HTTP/2 over TCP).
- **QUIC and HTTP/3**: per-stream delivery after loss, new packet numbers for resent data, congestion control still shared, connection IDs and path validation, 0-RTT replay risk, stream mapping, control streams, QPACK blocking.
- **WebSocket**: 101 upgrade, client-only masking, control frames between fragments, still TCP.

**Common traps**

- "Absolute" options: *always*, *must*, *never*, *exactly the same*. Most protocols have a "may" in the real rule.
- Confusing what is shared and what is per stream: HTTP/2 streams share TCP ordering; QUIC streams share congestion control but not ordering.
- Treating a UDP-based protocol as unreliable. QUIC is reliable.
- Thinking a running handler can send its response early in HTTP/1.1 pipelining. It can compute early; it can't send early.

::: details Q1. The server's ISN is 30,000. After the handshake it sends three responses of 500, 1,200 and 300 bytes. What is the sequence number of the third response's first byte, and what ACK does the client send after receiving everything?
First data byte is 30,001. The responses start at 30,001, 30,501 and 31,701. The client's ACK is 31,701 + 300 = 32,001.
:::

::: details Q2. How many duplicate ACKs make a TCP sender resend at once without waiting for its timer, and why not resend after the first one?
Three. Packets are often merely reordered, which produces one or two duplicate ACKs with nothing lost; waiting for three avoids needless resends.
:::

::: details Q3. On a mobile network losing 2% of packets, can HTTP/1.1 with 6 connections beat HTTP/2 with 1 connection? Why?
Yes. Over HTTP/2, every loss stalls all streams on the single TCP connection. Over six HTTP/1.1 connections, a loss stalls only the one connection it happened on while the other five keep delivering.
:::

::: details Q4. A resolver asks bitebuddy.in's authoritative server for the TXT record of partners.bitebuddy.in and gets NXDOMAIN. Then it asks the same server for the A record of riders.bitebuddy.in and gets NOERROR, an empty answer and the zone's SOA. Which name exists?
Only riders.bitebuddy.in. NXDOMAIN means partners.bitebuddy.in doesn't exist at all, under any record type. The empty NOERROR for riders is NODATA: the name exists but has no A record (it might have only an AAAA record). Both answers get cached for the negative TTL from the zone's SOA.
:::

::: details Q5. Which belongs in QUIC 0-RTT data: GET /restaurants/42/menu or POST /payments?
Only the GET. 0-RTT can be replayed by an attacker; repeating a menu fetch is harmless, repeating a payment isn't.
:::

::: details Q6. Bitebuddy's geo DNS records have a TTL of 3,600 seconds. The Mumbai region fails at 9:00 and DNS stops returning Mumbai's IP at 9:01. Until roughly when can some users still be sent to Mumbai?
Until about 10:01. A resolver that cached Mumbai's IP just before 9:01 may keep using it for the full hour. Short TTLs shrink this window.
:::

::: tip How this course is graded (from the end of the lecture)
50% assignments, 50% project or viva (teams, depending on compute available). The assignment half is your problem-solving percentage multiplied by your score in an assignment quiz held during the end term, which can include questions from the dashboard MCQs and from the assignments outside it. Once the advanced topics begin, expect at least one assignment per two classes outside the dashboard, submitted as a Docker image, on GitHub or on cloud infrastructure. Official reading the lecturer recommends goes into the additional resources column (column E) of the syllabus sheet.
:::

## Go deeper

- [High Performance Browser Networking](https://hpbn.co/), Ilya Grigorik's free online book: its TCP, UDP, HTTP/1.x, HTTP/2 and WebSocket chapters are the best long-form version of this whole session.
- [How DNS Works](https://dnsimple.com/comics/how-dns-works/), DNSimple's illustrated comic: the root, TLD and authoritative walk in ten minutes, plus a bonus episode on glue records.
- [HTTP/3 explained](https://http3-explained.haxx.se/): a short free book on why QUIC exists and how HTTP/3 maps onto it, from the people who build curl.
- [MDN: WebSocket API](https://developer.mozilla.org/en-US/docs/Web/API/WebSockets_API): how browsers open and use WebSockets, with pointers to WebTransport, the QUIC-based alternative.

## Cheat sheet

| Topic | Remember |
|---|---|
| TCP numbers | Seq = first byte's number; next = seq + payload. SYN and FIN use 1, plain ACK 0 |
| TCP ACK | "Send me this byte next." Cumulative, repeats while a hole exists |
| Lost segment | Later data buffered, duplicate ACKs, resend with same seq, SACK reports what's held |
| TCP vs UDP | Ordered and retransmitted vs best effort. Video, voice, games, DNS use UDP |
| Why not TCP for video | Retransmit-and-wait freezes later frames. Not the handshake |
| DNS lookup | Browser, OS, router, resolver cache, then root, TLD, authoritative. 13 root identities |
| Who owns a TLD | Registry: Verisign (.com), NIXI (.in), Anguilla (.ai). Registrar just sells |
| DNS records | CNAME is an alias with its own TTL. NXDOMAIN: no name. NODATA: name, no such record |
| DNS and load | Geo routing picks a region; TTL limits failover speed |
| HTTP/1.1 | Text, responses in request order, about 6 connections per site. Content-Length, chunked or close |
| HTTP/2 | Binary frames, HPACK, streams on one TCP connection. Flow control per stream and connection, DATA only |
| HOL blocking | HTTP/1.1: application layer. HTTP/2: transport layer (TCP). HTTP/3: only streams hit by the loss |
| HTTP/3 | QUIC over UDP: 1-RTT setup, 0-RTT resume (replayable, safe requests only), migration by connection ID |
| WebSocket | Upgrade, 101, full-duplex frames, client masks. Client to server, not peer-to-peer |
