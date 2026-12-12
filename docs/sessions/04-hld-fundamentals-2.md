---
title: WebRTC, scaling and consistent hashing
description: How WebRTC gets two phones talking directly, when to scale up or out, and how consistent hashing with virtual nodes decides which server owns which user.
outline: [2, 2]
---

# Session 4: WebRTC, scaling and consistent hashing

**2 Dec 2026 · about 55 minutes of reading, in 8 stops**

**You'll be able to**

- Explain why a video call runs over UDP and peer to peer, and name what signaling, STUN, hole punching and relay (TURN) each do.
- Pick a mesh or an SFU for a group call and back the choice with connection counts.
- Decide between vertical and horizontal scaling for app servers and databases, and say why stateful servers make it harder.
- Show with numbers why `user_id mod N` falls apart when you add a server, and route keys on a consistent hashing ring by hand.
- Explain how virtual nodes stop one crash from cascading, and when plain round robin is still the right call.

**The story so far**

[Session 1](./01-network-fundamentals) followed a packet across the internet (TCP, UDP, NAT). [Session 2](./02-application-layer) covered HTTP versions, DNS and WebSockets, and [session 3](./03-hld-fundamentals-1) started the HLD basics. This lecture finishes the networking thread with WebRTC, then revises the core of high level design: scaling, stateless vs stateful servers, and consistent hashing. The load balancing session ([session 8](./08-load-balancing)) assumes you already know consistent hashing, so this is where you learn it.

For Bitebuddy, this is the session where riders start video calling customers ("which gate is yours?") and the orders database outgrows one machine.

::: details Recap: what the lecture revised in its first 15 minutes
- **TCP handshake:** client sends SYN with a random starting sequence number, server replies SYN-ACK, client ACKs. "Connected" means both sides know each other and have set aside buffers. No wire or route is reserved.
- **Sequence numbers and ACKs:** each segment's number is the previous one plus the bytes of data it carries. An ACK says "I have every byte before X, send X next." Board example, 100 bytes per segment: the client sends 3, 103, 203 and 303. Segment 3 is lost, so every ACK keeps saying "3" while 103 to 303 wait in the server's buffer. When 3 is resent, the ACK jumps straight to 403. (The SYN itself uses up one sequence number, so data starts one past the random starting number.)
- **Head-of-line blocking:** HTTP/1.1 makes CSS and JavaScript wait for the HTML on one connection (application layer). HTTP/2 multiplexes streams over one TCP connection, but TCP sees one byte stream: if one segment of the HTML is lost, the CSS and JavaScript that already arrived sit undelivered too (transport layer). HTTP/3 moves to QUIC over UDP. QUIC tags every packet with a stream ID and offset, so a loss stalls only its own stream.
- **HTTP/2 binary framing:** sends compact binary frames instead of text. The lecture's "GET is 0, PUT is 1" was an illustration. The real savings come from binary frames plus header compression (HPACK). gRPC runs on HTTP/2 for this reason.
- **DNS:** no single server holds every name, so one company going down can't take DNS with it. For `amazon.com`, the resolver checks its cache, then asks a root server, which answers "ask the `.com` servers". The `.com` (TLD) server answers "ask Amazon's name servers". Amazon's authoritative name server returns the IP. The lecture said "13 entities" run the roots. There are 13 root server identities (a to m), run by 12 organisations.
- **WebSockets:** start as HTTP, send an Upgrade request, then keep one two-way TCP connection open so the server can push.
:::

::: tip The mock-interview misconception the lecturer keeps seeing
"TCP is slow because one lost packet means resending everything." False. The receiver keeps the later segments in its buffer and keeps asking for the missing one. Only the lost segment is resent. TCP's real cost is that the later data waits, undelivered, until the gap is filled.
:::

## Why can't a rider's video call just use WebSockets?

A Bitebuddy rider is standing outside a gated apartment block and taps "Video call customer". Chat already works over WebSockets ([session 2](./02-application-layer)). The obvious move is to push video frames down the same pipe.

**Predict first:** a video frame from 2 seconds ago gets lost. What should the receiving phone do: wait for it to be resent, or skip it?

### Speed vs reliability

Every real-time design trades these two off.

- **Chat needs reliability.** If a message shows "delivered" but never arrived, users lose trust. So chat accepts some delay and uses TCP, which retransmits and delivers in order. WebSockets give you two-way push on top of TCP, which is the fastest reliable option.
- **Video needs speed.** A video stream is a sequence of frames. If frame 1 is lost and frames 2 to 30 arrive, you want to show frame 30 now. Waiting for frame 1 would freeze the picture to replay something already stale.

**For live video, a late frame is a useless frame, so you want a transport that never waits for retransmissions.** That rules out TCP. A WebSocket is reliable and ordered (in practice it runs over TCP), so it rules out WebSockets too. The answer is UDP: no handshake, no retransmission, no ordering. UDP itself never resends a lost packet.

::: warning The lecturer simplified this
Real video is not a stack of independent pictures: most frames only store what changed since an earlier one. So WebRTC's media layer, on top of UDP, can ask for a lost packet again when the resend can still arrive before that frame is due on screen, or ask the sender for a fresh full frame (a keyframe). What it never does is hold up newer frames waiting, which is what TCP would force.
:::

### A first design: UDP through a server

Both phones still need a reliable channel for setup. They open an HTTP connection (over TCP) to the call server to join the room, authenticate, and share their **codecs**. A codec is a format for compressing and decompressing video, like JPEG or PNG for images. Years ago browsers needed Flash or Java plugins to play some formats. Today they ship with common codecs built in, but two devices still have to agree on one they both support.

Once the call starts, the video itself goes over UDP: each phone sends frames to the server, and the server forwards them to the other phone.

```mermaid
flowchart LR
  A["Rider phone, Bangalore"] -- "setup over HTTP/TCP" --> S["Call server, USA"]
  B["Customer phone, Bangalore"] -- "setup over HTTP/TCP" --> S
  A -- "video over UDP" --> S
  S -- "video over UDP" --> B
```

<Board src="/boards/L04/video-via-server.jpg" at="0:38:30" caption="Both devices talk HTTP over TCP to a server in the USA, and the video frames travel through it. The pink line underneath is the direct path the lecture wants instead." />

### Why it is still slow

The lecture's example: you are in a hostel on one campus, your friend is on another campus in the same city, and the server is in the USA. Every frame crosses the ocean twice.

| Path | Rough one-way delay |
|---|---|
| Bangalore to a US server | roughly 100 to 150 ms |
| US server back to Bangalore | roughly 100 to 150 ms |
| **Total via the server** | **roughly 250 ms** |
| Direct phone to phone in the same city | a few ms to tens of ms |

