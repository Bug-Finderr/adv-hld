---
title: Glossary
---

# Glossary

Every technical term the Basics page and the sessions teach, in alphabetical order. Each entry links to the section that explains it properly.

## 0-9

**0-RTT resumption.** A QUIC feature where a returning client sends its request in the very first packet, with no setup round trip. The data can be replayed by an attacker, so only safe, repeatable requests should use it. Read: [Session 2: How does HTTP/3 stop one lost packet from stalling every stream?](/sessions/02-application-layer#how-does-http-3-stop-one-lost-packet-from-stalling-every-stream)

**2PC.** See Two-phase commit.

## A

**ACID.** The four guarantees of a database transaction: atomic (all changes happen or none), consistent (data obeys its rules), isolated (concurrent transactions don't interfere) and durable (committed data is on disk). Spreading data over machines makes all four hard. Read: [Session 1: Why does every fix in system design create a new problem?](/sessions/01-network-fundamentals#why-does-every-fix-in-system-design-create-a-new-problem); [Session 6: What happens when the whole server is destroyed?](/sessions/06-hld-fundamentals-3#what-happens-when-the-whole-server-is-destroyed)

**Acknowledgement (ACK).** TCP's message saying "I have everything up to here, send me this byte next." It confirms bytes arrived, not that the app acted on them. Read: [Session 1: What TCP writes on every segment](/sessions/01-network-fundamentals#what-tcp-writes-on-every-segment); [Session 2: How does the server know which bytes went missing?](/sessions/02-application-layer#how-does-the-server-know-which-bytes-went-missing)

**Adaptive bitrate streaming (ABR).** The player measures how fast each piece downloads and picks the quality of the next piece to match. This is how video keeps playing when your connection speed changes. Read: [Session 7: How do you serve one film to a phone and a 4K TV?](/sessions/07-case-study#how-do-you-serve-one-film-to-a-phone-and-a-4k-tv)

**Application layer.** The top layer, where your own protocols such as HTTP and DNS live. In the OSI numbering it is always called layer 7. Read: [Session 1: Why split the network into layers at all?](/sessions/01-network-fundamentals#why-split-the-network-into-layers-at-all)

**ARP (Address Resolution Protocol).** How a device on a local network finds the MAC address that goes with a nearby IP address, usually the router's. Read: [Session 1: How does your phone know the router's MAC?](/sessions/01-network-fundamentals#how-does-your-phone-know-the-router-s-mac)

**Asynchronous replication.** The leader acknowledges a write as soon as it has it and copies to followers later. It is the fastest option, but an acknowledged write can be lost if the leader dies first. Read: [Session 6: How many replicas should confirm a write?](/sessions/06-hld-fundamentals-3#how-many-replicas-should-confirm-a-write)

**Authoritative name server.** The DNS server that holds the real records for a domain and gives the final answer, as opposed to a resolver repeating what it heard. Read: [Session 2: Walking the hierarchy](/sessions/02-application-layer#walking-the-hierarchy)

**Availability.** In the CAP theorem, every request to a working server gets an answer. It may be an old answer. Read: [Session 6: Does a stale read matter, and what if the network splits?](/sessions/06-hld-fundamentals-3#does-a-stale-read-matter-and-what-if-the-network-splits)

## B

**Back-of-the-envelope estimate.** A rough calculation with round numbers (such as 1 day ≈ 10⁵ seconds) to size traffic, storage or bandwidth before designing anything. Read: [Basics: How many servers does Bitebuddy need?](/basics#how-many-servers-does-bitebuddy-need)

**Bandwidth.** The most data a link can carry per second, measured in bits. Divide by 8 for bytes. Read: [Basics: Why does a fast server still feel slow?](/basics#why-does-a-fast-server-still-feel-slow)

**Binary framing.** HTTP/2 sends data as small binary frames, each tagged with a stream, instead of plain text. That is what makes interleaving many requests possible. Read: [Session 2: Change 1: binary framing](/sessions/02-application-layer#change-1-binary-framing)

**Bitrate.** How many bits per second the encoded video uses. A connection must sustain it on average, or the buffer drains and playback stops. Read: [Session 7: How do you serve one film to a phone and a 4K TV?](/sessions/07-case-study#how-do-you-serve-one-film-to-a-phone-and-a-4k-tv)

**Bitrate ladder.** The set of versions (rungs) a platform keeps of each video, each at a different resolution and bitrate. Each rung is made once, ahead of time, and only downscaled from the original. Read: [Session 7: How do you serve one film to a phone and a 4K TV?](/sessions/07-case-study#how-do-you-serve-one-film-to-a-phone-and-a-4k-tv)

**Buffer (video player).** The stock of downloaded video the player has not shown yet. It absorbs short drops in connection speed. Read: [Session 7: How do you serve one film to a phone and a 4K TV?](/sessions/07-case-study#how-do-you-serve-one-film-to-a-phone-and-a-4k-tv)

## C

**Cache.** A small, fast copy of data kept close to where it is used, so you skip the slow trip to the original. Read: [Basics: Why keep the menu in RAM?](/basics#why-keep-the-menu-in-ram); [Session 5: Where can a copy of Bitebuddy's data live?](/sessions/05-caching-sharding#where-can-a-copy-of-bitebuddy-s-data-live)

**Cache-aside.** The read path where the app checks the cache first, and on a miss reads the database and fills the cache. Writes go straight to the database. Read: [Session 5: Can another server see what this server cached?](/sessions/05-caching-sharding#can-another-server-see-what-this-server-cached)

**Cache hit and cache miss.** A hit means the cache had the answer. A miss means it didn't, so the request goes on to the database and usually fills the cache. Read: [Session 5: Can another server see what this server cached?](/sessions/05-caching-sharding#can-another-server-see-what-this-server-cached)

**Cache stampede.** A hot key expires and every waiting request hits the database at once. It is deadly when the value is expensive to compute. Read: [Session 5: TTL: let it expire. What could go wrong?](/sessions/05-caching-sharding#ttl-let-it-expire-what-could-go-wrong)

**Candidate (Raft).** A follower that stops hearing the leader and asks the others for votes to become the new leader. Read: [Session 6: The leader died mid-transfer. Who takes over?](/sessions/06-hld-fundamentals-3#the-leader-died-mid-transfer-who-takes-over)

**CAP theorem.** During a network partition, a system must choose between consistency and availability. Partition tolerance is not optional, so the real choice is C or A. Read: [Session 6: Does a stale read matter, and what if the network splits?](/sessions/06-hld-fundamentals-3#does-a-stale-read-matter-and-what-if-the-network-splits)

**Cardinality.** How many distinct values a column can hold. A sharding key needs high cardinality, or a few values end up owning all the data. Read: [Session 5: The database outgrew one machine. What do you split it by?](/sessions/05-caching-sharding#the-database-outgrew-one-machine-what-do-you-split-it-by)

**CDN (content delivery network).** A network of servers spread around the world that cache your content near users. It is a cache and never the only copy. Read: [Session 5: When is a CDN worth paying for?](/sessions/05-caching-sharding#when-is-a-cdn-worth-paying-for); [Session 7: Where should a streaming platform store its data?](/sessions/07-case-study#where-should-a-streaming-platform-store-its-data)

**Celebrity problem.** One key (a famous account, a viral restaurant) draws far more traffic than the rest. See Hot shard. Read: [Session 6: What breaks once you shard?](/sessions/06-hld-fundamentals-3#what-breaks-once-you-shard)

**Client.** The program that sends a request. It is a role in one exchange, not a kind of machine. Read: [Basics: What happens when you tap "Place order"?](/basics#what-happens-when-you-tap-place-order)

**CNAME.** A DNS record that makes one name an alias for another. It has its own TTL. Read: [Session 2: Walking the hierarchy](/sessions/02-application-layer#walking-the-hierarchy)

**Codec.** The method used to compress and decompress video, such as H.264, HEVC or AV1. It is different from the container (MP4, TS) that wraps the encoded data into a file. Read: [Session 7: How do you stream a match that hasn't happened yet?](/sessions/07-case-study#how-do-you-stream-a-match-that-hasn-t-happened-yet)

**Cohort.** A group of viewers assigned together to one CDN, so a platform can move whole groups when a CDN struggles. Read: [Session 7: What does Hotstar do when one CDN struggles, or a server dies?](/sessions/07-case-study#what-does-hotstar-do-when-one-cdn-struggles-or-a-server-dies)

**Connection ID.** A label QUIC puts on every packet so a connection survives your phone changing networks, such as Wi-Fi to mobile data. Read: [Session 2: How does HTTP/3 stop one lost packet from stalling every stream?](/sessions/02-application-layer#how-does-http-3-stop-one-lost-packet-from-stalling-every-stream)

**Consensus.** Getting several servers to agree on one value or one leader, even when some fail. It has three jobs: leader election, log replication and safety. Raft and Paxos are the best-known algorithms. Read: [Session 6: The leader died mid-transfer. Who takes over?](/sessions/06-hld-fundamentals-3#the-leader-died-mid-transfer-who-takes-over)

**Consistency (immediate and eventual).** Immediate (strong) consistency means every copy updates before the write is confirmed. Eventual consistency means copies catch up later, with no deadline. Read: [Session 5: Why did the app show the old price, and why not just update both?](/sessions/05-caching-sharding#why-did-the-app-show-the-old-price-and-why-not-just-update-both); [Session 6: Does a stale read matter, and what if the network splits?](/sessions/06-hld-fundamentals-3#does-a-stale-read-matter-and-what-if-the-network-splits)

**Consistent hashing.** Servers and keys are hashed onto the same ring, and each key goes to the first server clockwise from it. Adding or removing one server moves only about 1/N of the keys. Read: [Session 4: How does a hash ring keep most users where they are?](/sessions/04-hld-fundamentals-2#how-does-a-hash-ring-keep-most-users-where-they-are)

**Cookie.** A small token (about 4 KB) a browser stores and sends with every request to the site that set it. A login token usually lives here. Read: [Session 5: Where can a copy of Bitebuddy's data live?](/sessions/05-caching-sharding#where-can-a-copy-of-bitebuddy-s-data-live)

**Core (of the internet).** The mesh of routers run by internet service providers, joined by fast links. Hosts almost never sit here. Read: [Session 1: Where does the time go between your phone and the server?](/sessions/01-network-fundamentals#where-does-the-time-go-between-your-phone-and-the-server)

**Cumulative ACK.** TCP's acknowledgement names the next byte it wants, so it confirms everything before it. While a gap exists it repeats the same number. Read: [Session 1: What happens when a piece goes missing?](/sessions/01-network-fundamentals#what-happens-when-a-piece-goes-missing)

## D

**DASH.** Dynamic Adaptive Streaming over HTTP: the same idea as HLS with different file formats. It is common in browsers and on Android. Read: [Session 7: How does the player know which piece to fetch next?](/sessions/07-case-study#how-does-the-player-know-which-piece-to-fetch-next)

**Default gateway.** The router address a device sends traffic to when the destination is outside its own subnet. Read: [Session 1: How does your phone know the router's MAC?](/sessions/01-network-fundamentals#how-does-your-phone-know-the-router-s-mac)

**DHCP.** The service that hands a device its private IP address for a limited time (a lease) when it joins a network. Read: [Session 1: Who hands out the private IP? DHCP](/sessions/01-network-fundamentals#who-hands-out-the-private-ip-dhcp)

**Distributed cache.** A cache split across several machines, so every app server sees the same cached data. Read: [Session 5: Can another server see what this server cached?](/sessions/05-caching-sharding#can-another-server-see-what-this-server-cached)

**DNS (Domain Name System).** The system that turns a name like bitebuddy.com into an IP address. It works through caches, then root, TLD and authoritative servers. Read: [Session 2: What happens before your phone knows Bitebuddy's IP address?](/sessions/02-application-layer#what-happens-before-your-phone-knows-bitebuddy-s-ip-address)

**DNS geoproximity routing.** The DNS answer depends on where the asker is, so Delhi users get Delhi servers. It acts as the first load balancer. Read: [Session 2: Who controls bitebuddy.in, and how can DNS steer Delhi users to Delhi servers?](/sessions/02-application-layer#who-controls-bitebuddy-in-and-how-can-dns-steer-delhi-users-to-delhi-servers)

**Don't Fragment (DF).** An IP flag that forbids routers from splitting a packet. If the packet is too big for a link, it is dropped and the sender is told to shrink it. Read: [Session 1: What if a link on the way is smaller?](/sessions/01-network-fundamentals#what-if-a-link-on-the-way-is-smaller)

## E

**Edge (of the internet).** The small local networks where hosts live, each joined to the outside by a router. Read: [Session 1: Where does the time go between your phone and the server?](/sessions/01-network-fundamentals#where-does-the-time-go-between-your-phone-and-the-server)

**Election timeout.** How long a Raft follower waits without hearing a heartbeat before it becomes a candidate. It is random, so followers rarely stand at the same time. Read: [Session 6: The leader died mid-transfer. Who takes over?](/sessions/06-hld-fundamentals-3#the-leader-died-mid-transfer-who-takes-over)

**Encapsulation.** Each layer wraps the data from the layer above with its own header. The packet is wrapped again at every layer on the way down. Read: [Session 1: The whole wrapping, start to finish](/sessions/01-network-fundamentals#the-whole-wrapping-start-to-finish)

**Ephemeral port.** A temporary source port the operating system picks for each new outgoing connection. Read: [Session 1: Where do ports come from?](/sessions/01-network-fundamentals#where-do-ports-come-from)

**Eventual consistency.** See Consistency.

**Eviction.** Removing entries from a full cache to make room. The policy (LRU, LFU) decides which ones go. Read: [Session 5: The cache is full. What do you throw out?](/sessions/05-caching-sharding#the-cache-is-full-what-do-you-throw-out)

## F

**Fan-out (scatter-gather) query.** A query that doesn't contain the sharding key must ask every shard and merge the answers. It is as slow as the slowest shard. Read: [Session 6: What breaks once you shard?](/sessions/06-hld-fundamentals-3#what-breaks-once-you-shard); [Session 5: Which key avoids asking every shard? The banking test](/sessions/05-caching-sharding#which-key-avoids-asking-every-shard-the-banking-test)

**Fast retransmit.** TCP resends a segment after three duplicate ACKs, without waiting for the timeout. Read: [Session 2: How does the server know which bytes went missing?](/sessions/02-application-layer#how-does-the-server-know-which-bytes-went-missing)

**Flow control (HTTP/2).** Each stream and the whole connection have a window of data the receiver will accept, so one fast stream cannot swamp the rest. It applies to DATA frames only. Read: [Session 2: Flow control per stream](/sessions/02-application-layer#flow-control-per-stream)

**Fragmentation.** Splitting a packet into smaller pieces because a link on the path has a smaller MTU. Each fragment records its offset, in 8-byte units, so the receiver can reassemble. Read: [Session 1: What if a link on the way is smaller?](/sessions/01-network-fundamentals#what-if-a-link-on-the-way-is-smaller)

**Frame (data link).** The unit at layer 2: the IP packet plus source and destination MAC addresses, an EtherType and a check value (FCS). Read: [Session 1: Why does the MAC address change at every hop but the IP never does?](/sessions/01-network-fundamentals#why-does-the-mac-address-change-at-every-hop-but-the-ip-never-does)

**Frame (HTTP/2).** The smallest unit HTTP/2 sends, tagged with the stream it belongs to. See Binary framing. Read: [Session 2: Change 1: binary framing](/sessions/02-application-layer#change-1-binary-framing)

**Full duplex.** Both sides can send at the same time over one connection, as in WebSocket. Read: [Session 2: How does a chat message reach the other phone without being asked for?](/sessions/02-application-layer#how-does-a-chat-message-reach-the-other-phone-without-being-asked-for)

## G

**Gateway.** The router that connects a local network to the wider internet. Read: [Session 1: Where does the time go between your phone and the server?](/sessions/01-network-fundamentals#where-does-the-time-go-between-your-phone-and-the-server)

**Glue records.** Extra IP addresses a DNS referral includes, so the resolver can reach the next name server without a circular lookup. Read: [Session 2: Two things the board didn't show](/sessions/02-application-layer#two-things-the-board-didn-t-show)

**gRPC.** A common framework for calling a function on another server as if it were local. See RPC. Read: [Session 6: The leader died mid-transfer. Who takes over?](/sessions/06-hld-fundamentals-3#the-leader-died-mid-transfer-who-takes-over)

## H

**Hash function.** A function that maps any input to a number in a fixed range. A good one spreads inputs evenly, and two inputs landing on the same output (a collision) is expected. Read: [Session 4: What is a hash function?](/sessions/04-hld-fundamentals-2#what-is-a-hash-function)

**Hash ring.** A fixed range of hash values bent into a circle. Servers and keys are placed on it, and a key belongs to the first server at or after it, clockwise. Read: [Session 4: How does a hash ring keep most users where they are?](/sessions/04-hld-fundamentals-2#how-does-a-hash-ring-keep-most-users-where-they-are)

**Head-of-line blocking.** One stuck item holds up everything queued behind it. In HTTP/1.1 it is a slow response, in TCP (so HTTP/2) it is one lost packet, and in HTTP/3 only the affected stream waits. Read: [Session 2: Why does one lost packet freeze a video call?](/sessions/02-application-layer#why-does-one-lost-packet-freeze-a-video-call); [Session 2: How does HTTP/2 send everything over one connection, and why can it still stall?](/sessions/02-application-layer#how-does-http-2-send-everything-over-one-connection-and-why-can-it-still-stall)

**Health check.** A regular probe from the load balancer to each server. A server that fails it stops receiving traffic. Read: [Session 4: How the LB knows who is alive](/sessions/04-hld-fundamentals-2#how-the-lb-knows-who-is-alive)

**Heartbeat.** A small message the leader sends often to say it is alive. Followers who stop hearing it start an election. Read: [Session 6: The leader died mid-transfer. Who takes over?](/sessions/06-hld-fundamentals-3#the-leader-died-mid-transfer-who-takes-over)

**HLS (HTTP Live Streaming).** Apple's streaming format: a master playlist lists the versions, a media playlist lists the segment URLs, and segments are plain files fetched over HTTP. Read: [Session 7: How does the player know which piece to fetch next?](/sessions/07-case-study#how-does-the-player-know-which-piece-to-fetch-next)

**Hole punching.** Both devices behind NAT send a packet to each other first. Each outgoing packet opens a gap in its own NAT, so the other's reply gets in. Read: [Session 4: How do two phones talk when neither one is a server?](/sessions/04-hld-fundamentals-2#how-do-two-phones-talk-when-neither-one-is-a-server)

**Horizontal scaling (scale out).** Adding more machines. It needs a load balancer, health checks and, for databases, a way to split data. Read: [Session 4: Bitebuddy's server is maxed out: buy a bigger one or add more?](/sessions/04-hld-fundamentals-2#bitebuddy-s-server-is-maxed-out-buy-a-bigger-one-or-add-more)

**Host.** Anything connected to the internet that sends or receives data, whatever its role. Read: [Session 1: Where does the time go between your phone and the server?](/sessions/01-network-fundamentals#where-does-the-time-go-between-your-phone-and-the-server)

**Hot key.** A cache entry that nearly everyone asks for, so its expiry matters a lot. See Cache stampede. Read: [Session 5: TTL: let it expire. What could go wrong?](/sessions/05-caching-sharding#ttl-let-it-expire-what-could-go-wrong)

**Hot shard.** One shard gets far more traffic than the others, even if data is evenly split. Fixes are read replicas, caching or splitting the key. Read: [Session 6: What breaks once you shard?](/sessions/06-hld-fundamentals-3#what-breaks-once-you-shard)

**HPACK.** HTTP/2's way of compressing headers by remembering the ones already sent. Read: [Session 2: Change 1: binary framing](/sessions/02-application-layer#change-1-binary-framing)

**HTTP/1.1.** A text-based protocol that answers one request at a time per connection, in order. Browsers open about six connections per site to cope. Read: [Session 2: Why did web pages load in pieces on HTTP/1.1?](/sessions/02-application-layer#why-did-web-pages-load-in-pieces-on-http-1-1)

**HTTP/2.** Sends many requests as interleaved streams of binary frames over one TCP connection. A single lost TCP packet still stalls all of them. Read: [Session 2: How does HTTP/2 send everything over one connection, and why can it still stall?](/sessions/02-application-layer#how-does-http-2-send-everything-over-one-connection-and-why-can-it-still-stall)

**HTTP/3.** HTTP over QUIC and UDP. A lost packet only stalls the streams it carried. Read: [Session 2: How does HTTP/3 stop one lost packet from stalling every stream?](/sessions/02-application-layer#how-does-http-3-stop-one-lost-packet-from-stalling-every-stream)

## I

**ICE.** The WebRTC procedure that collects every possible address for a peer (local, STUN-found, relay), tests them, and picks the best one that works. Read: [Session 4: What happens when ten people join the same call?](/sessions/04-hld-fundamentals-2#what-happens-when-ten-people-join-the-same-call)

**ICMP.** A control protocol routers use to report problems, such as "fragmentation needed" or "time exceeded". Read: [Session 1: What if a link on the way is smaller?](/sessions/01-network-fundamentals#what-if-a-link-on-the-way-is-smaller)

**Idempotency.** A request is idempotent if sending it twice has the same effect as once. Setting a status is; adding ₹50 is not, so it needs a unique request ID. Read: [Session 1: Why does every fix in system design create a new problem?](/sessions/01-network-fundamentals#why-does-every-fix-in-system-design-create-a-new-problem)

**IndexedDB.** A large browser database for storing structured data on the client. Read: [Session 5: Where can a copy of Bitebuddy's data live?](/sessions/05-caching-sharding#where-can-a-copy-of-bitebuddy-s-data-live)

**Initial sequence number (ISN).** The random byte number a TCP connection starts counting from. Read: [Session 2: How does the server know which bytes went missing?](/sessions/02-application-layer#how-does-the-server-know-which-bytes-went-missing)

**Internet.** The network of networks that lets any connected machine reach any other. Read: [Session 1: Where does the time go between your phone and the server?](/sessions/01-network-fundamentals#where-does-the-time-go-between-your-phone-and-the-server)

**Invalidation.** Removing or refreshing a cache entry once the underlying data has changed, so readers don't see stale values. Read: [Session 5: Why did the app show the old price, and why not just update both?](/sessions/05-caching-sharding#why-did-the-app-show-the-old-price-and-why-not-just-update-both)

**IP address.** The network-layer address of a host (32 bits in IPv4). It stays the same for the whole trip, unless NAT rewrites it. Read: [Session 1: What does the network need to know to deliver your order?](/sessions/01-network-fundamentals#what-does-the-network-need-to-know-to-deliver-your-order)

## K

**Keep-alive (persistent connection).** Reusing one TCP connection for several HTTP requests, to avoid paying the handshake each time. Read: [Session 2: Why did web pages load in pieces on HTTP/1.1?](/sessions/02-application-layer#why-did-web-pages-load-in-pieces-on-http-1-1)

**Keyframe.** A video frame that can be decoded without any earlier frame. Every segment must start with one so the player can switch quality between segments. Read: [Session 7: Why cut every film into 6-second pieces?](/sessions/07-case-study#why-cut-every-film-into-6-second-pieces)

## L

**L4 and L7 load balancer.** An L4 load balancer sees only IP addresses and ports. An L7 one reads HTTP (paths, headers), so it can route by URL and cache. Read: [Session 1: Why split the network into layers at all?](/sessions/01-network-fundamentals#why-split-the-network-into-layers-at-all)

**Latency.** How long one request takes. It improves with shorter distance and fewer round trips. Read: [Basics: Why does a fast server still feel slow?](/basics#why-does-a-fast-server-still-feel-slow)

**Lazy invalidation.** A cache entry is checked for expiry only when someone reads it, not by a background sweeper. Read: [Session 5: TTL: let it expire. What could go wrong?](/sessions/05-caching-sharding#ttl-let-it-expire-what-could-go-wrong)

**Leader election.** How followers choose a new leader after the old one dies: heartbeats stop, a random timeout fires, and a majority vote decides. Read: [Session 6: The leader died mid-transfer. Who takes over?](/sessions/06-hld-fundamentals-3#the-leader-died-mid-transfer-who-takes-over)

**Leader-follower replication.** One server takes all writes and passes them to followers. Reads can go to any copy. The older name is master-slave. Read: [Session 6: What happens when the whole server is destroyed?](/sessions/06-hld-fundamentals-3#what-happens-when-the-whole-server-is-destroyed)

**Leaderless and multi-leader replication.** Two other ways to organise replicas: in leaderless all servers are equal, in multi-leader several accept writes. Both come in later sessions. Read: [Session 6: What happens when the whole server is destroyed?](/sessions/06-hld-fundamentals-3#what-happens-when-the-whole-server-is-destroyed)

**LFU (least frequently used).** An eviction policy that removes the entry used the fewest times. Read: [Session 5: The cache is full. What do you throw out?](/sessions/05-caching-sharding#the-cache-is-full-what-do-you-throw-out)

**Load balancer.** A server that spreads requests across several app servers and skips the dead ones. Read: [Session 4: Why is adding app servers easy, but adding database servers hard?](/sessions/04-hld-fundamentals-2#why-is-adding-app-servers-easy-but-adding-database-servers-hard)

**Local cache and global cache.** A local cache lives on one app server, so others can't see it. A global cache is shared by all of them. Read: [Session 5: Can another server see what this server cached?](/sessions/05-caching-sharding#can-another-server-see-what-this-server-cached)

**Local storage and session storage.** Browser storage of about 5 MB. Local storage is shared by all tabs and persists, session storage is per tab. Unlike cookies, neither is sent with each request. Read: [Session 5: Where can a copy of Bitebuddy's data live?](/sessions/05-caching-sharding#where-can-a-copy-of-bitebuddy-s-data-live)

**Log replication.** The leader sends each change to followers in order, and a change counts only when a majority has it. Read: [Session 6: The leader died mid-transfer. Who takes over?](/sessions/06-hld-fundamentals-3#the-leader-died-mid-transfer-who-takes-over)

**LRU (least recently used).** An eviction policy that removes the entry untouched for longest. A hash map plus a doubly linked list makes every operation O(1). Read: [Session 5: The cache is full. What do you throw out?](/sessions/05-caching-sharding#the-cache-is-full-what-do-you-throw-out)

## M

**MAC address.** The 48-bit hardware address used to deliver a frame to the next device on the same local link. It changes at every hop. Read: [Session 1: Why does the MAC address change at every hop but the IP never does?](/sessions/01-network-fundamentals#why-does-the-mac-address-change-at-every-hop-but-the-ip-never-does)

**Master playlist.** In HLS, the file that lists every quality version of a video and points to each one's media playlist. Read: [Session 7: How does the player know which piece to fetch next?](/sessions/07-case-study#how-does-the-player-know-which-piece-to-fetch-next)

**Maximum segment size (MSS).** The most data bytes TCP puts in one segment: 1,460 on a 1,500-byte MTU (1,500 minus 20 for IP and 20 for TCP). It is a ceiling, not a fixed size. Read: [Session 1: How big is each piece?](/sessions/01-network-fundamentals#how-big-is-each-piece)

**Maximum transmission unit (MTU).** The largest packet a link will carry. On Ethernet it is 1,500 bytes. Read: [Session 1: Why does your order get chopped into pieces?](/sessions/01-network-fundamentals#why-does-your-order-get-chopped-into-pieces)

**Media playlist.** In HLS, the file that lists a version's segment URLs. In live streaming it keeps growing and players re-fetch it. Read: [Session 7: How does the player know which piece to fetch next?](/sessions/07-case-study#how-does-the-player-know-which-piece-to-fetch-next); [Session 7: How do you stream a match that hasn't happened yet?](/sessions/07-case-study#how-do-you-stream-a-match-that-hasn-t-happened-yet)

**Mesh (video calls).** Every participant connects to every other, giving n(n-1)/2 links and n-1 uploads each. It stops scaling at a few people. Read: [Session 4: What happens when ten people join the same call?](/sessions/04-hld-fundamentals-2#what-happens-when-ten-people-join-the-same-call)

**Message queue.** A buffer between services: producers add jobs, workers take them later. It makes slow steps such as transcoding asynchronous. Read: [Session 7: What happens between "Upload" and "ready to stream"?](/sessions/07-case-study#what-happens-between-upload-and-ready-to-stream)

**mod N.** Choosing a server by hash(key) mod N. It spreads evenly, but going from N to N+1 servers moves most keys. Read: [Session 4: Approach 1: mod N](/sessions/04-hld-fundamentals-2#approach-1-mod-n)

**MSS.** See Maximum segment size. Read: [Session 1: How big is each piece?](/sessions/01-network-fundamentals#how-big-is-each-piece)

**MTU.** See Maximum transmission unit. Read: [Session 1: Why does your order get chopped into pieces?](/sessions/01-network-fundamentals#why-does-your-order-get-chopped-into-pieces)

**Multiplexing.** Sending several independent streams over one connection by interleaving their pieces. Read: [Session 2: Change 2: streams and multiplexing](/sessions/02-application-layer#change-2-streams-and-multiplexing)

## N

**NAT and PAT.** A router rewrites the private IP and port of outgoing traffic to its single public IP and a unique port, and remembers the mapping. This is how many devices share one public address. Read: [Session 1: NAT: the router's lookup table](/sessions/01-network-fundamentals#nat-the-router-s-lookup-table)

**Network partition.** Working servers that can't reach each other. It is not a crash. Read: [Session 6: Does a stale read matter, and what if the network splits?](/sessions/06-hld-fundamentals-3#does-a-stale-read-matter-and-what-if-the-network-splits)

**NODATA.** A DNS answer meaning the name exists but has no record of the type you asked for. Read: [Session 2: What goes in your zone](/sessions/02-application-layer#what-goes-in-your-zone)

**NXDOMAIN.** A DNS answer meaning the name does not exist at all. Resolvers cache it too. Read: [Session 2: What goes in your zone](/sessions/02-application-layer#what-goes-in-your-zone)

## O

**Object storage.** A store for large, write-once files addressed by path (like S3). Video segments live here, never in the relational database. Read: [Session 7: Where should a streaming platform store its data?](/sessions/07-case-study#where-should-a-streaming-platform-store-its-data)

**Origin.** The server behind a CDN that holds the real content the CDN copies from. Read: [Session 5: When is a CDN worth paying for?](/sessions/05-caching-sharding#when-is-a-cdn-worth-paying-for)

**OSI model and TCP/IP model.** Two ways of describing network layers. TCP/IP is what the internet actually runs. People still use OSI's numbers, so the application layer is always layer 7. Read: [Session 1: Why split the network into layers at all?](/sessions/01-network-fundamentals#why-split-the-network-into-layers-at-all)

## P

**PACELC.** An extension of CAP: if there is a Partition, choose Availability or Consistency; Else, choose Latency or Consistency. The "else" part applies almost all the time. Read: [Session 6: The network is fine. Why is it still a trade-off?](/sessions/06-hld-fundamentals-3#the-network-is-fine-why-is-it-still-a-trade-off)

**Packet.** The network-layer unit: your data plus an IP header holding source and destination addresses. Read: [Session 1: How does a packet find a server it has never heard of?](/sessions/01-network-fundamentals#how-does-a-packet-find-a-server-it-has-never-heard-of)

**Partition key.** See Sharding key. Read: [Session 4: Why is adding app servers easy, but adding database servers hard?](/sessions/04-hld-fundamentals-2#why-is-adding-app-servers-easy-but-adding-database-servers-hard)

**Path MTU discovery.** The sender sets DF and shrinks packets whenever a router reports "fragmentation needed", until they fit the smallest link on the path. Read: [Session 1: What if a link on the way is smaller?](/sessions/01-network-fundamentals#what-if-a-link-on-the-way-is-smaller)

**Peer-to-peer (P2P).** Two devices exchange data directly, with no server in the path. It has the lowest latency but needs NAT traversal. Read: [Session 4: How do two phones talk when neither one is a server?](/sessions/04-hld-fundamentals-2#how-do-two-phones-talk-when-neither-one-is-a-server)

**Pipelining.** An HTTP/1.1 feature that sends several requests without waiting for responses. Answers must still come in order, so it didn't fix blocking and is rarely used. Read: [Session 2: The workarounds, and why they fell short](/sessions/02-application-layer#the-workarounds-and-why-they-fell-short)

**Polling.** The client keeps asking the server whether anything is new. It is simple but wastes requests. Read: [Session 2: How does a chat message reach the other phone without being asked for?](/sessions/02-application-layer#how-does-a-chat-message-reach-the-other-phone-without-being-asked-for)

**Port.** A 16-bit number that tells the operating system which program on a host should get the data. HTTP uses 80 and HTTPS uses 443. Read: [Session 1: Where do ports come from?](/sessions/01-network-fundamentals#where-do-ports-come-from)

**Process.** A running program with its own private memory, wiped when it stops. Read: [Basics: What is actually running on that server?](/basics#what-is-actually-running-on-that-server)

**Protocol.** An agreed set of rules and message formats that two programs follow to talk. Read: [Session 1: What does the network need to know to deliver your order?](/sessions/01-network-fundamentals#what-does-the-network-need-to-know-to-deliver-your-order)

## Q

**QoS (quality of service) manager.** A component that watches CDN health and moves cohorts of viewers between CDNs. Read: [Session 7: What does Hotstar do when one CDN struggles, or a server dies?](/sessions/07-case-study#what-does-hotstar-do-when-one-cdn-struggles-or-a-server-dies)

**QPACK.** HTTP/3's header compression, a variant of HPACK that tolerates lost and reordered packets. Read: [Session 2: How HTTP/3 uses QUIC](/sessions/02-application-layer#how-http-3-uses-quic)

**QUIC.** A transport protocol built on UDP that adds its own reliability, multiple independent streams and built-in encryption. HTTP/3 runs on it. Read: [Session 2: How does HTTP/3 stop one lost packet from stalling every stream?](/sessions/02-application-layer#how-does-http-3-stop-one-lost-packet-from-stalling-every-stream)

**Quorum.** The number of replicas that must agree on a read or write. With N replicas, R + W > N guarantees every read overlaps the latest write. A majority is floor(N/2) + 1. Read: [Session 6: Can reads and writes both be decent? Quorums](/sessions/06-hld-fundamentals-3#can-reads-and-writes-both-be-decent-quorums)

## R

**Raft.** A consensus algorithm built around a leader, with random election timeouts, majority votes and commits only after a majority has the entry. At most one leader exists per term. Read: [Session 6: The leader died mid-transfer. Who takes over?](/sessions/06-hld-fundamentals-3#the-leader-died-mid-transfer-who-takes-over)

**RAM.** Fast, volatile memory. Reading it takes about 100 ns, and its contents vanish when power is lost. Read: [Basics: Why keep the menu in RAM?](/basics#why-keep-the-menu-in-ram)

**Read path.** The steps a read takes: check the cache, and on a miss read the database and fill the cache. Read: [Session 5: Can another server see what this server cached?](/sessions/05-caching-sharding#can-another-server-see-what-this-server-cached)

**Relay server (TURN).** A server that forwards media when two devices can't connect directly. Read: [Session 4: How do two phones talk when neither one is a server?](/sessions/04-hld-fundamentals-2#how-do-two-phones-talk-when-neither-one-is-a-server)

**Replica.** A live copy of data on another server, used for durability and extra read capacity. It is not a backup. Read: [Session 6: What happens when the whole server is destroyed?](/sessions/06-hld-fundamentals-3#what-happens-when-the-whole-server-is-destroyed)

**Replication.** Keeping identical copies of data on several servers. Real systems both shard and replicate. Read: [Session 6: What happens when the whole server is destroyed?](/sessions/06-hld-fundamentals-3#what-happens-when-the-whole-server-is-destroyed)

**Replication factor (N).** How many copies of each piece of data exist, leader included. Read: [Session 6: Can reads and writes both be decent? Quorums](/sessions/06-hld-fundamentals-3#can-reads-and-writes-both-be-decent-quorums)

**Request and response.** One question from a client and one answer from the server. The client always starts. Read: [Basics: What happens when you tap "Place order"?](/basics#what-happens-when-you-tap-place-order)

**Resharding.** Moving data between shards because the key was bad or servers were added, while traffic keeps flowing. Read: [Session 6: What breaks once you shard?](/sessions/06-hld-fundamentals-3#what-breaks-once-you-shard)

**Resolution.** The size of a video frame in pixels, such as 1920 × 1080. More pixels need more bytes. Read: [Session 7: How do you serve one film to a phone and a 4K TV?](/sessions/07-case-study#how-do-you-serve-one-film-to-a-phone-and-a-4k-tv)

**Reverse proxy.** A server that answers on behalf of the servers behind it. A layer 7 load balancer is one. Read: [Session 5: Where can a copy of Bitebuddy's data live?](/sessions/05-caching-sharding#where-can-a-copy-of-bitebuddy-s-data-live)

**Root server.** The top of the DNS hierarchy. It points resolvers to the right TLD server. There are 13 root identities. Read: [Session 2: Walking the hierarchy](/sessions/02-application-layer#walking-the-hierarchy)

**Round robin.** Sending each request to the next server in turn. It suits stateless app servers. Read: [Session 4: So which approach where?](/sessions/04-hld-fundamentals-2#so-which-approach-where)

**Round trip time (RTT).** How long a message takes to go to the server and for the reply to come back. It is the cost every extra network call adds. Read: [Session 1: Where does the time go between your phone and the server?](/sessions/01-network-fundamentals#where-does-the-time-go-between-your-phone-and-the-server)

**RPC (remote procedure call).** Calling a function on another server as if it were local. Raft servers use it to ask for votes. Read: [Session 6: The leader died mid-transfer. Who takes over?](/sessions/06-hld-fundamentals-3#the-leader-died-mid-transfer-who-takes-over)

## S

**SACK (selective acknowledgement).** A TCP option where the receiver reports which later byte ranges it already holds, so the sender resends only the hole. Read: [Session 2: How does the server know which bytes went missing?](/sessions/02-application-layer#how-does-the-server-know-which-bytes-went-missing)

**Segment (TCP).** A chunk of the byte stream plus a TCP header with ports, sequence number, ACK number and checksum. Read: [Session 1: Why does your order get chopped into pieces?](/sessions/01-network-fundamentals#why-does-your-order-get-chopped-into-pieces); [Session 1: What TCP writes on every segment](/sessions/01-network-fundamentals#what-tcp-writes-on-every-segment)

**Segment (video).** A short piece of a video, a few seconds long and cut by time. The player fetches them one at a time and may switch quality between them. Read: [Session 7: Why cut every film into 6-second pieces?](/sessions/07-case-study#why-cut-every-film-into-6-second-pieces)

**Selective Forwarding Unit (SFU).** A server for group calls. Each phone uploads once and the SFU forwards the right streams to each viewer, without decoding them. Read: [Session 4: What happens when ten people join the same call?](/sessions/04-hld-fundamentals-2#what-happens-when-ten-people-join-the-same-call)

**Semi-synchronous replication.** The leader waits for itself plus one follower before confirming. A write sits on two machines, but can still be lost if the wrong follower is later elected. Read: [Session 6: How many replicas should confirm a write?](/sessions/06-hld-fundamentals-3#how-many-replicas-should-confirm-a-write)

**Sequence number.** A number TCP puts on each segment, counting bytes (not segments) from a random start. Read: [Session 1: What TCP writes on every segment](/sessions/01-network-fundamentals#what-tcp-writes-on-every-segment); [Session 2: How does the server know which bytes went missing?](/sessions/02-application-layer#how-does-the-server-know-which-bytes-went-missing)

**Server.** A program that waits for requests and answers them. The word also means the machine it runs on. Read: [Basics: What happens when you tap "Place order"?](/basics#what-happens-when-you-tap-place-order)

**Server-sent events (SSE).** One HTTP response that never ends, so the server can push data to the client. It is one way only. Read: [Session 2: How does a chat message reach the other phone without being asked for?](/sessions/02-application-layer#how-does-a-chat-message-reach-the-other-phone-without-being-asked-for)

**Shard.** One slice of a database held on one machine. Read: [Session 5: The database outgrew one machine. What do you split it by?](/sessions/05-caching-sharding#the-database-outgrew-one-machine-what-do-you-split-it-by)

**Sharding.** Splitting a database across machines by a key, so no single machine holds all the data or takes all the load. Read: [Session 5: The database outgrew one machine. What do you split it by?](/sessions/05-caching-sharding#the-database-outgrew-one-machine-what-do-you-split-it-by)

**Sharding key.** The column that decides which shard a row lives on. A good one spreads data and load evenly, has high cardinality, appears in almost every query and never changes. Read: [Session 5: The database outgrew one machine. What do you split it by?](/sessions/05-caching-sharding#the-database-outgrew-one-machine-what-do-you-split-it-by); [Session 6: How do you pick a shard key from the queries?](/sessions/06-hld-fundamentals-3#how-do-you-pick-a-shard-key-from-the-queries)

**Signaling.** Swapping session details (addresses, codecs, quality) through the app's server before media flows. Read: [Session 4: How do two phones talk when neither one is a server?](/sessions/04-hld-fundamentals-2#how-do-two-phones-talk-when-neither-one-is-a-server)

**Simulcast.** A phone uploads the same video at two or three qualities, so an SFU can send each viewer the one that fits. Read: [Session 4: What happens when ten people join the same call?](/sessions/04-hld-fundamentals-2#what-happens-when-ten-people-join-the-same-call)

**Socket.** The operating system's endpoint for a connection, with send and receive buffers, bound to an IP and port. A connection is socket state on each end, not a reserved path. Read: [Session 1: So what is a connection?](/sessions/01-network-fundamentals#so-what-is-a-connection)

**Stale data (stale read).** A value that is out of date because the cache or a replica hasn't caught up. Read: [Session 5: Why did the app show the old price, and why not just update both?](/sessions/05-caching-sharding#why-did-the-app-show-the-old-price-and-why-not-just-update-both); [Session 6: Does a stale read matter, and what if the network splits?](/sessions/06-hld-fundamentals-3#does-a-stale-read-matter-and-what-if-the-network-splits)

**Stateless and stateful servers.** A stateless server keeps nothing about a client between requests, so any copy can answer. A stateful one holds data that differs per server, so routing must be exact. Read: [Session 4: Why is adding app servers easy, but adding database servers hard?](/sessions/04-hld-fundamentals-2#why-is-adding-app-servers-easy-but-adding-database-servers-hard)

**STUN.** A server that tells a device its own public IP and port, so peers can find each other. Read: [Session 4: How do two phones talk when neither one is a server?](/sessions/04-hld-fundamentals-2#how-do-two-phones-talk-when-neither-one-is-a-server)

**Subnet mask.** A pattern that splits an IP address into network and host parts. Usable hosts = 2^(host bits) minus 2. Read: [Session 1: How many devices fit? The subnet mask](/sessions/01-network-fundamentals#how-many-devices-fit-the-subnet-mask)

**SYN.** The TCP flag that opens a connection. See Three-way handshake. Read: [Session 1: What does "connection established" actually mean?](/sessions/01-network-fundamentals#what-does-connection-established-actually-mean)

**Synchronous replication.** The leader waits until every follower has applied the write. It gives immediate consistency, but writes are slow and one slow follower stalls them. Read: [Session 6: How many replicas should confirm a write?](/sessions/06-hld-fundamentals-3#how-many-replicas-should-confirm-a-write)

## T

**TCP.** The transport protocol that delivers a byte stream reliably and in order, using sequence numbers, ACKs and retransmission. Read: [Session 1: Why does your order get chopped into pieces?](/sessions/01-network-fundamentals#why-does-your-order-get-chopped-into-pieces); [Session 2: How does the server know which bytes went missing?](/sessions/02-application-layer#how-does-the-server-know-which-bytes-went-missing)

**Term (Raft).** A numbered election period. A server rejects messages from older terms and each term has at most one leader. Read: [Session 6: The leader died mid-transfer. Who takes over?](/sessions/06-hld-fundamentals-3#the-leader-died-mid-transfer-who-takes-over)

**Three-way handshake.** SYN, then SYN+ACK, then ACK: one round trip before data flows. TLS adds more on top. Read: [Session 1: What does "connection established" actually mean?](/sessions/01-network-fundamentals#what-does-connection-established-actually-mean)

**Throughput.** How many requests finish per second. More workers and servers raise it. Read: [Basics: Why does a fast server still feel slow?](/basics#why-does-a-fast-server-still-feel-slow)

**Time to live (TTL).** In a cache or DNS, how long an entry stays valid before it counts as a miss. In an IP packet, a hop counter that drops to zero and kills looping packets. Read: [Session 5: TTL: let it expire. What could go wrong?](/sessions/05-caching-sharding#ttl-let-it-expire-what-could-go-wrong); [Session 2: What happens before your phone knows Bitebuddy's IP address?](/sessions/02-application-layer#what-happens-before-your-phone-knows-bitebuddy-s-ip-address); [Session 1: Why does the MAC address change at every hop but the IP never does?](/sessions/01-network-fundamentals#why-does-the-mac-address-change-at-every-hop-but-the-ip-never-does)

**TLD server.** The DNS server for a top-level domain such as .com or .in. It points to the domain's authoritative server. Read: [Session 2: Walking the hierarchy](/sessions/02-application-layer#walking-the-hierarchy)

**TLS.** The encryption layer used by HTTPS. It sits between HTTP and TCP and wraps data in encrypted records. Read: [Session 1: The whole wrapping, start to finish](/sessions/01-network-fundamentals#the-whole-wrapping-start-to-finish)

**Transaction.** A group of queries that the database treats as one unit. See ACID. Read: [Session 1: Why does every fix in system design create a new problem?](/sessions/01-network-fundamentals#why-does-every-fix-in-system-design-create-a-new-problem)

**Transcoding.** Converting a video into other resolutions, bitrates or formats. Platforms do it once, ahead of time, never on the fly. Read: [Session 7: How do you serve one film to a phone and a 4K TV?](/sessions/07-case-study#how-do-you-serve-one-film-to-a-phone-and-a-4k-tv)

**Tunable consistency.** Choosing R and W per request, so one system can lean towards speed or freshness. Read: [Session 6: Can reads and writes both be decent? Quorums](/sessions/06-hld-fundamentals-3#can-reads-and-writes-both-be-decent-quorums)

**TURN.** See Relay server. Read: [Session 4: How do two phones talk when neither one is a server?](/sessions/04-hld-fundamentals-2#how-do-two-phones-talk-when-neither-one-is-a-server)

**Two-phase commit (2PC).** A coordinator asks every participant to prepare, and only if all agree tells them to commit. Writes wait for the slowest participant and block if the coordinator fails. Read: [Session 5: Why did the app show the old price, and why not just update both?](/sessions/05-caching-sharding#why-did-the-app-show-the-old-price-and-why-not-just-update-both); [Session 6: What breaks once you shard?](/sessions/06-hld-fundamentals-3#what-breaks-once-you-shard)

## U

**UDP.** A transport protocol that sends and forgets: no ordering, no retransmission. Video, voice, games and DNS use it. Read: [Session 2: Why does one lost packet freeze a video call?](/sessions/02-application-layer#why-does-one-lost-packet-freeze-a-video-call)

**Upload (ingestion) service.** The part of a streaming backend that accepts uploaded videos and starts the processing pipeline. It is separate from the streaming service viewers use. Read: [Session 7: What happens between "Upload" and "ready to stream"?](/sessions/07-case-study#what-happens-between-upload-and-ready-to-stream)

## V

**Vertical scaling (scale up).** Buying a bigger machine. It's easy, but cost climbs steeply and there's a ceiling. Read: [Session 4: Bitebuddy's server is maxed out: buy a bigger one or add more?](/sessions/04-hld-fundamentals-2#bitebuddy-s-server-is-maxed-out-buy-a-bigger-one-or-add-more)

**Virtual node (vnode).** Each physical server is placed on the hash ring at many positions. Failures and new servers then spread their load across many neighbours. Read: [Session 4: What stops one dead server from taking down its neighbour?](/sessions/04-hld-fundamentals-2#what-stops-one-dead-server-from-taking-down-its-neighbour)

**Volatile memory.** Memory that loses its contents when the program or machine stops. RAM is volatile; disk is persistent. Read: [Basics: Why keep the menu in RAM?](/basics#why-keep-the-menu-in-ram)

## W

**WAL (write-ahead log).** A log the database writes to disk first, then flushes at commit. It protects against a crash, but not against a destroyed machine. Read: [Session 6: What happens when the whole server is destroyed?](/sessions/06-hld-fundamentals-3#what-happens-when-the-whole-server-is-destroyed)

**WebSocket.** A permanent, two-way connection started by an HTTP upgrade. Either side can send at any time. It runs from client to server, not peer to peer. Read: [Session 2: How does a chat message reach the other phone without being asked for?](/sessions/02-application-layer#how-does-a-chat-message-reach-the-other-phone-without-being-asked-for)

**Working set.** The part of the data that is read often. A database wants enough RAM to hold it. Read: [Session 4: Bitebuddy's server is maxed out: buy a bigger one or add more?](/sessions/04-hld-fundamentals-2#bitebuddy-s-server-is-maxed-out-buy-a-bigger-one-or-add-more); [Session 5: Where can a copy of Bitebuddy's data live?](/sessions/05-caching-sharding#where-can-a-copy-of-bitebuddy-s-data-live)

**Write-around (course meaning).** No TTL: a scheduled job refreshes the cache from the database. Data is eventually consistent. Elsewhere the term means writes skip the cache. Read: [Session 5: Expensive data and firehose writes: write-around and write-back](/sessions/05-caching-sharding#expensive-data-and-firehose-writes-write-around-and-write-back)

**Write-back.** Writes go to cache RAM and are flushed to the database later. Fast, but a crash loses unflushed writes. Read: [Session 5: Expensive data and firehose writes: write-around and write-back](/sessions/05-caching-sharding#expensive-data-and-firehose-writes-write-around-and-write-back)

**Write-through (course meaning).** A write goes to the cache and the database together, using two-phase commit. Reads are fresh, but writes are slow. Read: [Session 5: Why did the app show the old price, and why not just update both?](/sessions/05-caching-sharding#why-did-the-app-show-the-old-price-and-why-not-just-update-both)
