---
title: Interview bank
description: System design interview questions with model answers, grouped by topic and linked to the unit that teaches each one, plus design prompts that need several sessions at once.
outline: [2, 2]
---

# Interview bank

Every question from the sessions' Interview angle pages, grouped by topic, with quick numbers to check yourself on. Say your answer out loud first, then open the model answer. Each answer ends with the unit that teaches the idea from scratch.

The answers here are the short version. Each session's Interview angle page has the long one: [Network fundamentals](/sessions/network-fundamentals/interview), [Application layer protocols](/sessions/application-layer/interview), [WebRTC, scaling and consistent hashing](/sessions/scaling-consistent-hashing/interview), [Caching and sharding](/sessions/caching-sharding/interview), [Replication, CAP and quorums](/sessions/replication-cap-quorums/interview), [Case study: video streaming](/sessions/video-streaming/interview), [DNS as a load balancer](/sessions/dns-load-balancing/interview), [Region failover and balancers at every layer](/sessions/failover-and-layers/interview) and [Uneven load and the L7 proxy lab](/sessions/uneven-load-lab/interview).

The last section has design prompts that need ideas from several sessions at once. Those are closest to a real interview.

## Say these before you're asked

- **Round trips:** how many the first request costs, and how you avoid paying them again.
- **Lost replies:** which requests are safe to retry, and which need a request ID the server checks.
- **Who the server sees:** usually a router's public address, shared by many people.
- **Transport:** TCP when every byte matters, UDP when late data is useless, QUIC under HTTP/3.
- **Where each key lives:** how a key finds its machine, and what happens when that machine dies.
- **Caches:** where you cache, how each copy stays fresh, and which hot keys could stampede.
- **Shard key:** the main requests first, then the key, tested against the four properties.
- **What "saved" means:** how many copies hold a write before the user hears "done".
- **Consistency per API:** which reads may be stale, which actions must be decided on one copy, and where the waiting sits on a normal day.
- **How clients reach the balancer:** by a name that follows it, with a TTL you chose on purpose.
- **What the balancer counts:** turns, connections or unfinished requests, and P99 per backend read beside the error rate.
- **What takes over:** for a dead server, zone or region, and the three clocks that delay a DNS failover.
- **What each fix breaks.** Every design choice brings a new problem; name the one you're accepting.

## The request path

::: details "What happens when you type a URL and press Enter?"
**Find the address, open a secure connection, send the request hop by hop, then fetch everything the page names. Say what each step costs in round trips and which steps a cache can skip.**

- **Address:** the browser checks its own cache and usually the operating system's, then asks a resolver. On a miss the resolver asks a root server, which refers it to the `.com` servers, which refer it to the site's authoritative servers. Cached referrals usually skip the first two trips.
- **Connection:** the kernel runs TCP's three-way handshake (one round trip), then the TLS 1.3 handshake (one more). HTTP/3 over QUIC does both in one.
- **On the wire:** the kernel cuts the request into segments of at most 1,460 data bytes on a 1,500-byte link and numbers every byte. Routers pass each packet along hop by hop toward the destination address. The home or hostel router swaps the private source address and port for its public ones (NAT).
- **At the server:** the kernel puts the bytes back in order, and the web server finds where the request ends by HTTP's framing, from Content-Length when there is a body. The reply is a separate journey, possibly by another route, back through the same NAT row.
- **The page:** the HTML names the CSS, scripts and images. Over HTTP/2 or HTTP/3, files from one server share one connection.
- **The numbers:** with a 250 ms round trip and 20 ms of server work, a fresh HTTPS connection takes about 770 ms to the response, a reused one about 270 ms.