A common target for comfortable conversation is under about 150 ms one way. Relaying through the USA blows that budget before any processing happens. Pushing every call's video through central servers also burns a lot of bandwidth and creates congestion. **The fix is to cut the server out of the media path.**

### Check yourself

::: details Why is UDP fine for video but wrong for Bitebuddy's chat?
A lost video frame is replaced by a newer one within milliseconds, so waiting for a resend usually costs more than it saves. A lost chat message is never replaced. Losing it silently breaks the conversation and the delivery ticks, so chat needs TCP's retransmission and ordering.
:::

::: details Even a UDP-only call keeps a TCP connection to the server. Why?
Joining the room, auth, and codec exchange must arrive intact and in order. A lost "I support VP8 and H.264" message would break the call. So setup runs over a reliable channel (here HTTP on TCP; WebRTC lets the app pick), and the media prefers UDP.
:::

::: details Session 2 link: HTTP/3 also moved to UDP. Is that the same reason video did?
Partly. HTTP/3 left TCP to escape transport-level head-of-line blocking, but QUIC rebuilds reliability per stream because web pages need every byte. Video goes further: it accepts losing anything that can't be recovered before its playback deadline, because stale frames have no value.
:::

<Done id="L04-u1" />

## How do two phones talk when neither one is a server?

