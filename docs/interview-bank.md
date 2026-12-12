---
title: Interview bank
description: System design interview questions with model answers, grouped by topic and linked to the session that teaches each one, plus cross-session design prompts.
outline: [2, 2]
---

# Interview bank

Questions from the interview and exam sections of Sessions 1 to 7, grouped by topic. Say your answer out loud first, then open the model answer. Each topic links to the session that builds the idea from scratch. Sessions 8 to 13 are not held yet, so they are not here.

The last section has design prompts that need ideas from several sessions at once. Those are closest to a real interview.

## Networking and the request path

Source: [Session 1](./sessions/01-network-fundamentals#interview-angle), [Session 2](./sessions/02-application-layer#interview-angle).

::: details "Walk me through what happens when a customer taps Place order."
The app resolves `api.bitebuddy.com` with DNS, opens a TCP connection to port 443 (three-way handshake), does the TLS handshake, then sends the HTTP POST. The OS cuts it into segments, IP routes packets hop by hop with MACs rewritten at each router, and the customer's router NATs the source to a public IP and port. The server's kernel reassembles the byte stream, the web server parses the request by Content-Length and sends the response back over the same connection, though its packets may take a different route.

Session: [Session 1](./sessions/01-network-fundamentals#interview-angle).
:::

::: details "Walk me through what happens when a user types bitebuddy.in."
Browser, OS and router caches; then the recursive resolver's cache; on a miss, the resolver asks a root server (referral to .in), the .in TLD server (referral to our name servers), and our authoritative server, which can return the nearest region's IP. Then TCP and TLS handshakes, then HTTP requests for the page and its assets.

Session: [Session 2](./sessions/02-application-layer#interview-angle).
:::

::: details "Why is a user's first request noticeably slower than later ones?"
A fresh connection pays for setup: one round trip for TCP and one for TLS 1.3 before the request goes. At 200 ms round trip that is 400 ms of overhead. Reusing connections (keep-alive, connection pools) and serving from a region near users are the fixes.

Session: [Session 1](./sessions/01-network-fundamentals#interview-angle).
:::

::: details "You rate-limit by IP and a university complains that nobody can order. Why?"
Thousands of students share a few public IPs through NAT, so per-IP limits treat them as one client. Limit per authenticated user or API key, and keep IP limits loose as a last line against abuse.

Session: [Session 1](./sessions/01-network-fundamentals#interview-angle).
:::

::: details "Where do L4 and L7 load balancers differ?"
L4 sees only IPs and ports, so it is fast and protocol-agnostic but cannot route by URL. L7 reads HTTP, so it can route /payments and /menu differently, but must decrypt TLS to do it.

Session: [Session 1](./sessions/01-network-fundamentals#interview-angle). Session 8 will cover both in depth.
:::

::: details "Constraints changed: delivery partners on patchy mobile data keep failing to upload proof-of-delivery photos. What do you do?"
Expect lost packets, dropped connections, and IPs that change as phones move between towers. Upload in small resumable chunks, retry with an idempotency key so a resent chunk is not stored twice, and consider HTTP/3: it runs over QUIC on UDP, avoids one lost packet blocking the whole connection, and can survive the phone's IP changing.

Session: [Session 1](./sessions/01-network-fundamentals#interview-angle).
:::

::: details "Why do video calls use UDP? TCP has a slow handshake, right?"
The handshake is one round trip, once. The real problem is TCP's reliability: a lost packet holds every later packet until it is resent, so the video freezes, and the resent frame is too late to show anyway. UDP delivers what arrives and the call skips a frame instead.

Session: [Session 2](./sessions/02-application-layer#interview-angle).
:::

::: details "HTTP/2 multiplexes requests. Why did anyone need HTTP/3?"
HTTP/2 removed blocking at the HTTP level but put every stream on one TCP connection, and TCP delivers bytes strictly in order. One lost segment stalls all streams. HTTP/3 runs over QUIC on UDP, which orders data per stream, so a loss stalls only the streams that had bytes in the lost packet. It also gets faster setup and can survive network changes.

Session: [Session 2](./sessions/02-application-layer#interview-angle).
:::

::: details "On a mobile network losing 2% of packets, can HTTP/1.1 with 6 connections beat HTTP/2 with 1 connection?"
Yes. Over HTTP/2, every loss stalls all streams on the single TCP connection. Over six HTTP/1.1 connections, a loss stalls only the one connection it happened on while the other five keep delivering.

Session: [Session 2](./sessions/02-application-layer#exam-and-assignment-prep).
:::

::: details "Which belongs in QUIC 0-RTT data: GET /restaurants/42/menu or POST /payments?"
Only the GET. 0-RTT data can be replayed by an attacker. Repeating a menu fetch is harmless, repeating a payment is not.

Session: [Session 2](./sessions/02-application-layer#exam-and-assignment-prep).
:::

::: details "Is a WebSocket peer-to-peer? How would you scale chat to a million riders?"
No, it is client to server, and messages are relayed by the server. Each server holds many long-lived connections, so you need a registry of which server holds each user's connection, and a message bus to pass messages between servers. If the recipient is offline, store the message and send a push notification.

Session: [Session 2](./sessions/02-application-layer#interview-angle).
:::

::: details "The constraints changed: your Mumbai region goes down, and your geo DNS records have a 24-hour TTL. What happens?"
Resolvers that cached the Mumbai IP keep sending users there for up to a day, so western India sees an outage even though Delhi and Bengaluru are healthy. Fix: short TTLs (like 60 seconds) on routing records, health checks so DNS stops handing out dead regions, and a load balancer or anycast layer in front that can fail over without waiting for caches.

Session: [Session 2](./sessions/02-application-layer#interview-angle).
:::

**Quick numbers**

::: details A 4,500-byte request goes over TCP with MSS 1,460. What are the segment payload sizes?
1,460, 1,460, 1,460 and 120.

Session: [Session 1](./sessions/01-network-fundamentals#exam-and-assignment-prep).
:::

::: details A segment carries 1,000 data bytes over Ethernet II with no options. What are the IP packet and frame sizes?
IP packet: 1,000 + 20 + 20 = 1,040. Frame: 1,040 + 14 + 4 = 1,058.

Session: [Session 1](./sessions/01-network-fundamentals#exam-and-assignment-prep).
:::

::: details A receiver has bytes 1 to 2,000 and 3,001 to 4,000. What acknowledgement number does it send?
2,001. Cumulative ACKs name the first missing byte. Bytes 3,001 to 4,000 wait in the buffer.

Session: [Session 1](./sessions/01-network-fundamentals#exam-and-assignment-prep).
:::

::: details A network uses mask 255.255.255.192. How many usable host addresses?
192 is 11000000, so 6 host bits: 2^6 - 2 = 62.

Session: [Session 1](./sessions/01-network-fundamentals#exam-and-assignment-prep).
:::

::: details The server's ISN is 30,000 and it sends responses of 500, 1,200 and 300 bytes. What is the third response's first sequence number, and what ACK does the client send at the end?
The first data byte is 30,001, so the responses start at 30,001, 30,501 and 31,701. The client's ACK is 31,701 + 300 = 32,001.

Session: [Session 2](./sessions/02-application-layer#exam-and-assignment-prep).
:::

::: details Bitebuddy's geo DNS TTL is 3,600 s. Mumbai fails at 9:00 and DNS stops returning its IP at 9:01. Until roughly when can users still be sent there?
Until about 10:01. A resolver that cached the IP just before 9:01 may keep using it for the full hour. Short TTLs shrink the window.

Session: [Session 2](./sessions/02-application-layer#exam-and-assignment-prep).
:::

## Real-time media and partitioned state

Source: [Session 4](./sessions/04-hld-fundamentals-2#interview-angle).

::: details "Why not just use hash(key) mod N?"
Because N is part of the function. Going from N to N+1 servers remaps about N/(N+1) of keys (80% for 4 to 5), which forces a near-total data migration. Consistent hashing hashes into a fixed range, so only about 1/(N+1) of keys move, all of them to the new node.

Session: [Session 4](./sessions/04-hld-fundamentals-2#interview-angle).
:::

::: details "How many virtual nodes per server, and what is the cost of more?"
Tens per server is typical (the lecture said roughly 16 to 32). More gives a smoother spread and gentler failover, but means a bigger sorted structure, slightly slower lookups, more metadata to sync, and each node exchanging data with more peers during rebalancing. Weight powerful machines with more virtual nodes.

Session: [Session 4](./sessions/04-hld-fundamentals-2#interview-angle).
:::

::: details "The app servers now keep each user's session in memory. Does round robin still work?"
No. The app tier just became stateful, so round robin sends users to servers without their session. Either move sessions to a shared store (Redis) and stay stateless, or route by consistent hashing on user ID so each user sticks to one server. The second option loses sessions when a node dies.

Session: [Session 4](./sessions/04-hld-fundamentals-2#interview-angle).
:::

::: details "Design 1:1 video calls for a delivery app. What happens behind a corporate firewall?"
Signaling over HTTPS or WebSockets to exchange codecs (SDP) and candidate addresses. STUN to learn public addresses, ICE to test candidates, and media over UDP peer to peer after hole punching. If every direct candidate fails, ICE falls back to a TURN relay placed near the users, over TCP or TLS on port 443 if the firewall blocks UDP. That costs bandwidth and some latency but keeps the call working.

Session: [Session 4](./sessions/04-hld-fundamentals-2#interview-angle).
:::

::: details "Now the call has 50 participants."
A mesh would be 1,225 connections and 49 uploads per person, so switch to an SFU. Each client uploads once, and the SFU forwards a subset (say active speakers plus thumbnails) at qualities each device can handle. Shard rooms across SFUs, possibly with consistent hashing on room ID.

Session: [Session 4](./sessions/04-hld-fundamentals-2#interview-angle).
:::

**Quick numbers**

::: details Users 12, 25, 33 and 48 are on mod 4. After moving to mod 5, which stay on the same shard?
mod 4: 0, 1, 1, 0. mod 5: 2, 0, 3, 3. None stay. (The roughly 20% average does not promise anything for a small sample.)

Session: [Session 4](./sessions/04-hld-fundamentals-2#exam-and-assignment-prep).
:::

::: details How many peer connections does an 8-person mesh call need?
8 x 7 / 2 = 28.

Session: [Session 4](./sessions/04-hld-fundamentals-2#exam-and-assignment-prep).
:::

::: details A routing map stores 500 million user IDs of 16 bytes each. How much memory do the keys alone take?
500,000,000 x 16 B = 8 GB, before shard IDs and hash map overhead.

Session: [Session 4](./sessions/04-hld-fundamentals-2#exam-and-assignment-prep).
:::

## Caching

Source: [Session 5](./sessions/05-caching-sharding#interview-angle).

::: details "Your hot key's TTL expires and the database falls over. How do you prevent that?"
Several options, usually combined. Refresh hot keys on a schedule so they never expire (the course's write-around). Let only one request recompute a missing key while others wait or get the stale value (request coalescing, or a short lock). Add random jitter to TTLs so many keys do not expire together. Refresh shortly before expiry. Facebook's memcache paper uses leases so only one client refills a missing key.

Session: [Session 5](./sessions/05-caching-sharding#interview-angle).
:::

::: details "Cache-aside, write-through or write-back for a shopping cart?"
Cart contents matter to the user but are not money yet. Cache-aside with a TTL, or write-through without 2PC, is fine; the source of truth is the database. Write-back is risky because a cache crash would silently empty carts. At checkout, re-read prices and stock from the database.

Session: [Session 5](./sessions/05-caching-sharding#interview-angle).
:::

::: details "You use local in-process caches on 20 app servers. What problems should you expect?"
Each server holds its own copy, so a user can see different values on consecutive requests. Invalidation must reach all 20. Every expiry can cause 20 database queries. Unless requests for a key are routed to the same server, every hot key is cached 20 times, which multiplies warm-up misses and shrinks how much distinct data fits. A shared global cache fixes most of this at the cost of a network hop.

Session: [Session 5](./sessions/05-caching-sharding#interview-angle).
:::

::: details "Product wants menu prices updated the instant a restaurant changes them, even on the browse screen."
A TTL no longer meets the requirement. The usual first answer is to delete the cache entry on every price write. Then name its race: a reader misses and fetches 250, the owner commits 280 and deletes the entry, and then the slow reader writes 250 back into the cache, where it stays. Fixes: let a refill land only if nothing was invalidated since the miss (memcache leases), store a version number with the value and reject older versions, or read prices from the database on this path. Also check whether the real requirement is "never charge the wrong price", which checkout already guarantees by reading the database.

Session: [Session 5](./sessions/05-caching-sharding#interview-angle).
:::

**Quick problems**

::: details An LRU cache holds 3 entries, each valid for 4 seconds (gone at its expiry time). Reads: t=0 A, t=1 B, t=2 C, t=4 D, t=5 A, t=6 B. What is cached after t=6, and how many LRU evictions happened?
A, B and C expire at 4, 5 and 6. Each later read finds a slot freed by an expiry: D at t=4, A again at t=5, B again at t=6. Cached: D, A, B. LRU evictions: zero, because every removal was an expiry. If the code checks "is the cache full?" before purging expired entries, it reports 3 evictions instead.

Session: [Session 5](./sessions/05-caching-sharding#exam-and-assignment-prep).
:::

::: details LFU with capacity 3: put A, put B, put C, get A, get A, get B, put D. Which key is evicted? Then put E?
Before put D the frequencies are A 3, B 2, C 1, so C is evicted and D starts at 1. On put E the frequencies are A 3, B 2, D 1, so D is evicted. Ties in frequency are broken by recency: the least recent goes first.

Session: [Session 5](./sessions/05-caching-sharding#exam-and-assignment-prep).
:::

::: details Which invalidation approach can lose acknowledged writes? TTL, write-through with 2PC, scheduled refresh, or write-back?
Write-back. Writes sit in cache RAM until the flush, so a crash loses them.

Session: [Session 5](./sessions/05-caching-sharding#exam-and-assignment-prep).
:::

## Sharding and shard keys

Source: [Session 5](./sessions/05-caching-sharding#interview-angle), [Session 6](./sessions/06-hld-fundamentals-3#interview-angle).

::: details "Why did you pick user_id as the sharding key?"
Walk the four properties against the actual queries. Hashed user IDs spread data and load evenly (unless a few users dominate traffic, which you would check), cardinality is in the millions, almost every request carries the user ID, and it never changes. Name the queries that still fan out (admin reports, global leaderboards) and say they are rare and handled by scatter-gather or a separate analytics store.

Session: [Session 5](./sessions/05-caching-sharding#interview-angle).
:::

::: details "Your key is fine but one shard is melting. What do you do?"
It is a hot key, not a bad key. Short term: cache the hot item and add read replicas to that shard. If writes are hot too, split the key (for example, append a suffix 0 to 9 and spread one restaurant's counters over 10 rows, summing on read).

Session: [Session 6](./sessions/06-hld-fundamentals-3#interview-angle).
:::

::: details "A sharding key has 64 distinct values. You hash it into 0 to 1,000,000 and use 128 servers. At most how many servers hold data?"
64. Hashing cannot create new distinct values, so low cardinality caps the spread however many servers you add.

Session: [Session 5](./sessions/05-caching-sharding#exam-and-assignment-prep).
:::

::: details "Best shard key for a Slack-style app where most traffic is in large channels: user_id, message_id, conversation_id or timestamp?"
conversation_id. Each channel's messages live once on one shard. The sidebar of a user's channels is served from a separate store.

Session: [Session 6](./sessions/06-hld-fundamentals-3#exam-and-assignment-prep).
:::

## Replication and consistency

Source: [Session 6](./sessions/06-hld-fundamentals-3#interview-angle).

::: details "Which parts of Bitebuddy need strong consistency?"
Wallet balance, payments, and the stock counter for a limited deal: one owner, a single-shard transaction, majority or synchronous replication. During a partition, the side holding the majority keeps working and a cut-off replica refuses rather than answer stale. Menus, search, ratings, order counts and live tracking can be eventually consistent and stay available.

Session: [Session 6](./sessions/06-hld-fundamentals-3#interview-angle).
:::

::: details "You use leader-follower with async replication. What can go wrong?"
A write acknowledged by the leader can be lost if the leader dies before followers copy it, and reads from followers can be stale. Semi-sync puts the write on a second machine, but it survives a failover only if the new leader is one that has it. Majority acknowledgement plus Raft-style elections closes that gap. Handle stale reads by reading your own recent writes from the leader.

Session: [Session 6](./sessions/06-hld-fundamentals-3#interview-angle).
:::

::: details "N = 3. What R and W would you choose for order history?"
W = 2, R = 2: majority both ways, 4 > 3, so every read overlaps the last completed write, and one server can be down for either. Mention that versions must be ordered (timestamps or version numbers) so the reader can pick the newest. For a read-heavy feature, W = 3, R = 1.

Session: [Session 6](./sessions/06-hld-fundamentals-3#interview-angle).
:::

::: details "Bitebuddy launches in Singapore. Replicas are now 70 ms apart across regions. What changes?"
PACELC's "else" side bites on every write: a synchronous or majority write across regions now adds roughly 70 ms or more. Keep each region's data led from its own region with cross-region copies made asynchronously, and keep strongly consistent data like wallets in a home region, accepting the latency only for those writes.

Session: [Session 6](./sessions/06-hld-fundamentals-3#interview-angle).
:::

::: details "A partition isolates one replica of a train-booking shard. On that replica, should seat confirmation refuse or answer? Should train search?"
Seat confirmation refuses (choose consistency, no double booking). The side with the leader and a majority can still confirm seats. Train search answers (choose availability; a stale train list is harmless).

Session: [Session 6](./sessions/06-hld-fundamentals-3#exam-and-assignment-prep).
:::

**Quick numbers**

::: details N = 5, W = 3. What is the smallest R that guarantees every read overlaps the latest completed write?
R = 3, because 3 + 3 = 6 > 5. R = 2 gives 5, which is not enough. R + W must be strictly greater than N.

Session: [Session 6](./sessions/06-hld-fundamentals-3#exam-and-assignment-prep).
:::

::: details A Raft cluster has 6 servers. How many votes does a candidate need, and how many failures can it survive?
4 votes (floor(6/2) + 1). It survives 2 failures, the same as a 5-server cluster, which is why clusters usually have an odd size.

Session: [Session 6](./sessions/06-hld-fundamentals-3#exam-and-assignment-prep).
:::

::: details A leader has four followers that acknowledge in 2, 5, 9 and 60 ms. How long does the write wait under semi-sync, majority and full sync?
Semi-sync: 2 ms (the fastest follower). Majority: N = 5, so 3 servers need it, the leader plus the 2 fastest followers: 5 ms. Full sync: 60 ms (the slowest).

Session: [Session 6](./sessions/06-hld-fundamentals-3#exam-and-assignment-prep).
:::

## Video streaming

Source: [Session 7](./sessions/07-case-study#interview-angle).

::: details "Design YouTube or Netflix. How do you structure the answer?"
Requirements and the four challenges (size, devices, bandwidth, concurrency). A quick estimate: viewers x bitrate for egress, viewers / segment length for requests. Upload path: upload service, file storage plus metadata DB, queue, transcoding workers. Playback path: a stateless streaming service returns the master playlist path, and the player does adaptive bitrate on CDN-served segments over HLS or DASH. Say early that video bytes never flow through your app servers.

Session: [Session 7](./sessions/07-case-study#interview-angle).
:::

::: details "Why not serve video directly from S3 behind your load balancer?"
Egress volume and distance. Viewers everywhere would pull every byte from one region, paying long round trips and huge transfer cost. A CDN serves each static segment from an edge near the viewer and hits your storage only on a miss.

Session: [Session 7](./sessions/07-case-study#interview-angle).
:::

::: details "Where does the adaptive bitrate logic run?"
In the player. It times each segment download, estimates bandwidth, checks its buffer, and picks the rung for the next segment from the master playlist. The server only serves files, which is why it scales on plain CDNs.

Session: [Session 7](./sessions/07-case-study#interview-angle).
:::

::: details "How do you choose segment length?"
It trades reaction speed and live latency against request count and per-file overhead. Apple's guidance is 6 seconds; 4 to 8 is common. Shorter segments react faster and cut live delay but multiply requests.

Session: [Session 7](./sessions/07-case-study#interview-angle).
:::

::: details "A new episode of a huge show drops at 9 pm. What breaks first, and what do you do?"
CDN misses at launch can stampede the origin. Pre-position or warm the segments on CDNs before 9 pm, spread load across providers, and keep origin capacity for the misses that remain. The transcoding pipeline should have finished hours earlier, since it is asynchronous.

Session: [Session 7](./sessions/07-case-study#interview-angle).
:::

::: details "Now latency must be under 3 seconds, for live betting or a watch party."
Classic HLS cannot do it: with 6 s segments and three segments of safety margin you are 18 s or more behind. Options: Low-Latency HLS (partial segments advertised early), or for sub-second, WebRTC over UDP, which gives up easy CDN caching and costs far more per viewer. State the trade-off: lower latency means less buffering and less cacheability.

Session: [Session 7](./sessions/07-case-study#interview-angle).
:::

**Quick numbers**

::: details A film's top rung is 10 GB and each lower rung is half the one above. What is the most storage the full ladder can need?
20 GB: 10 x (1 + 1/2 + 1/4 + ...) = 2 x 10.

Session: [Session 7](./sessions/07-case-study#exam-and-assignment-prep).
:::

::: details 10 million viewers average 4 Mbps for a 3-hour match with 4-second segments. Total data delivered, and media playlist requests per second?
10 M x 4 Mbps = 40 Tbps. 40 Tbps x 10,800 s = 432,000 Tb, and dividing by 8 gives 54,000 TB, which is 54 PB. Playlist reloads: 10,000,000 / 4 = 2.5 million per second.

Session: [Session 7](./sessions/07-case-study#exam-and-assignment-prep).
:::

::: details Rungs are 365, 1,100, 3,000 and 7,800 kbps. The player measured 4.2 Mbps and keeps a 20 percent margin. Which rung does it pick?
Usable bandwidth = 4,200 x 0.8 = 3,360 kbps. Pick the highest rung at or below that: 3,000 kbps. In code: filter rungs with `bitrate <= measured * 0.8`, take the maximum, and fall back to the lowest rung if none fit.

Session: [Session 7](./sessions/07-case-study#exam-and-assignment-prep).
:::

## Cross-session design prompts

Each prompt needs ideas from several sessions. Sketch your own answer first, then open the outline and check what you missed.

::: details 1. Design live order tracking for Bitebuddy: a rider's location shows on the customer's map, updated every few seconds, for a million concurrent orders.
- **Transport** ([Session 2](./sessions/02-application-layer)): WebSocket from the app to a server. The server pushes updates, and the client sends the rider's GPS over the same connection. Plain HTTP polling is the fallback if WebSockets are blocked. UDP is not worth it here: updates are small, order matters, and a lost point is replaced by the next one anyway.
- **Finding the connection** ([Session 4](./sessions/04-hld-fundamentals-2)): connections are stateful. Route by order ID with consistent hashing and virtual nodes, so both the rider's connection and the customer's land on the same server, or keep a registry plus a message bus between servers. Say what happens when a node dies: its connections reconnect and spread across survivors.
- **Storage and reads** ([Session 5](./sessions/05-caching-sharding), [Session 6](./sessions/06-hld-fundamentals-3)): the latest position per order goes in a cache with a short TTL. Location is eventually consistent, so the system stays available during a partition. Keep order status, payment and the final delivered flag in the strongly consistent store.
- **Twist**: the rider's phone drops to patchy data ([Session 1](./sessions/01-network-fundamentals)). The server keeps the last known point, shows it as stale after a timeout, and the client reconnects with the last sequence number so it does not replay old points.
:::

::: details 2. Design the flash deal: 500 units of a discounted meal go on sale at 12:00, and 200,000 people tap Buy in the first second.
- **Hot key** ([Session 6](./sessions/06-hld-fundamentals-3)): one stock counter, one shard, melting. The counter must be strongly consistent (never oversell), so it has one owner, a single-shard transaction and majority replication. Read replicas do not help writes.
- **Shed load before the database** ([Session 5](./sessions/05-caching-sharding)): cache the deal page and the "sold out" flag so most taps never reach the counter. Once stock is 0, every later request is rejected from the cache. Stagger TTLs so the page does not stampede the database.
- **Splitting the key**: split stock into 10 buckets of 50 on different shards and pick a bucket by user ID hash ([Session 4](./sessions/04-hld-fundamentals-2)). It spreads writes, but when one bucket empties first you need a fallback to another, and "sold out" must mean all buckets are empty.
- **Fairness and abuse** ([Session 1](./sessions/01-network-fundamentals)): rate limit per authenticated user, not per IP, because a campus or office shares one NAT address.
- **Twist**: payment takes 30 seconds. Reserve stock with an expiry when the user taps Buy, and release it if payment fails.
:::

::: details 3. Design a live cricket match stream for 20 million viewers with a chat panel beside it.
- **Video path** ([Session 7](./sessions/07-case-study)): the encoder feeds a transcoder chain that produces a bitrate ladder, cut into short segments, served as a growing HLS playlist from a warmed multi-CDN. The player picks quality. The estimate is viewers x bitrate for egress, and viewers / segment length for playlist requests per second.
- **Latency** ([Session 7](./sessions/07-case-study)): 6 s segments mean 18 s or more behind live. If chat spoils the score before the video shows it, shorten segments or use Low-Latency HLS, and say that you pay in request count.
- **Chat path** ([Session 2](./sessions/02-application-layer), [Session 4](./sessions/04-hld-fundamentals-2)): WebSockets, a registry of user to server, a message bus between servers, and sharding by match or room ID with consistent hashing. At this scale a single room cannot be shown in full, so sample or throttle messages sent to each viewer.
- **Cache layers** ([Session 5](./sessions/05-caching-sharding)): finished segments are static and cache extremely well. Playlists and the score have short TTLs. Origin protection (request coalescing) matters at the live edge, where everyone asks for the newest segment at the same moment.
- **Twist**: one CDN has an outage. Use several, steer players away with DNS or the playlist URL, and keep TTLs short ([Session 2](./sessions/02-application-layer)).
:::

::: details 4. Bitebuddy launches in Singapore. Design the multi-region version of the order system.
- **Routing users** ([Session 2](./sessions/02-application-layer)): geo DNS with a short TTL and health checks sends users to the nearest region and fails over without waiting a day for caches.
- **Sharding** ([Session 5](./sessions/05-caching-sharding), [Session 6](./sessions/06-hld-fundamentals-3)): shard orders by user or restaurant city so most requests stay in one region. Name the queries that cross regions and say how they run (scatter-gather, or an analytics store).
- **Replication and latency** ([Session 6](./sessions/06-hld-fundamentals-3)): a majority write across regions adds roughly 70 ms per write. Keep each shard led from its own region, copy to others asynchronously, and keep wallets in a home region with synchronous or majority writes.
- **Load balancing the shards** ([Session 4](./sessions/04-hld-fundamentals-2)): consistent hashing with virtual nodes inside each region, so adding a node moves about 1/N of keys.
- **Twist**: a regional partition splits Singapore from Mumbai. Answer per feature: menu and tracking stay available with stale data, and wallet spending refuses on the side without a majority.
:::

::: details 5. Add video support calls between a customer and a delivery partner, then extend them to a group call with the restaurant.
- **Two people** ([Session 4](./sessions/04-hld-fundamentals-2), [Session 1](./sessions/01-network-fundamentals)): signaling over WebSocket or HTTPS, STUN to learn public addresses (both sides are behind NAT), ICE to pick a path, media over UDP after hole punching, and a TURN relay when it fails, such as the partner on carrier-grade NAT.
- **Why UDP** ([Session 2](./sessions/02-application-layer)): a late frame is useless, so skipping is better than waiting.
- **Three people**: a mesh of 3 is only 3 links, so it still works. At 8 people it needs 28 links and 7 uploads each, so move to an SFU and shard rooms across SFUs by room ID.
- **Fallback** ([Session 7](./sessions/07-case-study)): if the group is large and one-way, as in a live demo, use HLS to the audience and keep WebRTC only for the speakers.
- **Twist**: the partner's data is poor. Let the SFU send a lower quality layer to that device, and fall back to audio only before dropping the call.
:::