Read: [Network fundamentals](/sessions/network-fundamentals/) follows this request unit by unit, from [What is the journey of a request from your laptop to a server?](/sessions/network-fundamentals/03-request-journey) to [How does a whole hostel share one public IP?](/sessions/network-fundamentals/10-sharing-one-ip); [How does a resolver find amazon.com's address?](/sessions/application-layer/04-dns-hierarchy) and [How does HTTP/2 send a whole page over one connection?](/sessions/application-layer/07-http2-one-connection) in Application layer protocols.
:::

::: details "Why is a user's first request noticeably slower than the next ones?"
**The first request pays for setting up the connection; later ones reuse it.**

- One round trip for TCP and one for TLS 1.3 before the request can leave. At 250 ms per round trip that is 500 ms no server code can touch.
- Fresh HTTPS takes about 770 ms, a reused connection about 270 ms. Halving the server's 20 ms of work saves 10 ms.
- Fixes: keep connections open and pool them, serve from a region or CDN edge near the users, and merge chatty sequences of calls into one. HTTP/3 merges the transport and TLS handshakes.

Read: [What does "connection established" actually mean?](/sessions/network-fundamentals/08-connection-state) and [What is the journey of a request from your laptop to a server?](/sessions/network-fundamentals/03-request-journey) in Network fundamentals; [How does QUIC start faster and survive a network switch?](/sessions/application-layer/09-quic-setup-migration) in Application layer protocols.
:::

::: details "A payment request times out. Should the client retry?"
**Only if the server can recognise the retry as the same payment.**

- A timeout looks the same whether the request never arrived or the server debited and the reply was lost. Retrying blindly can charge twice; giving up can lose a payment.
- TCP doesn't help: its acknowledgements say the server's kernel got the bytes, not that the payment happened. The duplicate comes from the app sending a second request.
- The fix: the app creates one request ID per payment, not per attempt. In one transaction the server inserts the ID into a unique column, debits and stores the result. A repeat gets the stored result back; a reused ID with different details is rejected.
- Scale the protection to the cost: a duplicate comment is a nuisance, a duplicate payment is a loss.

Read: [Why can one tap on Pay charge you twice?](/sessions/network-fundamentals/02-pay-twice) in Network fundamentals.
:::

::: details "What does your server know about where a request came from?"
**The address and port of the last translating router, not the device.**

- A home, hostel or office router rewrites each connection's private source to its public address and a port it picks. A whole hostel or campus can arrive as one IP, and mobile carriers often add their own NAT.
- One user can also change address mid-session, as a phone moves from Wi-Fi to mobile data.
- So don't identify users, sessions or abuse by IP alone. Limit by account or API key, and keep per-IP limits loose, as a backstop against floods.

Read: [Why is your laptop's IP not the one websites see?](/sessions/network-fundamentals/09-private-addresses) and [How does a whole hostel share one public IP?](/sessions/network-fundamentals/10-sharing-one-ip) in Network fundamentals; [How does QUIC start faster and survive a network switch?](/sessions/application-layer/09-quic-setup-migration) in Application layer protocols.
:::

::: details "Users on one network say small requests work but large uploads hang. What do you suspect?"
**A path MTU black hole: a smaller link drops full-size packets, and the warning never arrives.**

- The handshake and small requests travel in small packets and get through. Full-size segments go out with Don't Fragment set. A router before a smaller link, often a VPN or tunnel, drops them and sends an ICMP "fragmentation needed" that a firewall throws away, so the sender keeps resending the same size.
- Test it: ping with Don't Fragment set and a payload that makes exactly 1,500 bytes (1,472 + 8 + 20), and shrink it until it passes.
- Fix it: let that ICMP message through, clamp the MSS at the tunnel so segments start small enough, or turn on probing (`tcp_mtu_probing` on Linux).

Read: [How does a packet find a server it has never heard of?](/sessions/network-fundamentals/06-hop-by-hop) in Network fundamentals.
:::

::: details Twist: "Now the uploads come from phones that switch between Wi-Fi and mobile data mid-upload."
**Expect the connection to die, and make the upload resumable and its retries harmless.**

- A new network means a new address, and usually a new NAT row. A TCP connection is named by its four values, so packets from the new address match nothing at the server.
- Resume, don't restart: split the file into chunks under one upload ID. The client asks which chunks the server already has, then sends the rest on a new connection.
- A chunk resent after a lost reply must be stored once, keyed by upload ID and chunk number. Smaller chunks lose less work on a drop but cost more requests.
- Or move the connection: HTTP/3 runs over QUIC, whose connections can survive an address change.

Read: [Why can one tap on Pay charge you twice?](/sessions/network-fundamentals/02-pay-twice), [What does "connection established" actually mean?](/sessions/network-fundamentals/08-connection-state) and [How does a whole hostel share one public IP?](/sessions/network-fundamentals/10-sharing-one-ip) in Network fundamentals; [How does QUIC start faster and survive a network switch?](/sessions/application-layer/09-quic-setup-migration) in Application layer protocols; [What happens between upload and ready to stream?](/sessions/video-streaming/07-upload-pipeline) in Case study: video streaming.
:::

**Quick numbers**

::: details A page makes three calls to a US server, one after another: 250 ms round trip and 20 ms of server work each. Which saves more: cutting each call's work to 5 ms, or merging the three into one call that does 60 ms of work?
Merging, by far. Today: 3 × 270 = 810 ms. The rewrite: 3 × 255 = 765 ms, saving 45 ms. Merging: one round trip plus 60 ms of work, 310 ms, saving 500 ms. The network trip dominates, so cut trips first.

Read: [What is the journey of a request from your laptop to a server?](/sessions/network-fundamentals/03-request-journey) in Network fundamentals.
:::

::: details A 6,000-byte request goes out with MSS 1,460, no options, first byte numbered 51. How many segments, how big is the last one, and what is its sequence number?
Five. Four full segments carry 5,840 bytes, so the last carries 160. Segments start at 51, 1,511, 2,971, 4,431 and 5,891, so the last one's sequence number is 5,891.

Read: [Why does your request get cut into pieces?](/sessions/network-fundamentals/04-cut-into-pieces) in Network fundamentals.
:::

::: details A campus network is 172.16.16.0 with mask 255.255.240.0. Are 172.16.31.200 and 172.16.32.5 on it, and how many usable addresses does it have?
240 keeps the top 4 bits of the third octet. 31 becomes 16, so 172.16.31.200 is on the network; 32 stays 32, so 172.16.32.5 is not. The mask leaves 12 host bits: 2¹² − 2 = 4,094 usable addresses, from 172.16.16.1 to 172.16.31.254.

Read: [Why is your laptop's IP not the one websites see?](/sessions/network-fundamentals/09-private-addresses) in Network fundamentals.
:::

## Transport, HTTP and DNS

::: details "Video calls use UDP because TCP's handshake is slow, right?"
**No. The handshake is one round trip, once. TCP's real cost is the wait after every loss.**

- The handshake runs before the call starts: about 100 ms against a 45-minute call.
- On TCP, one lost packet holds every later packet until the resend arrives. That takes at least a round trip, and 200 ms or more on Linux if the retransmission timer has to fire. The picture freezes, then jumps, and a faster connection doesn't shorten the wait.
- UDP hands the app whatever arrives. The call app hides the gap or asks for a fresh full frame, and it has to pace its own sending, because UDP has no congestion control.
- A classic WebSocket runs on TCP and brings the same problem, which is why calls send their media over UDP with WebRTC.

Read: [Why does one lost packet freeze a video call?](/sessions/application-layer/02-video-call-freeze) in Application layer protocols; [Why can't a video call run over a WebSocket?](/sessions/scaling-consistent-hashing/01-video-over-websocket) in WebRTC, scaling and consistent hashing.
:::

::: details "HTTP/2 already multiplexes. Why did anyone need HTTP/3?"
**HTTP/2 removed HTTP's response queue but kept TCP's byte order, so one lost segment holds up every stream behind it.**

- **HTTP/1.1:** on one connection, responses leave in request order, so one slow response holds up the rest (head-of-line blocking at the application layer).
- **HTTP/2:** frames of many streams interleave on one connection, and a ready response goes first. But TCP sees one byte stream, so a lost segment traps the later bytes of every stream (head-of-line blocking at the transport layer). On a lossy mobile link, six HTTP/1.1 connections can beat it.
- **HTTP/3:** runs on QUIC over UDP. QUIC keeps order within each stream only, so a loss delays just the streams that had bytes in the lost packet.
- **Still shared:** congestion control slows the whole connection after a loss. Bonuses: one round trip to set up instead of two, and a connection that can survive a network switch. Keep HTTP/2 over TCP as the fallback where UDP is blocked.

Read: [Why does one slow file hold up a whole page on HTTP/1.1?](/sessions/application-layer/06-http1-blocking), [How does HTTP/2 send a whole page over one connection?](/sessions/application-layer/07-http2-one-connection), [How does HTTP/3 stop one lost packet from stalling every stream?](/sessions/application-layer/08-http3-streams) and [How does QUIC start faster and survive a network switch?](/sessions/application-layer/09-quic-setup-migration) in Application layer protocols.
:::

::: details "Users say the app is slow. Will moving to HTTP/3 fix it?"
**Only if the wait is the network's. Find out which kind of wait it is before choosing a protocol.**

- Measure first. DevTools' Network panel shows each request's time setting up the connection, waiting for the first byte and downloading.
- A wait for the first byte well beyond one round trip, on a clean network, is usually the server's own work, such as a slow query. No protocol speeds that up. A cache, a faster query, or a page that shows its frame first and loads the slow part separately does.
- HTTP/3 helps with setup round trips on short or repeated visits, with losses on mobile networks, and with connections that survive a network switch.

Read: [Why does one slow file hold up a whole page on HTTP/1.1?](/sessions/application-layer/06-http1-blocking) and [How does HTTP/3 stop one lost packet from stalling every stream?](/sessions/application-layer/08-http3-streams) in Application layer protocols.
:::

::: details "How would you send users to their nearest region? Do you still need load balancers?"
**DNS can pick a region for each lookup. It can't balance connections inside a region.**

- A DNS host such as Route 53 answers each resolver with a chosen region, the nearest or the lowest-latency one. Health checks stop it handing out a failed region while a healthy one remains.
- It sees the resolver's location unless the resolver passes on the user's subnet (EDNS Client Subnet). Answers are cached for their TTL, so a failover reaches users only as copies expire, and some clients keep answers longer.
- So each region still needs load balancers to spread connections across its servers and drop a dead one within seconds. A short TTL such as 60 seconds trades more lookups for faster failover.

Read: [What do you control when you buy a domain?](/sessions/application-layer/05-buying-a-domain) and [Where does the browser look for amazon.com's address first?](/sessions/application-layer/03-dns-caches) in Application layer protocols; [Why is adding app servers easy but splitting a database hard?](/sessions/scaling-consistent-hashing/06-stateless-or-stateful) in WebRTC, scaling and consistent hashing; [Which Route 53 routing policy fits which job?](/sessions/failover-and-layers/05-routing-policies) and [Why do shoppers still get errors after Route 53 fails over?](/sessions/failover-and-layers/03-failover-delay) in Region failover and balancers at every layer.
:::

**Quick numbers**

::: details Four segments start at 3 (100 bytes), 103 (150 bytes), 253 (50 bytes) and 303 (100 bytes). 103 and 303 are lost; 3 and then 253 arrive. What ACK follows 253's arrival, 103's resend and 303's resend?
ACK 103 after 253, sent at once because it arrived out of order. After the resent 103 the receiver holds 3 to 302 with no gap, so the ACK jumps to 303. After the resent 303: ACK 403. An ACK names the first missing byte, not the end of what has arrived.

Read: [How does the receiver know which bytes went missing?](/sessions/application-layer/01-missing-bytes) in Application layer protocols.
:::

::: details You move a site to a new server at noon. Its address record has a TTL of 3,600 seconds. Why do some users still reach the old server at 12:40, and what should you have done the day before?
A resolver that looked the name up at 11:59 may serve the old address until about 12:59. The day before, lower the TTL to something like 60 seconds, at least one old TTL ahead of the move, and raise it again afterwards. Keep the old server running until the old TTL has passed, because some clients hold answers longer.

Read: [Where does the browser look for amazon.com's address first?](/sessions/application-layer/03-dns-caches) in Application layer protocols.
:::

::: details Your Mumbai site dies at 14:00. Health checks mark it unhealthy at 14:01, and the record's TTL is 300 seconds. When have users moved to another site?
New lookups get another site from 14:01. A resolver that fetched Mumbai's address just before then keeps serving it until about 14:06, so users behind resolvers that respect the TTL have moved by then. Some apps and devices hold answers longer, and an app with a connection already open doesn't look the name up again, so expect a tail.

Read: [What do you control when you buy a domain?](/sessions/application-layer/05-buying-a-domain) in Application layer protocols; [Why do shoppers still get errors after Route 53 fails over?](/sessions/failover-and-layers/03-failover-delay) in Region failover and balancers at every layer.
:::

## Real-time chat and calls

::: details "A chat app should use UDP because it's faster. Agree?"
**No. Chat needs every byte in order, and its delivery target leaves plenty of room for TCP's repairs.**

- The class's target was 3 to 5 seconds. A message makes two trips of tens to hundreds of milliseconds, and a resend usually adds about one round trip.
- Over UDP a lost datagram is a lost message, and two swapped messages can say something else. You would end up rebuilding TCP's reliability yourself.
- It isn't peer to peer either: each phone keeps its own connection to the server, which stores and relays every message. The server must be able to speak first, so each phone opens a WebSocket over TLS (`wss`).

Read: [How does a chat message reach the other phone?](/sessions/application-layer/10-chat-delivery) in Application layer protocols.
:::

::: details "How does a message reach a phone that is offline, or whose connection just dropped?"
**Store first, then deliver over whichever path is open, and let the phone catch up by message number.**

- **Store:** the server saves each message under the next number in its conversation and tells the sender "stored" (one grey tick on WhatsApp). The sender's app tags every message with its own ID, so a retry after a lost reply is stored once.
- **App connected:** push the message down its WebSocket; the recipient's app confirms "delivered" (two ticks).
- **App not connected:** ask Apple's or Google's push service to notify the phone. That travels over the phone's own connection to the push service, and it is best effort.
- **Reconnect:** the app says "I have everything up to message 8", and the server sends everything after it. "Read" is a third fact, reported when the person opens the chat.

Read: [How does a chat message reach the other phone?](/sessions/application-layer/10-chat-delivery) in Application layer protocols.
:::

::: details "Now scale that chat to tens of millions of connected phones."
**Many servers each hold a slice of the open WebSockets, so you need to know which server holds each phone, and a way to pass messages between servers.**

- Each classic WebSocket is a long-lived TCP connection with buffers on the server, so one server holds a large but limited number. A connection stays on the server it was placed on until it drops, which makes these servers stateful for routing.
- Keep a registry of which server holds each user's connection. A server writes the entry when a phone connects and keeps it fresh with heartbeats, so entries for dead connections expire.
- The server that receives a message stores it, looks up the recipient's server and forwards it there, directly or through a publish-subscribe channel. No entry means no connection: send a push.
- A dropped phone reconnects to whichever server the load balancer picks, updates the registry and catches up from its last message number.
- Messages must be split across database machines too: see the chat shard key question under shard keys.

Read: [How does a chat message reach the other phone?](/sessions/application-layer/10-chat-delivery) in Application layer protocols; [Why is adding app servers easy but splitting a database hard?](/sessions/scaling-consistent-hashing/06-stateless-or-stateful) in WebRTC, scaling and consistent hashing. The registry and message passing are worked through on the [Interview angle](/sessions/application-layer/interview) page of Application layer protocols.
:::

::: details Twist: "Now your users are commuters: their phones switch between Wi-Fi and mobile data and lose signal in tunnels."
**Assume every connection will drop, and make reconnecting cheap and safe.**

- A network switch gives the phone a new address, so its TCP connections end, the chat WebSocket included. In a tunnel, push notifications can be dropped: Apple keeps at most one pending notification per app.
- Catch-up does the real work: reconnect with backoff, send the highest message number held with none missing, receive the gap. The client's own message IDs keep a retried send from being stored twice.
- For request traffic, HTTP/3 can carry a connection across the switch, because QUIC finds it by connection ID rather than by address and port. Your load balancer must still send the moved packets to the same server, usually by routing on that ID, and some networks block UDP, so keep TCP as the fallback.
- 0-RTT on reconnect saves a round trip, but only for requests that are safe to repeat: fetching new messages, yes; sending one, no, because early data can be replayed.

Read: [How does QUIC start faster and survive a network switch?](/sessions/application-layer/09-quic-setup-migration) and [How does a chat message reach the other phone?](/sessions/application-layer/10-chat-delivery) in Application layer protocols.
:::

::: details "Two students on different campuses start a video call. How does it connect, and what if one is behind a strict firewall?"
**Setup through your server, media peer to peer when ICE finds a direct path, a TURN relay when it doesn't.**

- **Signalling** over the app's own channel, a WebSocket or HTTPS, carries the offer and answer in SDP (codecs, certificate fingerprint) and each phone's candidate addresses.
- Each phone learns its public address from a **STUN** server. **ICE** pairs host, public and relayed candidates and checks them with STUN requests, which also punch holes through both NATs, then nominates a working pair.
- A **DTLS** handshake checks the fingerprints, then media flows as encrypted **SRTP** over UDP.
- If UDP is blocked, or one NAT changes ports per destination while the other filters strictly, the call goes through **TURN**: port 3478 over UDP or TCP, 5349 over TLS, and on some operators 443. Every relayed byte costs you, so place relays near users.
- If signalling dies mid-call, media keeps flowing, but a phone that switches networks usually needs an ICE restart, which can't happen without signalling.

Read: [Why can't two phones just send each other packets?](/sessions/scaling-consistent-hashing/02-phone-to-phone) and [How does a call find a working path between two phones?](/sessions/scaling-consistent-hashing/03-call-setup) in WebRTC, scaling and consistent hashing.
:::

::: details "Now the call has 50 people."
**A mesh can't carry it. Use an SFU.**

- A mesh needs 50 × 49 / 2 = 1,225 connections, and each phone uploads 49 copies of its video: 73.5 Mbps at 1.5 Mbps per camera.
- With an SFU each phone uploads once, or 2 or 3 qualities with simulcast. The SFU forwards a subset (the active speaker, thumbnails) at qualities each device can take.
- An MCU mixes everything into one stream per person. Use it only for clients that can take just one stream, such as phone dial-in: it costs heavy server CPU and adds delay.
- The SFU is now a single point of failure for the room. Say how a room moves to another SFU through signalling, and spread rooms across SFUs, for example by hashing the room ID.

Read: [What happens when ten people join the same call?](/sessions/scaling-consistent-hashing/04-group-calls) and [How does a hash ring keep most users in place?](/sessions/scaling-consistent-hashing/08-hash-ring) in WebRTC, scaling and consistent hashing.
:::

**Quick numbers**

::: details A five-person call runs as a mesh with 1.5 Mbps per camera. How many connections, and how much does each phone upload? What changes with an SFU?
5 × 4 / 2 = 10 connections, and each phone uploads 4 × 1.5 = 6 Mbps. With an SFU there are 5 connections and each phone uploads 1.5 Mbps (a bit more with simulcast). The SFU sends up to 5 × 4 = 20 streams, about 30 Mbps for the call.

Read: [What happens when ten people join the same call?](/sessions/scaling-consistent-hashing/04-group-calls) in WebRTC, scaling and consistent hashing.
:::

## Scaling and the hash ring

::: details "Your one app server is at 90% CPU. Bigger server or more servers?"
**A bigger one first, if it fits the budget and fixes the bottleneck.**

- Check what is saturated first. If the database is at 100%, a bigger app server changes nothing.
- A bigger machine needs no load balancer and no code change.
- It runs out: there is a ceiling, and the biggest machines can carry a price premium. And one machine can't survive its own failure, which alone can justify a second.
- For a database, RAM has to hold the working set (the rows and indexes read often), and CPU follows the query load.

Read: [Should you buy a bigger server or add more servers?](/sessions/scaling-consistent-hashing/05-bigger-or-more) in WebRTC, scaling and consistent hashing.
:::

::: details Twist: "The app servers now keep each user's session in memory. Does round robin still work?"
**No. The app tier now needs session affinity, or the sessions have to move out.**

- Round robin sends users to servers that don't hold their session.
- One way out: sticky sessions, routing each user back to the same server by a cookie or a hash of the user ID. Sessions vanish when that server dies, and load can drift unevenly.
- The usual answer: move sessions to a shared store such as Redis or the database, so the servers are stateless again and any of them can answer.

Read: [Why is adding app servers easy but splitting a database hard?](/sessions/scaling-consistent-hashing/06-stateless-or-stateful) in WebRTC, scaling and consistent hashing; [How does a layer 7 balancer split one connection's requests?](/sessions/failover-and-layers/09-per-request) in Region failover and balancers at every layer.
:::

::: details "Why not just use hash(key) mod N?"
**Because N is inside the formula: change N and almost every key moves.**

- From 4 to 5 shards a key stays only if both remainders match, about 1 in 5, so about 80% of keys move. A crash from 4 to 3 moves about 75%.
- A hash ring uses a fixed range, and only keys in the new machine's arcs move, all of them to it. With well-spread positions, expect about 1/(N + 1) of keys to move on a join and 1/N on a leave.
- Don't call mod N round robin. It is fixed per key, so one user's requests always reach one shard, which is exactly what a shard needs.

Read: [How do you decide which shard holds each user?](/sessions/scaling-consistent-hashing/07-pick-a-shard) and [How does a hash ring keep most users in place?](/sessions/scaling-consistent-hashing/08-hash-ring) in WebRTC, scaling and consistent hashing.
:::

::: details "Why not keep a table of which user lives on which shard?"
**With one router it works. With many, their copies can disagree.**

- A per-user map moves nobody when a shard joins: new users go to the new shard, which may run hot until you rebalance.
- Memory is rarely the problem: a billion 16-byte IDs is 16 GB. Request rate is, since every request passes a router, so you run many.
- A router with an old map reads from the wrong shard, or writes rows where later reads won't look. Real systems let the shards check: a shard rejects or redirects a request for data it no longer owns (MongoDB's `StaleConfig`, Redis Cluster's `MOVED`), and the router refreshes.
- A hash ring needs only a short shared list of positions instead of a per-user map.

Read: [How do you decide which shard holds each user?](/sessions/scaling-consistent-hashing/07-pick-a-shard) and [How does a hash ring keep most users in place?](/sessions/scaling-consistent-hashing/08-hash-ring) in WebRTC, scaling and consistent hashing.
:::

::: details "A shard on your ring dies. Walk me through it."
**Once the router drops it, its requests move at once. Its data doesn't.**

- Noticing takes a few failed health checks. A short blip shouldn't change who owns what.
- On a plain ring the whole arc lands on the next shard, which can overload and pass it on: the domino effect. With virtual nodes the dead machine's arcs usually go to several survivors, still not equally.
- The new owner needs the data. Replicas on the next distinct machines clockwise give it a ready copy, possibly slightly behind.
- None of this adds capacity. Four machines at 80% become three at about 107%. Keep headroom, and add machines before shards fill up.

Read: [What stops one dead shard from taking down the next?](/sessions/scaling-consistent-hashing/09-virtual-nodes) and [What can virtual nodes still get wrong?](/sessions/scaling-consistent-hashing/10-vnode-limits) in WebRTC, scaling and consistent hashing.
:::

::: details "How many virtual nodes per server, and what does more cost?"
**Enough to smooth the split, and databases often choose fewer than you'd guess.**

- The lecturer said 16 to 32. Cassandra ships with 16 tokens per node and warns that more tokens mean sharing data with more peers and lower availability. NGINX's consistent hash uses 160 points per server, since it routes requests and stores no data.
- More positions smooth the split and spread a failure wider. They cost a bigger list to keep identical on every router and, in a database, more machines streaming data on every membership change.
- Give a machine with twice the capacity about twice the positions.

Read: [What can virtual nodes still get wrong?](/sessions/scaling-consistent-hashing/10-vnode-limits) in WebRTC, scaling and consistent hashing.
:::

::: details Twist: "You added a server to relieve the hot shard, and it didn't help."
**The hash chose its positions, and they missed the hot shard, or the heat is one key.**

- Virtual nodes split the ring fairly only on average. A new machine can take slices from three machines and none from the one you meant to relieve.
- Check whether the load comes from many users or one hot key. No placement splits a single key's traffic.
- Options: place a position by hand inside the hot shard's arc (Cassandra's `initial_token` allows it), or, for one hot key, cache it or spread its reads over replicas.

Read: [What can virtual nodes still get wrong?](/sessions/scaling-consistent-hashing/10-vnode-limits) in WebRTC, scaling and consistent hashing; [What still breaks after you pick a good shard key?](/sessions/replication-cap-quorums/01-what-sharding-breaks) in Replication, CAP and quorums.
:::

**Quick numbers**

::: details A database runs on 9 shards with `user_id mod 9` and adds a 10th. About what share of users must move? What if one of 10 shards crashes and the router drops to `mod 9`?
About 90% either way. A key keeps its shard only if its remainders by 9 and 10 match, which holds for about 1 key in 10.

Read: [How do you decide which shard holds each user?](/sessions/scaling-consistent-hashing/07-pick-a-shard) in WebRTC, scaling and consistent hashing.
:::

::: details Four shards run at 85%, each with 16 well-spread virtual nodes. One dies and its load spreads perfectly evenly. Are the other three safe?
No. 85% × 4/3 is about 113%, so all three overload, even with a perfect spread. For four machines to survive losing one, each must run at 75% or less, and in practice well below.

Read: [What can virtual nodes still get wrong?](/sessions/scaling-consistent-hashing/10-vnode-limits) in WebRTC, scaling and consistent hashing.
:::

## Caching

::: details "Do we need a CDN?"
**Only if many users, usually far away, fetch the same public files. Ask before you answer.**

- Ask where the users and the servers are, what the app serves, and how much traffic there is.
- A CDN caches scripts, styles, images and video. Never logins, carts or anything built for one user; those still travel to your servers.
- What decides reuse: each response's `Cache-Control` header, the CDN's cache key, and the CDN's own settings, which can override the header. Turn caching off for personal routes in the CDN too.
- Weigh the bill against the latency and origin load it saves. If the CDN goes down, your site goes with it, or your origin suddenly takes every request.

Read: [When is a CDN worth paying for?](/sessions/caching-sharding/02-cdn-worth-it) in Caching and sharding.
:::

::: details "Why not write every change to both the cache and the database?"
**Two machines means two writes that can fail separately, and nothing makes them all or nothing.**

- Either write can fail, and so can the reply that would tell you which. A lost acknowledgement looks exactly like a write that never arrived, so a rollback can create the mismatch it was meant to fix, and a retried "add ₹100" can credit twice.
- The cache and the database share no transaction manager.
- Two-phase commit makes the commit atomic, but it is slow, stalls if the coordinator dies, still lets a reader see one side change before the other, and a plain cache like Redis cannot take part.
- The usual answer: update the database, delete the cached key and keep a TTL as a backstop. Read data that must never be stale from the primary database.

Read: [Why did the app show the old price?](/sessions/caching-sharding/05-stale-price) in Caching and sharding.
:::

::: details "Cache-aside, write-through or write-back for a shopping cart?"
**Cache-aside. A cart matters to the user, but it is not money yet.**

- **Cache-aside:** read the cache first. On a change, update the database and delete the cached cart, with a TTL as a backstop.
- **Write-through:** in the course's sense, with two-phase commit, it is overkill for a cart and impossible with Redis. In the industry's sense, updating the cache right after the database, it works, with a TTL to clean up after an update that fails or lands out of order.
- **Write-back is risky:** if the cache keeps writes only in RAM, a crash silently empties carts the user was told were saved.
- **At checkout:** re-read prices and stock from the primary database inside the order transaction, and take stock with a row lock or a conditional update so two checkouts can't both buy the last item.

Read: [Why did the app show the old price?](/sessions/caching-sharding/05-stale-price) and [How do you count views without drowning the database?](/sessions/caching-sharding/08-write-back) in Caching and sharding.
:::

::: details "You use local in-process caches on 20 app servers. What problems should you expect?"
**Twenty separate copies: they disagree, they are hard to clear, and they waste memory.**

- Each server holds its own copy, so a user can see different values on consecutive requests.
- A delete sent to Redis doesn't reach these copies. The invalidation has to reach all 20 servers, or the copies must be very short-lived.
- With round robin, a hot key ends up cached on every server, which costs a warm-up miss on each and shrinks how much distinct data fits. Routing by key reduces that; sticky sessions don't.
- Each copy expires on its own, so while all 20 servers keep getting requests, the database rebuilds a key at least 20 times per TTL instead of once.
- A shared cache removes the duplication and needs one delete, at the cost of a network hop. On its own it does not stop a stampede.

Read: [Can another server see what this server cached?](/sessions/caching-sharding/03-shared-or-local) and [What could go wrong if cached copies just expire?](/sessions/caching-sharding/06-expiry) in Caching and sharding.
:::

::: details "Your hot key's TTL expires and the database falls over. How do you prevent that?"
**Limit how many requests may rebuild the key at once.**

- Every request that arrives during the rebuild misses and runs the same expensive query. A shared cache does not prevent that.
- **One rebuild per server:** coalesce duplicate misses on each server, so ten servers mean at most ten rebuilds.
- **One rebuild in total, while the lock holds:** take a short lock in the shared cache (`SET ... NX` with an expiry and a token), or use leases as Facebook's memcache does.
- **Soften expiry:** serve the old copy while one request rebuilds, and add random jitter to TTLs so many keys don't expire at once.
- **For a few very expensive keys:** drop the TTL and refresh on a schedule (the course's write-around), with an alert when the copy gets too old.

Read: [What happens when a thousand requests miss at once?](/sessions/caching-sharding/07-stampede) in Caching and sharding.
:::

::: details "View counts on a viral reel are swamping the database. What do you do?"
**Stop sending every play to the database, and say what the shortcut can lose.**

- Every play updates the same row, and updates to one row go one at a time.
- Options: batch increments on each app server; split the counter into several rows and add them up on read; or count in the cache and write back, with `INCR` in Redis and a job that moves each count into the database every minute with `GETDEL`.
- Write-back costs: a cache crash loses up to one flush interval of views, unless you turn on persistence (Redis's append-only file, synced every second, loses about a second). A flush job that dies mid-batch loses that batch either way. Fine for views, never for money.
- Ask first what counts as one view. That is a product decision, made before any storage one.

Read: [How do you count views without drowning the database?](/sessions/caching-sharding/08-write-back) in Caching and sharding; [What still breaks after you pick a good shard key?](/sessions/replication-cap-quorums/01-what-sharding-breaks) in Replication, CAP and quorums.
:::

::: details Twist: "Now the product team wants menu prices updated the instant a restaurant changes them, even on the browse screen."
**Delete the cached price on every write, name the race that leaves, then check what the requirement really needs.**

- A TTL alone no longer meets the requirement. On every price write, update the database, then delete the cached entry so the next read refetches.
- The race: a reader misses and fetches ₹250, the owner commits ₹280 and deletes the entry, and the slow reader then stores ₹250, where it stays until the next delete or expiry.
- Leases fix it: on a miss the cache hands out a token, a delete cancels it, and a write carrying a cancelled token is refused. A version number stored with the value is not enough, because the entry holding the newer version can be deleted or evicted before the late write arrives.
- If the browse screen truly must show the latest price, read it from the primary database there. "Never charge a price the customer didn't see" is met by checkout reading the price inside the order transaction and showing any change before charging.

Read: [Why did the app show the old price?](/sessions/caching-sharding/05-stale-price) and [What could go wrong if cached copies just expire?](/sessions/caching-sharding/06-expiry) in Caching and sharding.
:::

**Quick numbers**

::: details Two app servers each keep their own copy of `price:42` with a 10-minute TTL. Server 1 stored it at 9:00, server 2 at 9:07. The price changes at 9:08. When does every user see the new price?
Not until 9:17. Server 1's copy expires at 9:10 and server 2's at 9:17, so in between a user can see the new price on one request and the old price on the next.

Read: [What could go wrong if cached copies just expire?](/sessions/caching-sharding/06-expiry) in Caching and sharding.
:::

::: details Your cache is 5 GB, your data is 12 GB, and 4 GB of it gets 99% of reads. Will eviction hurt?
Usually not: the hot set fits, so LRU keeps it and mostly cold entries get evicted. The exception is a big one-time scan, such as a nightly report, which can push the hot set out until normal traffic refills it.

Read: [What do you throw out when the cache is full?](/sessions/caching-sharding/04-the-cache-is-full-what-do) in Caching and sharding.
:::

::: details Ten app servers each keep a local copy of the leaderboard with a 60-second TTL. How many rebuilds can one expiry cause with no protection, and with per-server coalescing?
With no protection, one per request that misses during the rebuild. With coalescing, at most ten, one per server whose copy has expired. Getting to one needs a single agreed rebuilder and a shared place for the result: in practice, a shared cache.

Read: [What happens when a thousand requests miss at once?](/sessions/caching-sharding/07-stampede) in Caching and sharding.
:::

## Shard keys

::: details "Why did you pick user_id as the shard key?"
**Because the main requests all carry it, and it passes the four tests.**

- **In almost every request:** start here. List the frequent requests and show that each carries the user ID.
- **Even data and load:** hashed user IDs usually spread both, unless a few very busy users dominate traffic. Check against real traffic.
- **High cardinality:** millions of distinct values.
- **Never changes:** a user keeps the same ID. An email fails this test.
- Name what still touches several shards, such as a global leaderboard or an admin report, and keep it off the path every user hits: a scheduled job or a separate analytics store.

Read: [How do you split a database that outgrew one machine?](/sessions/caching-sharding/09-split-by-what) and [Which key avoids asking every shard?](/sessions/caching-sharding/10-avoid-fan-out) in Caching and sharding.
:::

::: details "Your shard key is fine, but one shard is melting. What do you do?"
**It's a hot key, not a bad key. Fix the heat, not the key.**

- Ask first: reads or writes? A new iPhone's product page is mostly reads. A celebrity post's like counter is writes.
- **Hot reads:** cache the hot item, and add read replicas to that shard.
- **Hot writes:** replicas don't help, since every copy applies every write. Split the key into sub-keys (`post42#0` to `post42#9`) that land on different shards, and sum them on read.
- Resharding doesn't help: every request for one key still lands on one shard, whatever key scheme you move to.

Read: [What still breaks after you pick a good shard key?](/sessions/replication-cap-quorums/01-what-sharding-breaks) and [What survives if the whole server is destroyed?](/sessions/replication-cap-quorums/04-destroyed-server) in Replication, CAP and quorums.
:::

::: details "How would you shard a chat app's messages: by user ID or by conversation ID?"
**List the requests first, then decide what you have to copy.**

- The requests: load my conversation list, open one chat, send a message.
- **By conversation:** opening a chat is one shard, but the home screen, which lists all of a user's chats, must ask every shard and merge.
- **By user, for one-to-one chat:** both screens read one shard, because each user's shard keeps its own copy of every message they sent or received. Each message is two writes that can half-fail, so save a note that the second copy is owed and retry it with the message ID until it lands.
- **Groups of hundreds:** by user means copying each message to every member's shard. Shard by conversation ID instead: each message is stored once, and opening a group reads one shard.
- Name the leftover fan-out: the sidebar of every group you belong to still spans shards. Serve it from a second store keyed by user, updated after each message.

Read: [Why does every fix in system design create a new problem?](/sessions/network-fundamentals/01-new-problems) in Network fundamentals; [Should chat messages be sharded by user or by conversation?](/sessions/replication-cap-quorums/02-chat-shard-key) in Replication, CAP and quorums.
:::

::: details "How would you stop IRCTC selling one seat twice?"
**Keep every booking for one train run on one shard, and let one conditional update decide.**

- **Why user ID fails:** with the train table copied to every shard, each shard checks its own copy of the seat map, says "free" and commits. Every local transaction succeeds, and the seat sells once per shard.
- **The fix:** shard by train run, a train ID plus the date it leaves its first station. Claim the seat with `UPDATE ... WHERE seat is free`: one row changed means it's yours, zero means someone got there first.
- **The precise rule:** two confirmed bookings for the same run, seat and overlapping stretches of the route must never both commit. The class booked whole runs, a simplification.
- **The cost:** a traveller's booking history spans many runs' shards. Fan out for it, since it's rarer, or keep a second store keyed by user. Search reads a copied timetable and can lag; the booking always checks the live record.

Read: [Why would IRCTC sell the same seat twice?](/sessions/replication-cap-quorums/03-double-booked-seat) in Replication, CAP and quorums.
:::

**Quick numbers**

::: details A request fans out to 20 shards, and each shard is slow one time in 100. Roughly how often is the request slow?
About 18% of the time, if the shards are slow independently. The request is fast only if all 20 are: 0.99²⁰ is about 0.82. A single-shard request is slow 1 time in 100.

Read: [Which key avoids asking every shard?](/sessions/caching-sharding/10-avoid-fan-out) in Caching and sharding.
:::

## Replication, CAP and quorums

::: details "We replicate the database to three servers. Do we still need backups?"
**Yes. Replication copies mistakes as fast as it copies good writes.**

- Replication buys more read capacity, and survival when a machine or a whole site is lost.
- A wrong `DELETE` reaches every follower within moments. Only a backup taken before the mistake brings the data back.
- It can still lose a write the leader confirmed before any follower had it, if the leader's disk is lost or a follower without the write takes over.

Read: [Why does every fix in system design create a new problem?](/sessions/network-fundamentals/01-new-problems) in Network fundamentals; [What survives if the whole server is destroyed?](/sessions/replication-cap-quorums/04-destroyed-server) and [How many replicas should confirm a write?](/sessions/replication-cap-quorums/07-confirm-a-write) in Replication, CAP and quorums.
:::

::: details "You use leader-follower replication and the leader acknowledges alone. What can go wrong?"
**Stale follower reads, and an acknowledged write that can vanish in a failover.**

- The write is lost only if the leader's disk is gone, or a follower that never got the write becomes leader. A leader that restarts with its disk intact still has it.
- Writes need the leader: while it is being replaced, no write finishes.
- Waiting for one follower puts the write on two machines, but it survives only if the new leader is one that has it.
- What closes the gap: confirm after a majority holds the write, and let voters refuse a candidate whose log is behind theirs, as Raft does.
- To read your own write, ask the current leader. During a failover an old leader can still believe it leads, so Raft's leader first checks with a majority that it still leads before answering.

Read: [How many replicas should confirm a write?](/sessions/replication-cap-quorums/07-confirm-a-write) and [Can a follower that missed a confirmed write become leader?](/sessions/replication-cap-quorums/10-missed-write) in Replication, CAP and quorums.
:::

::: details "Which parts of an e-commerce site need strong consistency?"
**Ask per API, not per company. "Is it CP or AP?" has no answer for a whole site.**

- **Can show a stale answer:** search, browse, reviews, a "5 left" label.
- **Must be decided in one place:** buying a limited item and taking payment. Run each as one conditional update on the leader, so two buyers can't both take the last piece.
- **A product call:** the price. Browse can show a slightly old one, but checkout charges a price the customer saw and the leader confirms.
- **During a partition:** the side with the leader and a majority keeps taking orders; a cut-off replica refuses those APIs and keeps answering the rest.
- **With no partition:** every API that needs fresh reads pays for it in latency, on its writes, its reads or both. That is PACELC.

Read: [Why can't replicas be fresh, fast and always answering?](/sessions/replication-cap-quorums/05-fresh-fast-available) and [Which features can live with a stale answer?](/sessions/replication-cap-quorums/06-per-feature) in Replication, CAP and quorums.
:::

::: details "N = 3. What R and W would you choose for order history?"
**W = 2, R = 2: a majority both ways. 2 + 2 > 3, and one server can be down for either.**

- The overlap holds for writes that completed, on a fixed set of replicas, and the reader needs versions to keep the newest reply rather than the most common one.
- A write that reached one replica and then timed out can make two majority reads disagree. Systems such as Cassandra repair the stale replicas during the read.
- Clock timestamps as versions can pick the wrong winner if clocks drift. A leader numbering writes in order avoids that.
- For a read-heavy catalogue: W = 3, R = 1, at the price of edits stalling while any one replica is down.

Read: [How many replicas must a read ask to see the latest write?](/sessions/replication-cap-quorums/08-read-quorums) in Replication, CAP and quorums.
:::

::: details "The leader dies. Walk me through what happens."
**The replicas elect a new leader among themselves; the app only needs to learn who leads now.**

- A follower that hears no heartbeat for its election timeout, drawn at random, stands as candidate in a new term and votes for itself.
- It needs votes from a majority of all servers, the dead leader included: 3 of 5. Each server votes at most once per term, so one term can't have two leaders.
- A voter refuses a candidate whose log is behind its own. Since a write was confirmed only once a majority held it, at least one voter has it.
- The new leader brings each follower's log in line with its own. Only entries that were never committed get overwritten.
- Writes to that shard stall for about one election timeout, and a five-server group survives two failures, not three.

Read: [Who picks the new leader when the old one crashes?](/sessions/replication-cap-quorums/09-new-leader) and [Can a follower that missed a confirmed write become leader?](/sessions/replication-cap-quorums/10-missed-write) in Replication, CAP and quorums.
:::

::: details Twist: "The site, run from India, launches in Singapore. Replicas are now about 70 ms apart. What changes?"
**It depends on where the majority sits. Say that before quoting any latency.**

- **Majority stays home:** two voters in India and one in Singapore. A write commits in India without waiting for Singapore, which catches up later, so a read served there can be stale.
- **Majority crosses regions:** one voter in each of three regions, or a failover that moves the leader to Singapore. Then every write pays a cross-region round trip, about 70 ms in this made-up setup.
- **The usual design:** lead each user's data from their home region and copy it to other regions asynchronously. Keep the few APIs that need one global answer, such as payments, on a home region, and accept the latency only for those writes.
- **During a partition between regions,** the side without the majority can't confirm writes for data that needs consistency. Decide per API what it does instead.

Read: [Why can't replicas be fresh, fast and always answering?](/sessions/replication-cap-quorums/05-fresh-fast-available) in Replication, CAP and quorums.
:::

**Quick numbers**

::: details N = 6. What is a majority, and is W = 3, R = 4 safe? How many servers can be down while writes still finish, and while reads do?
A majority is 4. 3 + 4 = 7 > 6, so every read shares at least one server with every completed write: safe. Writes finish with up to 3 servers down, reads with up to 2.

Read: [How many replicas must a read ask to see the latest write?](/sessions/replication-cap-quorums/08-read-quorums) in Replication, CAP and quorums.
:::

::: details A shard has 10 followers. Nine confirm within 5 ms; one, in a slow rack, takes 200 ms. Compare write latency under leader + 1 and leader + all. What if the slow follower goes down?
Leader + 1: at most 5 ms of waiting, and the slow follower's outage changes nothing. Leader + all: about 200 ms on every write, and once it goes down no write finishes until it returns or is taken out of the set the leader waits for.

Read: [How many replicas should confirm a write?](/sessions/replication-cap-quorums/07-confirm-a-write) in Replication, CAP and quorums.
:::

::: details Under "latest timestamp wins", coordinator B's clock runs 30 ms fast. B writes "blue" at real time 0; A, with a correct clock, writes "red" at 10 ms. Which value do readers get?
Blue. B stamps its write 30 and A stamps 10, so blue looks newer although red was written later. Red is lost without any error.

Read: [How many replicas must a read ask to see the latest write?](/sessions/replication-cap-quorums/08-read-quorums) in Replication, CAP and quorums.
:::

::: details In a five-server Raft group, the leader and two followers crash together. Can the two survivors elect a leader?
No. A winner needs 3 of the 5 configured servers. The shard takes no writes until one more server returns.

Read: [Who picks the new leader when the old one crashes?](/sessions/replication-cap-quorums/09-new-leader) in Replication, CAP and quorums.
:::

## Video streaming

::: details "Where will you store the videos?"
**The bytes in object storage, facts about them in a relational database, and copies in a CDN in front.**

- **Not "a CDN".** The lecturer called that answer a red flag. A CDN is a cache: copies expire, get evicted or may never be stored at all.
- **Not database rows.** Every byte would pass through the database server and be copied by every backup and replica, and a CDN can't fetch from a table.
- **Object storage** keeps each file under a path, like `videos/42/540p/seg_0001.ts`, and returns it over plain HTTP, so a CDN can fill from it.
- **The metadata tables come from what the screens show:** accounts and profiles, films, watch progress per profile, and one row per audio or subtitle track.

Read: [Where should a streaming platform store its data?](/sessions/video-streaming/04-where-video-lives) in Case study: video streaming.
:::

::: details "Why not serve video straight from S3 behind your load balancer?"
**The bucket scales. Distance, sustained bandwidth and the bill for data sent out don't.**

- Find the slow step first. The metadata lookup is one row by primary key, about a millisecond. The segment downloads are what cost seconds.
- The request rate isn't the problem: S3 supports at least 11,000 GET requests a second per partitioned prefix and adds partitions as traffic grows.
- Every viewer needs about 3 Mbps for two hours, often from a bucket on another continent, and data leaving the cloud is billed per gigabyte.
- A CDN serves each segment from an edge near the viewer and reaches the bucket only on a miss. For a few hundred viewers in one country near the bucket's region, the bucket alone is fine: say what scale changes your answer.

Read: [Where should a streaming platform store its data?](/sessions/video-streaming/04-where-video-lives) in Case study: video streaming.
:::

::: details "Storing every film at nine qualities must cost a fortune. How much extra?"
**A small multiple of the top quality, not 10 or 100 times.**

- If each quality is half the size of the one above, the total is at most twice the top one: y + y/2 + y/4 + … = 2y.
- For a real ladder, divide the sum of its bitrates by the top bitrate. Apple's example H.264 ladder comes to about 3.3: a two-hour film takes about 7 GB at 1080p alone and 23 GB with all nine.
- Making each version once is still far cheaper than converting on every request, because thousands of viewers want the same version.

Read: [Why store every film in several qualities?](/sessions/video-streaming/02-quality-ladder) in Case study: video streaming.
:::

::: details "How does a TV switch from 480p to 4K mid-film without restarting?"
**Every quality is cut into short segments that line up in time, and the player picks the quality of each next segment.**

- Cut by time, not by size. Equal 2 MB pieces cover 2 s at 8 Mbps and 8 s at 2 Mbps, so the timelines drift apart after one piece.
- Each segment starts with a keyframe, a frame that decodes with no earlier one, so it plays on its own.
- The player decides: it measures every download and sees its own buffer. Asking a server would add a round trip for facts the player already has.
- It switches by playback time, loading the other quality's playlist and finding the segment that covers the point its buffer has reached. The picture sharpens a few seconds late, once the buffered segments have played.

Read: [Why cut every film into short pieces?](/sessions/video-streaming/03-cut-into-segments) and [How does the player know which piece to fetch next?](/sessions/video-streaming/05-hls-playlists) in Case study: video streaming.
:::

::: details "Video calls use UDP. Why not stream films over UDP?"
**A film must reach every viewer complete and in order; a call must arrive now.**

- With plain UDP a lost packet stays lost, so two viewers could miss different lines of dialogue.
- So HLS runs on HTTP: HTTP/1.1 and HTTP/2 over TCP, or HTTP/3 over QUIC, which travels in UDP packets but resends lost data itself.
- Reliable delivery guarantees the bytes, not their timing. The buffer covers that: with 18 seconds already downloaded, a resend that takes 200 ms never shows on screen.
- A call is the opposite case: a frame that arrives after its moment is useless, so dropping it beats waiting for it.

Read: [How does the player know which piece to fetch next?](/sessions/video-streaming/05-hls-playlists) in Case study: video streaming; [Why does one lost packet freeze a video call?](/sessions/application-layer/02-video-call-freeze) in Application layer protocols.
:::

::: details "How long should each segment be?"
**Long enough to keep request counts down, short enough to react fast and keep live delay low.**

- Apple recommends 6 seconds; 4 to 8 is common.
- Shorter means a faster start, quicker reactions to a dip, and less delay behind a live match. A live player should start at least three target durations from the end of the playlist: 12 s with 4 s segments, 18 s with 6 s.
- Shorter also means more requests, and segments shorter than the encoder's keyframe spacing force extra keyframes, which compress less well.

Read: [Why cut every film into short pieces?](/sessions/video-streaming/03-cut-into-segments) and [How do you stream a match that hasn't happened yet?](/sessions/video-streaming/08-live-streaming) in Case study: video streaming.
:::

::: details "Walk me through what happens when a creator uploads a video."
**The creator waits only until the original is saved and the job is queued; workers make every quality later.**

- The upload service checks who you are, whether you may upload, and the title and other metadata.
- It writes the original to object storage and a row in state `processing`, waits for both to confirm, then publishes a small event such as "video 42 uploaded" and answers the creator.
- The event carries a reference, never the bytes: Kafka's default limit is about 1 MB per batch, and the original is gigabytes.
- Transcoding workers take events, fetch the original, make every quality up to the source's resolution, cut segments and write them back.
- A pre-signed URL lets the app upload straight to the bucket, so the bytes skip the upload servers. The queue absorbs bursts: uploads keep working when workers fall behind.

Read: [What happens between upload and ready to stream?](/sessions/video-streaming/07-upload-pipeline) in Case study: video streaming.
:::

::: details "What can go wrong in that pipeline?"
**The event is never published, a job runs twice, or a playlist goes out before its segments exist.**

- **Lost event:** the service crashes after both writes but before publishing, and the video sits in `processing` forever. Write a job row in the same transaction and publish from it (an outbox), or sweep for videos stuck too long.
- **Job runs twice:** a worker crashes before acknowledging its message, so another redoes it. Give each run its own folder, and record only a finished run's folder in the video's row, in one update.
- **Playlist before segments:** write segments, then each quality's playlist, then the master, and flip the row to `ready` last, only if it still says `processing`. App servers hand out paths only for `ready` rows.

Read: [What happens between upload and ready to stream?](/sessions/video-streaming/07-upload-pipeline) in Case study: video streaming.
:::

::: details "What changes when the video is a live match?"
**The playlist is never finished, so players keep reloading it, and everything upstream has a deadline.**

- The packager appends each segment once it is complete; old ones drop off the top, and a sequence number tells the player where the window starts.
- Players reload the playlist of the quality they are playing, again one target duration after the last load began, or half that if nothing changed.
- Delay adds up from the start margin, the newest segment filling, encoding and packaging, and delivery: roughly 14 to 18 s with 4 s segments.
- The transcoder must keep pace. If it needs 8 s of work per 6 s segment, it falls further behind every segment, so run enough in parallel.
- Caching still works: a finished segment never changes; only the playlist needs a lifetime of a few seconds.

Read: [How do you stream a match that hasn't happened yet?](/sessions/video-streaming/08-live-streaming) in Case study: video streaming.
:::

::: details "Estimate the traffic for an IPL match."
**30 million × 3 Mbps is 90 Tbps; with 6 s segments, about 5 million playlist and 5 million segment requests a second.**

- 3 Mbps is the average bitrate viewers actually download, not their line speed.
- A 4-hour match delivers 90 Tbps × 14,400 s ÷ 8 = 162 PB. JioHotstar's engineers say a live event needs 60 to 80 Tbps, the same size.
- Delivered is not stored: a full ladder of about 9 Mbps is about 16 GB for four hours. Viewers download those bytes over and over.
- "Use HLS" is not an answer to capacity. A protocol coordinates; it adds no bandwidth. CDNs do.

Read: [How much traffic does one IPL match generate?](/sessions/video-streaming/09-ipl-traffic) in Case study: video streaming.
:::

::: details "A huge match starts at 7:30 pm. How do you stop the origin melting?"
**Make every viewer's request for a segment look the same to the cache, merge misses at every tier, and keep every CDN warm.**

- **One cache key per segment.** Check per-viewer tokens at the edge and keep them out of the key, or every request misses.
- **Merge simultaneous misses.** An edge sends one request upstream when thousands ask for a new segment at once, and an origin shield cuts origin load to about one fetch per file per CDN.
- **Right lifetimes:** segments for days, playlists for half a segment duration.
- **Warm the caches.** The lecturer described Hotstar sending artificial requests so edges hold each segment early. JioHotstar keeps at least about 5% of traffic on every working CDN to keep its caches warm.
- **Scale the homepage for the start and the end** of a match, on the rate of new sessions, not just the number watching.

Read: [How much traffic does one IPL match generate?](/sessions/video-streaming/09-ipl-traffic) and [What does Hotstar do when a CDN or a server struggles?](/sessions/video-streaming/10-steer-between-cdns) in Case study: video streaming.
:::

::: details "One CDN starts failing for viewers on one internet provider. What happens?"
**Move that group's traffic to other CDNs a step at a time, driven by what players report.**

- JioHotstar's QoS routing manager groups viewers into cohorts by network (ASN), country, state, city and user type.
- It scores each cohort and CDN from player heartbeats: playback failures, rebuffering and round-trip time, with failures weighted most.
- Brakes stop one bad minute swinging everyone: a moving average, a cap on how much share moves per step, capacity limits per CDN, and a 5% floor.
- How a player actually moves is a separate choice: a new playlist naming segments on another CDN, HLS Content Steering, or DNS weights.

Read: [What does Hotstar do when a CDN or a server struggles?](/sessions/video-streaming/10-steer-between-cdns) in Case study: video streaming.
:::

::: details "Your backend servers crash during the final. What do you do?"
**Keep the video playing and degrade everything else, in an order decided before the match.**

- Rank features ahead of time. JioHotstar's engineers put it as "The video must play!" and slowed scorecard refreshes at the peak.
- The lecturer's story: Hotstar moved servers that built personalized homepages to replace the crashed ones, and served one static homepage from the CDN.
- Prepare and watch: load and failure testing months before the season, and automated checks on every stream during it.

Read: [What does Hotstar do when a CDN or a server struggles?](/sessions/video-streaming/10-steer-between-cdns) in Case study: video streaming.
:::

::: details Twist: "Now latency must be under 3 seconds, for a watch party or live betting."
**Ordinary HLS can't do it. Low-Latency HLS gets close; under a second usually means WebRTC. Both cost more.**

- With 6 s segments the start margin alone is 18 s. Even 2 s segments leave about 8 to 10 s.
- Low-Latency HLS publishes parts of a segment, such as 200 ms each, before the whole segment is done, and the server holds a playlist request until the next part exists.
- WebRTC drops segments and sends media over UDP as video calls do. It reaches under a second, but every viewer needs a live connection to a media server, so a plain CDN cache no longer serves them.
- State the trade-off: lower latency means a shallower buffer, so more stalls on weak networks, and fewer shared copies to cache.

Read: [How do you stream a match that hasn't happened yet?](/sessions/video-streaming/08-live-streaming) in Case study: video streaming; [What happens when ten people join the same call?](/sessions/scaling-consistent-hashing/04-group-calls) in WebRTC, scaling and consistent hashing.
:::

**Quick numbers**

::: details One server has a 10 Gbps link. How many viewers can it feed at 3 Mbps, and roughly how many such servers would 30 million viewers need?
10,000 Mbps ÷ 3 Mbps ≈ 3,333 viewers at best, so about 9,000 servers for bandwidth alone. That is the first hint that your own servers won't carry the video.

Read: [Why is video harder to serve than JSON?](/sessions/video-streaming/01-why-video-is-hard) in Case study: video streaming.
:::

::: details Each lower rung of a ladder is a third the size of the one above, and the top rung takes y GB. What is the most the whole ladder can take?
y × (1 + 1/3 + 1/9 + …) = 1.5y. Any ladder where each rung is r times the one above, with r below 1, is bounded by y ÷ (1 − r).

Read: [Why store every film in several qualities?](/sessions/video-streaming/02-quality-ladder) in Case study: video streaming.
:::

::: details Redo the IPL estimate for the peak: 60 million viewers at 3 Mbps, with 4-second segments. What are the bandwidth and the playlist request rate?
60 M × 3 Mbps = 180 Tbps. Playlist reloads: 60 M ÷ 4 s = 15 M a second, and about as many segment requests. Shorter segments raise the request rate; the bandwidth depends only on bitrate and viewers.

Read: [How much traffic does one IPL match generate?](/sessions/video-streaming/09-ipl-traffic) in Case study: video streaming.
:::

::: details The live transcoder needs 5 s of work for every 4 s segment. What do viewers see after ten minutes?
It falls 1 s further behind with each segment, so after ten minutes new segments reach the playlist 2 minutes late and the gap keeps growing. Players stall, rebuffer and drift behind live. Two transcoders on alternate segments finish 8 s of footage every 5 s, so the backlog stops growing.

Read: [How do you stream a match that hasn't happened yet?](/sessions/video-streaming/08-live-streaming) in Case study: video streaming.
:::

## DNS in front of the balancer

::: details "How do clients reach your load balancer? Can you give us its IP address?"
**Give them a name. An ALB's addresses change whenever AWS adds or replaces its nodes.**

- **What an ALB is:** a set of nodes, at least one in each availability zone you enable, behind a name in `elb.amazonaws.com` whose answer AWS updates with a 60-second TTL.
- **Copied addresses in A records** work until AWS replaces a node. Then some clients connect to an address with no node behind it, and new nodes get no traffic through your name.
- **A CNAME** to the ALB's name follows it, but DNS forbids a CNAME at the bare `example.com`.
- **A Route 53 alias** works at the bare domain too. Route 53 looks the ALB up itself and answers with plain A records holding its current addresses. Queries to AWS targets are free, the TTL is the ALB's 60 seconds, and `dig` can't tell it from an A record.
- **An answer can hold several addresses,** and the client picks one. Good clients try the next quickly if the first fails; others hang, which is why a stale record hurts some users and not others.
- **If a partner's firewall needs fixed addresses,** an ALB alone can't give them: see the firewall question under load balancer layers.

Read: [How do you point a name at a balancer whose IPs keep changing?](/sessions/dns-load-balancing/06-alias-records) in DNS as a load balancer.
:::

::: details "What TTL would you put on api.example.com?"
**Short where the answer must change quickly, long where it rarely does, and say which ones aren't yours to set.**

- **What short buys:** after a change, the last old copy expires within one TTL at every resolver that respects it.
- **What short costs:** more queries reach the DNS host (billed per query, except aliases to AWS resources), more users wait on a fresh lookup, and if the DNS host goes down, names start failing sooner.
- **This record:** if it is an alias to the ALB, the TTL is 60 seconds, fixed by AWS. Names that point at other names can keep long TTLs, as Airbnb's does: an hour on the name people type, 20 seconds on the CDN records at the end of the chain.
- **A planned move:** lower the TTL at least one old TTL ahead, switch, raise it again, and keep the old server running a while for clients that keep answers too long.
- **During a failover** the TTL is only one of three clocks, with the health check and open connections.

Read: [How long should resolvers keep your DNS answers?](/sessions/dns-load-balancing/08-choose-a-ttl) in DNS as a load balancer; [Why do shoppers still get errors after Route 53 fails over?](/sessions/failover-and-layers/03-failover-delay) in Region failover and balancers at every layer.
:::

::: details "What happens if your DNS provider goes down? How is DNS itself kept up?"
**A managed DNS host gives each zone four names, each served by a worldwide fleet, and cached answers keep working until they expire.**

- **Four names:** Route 53 gives every public hosted zone four name servers. Resolvers pick one and try another on a timeout, so one name's trouble costs a few lookups a little time, not the zone.
- **Each name is a fleet:** its addresses are announced from many locations by anycast. Route 53 gives every zone its own shuffle shard of four virtual name servers, so an attack on one customer's names leaves any neighbour at least two that work.
- **Four TLDs:** the names sit under `.com`, `.net`, `.org` and `.co.uk`, so one TLD's outage leaves the names under the others reachable. That protects your name servers' names, not your own domain's TLD.
- **If every name fails:** a record with a 60-second TTL starts failing within about a minute; longer TTLs survive while copies last. Some resolvers serve expired copies when name servers don't answer, but you can't count on it.
- **Running your own DNS:** RFC 2182 recommends at least three servers on different networks and in different places, not two machines in one data centre.

Read: [Why does Route 53 give every zone four name servers?](/sessions/dns-load-balancing/04-four-name-servers) and [How can one IP address answer from a hundred cities?](/sessions/dns-load-balancing/05-anycast-routing) in DNS as a load balancer.
:::

::: details "How can 8.8.8.8 be one address all over the world? Would you put your API behind anycast?"
**Many sites announce the same address, and each router keeps its best route. It suits short exchanges, not load-aware balancing or long connections.**

- **Unicast** is one address, one place. **Anycast** announces the same address from many sites over BGP; routing, not the server, decides which site each packet reaches, usually but not always the nearest on a map.
- **Where it's used:** the 13 root server names, TLD servers, managed DNS such as Route 53, public resolvers, CDNs and AWS Global Accelerator's two static addresses.
- **Limits:** it doesn't see load, so a busy site keeps its users until routes change. A route change mid-connection can send TCP packets to a site with no record of the connection, which resets it. A site that dies while still announcing its route swallows its catchment's traffic until the route is withdrawn.
- **For an API:** short requests through a provider that runs anycast well, such as a CDN or Global Accelerator, are fine. For long-lived connections such as WebSockets, hand each client a unicast address for one site, through DNS steering or a first short request.

Read: [How can one IP address answer from a hundred cities?](/sessions/dns-load-balancing/05-anycast-routing) in DNS as a load balancer.
:::

::: details "We want Route 53's features. Should we transfer the domain from GoDaddy too?"
**No. Change the name servers at GoDaddy and leave the registration where it is.**

- **GoDaddy wears two hats:** registrar (ownership, billing, renewal) and DNS host (answering lookups). They are joined only by the list of name servers the `.com` registry publishes for your domain.
- **NS delegation:** create a hosted zone, then replace GoDaddy's name servers with Route 53's four at GoDaddy. From then on the `.com` servers refer resolvers to Route 53.
- **Why not transfer:** the registrar is never asked during a lookup, so moving it changes who bills you, not who answers. The name may belong to founders or legal, or sit at a corporate registrar with a registry lock, and a transfer takes days and can be refused within 60 days of registration or the last transfer.
- **With live traffic:** copy every record first, MX and TXT included, keep both hosts identical, and expect resolvers to keep the old `.com` referral for up to two days.
- **Keep paying GoDaddy:** if the registration lapses, the name stops leading to Route 53 however healthy the hosted zone is.

Read: [Why keep GoDaddy and move only your DNS to Route 53?](/sessions/dns-load-balancing/07-move-only-dns) in DNS as a load balancer; [What do you control when you buy a domain?](/sessions/application-layer/05-buying-a-domain) in Application layer protocols.
:::

::: details Twist: "Set the TTL to 1 second, so failover is instant."
**It doesn't make failover instant, and it makes every lookup costlier.**

- **You may not be able to:** an alias to an ALB always answers with the ALB's 60 seconds.
- **The other clocks:** the health check has to notice the failure first, open connections keep going to the old place, and some software keeps answers longer than the TTL; Chrome keeps a successful lookup for at least 60 seconds.
- **The costs:** every busy resolver that honours it asks about once a second, users wait on lookups far more often, and if the name servers become unreachable the name fails within seconds.
- **What helps instead:** health-checked failover records, a TTL around 60 seconds, and clients that reconnect when a request fails.

Read: [How long should resolvers keep your DNS answers?](/sessions/dns-load-balancing/08-choose-a-ttl) in DNS as a load balancer; [Why do shoppers still get errors after Route 53 fails over?](/sessions/failover-and-layers/03-failover-delay) in Region failover and balancers at every layer.
:::

**Quick numbers**

::: details You run `dig api.example.com` three times against your resolver, about a second apart, and see TTLs of 60, 41 and 58. The record's TTL is 60. What do the three numbers tell you?
Each is what one cached copy had left, not a setting. 60, the full value, is a copy fetched just then. 41 a second later can't be that copy, so another cache answered: one resolver address is often many caches. 58 fits the first copy, two seconds older. To see the configured TTL, ask one of the domain's own name servers, which always answers with the full value.

Read: [Why does dig show a different TTL every time you run it?](/sessions/dns-load-balancing/09-ttl-countdown) in DNS as a load balancer.
:::

::: details A busy resolver keeps asking about `api.example.com` all day. About how many queries a day does it send your DNS host with a 60-second TTL, and with a 1-second TTL?
About 86,400 ÷ 60 = 1,440 with 60 seconds, and about 86,400 with 1 second: sixty times more, from one resolver, however many users sit behind it. Route 53 bills per query, except for aliases to AWS resources.

Read: [How long should resolvers keep your DNS answers?](/sessions/dns-load-balancing/08-choose-a-ttl) in DNS as a load balancer.
:::

## Region failover and routing policies

::: details "How would you keep search running if a whole AWS region goes down?"
**A second region with its own copy of everything, and one name that can point at either.**

- **Inside the region:** servers spread over availability zones behind an ALB, each with enough headroom to absorb one loss. That covers a crashed server or a lost data centre, not a bad configuration the whole region shares.
- **The standby:** a copy of the search stack in a second region, with its own ALB, its own servers and its own copy of the search data, kept current. Size it for all the traffic, because every shopper ends up there.
- **The switch:** two failover alias records for `api.example.com` in Route 53, a primary and a secondary, with Evaluate Target Health. Route 53 answers with the secondary once any target group on the primary ALB has no healthy target.
- **Say the trade-offs:** a smaller warm standby is cheaper but must scale up under load; a full-size one doubles the bill. Automatic failover can fire on a false alarm, so many teams start a regional failover by hand. And a release shipped to both regions at once breaks both, so release to one region at a time.

Read: [Why keep a standby copy in a second region?](/sessions/failover-and-layers/01-standby-region) and [How does Route 53 learn that a whole region is down?](/sessions/failover-and-layers/02-region-down) in Region failover and balancers at every layer.
:::

::: details "Route 53 shows the failover happened, but users still see errors. What's going on?"
**DNS failover is never an instant switch. Check three clocks.**

- **Health check:** from the crash until Route 53 answers with the secondary. With the ALB's default settings, a dead server leaves the list 35 to 65 seconds after it dies.
- **Resolver TTL:** resolvers, operating systems and browsers keep the old answer until its TTL runs out, 60 seconds for an alias to an ALB, counted from when each cached it. A resolver hands that answer to everyone behind it.
- **Connection reuse:** an app with an open keep-alive or HTTP/2 connection doesn't need the address again, and a new DNS answer can't move that connection. With the ALB's default HTTP client keepalive duration of an hour, a busy connection can stay on the dead region that long unless the app reconnects.
- **What helps:** apps that open a new connection after repeated 5xx errors, and a shorter keepalive duration set before any outage, since a new value applies only to new connections.

Read: [Why do shoppers still get errors after Route 53 fails over?](/sessions/failover-and-layers/03-failover-delay) in Region failover and balancers at every layer.
:::

::: details "You set Route 53 weights to 90/10, but the 10% side serves 30% of requests. Is Route 53 broken?"
**No. Route 53 weights the answers it gives, not the requests that follow them.**

- **One answer, many users:** most lookups come from resolvers that hand one answer to everyone behind them for the TTL, so a big ISP's lookup counts the same as a five-person office's.
- **One lookup, many requests:** after a lookup, an app can send one search or a hundred over a connection it keeps open.
- **More caches:** browsers and operating systems keep their own copies too.
- **If you need requests split by weight:** put weighted target groups on an ALB listener rule, where the balancer sees every request. That can't choose which region's ALB a shopper reaches, though.

Read: [Why doesn't a 90/10 weight split requests 90/10?](/sessions/failover-and-layers/04-weighted-split) in Region failover and balancers at every layer.
:::

::: details "How would you release a risky new search index to 10% of users first?"
**First ask: 10% of users, or 10% of searches? They need different tools.**

- **10% of users:** pick a stable group. Hash each user ID into 100 buckets and give 10 of them the new index, through a feature flag in the app or a cookie or header that an ALB listener rule matches. The same shoppers see it every time, and nobody else does.
- **10% of searches:** a listener rule that sends 10% of requests to a target group running the new index. Each search has a 10% chance, so a shopper who searches seven times or more is more likely than not to meet it. A rollback is one rule change that applies to the next request.
- **DNS weight:** only when the unit of release is a whole region. The 10% is of lookups, everyone behind one resolver lands on the same side, a shopper can switch sides on a later lookup, and a rollback waits for cached answers and open connections.
- **Either way:** watch error rates and latency on the canary, widen it step by step, and keep the old version running until the new one has proved itself, as in a blue-green move.

Read: [Why doesn't a 90/10 weight split requests 90/10?](/sessions/failover-and-layers/04-weighted-split) in Region failover and balancers at every layer.
:::

::: details "Your users are in India, Europe and the US. Which Route 53 routing policy do you use?"
**First ask what matters most: speed, or rules about where users go.**

- **Speed first:** latency-based routing, one record per region. Route 53 answers with the region that has the lowest measured network latency from the user's network, which is not always the nearest on a map. With health checks, it skips a failed region for the next fastest.
- **Rules by place:** geolocation by continent or country, and always a default record. Without one, a user who matches no rule gets no answer at all.
- **Moving a border gradually:** geoproximity, with a bias from -99 to 99 on each region.
- **Combine them:** an alias record can point at other records, so you can build a tree, such as geolocation first where a rule applies, latency among the regions that rule allows, and a failover pair under each region. Give each rule a fallback that is also allowed.
- **Name the blind spot:** Route 53 sees the resolver that asks, not the user, unless the resolver passes on part of the user's address with EDNS Client Subnet.

Read: [Which Route 53 routing policy fits which job?](/sessions/failover-and-layers/05-routing-policies) in Region failover and balancers at every layer.
:::

::: details "Payment data must stay in India. Can geolocation routing guarantee that?"
**No. DNS steers; it doesn't enforce.**

- **Who gets which answer:** Route 53 places the resolver, not the person. A traveller, a VPN user or anyone using a resolver abroad gets another answer.
- **Where the rule lives:** residency is about where data is stored and processed, so it is enforced by which database holds each record and where the servers that read it run. RBI requires payment system operators to store payment data only on systems in India, with exceptions for cross-border payments.
- **A trap in the DNS itself:** with health checks, an unhealthy India record steps aside for a larger area or the default, so a failover can send Indian users abroad.
- **What geolocation still does:** it sends Indian users to ap-south-1 for speed, as a first step on top of the data design, not instead of it.

Read: [Which Route 53 routing policy fits which job?](/sessions/failover-and-layers/05-routing-policies) in Region failover and balancers at every layer.
:::

::: details Twist: "Now the business wants regional failover in under 10 seconds."
**Go through the three clocks, and say which one DNS can't get under 10 seconds.**

- **Health check clock:** check every 5 seconds, the ALB's shortest interval, and mark a server unhealthy after two failures. Detection still takes several seconds, Route 53 needs its own moment to act, and a server that is slow for a moment now looks dead more often.
- **Resolver TTL clock:** an alias to an ALB carries the balancer's 60-second TTL, and not every cache lets go on time. To take this clock out, stop waiting for DNS: anycast addresses in front of both regions, such as AWS Global Accelerator, send each new connection to a healthy region with no new DNS answer. It still learns of the failure from the ALB's own health checks, so measure the whole failover before promising 10 seconds.
- **Connection reuse clock:** only the apps can end it quickly, by opening a new connection after the first errors and retrying there.
- **Shrink who has to move:** with active-active, both regions serve all the time, so a failure moves only the failed region's users, onto a region that is already warm. It doesn't make them move faster, and both regions now need current data.
- **Ask first:** under 10 seconds for whom? New visitors, or every search already in progress?

Read: [Why do shoppers still get errors after Route 53 fails over?](/sessions/failover-and-layers/03-failover-delay) and [Why keep a standby copy in a second region?](/sessions/failover-and-layers/01-standby-region) in Region failover and balancers at every layer; [How can one IP address answer from a hundred cities?](/sessions/dns-load-balancing/05-anycast-routing) in DNS as a load balancer.
:::

**Quick numbers**

::: details Three search servers sit behind an ALB, and losing any one must not overload the other two. What is the most each should run at on a normal night? And with six servers?
About 67%, two thirds: then the two survivors each carry 3 × 67% ÷ 2, about 100%. With six, at most 5 ÷ 6, about 83%. More servers waste less headroom; in practice keep a margin below either figure.

Read: [Why keep a standby copy in a second region?](/sessions/failover-and-layers/01-standby-region) in Region failover and balancers at every layer.
:::

::: details Weights are 90/10. Of 100 lookups, the 90 that get the primary each lead to one search; the 10 that get the secondary come from busy resolvers and lead to 100 searches each. What share of searches does the "10%" side serve?
1,000 of 1,090, about 92%. Weights split lookups; how many searches follow each lookup is up to the resolvers and apps behind it.

Read: [Why doesn't a 90/10 weight split requests 90/10?](/sessions/failover-and-layers/04-weighted-split) in Region failover and balancers at every layer.
:::

::: details A canary gets 10% of lookups. A shopper's lookups reach Route 53 seven times over an evening. How likely is it that they meet the canary at least once?
1 − 0.9⁷, about 52%. A 10% weight is not 10% of shoppers: by the end of an evening, about half of them can have met it.

Read: [Why doesn't a 90/10 weight split requests 90/10?](/sessions/failover-and-layers/04-weighted-split) in Region failover and balancers at every layer.
:::

::: details The primary region's servers die at 21:00:00, and Route 53 answers with the secondary from 21:00:40. The alias TTL is 60 s, and a resolver cached the primary's answer at 21:00:35. Until when can its users open new connections to the dead region? And a shopper whose app keeps one HTTP/2 connection open?
Until 21:01:35, when that cached copy expires. The shopper with an open connection keeps getting errors from the primary until the app reconnects after them, or until the ALB's keepalive duration, an hour by default, closes the connection.

Read: [Why do shoppers still get errors after Route 53 fails over?](/sessions/failover-and-layers/03-failover-delay) in Region failover and balancers at every layer.
:::

::: details With geoproximity routing, a city is about 1,650 km from Mumbai and 2,900 km from Singapore. What bias on Singapore alone moves the city's lookups there?
Route 53 compares distance × (1 − bias ÷ 100). Singapore needs 2,900 × (1 − b ÷ 100) below 1,650, so b above about 43: a bias of +44 makes it about 1,620 km. It pulls every other city near that border too, so move it in small steps.

Read: [Which Route 53 routing policy fits which job?](/sessions/failover-and-layers/05-routing-policies) in Region failover and balancers at every layer.
:::

## Load balancer layers and setups

::: details "What's the difference between a layer 4 and a layer 7 load balancer?"
**What each can read, and so how often it can choose.**

- **Layer 4, such as AWS's NLB:** reads addresses and ports. It picks a server when a connection opens and keeps every byte of that connection there; the NLB hashes the protocol, both addresses, both ports and the TCP sequence number. It adds little delay and carries any TCP or UDP protocol, but it can't route by path or split one connection's requests, even when it ends TLS itself.
- **Layer 7, such as AWS's ALB:** ends the client's TLS connection, reads each HTTP request and picks a server per request: a listener rule on the path or headers picks the group, then the group's algorithm picks the server. It pays for decrypting and parsing every request, and keeps its own connections to the servers.
- **What follows:** behind layer 4, a long-lived HTTP/2 or gRPC connection pins all its requests to one server, and a newly added server gets only new connections. Behind layer 7, servers see the balancer's address, with the client's in `X-Forwarded-For`.
- **Choosing a setup:** an ALB alone by default; an NLB for fixed addresses, non-HTTP traffic or huge numbers of long-lived connections; both only for a feature you need from each, since every extra balancer is a bill, a hop, and health checks and timeouts to debug.

Read: [What is the journey of a request from your laptop to a server?](/sessions/network-fundamentals/03-request-journey) in Network fundamentals; [What can a balancer see at each layer?](/sessions/failover-and-layers/06-balancer-layers), [Why does a layer 4 balancer send all 20 searches to one server?](/sessions/failover-and-layers/08-per-connection) and [How does a layer 7 balancer split one connection's requests?](/sessions/failover-and-layers/09-per-request) in Region failover and balancers at every layer; [Does your API need a layer 4 or a layer 7 balancer?](/sessions/uneven-load-lab/01-layer-4-or-7) in Uneven load and the L7 proxy lab.
:::

::: details "There's a balancer at every layer. Why can one server still be overloaded?"
**Each layer evens out only the unit it can see.**

- **DNS** splits fresh lookups. One answer covers a whole resolver's users, and one lookup can lead to one request or a thousand.
- **Layer 3 routers** split flows with ECMP. A big flow stays on one path, and a few heavy flows can hash onto the same one.
- **Layer 4** splits connections. One long connection can carry 2,000 requests, and new servers get only new connections.
- **Layer 7** splits requests. Requests differ in cost, and round robin keeps giving a slow server its turn.
- **What fixes the last row:** a rule that watches the work itself, such as each server's unfinished requests.

Read: [Why can load still be uneven at every layer?](/sessions/failover-and-layers/10-still-uneven) and [How do routers share traffic across equal paths?](/sessions/failover-and-layers/07-ecmp-paths) in Region failover and balancers at every layer; [Which backend should get the next request?](/sessions/uneven-load-lab/06-next-turn) in Uneven load and the L7 proxy lab.
:::

::: details "Partners call our API. One partner's bug floods it, and the others time out. How do you protect them?"
**Put an API gateway in front of the balancer and limit each partner by key.**

- **Per call:** identify the partner (an API key, plus a credential such as a JWT to prove it), look up its plan, count the call, and refuse extras with 429 Too Many Requests and a Retry-After header. Refused calls never reach the servers.
- **How to count:** a token bucket per partner. It holds up to B tokens and refills at r a second, so it allows bursts up to B and an average of r. A fixed one-second window lets twice the limit through around each boundary.
- **Monthly quotas** are a second, slower counter: they enforce what the partner paid for, while the rate limit protects your servers.
- **Why not the balancer:** routing needs only rules each balancer node keeps alone. A per-partner limit is about the total across all nodes, so it needs shared state, updated atomically (Redis `INCR` for a counter, a short Redis script for a token bucket), at the cost of a round trip per call. Balancers can do simple limits per IP; plans and quotas belong in the gateway.
- **The cheaper variant:** give each of N gateway nodes r ÷ N. It saves the round trip but breaks when a partner's calls don't spread evenly.

Read: [How do you stop one partner's bug from starving the others?](/sessions/uneven-load-lab/02-api-gateway) in Uneven load and the L7 proxy lab; [Why is adding app servers easy but splitting a database hard?](/sessions/scaling-consistent-hashing/06-stateless-or-stateful) in WebRTC, scaling and consistent hashing.
:::

::: details "A bank's firewall only allows fixed IP addresses. Our API sits behind an ALB. What do we do?"
**An ALB's addresses change as AWS adds and replaces nodes, so give the bank addresses that don't.**

- **Why the name won't do:** a classic firewall matches addresses and ports in each packet. The name was used once, in the DNS lookup.
- **NLB in front:** one static IPv4 address per availability zone, or Elastic IPs you own. Register the ALB as the NLB's target behind a TCP listener; the ALB still ends TLS and routes by path. The bank allows two or three addresses, once.
- **Alternatives:** AWS Global Accelerator's two static anycast addresses, or an ALB that draws its addresses from your own IPAM pool.
- **The costs:** two balancers to pay for, an extra hop, two sets of health checks and timeouts to debug. Enabling a new availability zone adds an address, so send it to the bank first.
- **Ask first** whether their firewall can allow a domain by reading the TLS SNI. If it can, the ALB alone is enough.

Read: [What address should a partner's firewall allow?](/sessions/uneven-load-lab/03-partner-allow-list) in Uneven load and the L7 proxy lab; [How do you point a name at a balancer whose IPs keep changing?](/sessions/dns-load-balancing/06-alias-records) in DNS as a load balancer.
:::

**Quick numbers**

::: details A partner's token bucket holds B = 50 tokens and refills at r = 10 a second. A bug starts sending 60 calls a second into a full bucket. When does the first 429 come, and how many calls pass each second after that?
The bucket drains by 60 − 10 = 50 a second, so it is empty after 50 ÷ 50 = 1 second. From then on only the refill passes: 10 calls a second, and the other 50 get 429.

Read: [How do you stop one partner's bug from starving the others?](/sessions/uneven-load-lab/02-api-gateway) in Uneven load and the L7 proxy lab.
:::

::: details A layer 4 balancer spreads twelve long-lived connections over three servers, four each. One connection carries 2,000 requests a minute and the other eleven 20 each. How much work does each server get?
The server holding the busy connection gets 2,000 + 3 × 20 = 2,060 requests a minute; the other two get 80 each. Equal connections, about 26 times the work. Only a balancer that sees requests can split that connection's load.

Read: [Why can load still be uneven at every layer?](/sessions/failover-and-layers/10-still-uneven) in Region failover and balancers at every layer.
:::

## Uneven load and balancing rules

::: details "Round robin sends every server the same traffic, but one of them is drowning. What's going on?"
**Arrivals are equal, work isn't: the slow server holds more requests open at once. Find out why before changing the algorithm.**

- **What the numbers say:** A, B and C each receive 100 searches a second, yet C has 20 in flight against 5 each on A and B. In flight means sent by the balancer and not yet seen to end, including requests waiting in C's queue.
- **Why:** at equal arrival rates, a server that keeps more in flight over time is keeping each request longer. If the 20 against 5 holds steady, C takes about four times as long per search.
- **Don't swap the algorithm first.** It can hide the cause (a bad build on C that the deploy then rolls to A and B), spread a shared problem (a slowing database) onto A and B, or miss it entirely (sticky sessions keep a heavy client on C whatever the algorithm says).
- **Measure, with A and B as the control group:** P50 and P99, in flight, errors and timeouts per backend; C's CPU, memory, garbage-collection pauses, disk and network; which clients and kinds of query reach C; how fast C's database and cache answer it; what changed on C.
- **Then decide.** If C is broken, fix C. If C is simply slower and must stay, an algorithm that watches in-flight counts sends it less.

Read: [Why does one server drown when round robin is fair?](/sessions/dns-load-balancing/01-fair-but-slow) in DNS as a load balancer; [Why does the slow server hold four times as many requests?](/sessions/uneven-load-lab/04-in-flight) in Uneven load and the L7 proxy lab.
:::

::: details "Three identical servers get the same traffic, but one has four times the requests in flight. Why?"
**Equal arrivals times unequal response times give unequal work. That is Little's law.**

- **The law:** in flight = arrival rate × response time, L = λ × W, averaged over time. At 100 a second, a server that answers in 50 ms holds 5; one that takes 200 ms holds 20.
- **So the slow one is slow,** not overloaded with extra traffic. Round robin balanced arrivals exactly, as it promises; it never looks at how long anything takes.
- **Read it backwards:** W = L ÷ λ. 20 in flight at 100 a second means 200 ms per request, without timing one.
- **What to do:** find out why that server is slow (a bad host, a slow dependency, fewer workers), and meanwhile switch the balancer to a rule that counts in-flight work, so it sends the slow server less.

Read: [Why does the slow server hold four times as many requests?](/sessions/uneven-load-lab/04-in-flight) in Uneven load and the L7 proxy lab.
:::

::: details "Why do you track P99 instead of the average?"
**The average hides the slow tail, and users meet the tail far more often than 1% of the time.**

- **What P99 is:** sort a window's requests by time; 99% finish within P99, and the slowest 1% take that long or longer.
- **Why the average misleads:** 980 searches at 40 ms and 20 at 400 ms average 47 ms, which reads like noise. P99 is 400 ms, ten times the typical search.
- **Requests, not users:** a shopper who makes 20 searches meets at least one in the slowest 1% about 18% of the time, and 100 searches 63% of the time (1 − 0.99^n, if slow searches strike independently).
- **Dashboard traps:** percentiles can't be averaged across servers or minutes; add latency histograms bucket by bucket and read the percentile from the total. A window with few requests gives a noisy P99. Fast errors pull percentiles down, so read P99 beside the error rate.

Read: [What does P99 latency show that the average hides?](/sessions/dns-load-balancing/02-p99-latency) in DNS as a load balancer.
:::

::: details Twist: "Every backend's P99 looks fine, but the product page, which calls 30 services, is slow."
**The page waits for its slowest call, so the tails of 30 calls add up.**

- **The arithmetic:** if each call independently has a 1% chance of being slower than its own P99, a page meets at least one such call 1 − 0.99^30 ≈ 26% of the time.
- **Measure the page itself:** track the page's own P99, not only each backend's.
- **Shrink the exposure:** fewer calls on the path the user waits for, calls in parallel rather than one after another, and timeouts on each.
- **Cut the tail directly:** hedged requests. When a reply is late, send the same read to another replica and use whichever answers first.

Read: [What does P99 latency show that the average hides?](/sessions/dns-load-balancing/02-p99-latency) in DNS as a load balancer; [Which key avoids asking every shard?](/sessions/caching-sharding/10-avoid-fan-out) in Caching and sharding.
:::

::: details "Round robin or least requests?"
**Least requests when requests vary in cost or servers vary in speed; round robin is fine when they don't.**

- **Round robin** gives each server the same share of new requests. With equal servers and similar requests, that is enough, and it is the ALB's default.
- **Least requests** sends each request to the server with the fewest in flight. The balancer keeps those counts itself, adding one on each send and taking one away on each reply, so it asks nobody.
- **What it buys:** by Little's law, equal in-flight counts mean each server's share follows its speed. A server that turns four times slower gets about a quarter of what the fast ones get, with nobody changing a weight.
- **Weights** are for differences you know in advance, such as a smaller machine or a 5% canary. They can't follow a server that slows down at run time.
- **Measure before you trust it:** real servers slow down as they fill, so check with a fair benchmark.

Read: [Which backend should get the next request?](/sessions/uneven-load-lab/06-next-turn) in Uneven load and the L7 proxy lab.
:::

::: details "We have 500 servers behind 30 balancers. Does least requests still work?"
**Use two random choices: pick two servers at random and send to the one with fewer in flight.**

- **Least requests at this scale** compares 500 counts on every pick, and worse, it herds: each balancer sees only its own requests, and when one server looks emptiest to all of them (a new server, or one that just cleared a backlog), all 30 pile onto it at once.
- **Two random choices** reads two counts whatever the pool size. The busiest server loses every comparison against a different server, and different balancers mostly draw different pairs, so they herd far less.
- **The maths:** with n requests on n servers, one random pick leaves the busiest with about ln n ÷ ln ln n; two picks cut it to about ln ln n ÷ ln 2. The second pick is the big win; a third adds only a constant.
- **What ships:** Envoy's least request policy draws two by default when weights are equal, HAProxy's `random` draws two, and NGINX has `random two least_conn`. The ALB doesn't offer it.

Read: [Why check two random servers instead of all of them?](/sessions/uneven-load-lab/07-two-choices) in Uneven load and the L7 proxy lab.
:::

::: details "How many worker threads does each search server need?"
**Enough to cover arrival rate × service time, with headroom on top.**

- **Capacity** = worker slots ÷ service time. 20 slots at 200 ms finish 100 searches a second.
- **Utilization** = arrival rate ÷ capacity. At exactly 100% there is no room for a hiccup: 10% slower searches and the queue starts growing.
- **Above 100%,** the queue grows by arrivals minus capacity every second, linearly, and each new request waits behind all of it. 100 a second into 80 a second of capacity adds 20 a second; after 5 seconds a new search waits 1.25 s before its own work starts.
- **Below 100%,** random arrivals still queue. In the simplest model, the response time is twice the work at 50% busy and ten times at 90%. So plan peak load well below capacity.
- **When it overflows anyway:** send that server less, add capacity, or shed load with a bounded queue and a fast 503.

Read: [What happens when requests arrive faster than a server finishes?](/sessions/uneven-load-lab/05-queues-grow) and [Why does the slow server hold four times as many requests?](/sessions/uneven-load-lab/04-in-flight) in Uneven load and the L7 proxy lab.
:::

::: details "All our health checks pass, but users are getting errors from one server. How?"
**A health check proves only the endpoint it calls.**

- **Liveness vs readiness:** a readiness check should answer "can this server serve real requests now?" A `/ready` that answers 200 as soon as the process runs passes even when, say, the search index failed to load.
- **Make it check what the server needs:** its own index, disk and memory. Not a shared database: when it stalls for longer than the checks take to react, every server fails together and the balancer has nobody left, or fails open.
- **Let real traffic vote:** passive outlier detection counts each backend's failures in a row on real requests and ejects it from new picks for a cooldown. Envoy's defaults: 5 consecutive 5xx, 30 s base ejection, at most 10% of hosts ejected at once.
- **Know its blind spots:** a streak counter misses a server that fails every other request, so watch per-backend error rates too, and a passing active check can bring an ejected host straight back unless you turn that off.
- **After a restart,** slow start gives the cold server a small share that grows, so it warms up on light traffic.

Read: [How can a server pass its health check and still fail searches?](/sessions/uneven-load-lab/09-ready-but-failing) in Uneven load and the L7 proxy lab; [Why is adding app servers easy but splitting a database hard?](/sessions/scaling-consistent-hashing/06-stateless-or-stateful#how-does-the-load-balancer-know-who-is-alive) in WebRTC, scaling and consistent hashing.
:::

::: details "How would you test whether a new balancing policy is actually better?"
**Send the same load at a fixed rate to both, and count failures as well as speed.**

- **Open load:** requests arrive on schedule whatever happened to the earlier ones, as real shoppers do (k6's constant-arrival-rate executor). A fixed number of users, each waiting for its reply, eases off exactly when the system struggles and hides the slow moments.
- **Size the generator:** it needs rate × response time requests open at once. When it can't start a scheduled request, that is a dropped iteration; flag the run.
- **Keep it fair:** same rate, query mix, deadlines and machines; a warm-up kept out of the measurement window; one change at a time; several repeats, interleaved, all shown.
- **Read P99 with the failures:** errors that come back in milliseconds pull percentiles down. Report success rate, error rate, successful requests per second, timeouts and per-backend counts beside P95 and P99.

Read: [How do you know one balancing policy really beats another?](/sessions/uneven-load-lab/10-fair-comparison) in Uneven load and the L7 proxy lab.
:::

::: details Twist: "Now you write the proxy yourself. What must it get right?"
**Every request it counts in must be counted out, exactly once, however it ends.**

- **The steps:** accept, pick a backend, add one to its in-flight count, forward with an upstream deadline, relay the answer or turn the failure into an error, take one away. Record which backend, how long and how it ended.
- **Counting safely:** "count + 1" is a read, an add and a write, so two requests at once can lose an update. Picking the least loaded backend and counting it in must also be one step, or a burst all picks the same backend. Use a lock or atomic operations, and never hold a lock while waiting on a backend.
- **Every ending:** an answer, a refused or reset connection, a passed deadline, a client that gave up. Miss one and that backend's count only grows; count one twice and it falls without limit.
- **The deadline** sits below the client's own timeout, so the proxy answers first. A request the proxy gave up on may still finish on the backend, so don't blindly retry anything that isn't safe to repeat.
- **Whose failure:** 502 for a bad or missing response, 503 for "can't take it now" (from the backend or from a proxy with nobody to send to), 504 for a passed deadline. The same code can come from two places, so the log has to say which.

Read: [What does an L7 proxy do with every request?](/sessions/uneven-load-lab/08-inside-the-proxy) in Uneven load and the L7 proxy lab; [Why can one tap on Pay charge you twice?](/sessions/network-fundamentals/02-pay-twice) in Network fundamentals.
:::

**Quick numbers**

::: details A server receives 200 requests a second and holds 30 in flight on average. What is its average response time? If it slows to 400 ms at the same rate, how many does it hold?
W = L ÷ λ = 30 ÷ 200 = 0.15 s, so 150 ms. At 400 ms: L = 200 × 0.4 = 80 in flight.

Read: [Why does the slow server hold four times as many requests?](/sessions/uneven-load-lab/04-in-flight) in Uneven load and the L7 proxy lab.
:::

::: details A search server has 24 worker slots, and each search takes 300 ms of work. 120 searches arrive a second. What is its capacity, how fast does its queue grow, and how long does a search arriving 10 seconds in wait before its work starts?
Capacity is 24 ÷ 0.3 = 80 a second, so it runs at 150%. The queue grows by 120 − 80 = 40 a second, to 400 after 10 seconds. A new search waits 400 ÷ 80 = 5 s, then takes its 0.3 s of work.

Read: [What happens when requests arrive faster than a server finishes?](/sessions/uneven-load-lab/05-queues-grow) in Uneven load and the L7 proxy lab.
:::

::: details In the simplest queueing model, response time = 1 ÷ (capacity − arrival rate). A server can finish 100 requests a second. What is its response time at 50, 90 and 99 arrivals a second?
20 ms, 100 ms and 1 s: twice the 10 ms of work at 50% busy, ten times at 90%, a hundred times at 99%. That is why peak load is planned well below capacity.

Read: [What happens when requests arrive faster than a server finishes?](/sessions/uneven-load-lab/05-queues-grow) in Uneven load and the L7 proxy lab.
:::

::: details You sort 250 searches from one minute by time. Which one is P99 by nearest rank? And if a page waits on 50 calls, each with a 1% chance of being slower than its own P99, how often is the page slow?
Position 0.99 × 250 = 247.5, rounded up to 248: the third slowest search. The page is slow 1 − 0.99⁵⁰, about 39% of the time, if the calls are slow independently.

Read: [What does P99 latency show that the average hides?](/sessions/dns-load-balancing/02-p99-latency) in DNS as a load balancer.
:::

::: details A load test must keep 400 searches a second arriving while each takes 0.25 s. How many requests must the generator hold open? If searches slow to 2 s and it has 200 virtual users, what happens?
400 × 0.25 = 100 open on average, so give it room above that. At 2 s, 200 users keep only 200 ÷ 2 = 100 searches a second going. The other 300 scheduled each second are dropped iterations, missing from every latency number, so the run must be flagged.

Read: [How do you know one balancing policy really beats another?](/sessions/uneven-load-lab/10-fair-comparison) in Uneven load and the L7 proxy lab.
:::

## Cross-session design prompts

Each prompt needs ideas from several sessions. Sketch your own answer first, then open the outline and check what you missed.

::: details 1. Design WhatsApp: one-to-one and group chat for hundreds of millions of phones.
- **Connection:** each phone keeps a WebSocket over TLS to a server, which stores and relays every message. TCP, because chat needs every message, in order. Read: [How does a chat message reach the other phone?](/sessions/application-layer/10-chat-delivery) in Application layer protocols.
- **Delivery:** number each message within its conversation, push it to a connected phone or send a push notification, and let a reconnecting phone catch up by message number. The client tags each send with its own ID so a retry is stored once. Read: [How does a chat message reach the other phone?](/sessions/application-layer/10-chat-delivery) in Application layer protocols; [Why can one tap on Pay charge you twice?](/sessions/network-fundamentals/02-pay-twice) in Network fundamentals.
- **Many connection servers:** each holds the connections of its own users, so it is not stateless. Track which server holds each phone, expire dead entries with heartbeats, and forward messages between servers. Read: [Why is adding app servers easy but splitting a database hard?](/sessions/scaling-consistent-hashing/06-stateless-or-stateful) in WebRTC, scaling and consistent hashing.
- **Storage:** one-to-one chat by user ID, with the second copy owed and retried by message ID; groups by conversation ID, with a sidebar store keyed by user. Read: [Should chat messages be sharded by user or by conversation?](/sessions/replication-cap-quorums/02-chat-shard-key) in Replication, CAP and quorums.
- **"Stored" must survive a crash:** replicate each shard and confirm only once a majority holds the message, so a failover can't lose it. Read: [How many replicas should confirm a write?](/sessions/replication-cap-quorums/07-confirm-a-write) and [Can a follower that missed a confirmed write become leader?](/sessions/replication-cap-quorums/10-missed-write) in Replication, CAP and quorums.
- **Twist:** a company channel has 50,000 members and nearly everyone has it open. One channel ID is one hot shard for reads: give it read replicas or a cache of its recent messages, and keep conversation ID as the key. Read: [Should chat messages be sharded by user or by conversation?](/sessions/replication-cap-quorums/02-chat-shard-key) and [What still breaks after you pick a good shard key?](/sessions/replication-cap-quorums/01-what-sharding-breaks) in Replication, CAP and quorums.
:::

::: details 2. Design IRCTC's Tatkal booking: at 10:00 a huge crowd tries to book the same few trains in the same minute.
- **One rule, one shard:** shard bookings by train run and claim each seat with one conditional update, so two bookings for overlapping stretches can't both commit. Read: [Why would IRCTC sell the same seat twice?](/sessions/replication-cap-quorums/03-double-booked-seat) in Replication, CAP and quorums.
- **Search can lag, booking can't:** serve train search from a copied timetable and caches; the booking always checks the live record on the run's leader. Read: [Which features can live with a stale answer?](/sessions/replication-cap-quorums/06-per-feature) in Replication, CAP and quorums.
- **The rush on one popular run** lands on one shard. Its reads can move to replicas and caches; its writes stay on that shard's leader, so size that machine for the peak. Read: [What still breaks after you pick a good shard key?](/sessions/replication-cap-quorums/01-what-sharding-breaks) in Replication, CAP and quorums; [Should you buy a bigger server or add more servers?](/sessions/scaling-consistent-hashing/05-bigger-or-more) in WebRTC, scaling and consistent hashing.
- **Payment:** one request ID per payment, checked by the server, so a timeout and a retry can't charge twice. Read: [Why can one tap on Pay charge you twice?](/sessions/network-fundamentals/02-pay-twice) in Network fundamentals.
- **Confirmed means durable:** confirm a booking only once a majority holds it. During a partition a cut-off replica refuses bookings and keeps answering search. Read: [How many replicas should confirm a write?](/sessions/replication-cap-quorums/07-confirm-a-write) and [Which features can live with a stale answer?](/sessions/replication-cap-quorums/06-per-feature) in Replication, CAP and quorums.
- **Fair limits:** rate limit per account, not per IP, because a whole hostel or office arrives as one address. Read: [How does a whole hostel share one public IP?](/sessions/network-fundamentals/10-sharing-one-ip) in Network fundamentals.
- **Twist:** the leader of the busiest run's shard crashes at 10:00:30. Writes stall for about one election timeout while the replicas elect a new leader; confirmed bookings survive because voters refuse a candidate that lacks them; clients retry with the same request ID. Read: [Who picks the new leader when the old one crashes?](/sessions/replication-cap-quorums/09-new-leader) and [Can a follower that missed a confirmed write become leader?](/sessions/replication-cap-quorums/10-missed-write) in Replication, CAP and quorums.
:::

::: details 3. Design Hotstar for an IPL final: 30 million viewers, a live scorecard and a chat panel.
- **Estimate first:** 30 M × 3 Mbps = 90 Tbps; with 6 s segments, about 5 million playlist and 5 million segment requests a second. Read: [How much traffic does one IPL match generate?](/sessions/video-streaming/09-ipl-traffic) in Case study: video streaming.
- **Video path:** the encoder feeds transcoders that make the ladder, and a packager appends each finished segment to a live playlist that players reload. Read: [How do you stream a match that hasn't happened yet?](/sessions/video-streaming/08-live-streaming) and [Why store every film in several qualities?](/sessions/video-streaming/02-quality-ladder) in Case study: video streaming.
- **CDN:** one cache key per segment with tokens checked at the edge, merged misses and an origin shield, segments cached for days and playlists for half a segment duration, several CDNs kept warm. Read: [How much traffic does one IPL match generate?](/sessions/video-streaming/09-ipl-traffic) and [What does Hotstar do when a CDN or a server struggles?](/sessions/video-streaming/10-steer-between-cdns) in Case study: video streaming.
- **Scorecard:** the same for everyone but changing every ball, so a CDN can serve it a few seconds at a time; protect the key behind it from a stampede. Read: [When is a CDN worth paying for?](/sessions/caching-sharding/02-cdn-worth-it) and [What happens when a thousand requests miss at once?](/sessions/caching-sharding/07-stampede) in Caching and sharding.
- **Chat:** WebSockets to connection servers, messages stored by room. One match room is one hot key, so serve its recent messages from replicas or a cache. Read: [How does a chat message reach the other phone?](/sessions/application-layer/10-chat-delivery) in Application layer protocols; [Should chat messages be sharded by user or by conversation?](/sessions/replication-cap-quorums/02-chat-shard-key) in Replication, CAP and quorums.
- **Degrade by plan:** the video must play; slow the scorecard and serve a static homepage from the CDN if backends fall over. Read: [What does Hotstar do when a CDN or a server struggles?](/sessions/video-streaming/10-steer-between-cdns) in Case study: video streaming.
- **Twist:** chat announces a wicket 15 seconds before viewers see it. Ordinary HLS runs 10 to 20 s behind live; shorter segments or Low-Latency HLS cut the gap and multiply requests. Read: [How do you stream a match that hasn't happened yet?](/sessions/video-streaming/08-live-streaming) in Case study: video streaming.
:::

::: details 4. Design a coding contest's live leaderboard: tens of thousands of participants, many on hostel Wi-Fi, submissions judged all contest long.
- **Submissions:** shard by `user_id`, after checking it against the four tests. Small tables every shard reads, like `problems`, are copied whole to every machine. Read: [How do you split a database that outgrew one machine?](/sessions/caching-sharding/09-split-by-what) and [Which key avoids asking every shard?](/sessions/caching-sharding/10-avoid-fan-out) in Caching and sharding.
- **Leaderboard:** it needs every shard, so a scheduled job builds it and a cache serves it, with no TTL and an alert when the copy gets too old. Read: [Which key avoids asking every shard?](/sessions/caching-sharding/10-avoid-fan-out) and [What happens when a thousand requests miss at once?](/sessions/caching-sharding/07-stampede) in Caching and sharding.
- **Score now, rank later:** show a participant's own score as soon as it's judged, and ranks at the next rebuild, with a countdown to it. Read: [What happens when a thousand requests miss at once?](/sessions/caching-sharding/07-stampede) in Caching and sharding.
- **App servers:** stateless behind a load balancer; scale up first while one bigger machine fits. Read: [Why is adding app servers easy but splitting a database hard?](/sessions/scaling-consistent-hashing/06-stateless-or-stateful) and [Should you buy a bigger server or add more servers?](/sessions/scaling-consistent-hashing/05-bigger-or-more) in WebRTC, scaling and consistent hashing.
- **Rate limits:** per account, since a whole hostel shares one public IP. Read: [How does a whole hostel share one public IP?](/sessions/network-fundamentals/10-sharing-one-ip) in Network fundamentals.
- **Submissions must not vanish:** replicate each shard and confirm after a majority holds the write; make resubmits safe with a request ID. Read: [How many replicas should confirm a write?](/sessions/replication-cap-quorums/07-confirm-a-write) in Replication, CAP and quorums; [Why can one tap on Pay charge you twice?](/sessions/network-fundamentals/02-pay-twice) in Network fundamentals.
- **Twist:** the rebuild lock expires after 30 seconds, but under load a rebuild takes 45. A second rebuild starts, and the first can delete the second's lock and publish older ranks over newer ones. Use a lock that outlasts the slowest rebuild, a token check on release, and refuse a snapshot older than the stored one. Read: [What happens when a thousand requests miss at once?](/sessions/caching-sharding/07-stampede) in Caching and sharding.
:::

::: details 5. Design UPI-style payments for a bank, then expand from India to Singapore.
- **Retries:** one request ID per payment, stored in the same transaction as the debit, so a retry gets the first result back. Read: [Why can one tap on Pay charge you twice?](/sessions/network-fundamentals/02-pay-twice) in Network fundamentals.
- **Shard key from the requests:** transfer, check balance, list my accounts, transaction history. Shard by user ID, and store each transfer on the sender's shard and on the receiver's. Read: [Which key avoids asking every shard?](/sessions/caching-sharding/10-avoid-fan-out) in Caching and sharding.
- **One transfer, two shards:** the debit and the credit must commit together, which takes a cross-shard protocol such as two-phase commit. The history rows can follow from a record saved with the transfer, unique on owner plus transfer ID. Read: [Which key avoids asking every shard?](/sessions/caching-sharding/10-avoid-fan-out) in Caching and sharding; [What still breaks after you pick a good shard key?](/sessions/replication-cap-quorums/01-what-sharding-breaks) in Replication, CAP and quorums.
- **Show vs spend:** a balance screen may be stale; the debit is one conditional update on the leader, so a stale screen can't lead to overspending. Read: [Which features can live with a stale answer?](/sessions/replication-cap-quorums/06-per-feature) in Replication, CAP and quorums.
- **No shortcuts for money:** never write-back for top-ups, and read balances from the primary. Read: [How do you count views without drowning the database?](/sessions/caching-sharding/08-write-back) in Caching and sharding.
- **Durability:** confirm after a majority holds the write, with Raft-style elections. Read: [How many replicas should confirm a write?](/sessions/replication-cap-quorums/07-confirm-a-write) and [Can a follower that missed a confirmed write become leader?](/sessions/replication-cap-quorums/10-missed-write) in Replication, CAP and quorums.
- **Second region:** route users with DNS health checks and short TTLs, lead each account from its home region, and keep that region's majority at home so a write doesn't cross the sea. Read: [What do you control when you buy a domain?](/sessions/application-layer/05-buying-a-domain) in Application layer protocols; [Why can't replicas be fresh, fast and always answering?](/sessions/replication-cap-quorums/05-fresh-fast-available) in Replication, CAP and quorums.
- **Twist:** a partition cuts Singapore off from India. Singapore's replicas of India-led accounts can still show balances, maybe stale, but can't confirm debits for them. Read: [Why can't replicas be fresh, fast and always answering?](/sessions/replication-cap-quorums/05-fresh-fast-available) and [Which features can live with a stale answer?](/sessions/replication-cap-quorums/06-per-feature) in Replication, CAP and quorums.
:::

::: details 6. Design live classes like this course's: one-to-one mentor calls, a 50-person interactive class, a 5,000-viewer broadcast, and recordings.
- **One-to-one:** signalling through your server, STUN for public addresses (both sides sit behind NAT), ICE to find a working pair, and TURN when no direct pair works. Read: [How does a call find a working path between two phones?](/sessions/scaling-consistent-hashing/03-call-setup) in WebRTC, scaling and consistent hashing; [How does a whole hostel share one public IP?](/sessions/network-fundamentals/10-sharing-one-ip) in Network fundamentals.
- **UDP for media:** a frame that arrives late is useless, so skipping beats waiting. Read: [Why does one lost packet freeze a video call?](/sessions/application-layer/02-video-call-freeze) in Application layer protocols.
- **50 people:** an SFU with simulcast, an MCU only for dial-in, and rooms spread over SFUs by hashing the room ID onto a ring. Read: [What happens when ten people join the same call?](/sessions/scaling-consistent-hashing/04-group-calls) and [How does a hash ring keep most users in place?](/sessions/scaling-consistent-hashing/08-hash-ring) in WebRTC, scaling and consistent hashing.
- **5,000 viewers who mostly watch:** keep the speakers on the SFU and send everyone else HLS from a CDN, 10 to 20 s behind, or Low-Latency HLS for less. Read: [What happens when ten people join the same call?](/sessions/scaling-consistent-hashing/04-group-calls) in WebRTC, scaling and consistent hashing; [How do you stream a match that hasn't happened yet?](/sessions/video-streaming/08-live-streaming) in Case study: video streaming.
- **Recordings:** an upload service, object storage plus a metadata database, a queue and transcoding workers that make the ladder. Read: [What happens between upload and ready to stream?](/sessions/video-streaming/07-upload-pipeline) and [Where should a streaming platform store its data?](/sessions/video-streaming/04-where-video-lives) in Case study: video streaming.
- **Twist:** a student walks from hostel Wi-Fi onto mobile data mid-call. The call usually needs an ICE restart through signalling; if the signalling server is down at that moment, the call drops. Read: [How does a call find a working path between two phones?](/sessions/scaling-consistent-hashing/03-call-setup) in WebRTC, scaling and consistent hashing.
:::

::: details 7. Design Instagram Reels: uploads, playback, and the view and like counts on a reel that goes viral.
- **Upload:** pre-signed URLs straight to the bucket, a queue, and transcoding workers. Read: [What happens between upload and ready to stream?](/sessions/video-streaming/07-upload-pipeline) in Case study: video streaming.
- **Playback:** segments in object storage, metadata in a database, a CDN in front, the player choosing a rung per segment. Read: [Where should a streaming platform store its data?](/sessions/video-streaming/04-where-video-lives) and [Why cut every film into short pieces?](/sessions/video-streaming/03-cut-into-segments) in Case study: video streaming.
- **View counts:** `INCR` in the cache and a flush job every minute, accepting that a cache crash loses up to one interval of views and a flush job that dies mid-batch loses that batch. Decide first what counts as a view. Read: [How do you count views without drowning the database?](/sessions/caching-sharding/08-write-back) in Caching and sharding.
- **Likes:** the record that you liked a reel is durable; the number beside the heart can lag. Split a hot like counter into sub-keys on different shards. Read: [How do you count views without drowning the database?](/sessions/caching-sharding/08-write-back) in Caching and sharding; [What still breaks after you pick a good shard key?](/sessions/replication-cap-quorums/01-what-sharding-breaks) in Replication, CAP and quorums.
- **Counter cluster:** counters placed with consistent hashing, so the flush job must visit every server. Read: [How do you count views without drowning the database?](/sessions/caching-sharding/08-write-back) in Caching and sharding; [How does a hash ring keep most users in place?](/sessions/scaling-consistent-hashing/08-hash-ring) in WebRTC, scaling and consistent hashing.
- **Twist:** the database has three replicas, and the cache server holding the counts, only in RAM and with no copy of its own, crashes. Every view since the last flush is gone, because those counts never reached the database for any replica to copy. Read: [What survives if the whole server is destroyed?](/sessions/replication-cap-quorums/04-destroyed-server) in Replication, CAP and quorums.
:::

::: details 8. Design product search for an e-commerce sale night, when traffic jumps tenfold for a few hours and the whole region must be able to fail.
- **Front door:** `api.example.com` is a Route 53 alias to the region's ALB, never copied addresses, so DNS follows the balancer as AWS adds nodes for the night. Read: [How do you point a name at a balancer whose IPs keep changing?](/sessions/dns-load-balancing/06-alias-records) in DNS as a load balancer.
- **Inside the region:** a listener rule sends `/search` to the search target group, spread over availability zones, using least outstanding requests rather than round robin, because searches differ in cost. Read: [How does a layer 7 balancer split one connection's requests?](/sessions/failover-and-layers/09-per-request) in Region failover and balancers at every layer; [Which backend should get the next request?](/sessions/uneven-load-lab/06-next-turn) in Uneven load and the L7 proxy lab.
- **Size it:** each server's capacity is worker slots ÷ service time. Run the peak well below it, with enough headroom to lose a server or a zone. Read: [What happens when requests arrive faster than a server finishes?](/sessions/uneven-load-lab/05-queues-grow) in Uneven load and the L7 proxy lab; [Why keep a standby copy in a second region?](/sessions/failover-and-layers/01-standby-region) in Region failover and balancers at every layer.
- **Hot queries and images:** serve popular searches from a shared cache with stampede protection, so the sale banner's query doesn't reach the index once per shopper; serve product images from a CDN. Read: [What happens when a thousand requests miss at once?](/sessions/caching-sharding/07-stampede) and [When is a CDN worth paying for?](/sessions/caching-sharding/02-cdn-worth-it) in Caching and sharding.
- **The index:** split across shards, so each query asks every shard and waits for the slowest. Watch each shard's P99, not the average. Read: [Which key avoids asking every shard?](/sessions/caching-sharding/10-avoid-fan-out) in Caching and sharding; [What does P99 latency show that the average hides?](/sessions/dns-load-balancing/02-p99-latency) in DNS as a load balancer.
- **Region loss:** failover alias records with Evaluate Target Health, a standby region sized for every shopper, apps that reconnect after repeated 5xx, and no release that ships to both regions at once. Read: [How does Route 53 learn that a whole region is down?](/sessions/failover-and-layers/02-region-down) and [Why do shoppers still get errors after Route 53 fails over?](/sessions/failover-and-layers/03-failover-delay) in Region failover and balancers at every layer.
- **Before the night:** an open-model load test at the expected arrival rate, with a warm-up and repeats, reading failures beside P99. Read: [How do you know one balancing policy really beats another?](/sessions/uneven-load-lab/10-fair-comparison) in Uneven load and the L7 proxy lab.
- **Twist:** an hour in, one search server's P99 triples while the others look fine. Compare it with its healthy peers before touching the algorithm: a bad build on that server alone would roll onto the rest with the next deploy. Meanwhile least requests already sends it less, and passive outlier detection ejects it if it starts failing outright. Read: [Why does one server drown when round robin is fair?](/sessions/dns-load-balancing/01-fair-but-slow) in DNS as a load balancer; [How can a server pass its health check and still fail searches?](/sessions/uneven-load-lab/09-ready-but-failing) in Uneven load and the L7 proxy lab.
:::

::: details 9. Design a delivery company's public API: hundreds of business partners create and track shipments, some from behind strict firewalls, with a standby region for disasters.
- **Per-partner limits:** an API gateway in front of the ALB checks each partner's API key and credential, looks up its plan, and enforces a token bucket and a monthly quota, answering 429 with Retry-After. Read: [How do you stop one partner's bug from starving the others?](/sessions/uneven-load-lab/02-api-gateway) in Uneven load and the L7 proxy lab.
- **Limit by key, not address:** a partner's whole office can arrive as one public IP behind NAT. Read: [How does a whole hostel share one public IP?](/sessions/network-fundamentals/10-sharing-one-ip) in Network fundamentals.
- **Firewalls:** partners that allow-list addresses get an NLB's static addresses in front of the ALB, or AWS Global Accelerator's two anycast addresses. Read: [What address should a partner's firewall allow?](/sessions/uneven-load-lab/03-partner-allow-list) in Uneven load and the L7 proxy lab.
- **Create a shipment once:** the partner sends one request ID per shipment, so a retry after a timeout or a failover can't book two pickups. Read: [Why can one tap on Pay charge you twice?](/sessions/network-fundamentals/02-pay-twice) in Network fundamentals.
- **Storage:** shard shipments by shipment ID, which every tracking call carries. Keep each partner's list of shipments in a second store keyed by partner, since one big partner as the shard key would make a hot shard. Read: [How do you split a database that outgrew one machine?](/sessions/caching-sharding/09-split-by-what) and [Which key avoids asking every shard?](/sessions/caching-sharding/10-avoid-fan-out) in Caching and sharding; [What still breaks after you pick a good shard key?](/sessions/replication-cap-quorums/01-what-sharding-breaks) in Replication, CAP and quorums.
- **Tracking can lag, booking can't:** tracking reads come from followers or a cache; a new shipment is confirmed only once a majority holds it. Read: [Which features can live with a stale answer?](/sessions/replication-cap-quorums/06-per-feature) and [How many replicas should confirm a write?](/sessions/replication-cap-quorums/07-confirm-a-write) in Replication, CAP and quorums.
- **Standby region:** failover alias records with Evaluate Target Health. Data reaches it asynchronously, so say how much confirmed work a regional failover can lose. Read: [Why keep a standby copy in a second region?](/sessions/failover-and-layers/01-standby-region) in Region failover and balancers at every layer; [How many replicas should confirm a write?](/sessions/replication-cap-quorums/07-confirm-a-write) in Replication, CAP and quorums.
- **Twist:** the region fails over, and every call from the partner with the strict firewall starts failing. Its firewall allows only the primary NLB's addresses, so the standby is unreachable for it whatever DNS says. Give such partners the standby's addresses ahead of time, or put Global Accelerator's two addresses in front of both regions. Read: [What address should a partner's firewall allow?](/sessions/uneven-load-lab/03-partner-allow-list) in Uneven load and the L7 proxy lab; [Why do shoppers still get errors after Route 53 fails over?](/sessions/failover-and-layers/03-failover-delay) in Region failover and balancers at every layer.
:::

::: details 10. Design the backend for 200,000 warehouse temperature sensors that hold raw TCP connections open and send a reading every few seconds, with a live dashboard and alerts.
- **Front door:** an NLB, because the sensors speak raw TCP, not HTTP, and hold very many long-lived connections. Read: [Does your API need a layer 4 or a layer 7 balancer?](/sessions/uneven-load-lab/01-layer-4-or-7) in Uneven load and the L7 proxy lab.
- **Uneven by design:** each connection stays on the server it was given, so balance by open connections and expect a few chatty sensors to make some servers hotter. Read: [Why does a layer 4 balancer send all 20 searches to one server?](/sessions/failover-and-layers/08-per-connection) in Region failover and balancers at every layer; [Which backend should get the next request?](/sessions/uneven-load-lab/06-next-turn) in Uneven load and the L7 proxy lab.
- **Reconnect storms:** when a server dies, its sensors all reconnect at once. Give them exponential backoff with jitter, and let a returning server take a growing share. Read: [Why did the app show the old price?](/sessions/caching-sharding/05-stale-price) in Caching and sharding; [How can a server pass its health check and still fail searches?](/sessions/uneven-load-lab/09-ready-but-failing) in Uneven load and the L7 proxy lab.
- **Take it in, then process:** connection servers append each reading to a durable queue; workers store it and check alert rules. Read: [What happens between upload and ready to stream?](/sessions/video-streaming/07-upload-pipeline) in Case study: video streaming.
- **Storage:** readings sharded by sensor ID, which every write carries. A warehouse's dashboard reads a summary kept per warehouse instead of asking every shard. Read: [How do you split a database that outgrew one machine?](/sessions/caching-sharding/09-split-by-what) and [Which key avoids asking every shard?](/sessions/caching-sharding/10-avoid-fan-out) in Caching and sharding.
- **Running totals:** keep them in a cache and flush every minute, accepting that a cache crash loses up to a minute of a summary, never the raw readings in the queue. Read: [How do you count views without drowning the database?](/sessions/caching-sharding/08-write-back) in Caching and sharding.
- **TCP or UDP:** a late reading is soon replaced by the next, so UDP would also do, and an NLB carries UDP. TCP is simpler if every reading must be stored. Read: [Why does one lost packet freeze a video call?](/sessions/application-layer/02-video-call-freeze) in Application layer protocols.
- **Twist:** ops adds four servers at 21:00, but they sit nearly idle while the old ones stay hot. A layer 4 balancer gives new servers only new connections, and sensors almost never reconnect. Have the old servers close a few connections at a time, so those sensors reconnect onto the new ones. Read: [Why can load still be uneven at every layer?](/sessions/failover-and-layers/10-still-uneven) in Region failover and balancers at every layer.
:::