WebRTC (Web Real-Time Communication) is the open protocol that browsers and apps use for calls. Its big idea: once both phones have joined the room through the server, send the media **peer to peer (P2P)**, directly from one device to the other. That gives the lowest latency, and the call even survives if the call server dies mid-call, as long as the direct path keeps working. (You couldn't start a new call, because that needs the server. And if a phone switches from Wi-Fi to mobile data, reconnecting needs the server too.)

The lecture credited Google with building WebRTC for Meet. Closer to the record: Google bought Global IP Solutions in 2010, open-sourced the technology as WebRTC in 2011, and the IETF and W3C standardised it.

**Predict first:** the rider's phone knows the customer's address and sends UDP packets straight to it. Why might none of them arrive?

### Client vs server is about listening, not sending

Is a WebSocket peer to peer? No. When you send "hi" on a chat app, it goes to the server, and the server pushes it to your friend. That is client-server.

So what makes something a server? Both sides send and receive. In HTTP the client sends the request and the server sends the response. The difference is this: **a server is listening on a known port and accepts connections from anyone. A client accepts traffic only from places it has already contacted.**

That is why socket code for a server looks different from client code. A server calls `bind` (claim a port), `listen` (start waiting) and `accept` (take the next caller). A client just calls `connect` to someone else's port. Your phone runs no server. Unsolicited packets from a stranger get dropped.

A student asked: once a WebSocket is open, the phone is listening on it, so can't another server send on it too? No. An established connection belongs to exactly those two endpoints (both IPs and both ports). Packets from anyone else don't match it and are dropped.

::: warning The lecturer simplified this
The lecture said the operating system rejects unknown senders. In practice the main gatekeeper is the **NAT router and stateful firewall** in front of the phone ([session 1](./01-network-fundamentals)). When the phone at private `192.168.1.7:50000` sends out, the NAT rewrites the sender to its public address, say `49.36.12.8:62001`, and records that pairing (a **mapping**). A reply addressed to `49.36.12.8:62001` matches the mapping and is passed back to `192.168.1.7:50000`. An inbound packet that matches no mapping is dropped. The effect is the one the lecture described: you only hear back from someone you spoke to first.
:::

### Hole punching

That rule sounds like a dead end, but WebRTC uses it to its advantage. The lecture's analogy: a person who ignores strangers but always listens to someone they messaged first.

```mermaid
sequenceDiagram
  participant A as Phone A
  participant NA as A's NAT
  participant NB as B's NAT
  participant B as Phone B
  A->>NA: UDP to B's public address
  Note over NA: Mapping created, A now accepts replies from B
  NA-xNB: Dropped, B never contacted A
  B->>NB: UDP to A's public address
  Note over NB: Mapping created, B now accepts replies from A
  NB->>NA: Accepted, matches A's mapping
  NA->>A: Delivered
  A->>B: Next packets pass both ways
```

This is one possible order of events, the one the board shows:

1. A sends to B. B's side drops it, but A's NAT now expects traffic from B. A has "whitelisted" B.
2. B sends to A. A's side accepts it, because it matches. B's NAT now expects traffic from A.
3. From now on packets flow both ways. The video stream runs over this path.

**Sending is what opens the door: A's outgoing packet creates the mapping on A's side, whether or not it ever arrives.** This is called **hole punching**, like punching a hole through a wall so you can see through it. It looks like a TCP handshake, but there are no sequence numbers or ACKs. These are plain UDP packets.

::: warning The lecturer simplified this
The lecture said the first packet's *rejection* opens the connection. The rejection is incidental; the outgoing send does the work. In real WebRTC both phones fire small test packets (STUN "binding requests", run by ICE, below) at each other at the same time, so which one gets dropped first, if any, depends on timing and on how strict each NAT is.
:::

<Board src="/boards/L04/hole-punching.jpg" at="0:59:00" caption="Top: A's first packet is crossed out at B, B's reply gets through, then traffic flows both ways. Under each laptop is what it needed first: the other side's IP and UDP port. Bottom: a stranger (Amazon) sending unasked is rejected." />

### What has to happen before hole punching

1. **Know each other's public IP and UDP port.** Phones sit behind routers with private IPs. The media also runs on a different UDP port from the HTTP connection. A **STUN** server tells each phone the public IP and port the internet sees it as.
2. **Swap that information and agree on codecs and quality.** This exchange is called **signaling**. With a server in the middle, the server could **transcode** (decode the video and re-encode it in a format the other phone supports). Peer to peer, the two phones must agree on a codec up front.
3. **Punch the hole**, then stream.

::: warning The lecturer simplified this
The lecture said the STUN server "has both IPs and exchanges them". STUN only answers "here is your own public address". Each phone then sends its address to the other through the app's **signaling** channel (the same server connection used to join the room), along with its codec offer.
:::

### When P2P fails: relay

Strict corporate firewalls, some NAT types (notably "symmetric" NATs, which use a different public port for each destination), or blocked UDP ports can make direct connection impossible. Then the media goes through a **relay server**. In WebRTC that is a **TURN** server. If UDP is blocked outright, the phone can even reach TURN over TCP or TLS, giving up some speed to keep the call alive. The lecture noted that Google Meet relays through a server near you, not one across the world, so the worst case is still reasonably fast.

### Check yourself

::: details Why does A's first packet get dropped, and why is that fine?
B's NAT has no mapping for A, because B never contacted A, so it drops the packet. But sending it created a mapping on A's side, so when B sends to A, A accepts it. The send did its job even though the packet never arrived.
:::

::: details What breaks if the signaling server goes down mid-call? Before the call?
Mid-call, usually nothing: media flows directly between the phones. Only a change that needs renegotiating, such as a phone switching networks, would fail. Before the call, everything: the phones can't learn each other's addresses or agree on codecs, so they can never punch a hole.
:::

::: details Session 1 link: why can't B just use A's IP address from the A phone's settings screen?
That is A's private address (say 192.168.1.7), valid only inside A's home or carrier network. NAT rewrites it to a public IP and port on the way out. B needs the public one, which is exactly what STUN discovers.
:::

<Done id="L04-u2" />

## What happens when ten people join the same call?

Bitebuddy adds a group call for a restaurant manager, three kitchen staff and two riders. Six people, everyone sending video.

**Predict first:** with pure peer to peer, how many separate connections do six people need? And ten?

### Mesh: everyone connects to everyone

In pure P2P, each person must send their stream to every other person. The graph is a **complete graph**: every node is connected to every other node.

Why n(n-1)/2? Six people each connect to the five others: 6 × 5 = 30. But that counts the A to B link once for A and again for B, so halve it: 15 connections.

| People n | Connections n(n-1)/2 | Streams each person uploads (n-1) |
|---|---|---|
| 2 | 1 | 1 |
| 4 | 6 | 3 |
| 6 | 15 | 5 |
| 10 | 45 | 9 |
| 100 | 4,950 | 99 |

Worked example: if one video stream is roughly 1.5 Mbps, then in a 10-person mesh each phone uploads 9 × 1.5 = 13.5 Mbps and decodes 9 incoming streams. Most home uplinks and phone batteries can't sustain that. This is why early video apps capped calls at two or three people.

### SFU: one server that forwards selectively

For bigger calls, WebRTC goes back to a server, used in a smarter way. Every participant sends **one** stream up to a **Selective Forwarding Unit (SFU)**. The SFU decides which streams each participant should receive and forwards them. It does not decode or mix them.

```mermaid
flowchart TB
  subgraph Mesh["Mesh: 4 people, 6 links"]
    M1((A)) --- M2((B))
    M1 --- M3((C))
    M1 --- M4((D))
    M2 --- M3
    M2 --- M4
    M3 --- M4
  end
  subgraph Star["SFU: 4 people, 4 links"]
    S1((A)) --- F["SFU"]
    S2((B)) --- F
    S3((C)) --- F
    S4((D)) --- F
  end
```

The dense graph becomes a star (the lecture called it a tree): n connections instead of n(n-1)/2. **Each phone uploads its video once, to the SFU, instead of n-1 times.** (Often it uploads two or three quality versions of that one video at once, called **simulcast**, so the SFU can pick a version per viewer. That is still far less than n-1 copies in a big call.) Downloads are still up to n-1, but downloads are cheaper than uploads on most connections, and the SFU can send fewer or lower-quality streams to weak devices.

The lecture noted that a live class is the easy case: one presenter, many viewers, so data flows one way from a single source. A group call where everyone talks is the hard case.

<Board src="/boards/L04/sfu.jpg" at="1:04:10" caption="After the mesh: every laptop and phone has one two-way link to the SFU in the middle, which picks what to forward to whom." />

### The vocabulary interviewers expect

The lecture called its explanation a "super simplified version" and listed the terms to know:

| Term | What it does |
|---|---|
| Signaling | Exchanging session details (codecs, quality, addresses) through the app's server before media flows |
| STUN | Tells a device its own public IP and port |
| Hole punching | Both sides send first so their NATs accept each other's packets |
| Relay (TURN) | Forwards media when a direct path is impossible |
| ICE | The procedure that gathers all candidate addresses (local, STUN-found, relay) and tests them in order to pick the best working one |
| SFU | Server that forwards streams in group calls |

The lecture said ICE could be skipped. In interviews it comes up as "how does WebRTC decide between direct and relayed?", and ICE is the answer.

### Check yourself

::: details The SFU running a six-person group call crashes. What happens to the call, and how is that different from a 1:1 P2P call losing its server?
The group call drops: all media flows through the SFU. A 1:1 P2P call keeps going, because its server only did the setup. That's the price of moving from mesh back to a server.
:::

::: details Is an SFU the same as the "via the USA" design from the first unit?
Structurally yes: media goes through a server. The differences are that it's used only where it pays off (group calls), it forwards selectively without transcoding, and production systems place SFUs near users.
:::

::: details Session 1 link: why is connecting to an SFU more reliable than connecting peer to peer?
The SFU is a real server: public IP, listening port. Each phone sends to it first, so the phone's own NAT creates a mapping and lets the SFU's replies in, just like loading a web page. No hole has to be punched between two NATs, so strict NAT types that break P2P usually still work.
:::

<Done id="L04-u3" />

## Bitebuddy's server is maxed out: buy a bigger one or add more?

The lecture now switches to the HLD revision list: scaling (vertical and horizontal), load balancing, caching (eviction and invalidation), sharding, and replication (with the CAP theorem and quorums). Consistent hashing is covered here. Caching and sharding come in [session 5](./05-caching-sharding); replication comes later.

Bitebuddy at launch is the simplest web app: **clients** (the apps) talk to an **application server** that runs your code, which queries a **database server**. On a laptop all three can live on one machine. Lunch rush now brings timeouts.

**Predict first:** Bitebuddy's single server is at 95% CPU every lunch hour. Is adding a second server the right first move?

### Two separate pressures

- **Too many requests.** One app server can't answer them all without delays and timeouts. Scale the **app servers**.
- **Too much data.** Bitebuddy generates orders, ratings and tracking points fast. One database server runs out of storage. Scale the **database**.

You might need one, the other, or both.

### Two ways to scale

- **Vertical scaling (scale up):** replace the machine with a bigger one. Faster CPU, more RAM, bigger disk. No code changes. For a database, go from 500 GB to 1 TB.
- **Horizontal scaling (scale out):** add more machines and spread the load across them.

<Board src="/boards/L04/vertical-horizontal.jpg" at="1:16:40" caption="Bottom: vertical, one small box replaced by a tall one. Top: horizontal, many clients spread across a stack of app servers and a stack of databases." />

### Vertical first, until it stops working

A student's answer earned the lecturer's "perfect": why take on a load balancer (an extra machine that spreads requests across servers, covered below) and a fleet when a bigger box fixes it? **If vertical scaling fits your budget and solves the problem, use it. It's a few clicks and a few dollars.**

It runs out in two ways:

1. **Cost grows faster than capacity.** Small upgrades are cheap (a 2 GB and a 5 GB RAM machine may cost about the same). Top-end machines are very expensive, because RAM and CPU must grow together to process more requests.
2. **There is a ceiling.** Past some point no machine on the market can carry your load.

A database upgrade is not just a bigger disk. MySQL and Postgres keep buffers, load indexes into RAM, and do extra work on every write to keep on-disk layout efficient. The lecture said RAM and CPU must grow in the same proportion as the data. That's a simplification: what has to fit in RAM is the **working set**, the rows and indexes queried often, and CPU tracks query load. But for a growing app the working set grows too, so in practice bigger data does drag RAM and CPU up the steep part of the price curve.

**For a growing product, vertical scaling only delays the problem.** 100 GB becomes 200 GB, then 1 TB, and each runs out. When no affordable machine is big enough, horizontal scaling is the only path left.

```mermaid
flowchart LR
  P["Server overloaded"] --> Q{"Bigger machine affordable and big enough?"}
  Q -- yes --> V["Scale vertically"]
  Q -- no --> H["Scale horizontally"]
  V -- "growth continues" --> P
```

### Check yourself

::: details Bitebuddy runs in one city with steady traffic and a 300 GB database. Which scaling would you start with?
Vertical. Growth is predictable and a bigger machine is easy to buy. Horizontal scaling adds a load balancer, data splitting and routing logic that this scale doesn't need yet.
:::

::: details Bitebuddy's MySQL server is nearly out of disk. You double the disk and change nothing else. Predict what happens over the next year.
The data fits, but queries can slow down. MySQL serves fast queries from buffers and indexes held in RAM. As the often-used rows and indexes outgrow the same RAM, more queries hit the disk. You end up upgrading RAM (and CPU, if query load grew) as well.
:::

::: details Session 2 link: DNS can return several IP addresses for one name. Is that horizontal scaling, and what does it lack compared with a load balancer?
It does spread clients across several servers, so it is a crude form of horizontal scaling. But plain DNS doesn't health-check. Managed DNS services (such as Amazon Route 53) can stop handing out a dead server's IP, yet resolvers and phones cache answers until the TTL expires, so clients keep getting sent to the dead server for a while. A load balancer notices the failure within seconds.
:::

<Done id="L04-u4" />

## Why is adding app servers easy, but adding database servers hard?

Bitebuddy goes horizontal. Adding three more app servers works on the first try. Splitting the database across three machines leads to "order not found" errors.

**Predict first:** a request for user 100's profile lands on a random server. When does that work every time, and when does it break?

### Stateless vs stateful

- **Stateless server:** gives the same answer no matter which copy handles the request. Either every copy holds the same data, or none holds any (they just run code, like a `sqrt()` function deployed everywhere).
- **Stateful server:** copies hold *different* data. If A is only on server 1, a request for A must go to server 1.

That is the lecture's working definition. The standard one is narrower: a **stateless server keeps nothing about a client between requests**, so any copy can take the next one. Servers that each hold an identical copy of data (database read replicas, or load balancers sharing one map) are interchangeable for routing, but they still hold state that must be kept in sync. Better to call them replicated.

Most app servers are stateless: same code, and they fetch data from the database. Any server can take any request, so horizontal scaling is easy. **A database split across machines is stateful by definition, because each machine holds a different slice of the data.**

```mermaid
flowchart LR
  subgraph Stateless["App servers: any copy works"]
    R1["GET user 100"] --> LB1["LB picks any"]
    LB1 --> A1["App 1"]
    LB1 -.-> A2["App 2"]
    A1 --> DB1[("Database")]
    A2 -.-> DB1
  end
  subgraph Stateful["Split database: only one copy works"]
    R2["GET user 100"] --> LB2["LB"]
    LB2 -- "wrong shard" --> D1[("Shard 1: users 1 to 50")]
    LB2 -- "right shard" --> D2[("Shard 2: users 51 to 100")]
    D1 -- "not found" --> X["Error"]
    D2 -- "found" --> OK["Profile"]
  end
```

<Board src="/boards/L04/stateful-split.jpg" at="1:19:00" caption="Many requests to one server on the left, split across three servers on the right. Fine for stateless code; for data, each request now has to find the one server holding its slice." />

::: tip Stateless request vs stateful server
A student asked when app servers are stateful. A REST request is stateless: it doesn't depend on earlier requests. The **server** can still be stateful, for example if each app server caches a different set of users in memory. Then `GET /profile?user=100` gets fresh data on one server and an older cached copy on another. A plain cache miss is harmless (the server reads the database instead); a 404 happens only if the data lives in that one server's memory and nowhere else.
:::

### What a horizontally scaled database needs

1. **A way to divide the data.** You don't have one blob of characters. You have tables: Bitebuddy has users, restaurants, menus, orders, payments, ratings, rider locations. Putting "users here, orders there" means one screen needs several servers, which adds latency. You need a **partition key** (say `user_id`) so most requests are answered by one server. Picking it is a sharding topic ([session 5](./05-caching-sharding)).
2. **Even distribution.** Every server should get roughly the same amount of data and traffic.
3. **Correct placement of new data.** A new user's rows must be created on the right server.
4. **Correct routing.** Every read must go to the server that holds the data.

Steps 3 and 4 need a new component: a **load balancer (LB)**, a machine whose only job is to direct each request to a server. It works for both reasons you'd want one: stateful servers (user X must go to shard Y) and simple fairness (no server idle while another melts).

### How the LB knows who is alive

The LB sends **health checks** (it pings each server, or servers send heartbeats) and keeps a list of healthy servers. A server that blips drops off the list and comes back when it answers again. A server that truly dies (out of memory, bad code, bad query, hardware) gets replaced, and the LB must be told about the new one, because its address may differ.

### Check yourself

::: details Bitebuddy caches each user's cart in the memory of whichever app server they hit first. What changes?
The app servers become stateful. A random LB choice will send some requests to a server without the cart. You either route each user to the same server every time, or move the cart to a shared store.
:::

::: details Why not split Bitebuddy's database by table, with users on server 1 and orders on server 2?
Rendering "my orders" needs the user and their orders, so one request now hits two servers. That doubles the network round trips and makes failures harder to handle. Splitting by a key such as `user_id` keeps one user's rows together.
:::

::: details Session 2 link: each rider's live-tracking WebSocket stays open to one app server. Is that server stateless?
No. The open connection is state that lives on that one server: pushes for that rider must go through it. If the server dies, its connections drop and the apps must reconnect, possibly to another server. That is why connection-holding tiers are treated as stateful.
:::

<Done id="L04-u5" />

## What changes when Bitebuddy adds a fifth database server?

Bitebuddy has 4 database shards, numbered 0 to 3, split by `user_id`. The LB needs a rule that turns a user ID into a shard number.

**Predict first:** you use `user_id mod 4`, then add a fifth shard and switch to `mod 5`. Roughly what fraction of users now live on the wrong server?

### Approach 1: mod N

`mod` means "the remainder after dividing". User 45: 45 = 11 × 4 + 1, so `45 mod 4` is 1 and user 45 lives on shard 1. `shard = user_id mod 4` always gives 0 to 3, and sequential IDs spread evenly: 1 goes to shard 1, 2 to 2, 3 to 3, 4 to 0, 5 to 1, and so on. (The lecture also called this round robin. Strictly, round robin rotates per *request*. Mod N on a key is static hashing. The request version suits stateless servers, covered in the last unit.)

Now add a fifth shard. Here are the board's six users:

| User | mod 4 | mod 5 | Moves? |
|---|---|---|---|
| 45 | 1 | 0 | yes |
| 41 | 1 | 1 | no |
| 39 | 3 | 4 | yes |
| 50 | 2 | 0 | yes |
| 52 | 0 | 2 | yes |
| 53 | 1 | 3 | yes |

```mermaid
flowchart LR
  subgraph Before["mod 4"]
    B0["Shard 0: 52"]
    B1["Shard 1: 45, 41, 53"]
    B2["Shard 2: 50"]
    B3["Shard 3: 39"]
  end
  subgraph After["mod 5"]
    A0["Shard 0: 45, 50"]
    A1["Shard 1: 41"]
    A2["Shard 2: 52"]
    A3["Shard 3: 53"]
    A4["Shard 4: 39"]
  end
  B1 -- "45" --> A0
  B2 -- "50" --> A0
  B1 -- "41 stays" --> A1
  B0 -- "52" --> A2
  B1 -- "53" --> A3
  B3 -- "39" --> A4
```

Five of six move. In general, going from N to N+1 servers, a key stays only if `k mod N = k mod (N+1)`. For evenly spread IDs that holds for about **1/(N+1)** of keys. Check it on any 20 consecutive IDs (the pattern for 4 and 5 repeats every 20): only the 4 IDs whose `id mod 20` is 0, 1, 2 or 3 keep the same remainder, so 4 of 20 stay. From 4 to 5, about 80% of all data moves, and every server ships data to almost every other server. **Changing N changes the function itself, so nearly every answer changes.** The lecture said this means downtime: stop writes, reshuffle, restart. Modern databases can copy data in the background and block writes only for a short final switch, but moving 80% of your data is still a big, risky job.

<Board src="/boards/L04/mod-reshuffle.jpg" at="1:49:30" caption="Same six users under mod 4 (top) and mod 5 (right). The curved arrows on the left are the all-to-all data movement the change forces." />

When a server *crashes*, the problem is the same: if the LB's healthy list shrinks and N changes, almost every key remaps.

### Approach 2: a lookup table in the LB

Skip the formula. Store a map `user_id → shard` in the LB. The lecture's setup: keep the map in a database, and have the LB load it into RAM when it starts, so lookups are a fast in-memory hash map lookup and a restart loses nothing. When shard 4 is added, existing users stay where they are and **new** users go to shard 4. No data moves.

| user_id | shard |
|---|---|
| 50, 41 | 0 |
| 49, 45 | 1 |
| 47, 30 | 2 |
| 39, 31 | 3 |
| 65, 70 (new) | 4 |

Problems raised in class:

- **Hot shards.** Recent sign-ups are usually the most active users (think of who still uses a 15-year-old Facebook account). So the newest shard gets hammered while old shards sit idle. Fix: periodically rebalance, every six months or a year, during the lowest-traffic hours, and update the map.
- **Size.** Not actually a problem. Worked estimate: 1 billion users × 16 bytes per ID = 16 GB. Add the shard number and hash map overhead, maybe 2 to 3 times that. It still fits in one machine's RAM, and at a billion users you're one of the biggest apps on earth.
- **The real problem: the LB now holds data.** Every request passes through the LB, so it must be extremely lightweight. One LB can't serve a billion users, so you run many, spread across the globe. **Now every LB must hold an identical, up-to-date copy of the map.** If one copy is stale, requests go to the wrong shard: reads return 404s, and writes create rows in the wrong place.

With a single LB this approach is genuinely fine. Its trade-off shows up only when the LB itself must scale.

### What is a hash function?

A student offered "same input, same output", but that's true of every mathematical function. The lecture's definition: **a hash function takes any input (unbounded range) and returns an output in a fixed, bounded range.** `a mod n` is one: `a` can be anything, the output is always 0 to n-1. That is why hash maps use them: any key maps to a valid index in a fixed-size array.

Since many inputs share few outputs, **collisions** are inevitable. A *good* hash function spreads inputs evenly across the range, so no slot gets far more than its share. Spreading load evenly is exactly a load balancer's job, which is why the lecture said load balancing is built on hashing. That's true of key-based routing like this; simpler balancers that rotate requests (round robin) or pick the least busy server use no hash at all.

`user_id mod N` was a hash function too. Its flaw: **N is the number of servers, so the function changes whenever the fleet does.** It's an inconsistent hash.

### Check yourself

::: details Bitebuddy has 9 shards on mod N and adds a 10th. About what share of users must move?
About 9/10, or 90%. Only about 1/10 of keys keep the same remainder.
:::

::: details Why is the lookup table fine with one LB but risky with twenty?
With one LB there is one copy of the map, so it's always consistent. With twenty, every update must reach all of them at once. Any lag means some LBs route users to a shard that doesn't have their data.
:::

::: details Session 2 link: DNS is also a giant name-to-address map. How does it avoid the same consistency trap?
It doesn't need instant consistency. Records carry a TTL and caches are allowed to be stale until it expires. A shard router can't tolerate that, because a stale entry writes data to the wrong place.
:::

<Done id="L04-u6" />

## How does a hash ring keep most users where they are?

Bitebuddy wants three things at once: a function (so any number of LBs agree without sharing a per-user map, only the short list of servers), even spread, and little data movement when servers change.

**Predict first:** if the function must not depend on the number of servers, what can you take the mod by instead?

### Make the hash consistent

**Hash into a fixed range that never changes, no matter how many servers exist.** Use any good hash function (you don't design one, you use one mathematicians built), with a fixed output range. In this page's examples the range is **0 to 1023**.

Then put **both servers and users** into that same range:

1. Hash each server's ID. With the lecture's made-up example values, S2 lands at 110, S0 at 330, S3 at 651, S1 at 890.
2. Store these positions in a **sorted array**, each with its server.
3. For a request, hash the user ID with the same function.
4. **Walk clockwise:** the user belongs to the first server whose position is greater than or equal to the user's hash. Past the last server, wrap around to the first.

| Position | 110 | 330 | 651 | 890 |
|---|---|---|---|---|
| Server | S2 | S0 | S3 | S1 |

Because the end wraps to the start, it's easiest to picture as a circle: the **hash ring**.

<Board src="/boards/L04/hash-ring.jpg" at="2:25:00" caption="The four servers at 110, 330, 651 and 890 on a ring starting at 0. Each coloured arc is the range of hashes owned by the server at its clockwise end." />

### Worked example

- User 1271 hashes to **380**. The first position ≥ 380 is 651, so the user goes to **S3**.
- User 107 hashes to **1018**. No position is ≥ 1018, so wrap to the first, 110: **S2**.

Each server owns the arc that ends at its position:

| Server | Owns hashes | Size |
|---|---|---|
| S2 | 891 to 1023, then 0 to 110 | 244 |
| S0 | 111 to 330 | 220 |
| S3 | 331 to 651 | 321 |
| S1 | 652 to 890 | 239 |

::: warning Previous or next?
On the board the lecture first said a user goes to the *previous* server, then noted some implementations use the *next*, and the worked examples used "nearest greater". Pick one rule and apply it consistently. The common convention, used here, is clockwise to the first position **greater than or equal to** the hash. A hash that lands exactly on 330 belongs to S0.
:::

### Finding the server fast

Lookup is "find the first element ≥ x in a sorted array": a **binary search**, O(log N). Each step checks the middle of what's left and throws away the half that can't hold the answer. For 380 in [110, 330, 651, 890]: the middle is 330, which is less than 380, so drop 110 and 330. That leaves [651, 890]. 651 is ≥ 380 and nothing smaller remains, so the answer is 651: S3. With a few dozen positions that's a handful of comparisons, effectively constant. In code, an ordered map with a ceiling or lower-bound lookup does the same job (`TreeMap.ceilingEntry` in Java, `bisect_left` in Python, `lower_bound` in C++).

```mermaid
flowchart LR
  U["user_id 1271"] --> H["hash: 380"]
  H --> BS["binary search: first position at least 380"]
  BS --> F{"found?"}
  F -- "yes: 651" --> S["S3"]
  F -- "no" --> W["wrap to first position"]
```

### "Won't the first or last server always be hot?"

A student worried about this. No: you hash the user ID **before** placing it, so recent users (higher IDs) scatter across the whole ring instead of piling onto one server. With a good hash function, every point on the ring is equally likely.

### Adding a server

To add S4, hash its ID with the same function. Suppose it lands at **50**. Now hashes 891 to 1023 and 0 to 50 belong to S4 instead of S2. **Only S2's data moves, and only part of it.** S0, S3 and S1 don't change. Compare mod N, where about 80% moved.

### Check yourself

::: details On the 4-server ring, which server owns hash 700? Hash 900? Hash 330?
700: first position ≥ 700 is 890, so S1. 900: nothing ≥ 900, wrap to 110, so S2. 330: exact match counts, so S0.
:::

::: details Why must every LB use the same hash function and the same list of servers?
That's how they all agree without sharing a user map: same inputs, same function, same answer. If one LB is missing a server from its list, it routes that server's range to the next one clockwise.
:::

::: details Session 1 link: why hash the user ID rather than the client's IP address?
Behind NAT, a whole office, campus or mobile carrier can share one public IP. Hashing the IP would pile all those users onto one server and create a hot spot. Their IP also changes when a phone moves from Wi-Fi to mobile data, which would move them to a different server mid-session.
:::

<Done id="L04-u7" />

## What stops one dead server from taking down its neighbour?

Bitebuddy's ring is live. On a Friday night the shard with the biggest range (S3, 321 of 1024 positions, about 31%) runs out of memory and crashes.

**Predict first:** on the plain 4-server ring, where does S3's traffic go when it dies?

### Problem 1: the domino effect

The LB's health check removes S3. Everything from 331 to 651 now walks clockwise to the next server, **S1**. S1 goes from 239 positions to 560, more than half the ring, with reads for data it doesn't have and writes it wasn't sized for. S1 crashes. Its range flows to S2, which crashes in turn. **One failure cascades into a full outage.**

```mermaid
flowchart LR
  A["S3 dies"] --> B["S1 owns 560 of 1024"]
  B --> C["S1 overloads and dies"]
  C --> D["S2 owns 804 of 1024"]
  D --> E["S2 dies, S0 alone, system down"]
```

A student suggested replicas. The lecture's answer: they don't fix the capacity problem. A replica is a clone: if the primary can't hold 120 GB on a 100 GB machine, neither can its replica. Replicas help spread reads but bring their own consistency issues (covered with CAP).

::: warning The lecturer simplified this
Moving a range on the ring moves *requests*, not *data*. When S3 dies, S1 starts getting reads for users whose rows are on S3's dead disk. Real ring-based stores (Amazon's Dynamo, Apache Cassandra) handle this with replicas placed on the next servers clockwise, so the server that takes over already holds a copy. So replicas do solve the "data is missing" half; they don't solve the "not enough room or CPU" half.
:::

### Problem 2: a new server only helps one neighbour

Say S0, S3 and S1 are at 85 to 95% capacity and S2 is at 50%. You add S4, and its hash lands at 50. That takes load only from S2, the one server that didn't need help. **You don't control where a hash lands.** Three servers are still about to fall over.

The ideal: **when a server joins, it takes a little from every server; when one dies, its load spreads across all the survivors.**

### The fix: virtual nodes

The trouble is that each server owns **one big contiguous arc**. Give each server **many small arcs** instead. Hash every server several times, with three different hash functions h, h' and h'', to get three positions per server. Twelve positions on the ring, still four physical machines.

| Position | 50 | 110 | 190 | 250 | 330 | 412 | 510 | 590 | 651 | 710 | 789 | 890 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Server | S3 | S2 | S0 | S1 | S0 | S2 | S3 | S0 | S3 | S1 | S2 | S1 |

Each position is a **virtual node**. Users are routed exactly as before. Hashes 197, 703 and 790 land at 250, 710 and 890. Those are three different virtual nodes, but all **S1**, the same physical machine.

In practice you don't write three hash functions. You use one function and change the input, for example `hash("S1#0")`, `hash("S1#1")`, `hash("S1#2")`. This is called **salting** (or seeding). Adding a server later uses the same salts. No new functions are needed.

A student asked which of the three functions to use for the *user* IDs. The lecture's answer: any function works, even a separate one (the board calls it `g`), as long as it outputs the same 0 to 1023 range and every LB uses the same one. Server placement and user placement don't have to share a formula. The assignment uses separate formulas for the two.

### Now crash S1 again

S1's three small arcs each go to a *different* next server. The numbers below count **hash positions** on the ring, not measured traffic. With a good hash, users spread evenly over positions, so positions are a fair proxy for load, but only on average.

| S1's arc | Goes to | Extra positions |
|---|---|---|
| 191 to 250 | S0 (at 330) | +60 |
| 652 to 710 | S2 (at 789) | +59 |
| 790 to 890 | S3 (at 50, after wrapping) | +101 |

Compare the same kind of crash on both rings:

```mermaid
flowchart LR
  subgraph Plain["Plain ring: S3 dies"]
    P3["S3: 321 positions"] -- "+321" --> P1["S1"]
  end
  subgraph Virtual["Virtual nodes: S1 dies"]
    V1["S1: 220 positions"] -- "+60" --> V0["S0"]
    V1 -- "+59" --> V2["S2"]
    V1 -- "+101" --> V3["S3"]
  end
```

| Server | Positions before | After S1 crashes |
|---|---|---|
| S0 | 240 | 300 |
| S1 | 220 | dead |
| S2 | 221 | 280 |
| S3 | 343 | 444 |

<Board src="/boards/L04/vnode-crash.jpg" at="3:07:50" caption="The fragmented ring after S1 crashes: S1's three markers beside its yellow arcs are crossed out, and each curved arrow shows that arc's load moving to a different neighbour." />

**The dead server's load is split across several survivors instead of landing on one.** Adding a server works in reverse: its virtual nodes land in several places and each takes a slice from a different neighbour.

### What virtual nodes don't promise

- **Only roughly even.** In this example S3 owns about a third of the ring, not a quarter. The same server can even land on adjacent positions and get one bigger arc. The positions are effectively random, so on average the split is fair (say 15%, 25%, 30%), not exact.
- **No control over which server gets relief.** If one specific shard is hot, a new server may not take anything from it.
- **Be proactive.** Add capacity before shards fill up, or a crash can still cascade.

A student asked whether one position per server is ever enough. The lecture's answer: yes, if your servers have plenty of spare capacity and you add servers before they fill up. Virtual nodes matter when servers run close to full.

How many virtual nodes? The lecture quoted roughly 16 to 32 per server in production. More makes the spread smoother but means more positions to store and search, and each server shares data with more peers. Apache Cassandra's production guide, for example, works through a setting of 16 tokens per node.

The lecture defined consistent hashing as the whole package: a hash with a fixed range, a ring, clockwise lookup by binary search, and virtual nodes. **Strictly, what makes a hash "consistent" is that adding or removing one of N servers moves only about 1/N of the keys.** A ring with one position per server already has that property. Virtual nodes are the standard addition that makes the moved load spread evenly.

### "Why not just place new servers by hand where the load is?"

A student asked this, and it's a good question. The answer: a hand-placed position is an exception to the function, so it has to be stored in a map. Think of a `sqrt()` deployed on every server, until you hard-code "sqrt(200) is 11 in our system". Now every server needs a copy of that exception table, kept consistent. **Hashed placement keeps the router a function of the server list, so every LB that has the same list computes the same answer with no per-user table.** A growing map of hand-made exceptions brings back exactly the consistency problem from the lookup-table approach.

::: warning The lecturer simplified this
The ring's position list is already shared data: every LB needs the same list of servers and their positions, and it must be updated everywhere when a server joins or dies. A hand-placed position is just one more entry in that small list, so real systems do allow it (Apache Cassandra lets an operator set a node's positions by hand with `initial_token`). Hashing is the default because it spreads servers well without anyone deciding, not because manual placement is impossible.
:::

### So which approach where?

There's no universally good or bad approach, only the one that fits:

| Servers | Use | Why |
|---|---|---|
| Stateless app servers | Round robin (rotate per request) | Any server can answer. Remapping costs nothing. Simplest. |
| One LB, modest scale | Lookup table | Simple, no data movement on growth |
| Stateful shards, many LBs | Consistent hashing with virtual nodes | LBs share only the server list, minimal movement, spreads failures |

### Check yourself

::: details On the 12-position ring, S0 crashes. Where do its three arcs go?
S0's arc ending at 190 goes to S1 (250). The one ending at 330 goes to S2 (412). The one ending at 590 goes to S3 (651). That's three different survivors.
:::

::: details What breaks if two LBs use different salts for the same servers?
They place the virtual nodes in different spots, so the same user maps to different servers depending on which LB handles the request. Reads miss, and writes land on the wrong shard.
:::

::: details Session 2 link: Bitebuddy's chat servers are placed on a ring by user ID. A new server joins. What happens to WebSockets already open for users whose range moved?
They are still connected to the old server, which no longer owns them. The usual fix is for the old server to close those connections. The clients reconnect, and the load balancer now routes them to the new owner. Only users in the moved ranges see the brief reconnect.
:::

<Done id="L04-u8" />

## Interview angle

Bring this up whenever the design has **partitioned state** (sharded databases, distributed caches, chat servers holding connections) or **real-time media**. Say the key line early: "I'll partition by `user_id` with consistent hashing and virtual nodes, so adding or losing a node moves only about 1/N of the keys and spreads the load."

::: details "Why not just use hash(key) mod N?"
Because N is part of the function. Going from N to N+1 servers remaps about N/(N+1) of keys (80% for 4 to 5), which forces a near-total data migration. Consistent hashing hashes into a fixed range, so only about 1/(N+1) of keys move, all of them to the new node.
:::

::: details "Design 1:1 video calls for a delivery app. What happens behind a corporate firewall?"
Signaling over HTTPS or WebSockets to exchange codecs (SDP) and candidate addresses. STUN to learn public addresses, ICE to test candidates, and media over UDP peer to peer after hole punching. If every direct candidate fails, ICE falls back to a TURN relay placed near the users, over TCP or TLS on port 443 if the firewall blocks UDP. That costs bandwidth and some latency but keeps the call working.
:::

::: details "Now the call has 50 participants."
A mesh would be 1,225 connections and 49 uploads per person, so switch to an SFU. Each client uploads once, and the SFU forwards a subset (say active speakers plus thumbnails) at qualities each device can handle. Shard rooms across SFUs, possibly with consistent hashing on room ID.
:::

::: details "How many virtual nodes per server, and what's the cost of more?"
Tens per server is typical (the lecture said roughly 16 to 32). More gives a smoother spread and gentler failover, but means a bigger sorted structure, slightly slower lookups, more metadata to sync, and each node exchanging data with more peers during rebalancing. Weight powerful machines with more virtual nodes.
:::

::: details Twist: "The app servers now keep each user's session in memory. Does round robin still work?"
No. The app tier just became stateful, so round robin sends users to servers without their session. Either move sessions to a shared store (Redis) and stay stateless, or route by consistent hashing on user ID so each user sticks to one server. The second option loses sessions when a node dies.
:::

## Exam and assignment prep

The assignment for this class asks you to implement load-balancer routing with consistent hashing and virtual nodes. It's an algorithm task, so the concepts it tests are:

- Placing several virtual nodes per physical server, all mapping back to that server.
- Routing a key to the first virtual node clockwise, **including an exact match** on the key's position.
- **Wrapping** from the end of the ring back to the start.
- Removing a server means removing **all** its virtual nodes. Adding means inserting all of them.
- Handling an **empty ring**.
- Doing each operation in O(log V), where V is the number of virtual nodes currently on the ring. Keep positions in a balanced ordered map (`TreeMap` in Java, `std::map` in C++) so lookup, insert and delete are all O(log V). A sorted array gives O(log V) lookup, but inserting into it shifts every later entry, which is O(V).

**Common traps:** using strictly greater instead of greater-or-equal; forgetting the wraparound; removing only one virtual node of a server; storing a vnode's own ID instead of its physical owner; inserting into a sorted array (O(V) per insert) or re-sorting it after every insert (O(V log V)).

### Practice

Use the lecture's 4-server ring (110 S2, 330 S0, 651 S3, 890 S1) and the 12-position virtual node table from the last unit. Range 0 to 1023.

::: details 1. Users 12, 25, 33 and 48 are on mod 4. After moving to mod 5, which ones stay on the same shard?
mod 4: 0, 1, 1, 0. mod 5: 2, 0, 3, 3. None stay. (The ~20% average doesn't promise anything for a small sample.)
:::

::: details 2. On the 4-server ring, which server owns hashes 0, 111, 651 and 1000?
0 goes to 110, so S2. 111 goes to 330, so S0. 651 is an exact match, so S3. 1000 wraps to 110, so S2.
:::

::: details 3. On the 12-position ring, S2 (at 110, 412 and 789) crashes. Where does each of its arcs go, and how many positions does each survivor gain? On the plain 4-server ring, where would S2's range go?
Arc 51 to 110 goes to S0 (at 190): +60. Arc 331 to 412 goes to S3 (at 510): +82. Arc 711 to 789 goes to S1 (at 890): +79. Three survivors share it. On the plain ring, all 244 of S2's positions would go to S0 (at 330), more than doubling it.
:::

::: details 4. MCQ: which component exists only to tell a WebRTC client its own public IP and port, without relaying any media? (a) signaling server (b) STUN (c) TURN (d) SFU
(b) STUN. Signaling carries that address to the other peer. TURN also reports the client's public address, but its job is to relay media. An SFU forwards group-call streams.
:::

::: details 5. How many peer connections does an 8-person mesh call need?
8 × 7 / 2 = 28.
:::

::: details 6. A routing map stores 500 million user IDs of 16 bytes each. Roughly how much memory do the keys alone take?
500,000,000 × 16 B = 8 GB, before shard IDs and hash map overhead.
:::

## Go deeper

- [WebRTC for the Curious: Connecting](https://webrtcforthecurious.com/docs/03-connecting/): free book chapter that walks through NAT types, STUN, TURN and ICE properly. It's the detail the lecture said to read on your own.
- [Tom White: Consistent Hashing](https://tom-e-white.com/2007/11/consistent-hashing.html): short classic post with diagrams and a small Java implementation using a sorted map and virtual nodes, close to what the assignment asks for.
- [Amazon Dynamo paper (SOSP 2007)](https://www.allthingsdistributed.com/files/amazon-dynamo-sosp2007.pdf): the partitioning section shows consistent hashing and virtual nodes in a real production store, including spreading a failed node's load evenly and giving bigger machines more virtual nodes.
- [Apache Cassandra: production recommendations](https://cassandra.apache.org/doc/latest/cassandra/getting-started/production.html): how a real database sets the number of virtual nodes (tokens) per server and what the trade-off costs.

## Cheat sheet

| Topic | Remember |
|---|---|
| Chat vs video | Chat needs reliability: TCP and WebSockets. Video needs speed: UDP, never wait for late frames. |
| P2P | Direct device to device. Lowest latency, and the call survives a server crash while the path holds. |
| Client vs server | A server listens on a port for anyone. A client (behind NAT) accepts only replies to what it sent. |
| Hole punching | Both peers send first. Sending opens your own NAT for the reply, even if that first packet is dropped. |
| Signaling | Swap codecs and addresses through the app server before media flows. |
| STUN / TURN / ICE | STUN: "your public IP and port". TURN: relay when P2P fails. ICE: tries candidates, picks the best. |
| Mesh vs SFU | Mesh: n(n-1)/2 links, n-1 uploads each. SFU: n links, each phone uploads once (maybe at 2 or 3 qualities). |
| Vertical scaling | Bigger box. Easy, but cost climbs steeply and there's a ceiling. It only delays growth problems. |
| Horizontal scaling | More boxes. Needs an LB, health checks, and data partitioning for stateful tiers. |
| Stateless / stateful | Stateless: keeps nothing about a client between requests, so any copy can answer. Stateful: data differs per server, so routing must be exact. |
| mod N | Even spread, but N to N+1 moves about N/(N+1) of keys. |
| Lookup table | No movement on growth, but hot new shards, and a consistency problem with many LBs. |
| Hash function | Any input to a fixed range. Good ones spread evenly, and collisions are expected. |
| Consistent hashing | Fixed range, servers and keys on a ring, first position ≥ hash clockwise, wrap. Binary search, O(log N). One server change moves about 1/N of keys. |
| Virtual nodes | Each server at many positions (salted hashes). Failures and additions spread across many servers. |
| Which router | Stateless app servers: round robin. Stateful shards: consistent hashing with vnodes. |
