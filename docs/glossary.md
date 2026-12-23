---
title: Glossary
---

# Glossary

Every technical term the Basics page and the sessions teach, in alphabetical order. Each entry links to the unit that teaches it, followed by the session that unit belongs to.

## 0-9

**0-RTT.** A QUIC feature for a phone returning to a server it has used before: it sends its request in the very first flight, encrypted with keys derived from a session ticket the server handed out last time. Early data can be replayed, so only requests that are safe to run twice belong in it. Read: [How does QUIC start faster and survive a network switch?](/sessions/application-layer/09-quic-setup-migration) in Application layer protocols.

**2PC.** See Two-phase commit. Read: [Why did the app show the old price?](/sessions/caching-sharding/05-stale-price) in Caching and sharding.

**429 Too Many Requests.** The HTTP status for a client that sent too many requests in a given time (RFC 6585). An API gateway answers it when a caller's rate limit or quota runs out, often with a Retry-After header saying when to try again. Read: [How do you stop one partner's bug from starving the others?](/sessions/uneven-load-lab/02-api-gateway) in Uneven load and the L7 proxy lab.

**502, 503 and 504.** The errors a proxy or balancer sends when the server behind it can't answer. 502 Bad Gateway: an invalid response or none, as when the connection is refused or reset. 503 Service Unavailable: the request can't be taken now, said by an overloaded backend or by a proxy with no backend to send to. 504 Gateway Timeout: the upstream deadline passed. The same code can come from either side, so logs must say which. Read: [What does an L7 proxy do with every request?](/sessions/uneven-load-lab/08-inside-the-proxy) in Uneven load and the L7 proxy lab.

## A

**A record.** An address record: a name and an IPv4 address (AAAA holds an IPv6 one). It holds whatever you typed, so it goes stale when the server's address changes. It is not short for alias. Read: [How do you point a name at a balancer whose IPs keep changing?](/sessions/dns-load-balancing/06-alias-records) in DNS as a load balancer.

**ACID.** The four guarantees of a database transaction: atomic (all changes happen or none), consistent (data obeys its rules), isolated (concurrent transactions are kept apart, how strictly set by the isolation level) and durable (once committed, the change survives a crash). Read: [Why does every fix in system design create a new problem?](/sessions/network-fundamentals/01-new-problems) in Network fundamentals; [What survives if the whole server is destroyed?](/sessions/replication-cap-quorums/04-destroyed-server) in Replication, CAP and quorums.

**Acknowledgement (ACK).** TCP's number meaning "I have every byte before this one; send me this one next." It says the receiver's TCP has the bytes, not that the program has acted on them. In replication, an ack is a replica's reply that it has the write. Read: [How does the server know where your request ends?](/sessions/network-fundamentals/05-where-requests-end) in Network fundamentals; [How does the receiver know which bytes went missing?](/sessions/application-layer/01-missing-bytes) in Application layer protocols; [How many replicas should confirm a write?](/sessions/replication-cap-quorums/07-confirm-a-write) in Replication, CAP and quorums.

**Active-passive and active-active.** Active-passive: one region serves while a standby region waits, taking over only when the first fails. Active-active: both regions serve all the time, so a failure moves only the failed region's users, onto a region that is already warm. Read: [Why keep a standby copy in a second region?](/sessions/failover-and-layers/01-standby-region) in Region failover and balancers at every layer.

**Active requests.** Envoy's name for in-flight requests. See In-flight request. Read: [Why does the slow server hold four times as many requests?](/sessions/uneven-load-lab/04-in-flight) in Uneven load and the L7 proxy lab.

**Adaptive bitrate streaming (ABR).** The player measures how fast each segment downloads and picks the rung (quality) of the next segment to match. The player decides, not the server, which is how video keeps playing when the connection speed changes. The first segment has no measurement yet, so players start on a low or default rung, and if no rung fits, the lowest still plays. Read: [Why cut every film into short pieces?](/sessions/video-streaming/03-cut-into-segments) in Case study: video streaming.

**ALB (Application Load Balancer).** AWS's layer 7 balancer. It ends TLS, reads each HTTP request, sends it to a target group by listener rule, and picks a server there, by round robin unless set otherwise. It is a set of nodes, at least one in each availability zone it uses, which AWS adds and replaces, so its addresses change and clients must reach it by name. Read: [Why does one server drown when round robin is fair?](/sessions/dns-load-balancing/01-fair-but-slow) and [How do you point a name at a balancer whose IPs keep changing?](/sessions/dns-load-balancing/06-alias-records) in DNS as a load balancer; [How does a layer 7 balancer split one connection's requests?](/sessions/failover-and-layers/09-per-request) in Region failover and balancers at every layer.

**Alias record.** Route 53's own extension to DNS: it stores a target, such as an ALB, and answers each query with the target's current addresses as plain A records. It works at the zone apex, is free for AWS targets, takes the target's TTL (60 seconds for a balancer), and looks like an A record in `dig`. Read: [How do you point a name at a balancer whose IPs keep changing?](/sessions/dns-load-balancing/06-alias-records) in DNS as a load balancer.

**Ambiguous output.** The lecturer's name for a quiet partial failure: one step succeeds and another fails, though both were meant to happen, such as a debit that commits while the reply to the phone is lost. From the caller's side, "done, reply lost" looks exactly like "never arrived". Read: [Why can one tap on Pay charge you twice?](/sessions/network-fundamentals/02-pay-twice) in Network fundamentals.

**Anycast.** One IP address announced from many sites at once over BGP. Each router keeps its best route, so routing, not the server, decides which site a packet reaches, usually a nearby one. Root and TLD servers, managed DNS, public resolvers, CDNs and AWS Global Accelerator use it. It doesn't see load, and a route change can break a long-lived connection. Read: [How can one IP address answer from a hundred cities?](/sessions/dns-load-balancing/05-anycast-routing) in DNS as a load balancer; [How does a resolver find amazon.com's address?](/sessions/application-layer/04-dns-hierarchy) in Application layer protocols; [When is a CDN worth paying for?](/sessions/caching-sharding/02-cdn-worth-it) in Caching and sharding.

**API gateway.** A service in front of the load balancer that checks every call against who sent it: it identifies the caller by API key and a credential such as a JWT, looks up its plan, counts the call and refuses extras with 429. Amazon API Gateway and Kong are examples. Read: [How do you stop one partner's bug from starving the others?](/sessions/uneven-load-lab/02-api-gateway) in Uneven load and the L7 proxy lab.

**API key.** A string a caller sends with every call that says which caller and plan the call counts against. It identifies the caller; a signed credential such as a JWT proves who it is. Read: [How do you stop one partner's bug from starving the others?](/sessions/uneven-load-lab/02-api-gateway) in Uneven load and the L7 proxy lab.

**Application layer.** The top layer, where programs' own protocols live, such as HTTP. In the OSI numbering it is layer 7. Read: [What is the journey of a request from your laptop to a server?](/sessions/network-fundamentals/03-request-journey) in Network fundamentals.

**ARP (Address Resolution Protocol).** How a device finds the MAC address that goes with an IP address on its own link, usually its default gateway's. Read: [Why does the MAC address change at every hop?](/sessions/network-fundamentals/07-mac-per-hop) in Network fundamentals.

**Arrival rate (λ).** How many requests reach a server each second. Read: [Why does the slow server hold four times as many requests?](/sessions/uneven-load-lab/04-in-flight) in Uneven load and the L7 proxy lab.

**ASN (autonomous system number).** The ID of a network on the internet, roughly your internet provider. Read: [What does Hotstar do when a CDN or a server struggles?](/sessions/video-streaming/10-steer-between-cdns) in Case study: video streaming.

**Asynchronous replication.** The leader confirms a write without waiting for any follower and copies it to them afterwards. It is the fastest option, but an acknowledged write is lost if the leader's disk is lost, or if a follower that never got it becomes the new leader. Followers that copy in batches on a timer are this policy too: a longer gap widens both the stale window and how many confirmed writes a leader crash can lose. Read: [How many replicas should confirm a write?](/sessions/replication-cap-quorums/07-confirm-a-write) in Replication, CAP and quorums.

**Atomic counter.** A counter whose every add or subtract looks indivisible to other threads, so two requests changing it at once can't lose an update. Read: [What does an L7 proxy do with every request?](/sessions/uneven-load-lab/08-inside-the-proxy) in Uneven load and the L7 proxy lab.

**Authoritative server.** A DNS server that holds a zone's records and gives the final answer for names in it, as opposed to a resolver passing on a cached copy. Read: [How does a resolver find amazon.com's address?](/sessions/application-layer/04-dns-hierarchy) in Application layer protocols.

**Availability (CAP).** Every request that reaches a server that has not failed gets a real answer, not an error. The answer may be stale, and the definition sets no deadline, but the answer must come even if the partition never heals, so a server that waits for the heal before replying is not available. Read: [Why can't replicas be fresh, fast and always answering?](/sessions/replication-cap-quorums/05-fresh-fast-available#what-cap-says-precisely) in Replication, CAP and quorums.

**Availability zone (AZ).** One or more data centres inside an AWS region, with their own power and network, named with a letter such as us-east-1a. Every region has at least three. Servers spread over zones survive a power cut in one, not a bad configuration the whole region shares. Read: [Why keep a standby copy in a second region?](/sessions/failover-and-layers/01-standby-region) in Region failover and balancers at every layer.

**AWS Global Accelerator.** Two static anycast IPv4 addresses, announced from AWS's edge locations, in front of load balancers or servers in one region or several. Each new connection goes to a healthy endpoint with no new DNS answer, so a partner can allow-list two addresses that never change, and a regional failover skips the resolver TTL clock. Read: [How can one IP address answer from a hundred cities?](/sessions/dns-load-balancing/05-anycast-routing) in DNS as a load balancer; [Why do shoppers still get errors after Route 53 fails over?](/sessions/failover-and-layers/03-failover-delay) in Region failover and balancers at every layer; [What address should a partner's firewall allow?](/sessions/uneven-load-lab/03-partner-allow-list) in Uneven load and the L7 proxy lab.

## B

**Back-of-the-envelope estimate.** A rough calculation with hard-rounded numbers and written-down assumptions, worked in powers of ten, to size traffic, storage or bandwidth before designing anything. Read: [How many servers does a delivery app need?](/basics#how-many-servers-does-a-delivery-app-need) in Basics; [How much traffic does one IPL match generate?](/sessions/video-streaming/09-ipl-traffic) in Case study: video streaming.

**Bandwidth.** The most data a network link can carry per second, usually quoted in bits; divide by 8 for bytes. It sets how long a transfer takes, not how big one piece may be. Read: [Why does a fast server still feel slow?](/basics#why-does-a-fast-server-still-feel-slow) in Basics; [Why does your request get cut into pieces?](/sessions/network-fundamentals/04-cut-into-pieces) in Network fundamentals.

**BGP (Border Gateway Protocol).** How networks tell each other which address blocks they can deliver to. A router that hears several routes to one block keeps one, by its operator's policy first and then usually the route that crosses the fewest networks. Anycast is built on it. Read: [How can one IP address answer from a hundred cities?](/sessions/dns-load-balancing/05-anycast-routing) in DNS as a load balancer.

**Binary framing.** HTTP/2 cuts every message into binary frames, each starting with the same 9-byte header that names its stream, instead of sending plain text. That is what lets many requests share one connection. Read: [How does HTTP/2 send a whole page over one connection?](/sessions/application-layer/07-http2-one-connection) in Application layer protocols.

**Bitrate.** How many bits per second the compressed video uses. A connection that can't sustain it falls behind, and playback stalls. Read: [Why is video harder to serve than JSON?](/sessions/video-streaming/01-why-video-is-hard) in Case study: video streaming.

**Bitrate ladder.** The set of versions a platform keeps of each video. Each version, a rung, is a resolution, a bitrate and a codec; two rungs can share a resolution. A film's rungs are made once, after upload, by transcoding. In the class's design the upload's resolution is the ceiling, since a higher rung adds pixels, not detail; some platforms upscale with AI anyway. Read: [Why store every film in several qualities?](/sessions/video-streaming/02-quality-ladder) in Case study: video streaming.

**Blocking playlist reload.** In Low-Latency HLS, the player asks for a playlist that includes a part that doesn't exist yet, and the server holds the request until it does, so nobody polls blindly. Read: [How do you stream a match that hasn't happened yet?](/sessions/video-streaming/08-live-streaming) in Case study: video streaming.

**Blue-green deployment.** Two full environments, the current one (blue) and the new one (green). Traffic moves from blue to green, for example by Route 53 weights from 100/0 to 0/100, and blue keeps running so you can move back. A rollback by DNS still waits for cached answers. Read: [Why doesn't a 90/10 weight split requests 90/10?](/sessions/failover-and-layers/04-weighted-split) in Region failover and balancers at every layer.

**Broadcast address.** The last address on a network, which reaches every device on it. It and the network's own address can't go to a device, which is why usable hosts are 2^(host bits) minus 2. Read: [Why is your laptop's IP not the one websites see?](/sessions/network-fundamentals/09-private-addresses) in Network fundamentals.

**Buffer pool.** The RAM where a database keeps table and index pages, so lookups can skip the disk. Read: [Where should a streaming platform store its data?](/sessions/video-streaming/04-where-video-lives) in Case study: video streaming.

**Buffer (video player).** The segments the player has downloaded but not yet shown. It absorbs short drops in connection speed. Read: [Why cut every film into short pieces?](/sessions/video-streaming/03-cut-into-segments) in Case study: video streaming.

## C

**Cache.** A second copy of data kept somewhere faster or closer than the original, so reads take less time. Read: [Why keep the menu in RAM?](/basics#why-keep-the-menu-in-ram) in Basics; [Where can a copy of the data live?](/sessions/caching-sharding/01-where-copies-live) in Caching and sharding.

**Cache-aside (lazy loading).** The app does all the work. To read, it asks the cache; on a miss it reads the database, stores the answer in the cache and returns it. To write, it updates the database, then deletes the cached key. Read: [Can another server see what this server cached?](/sessions/caching-sharding/03-shared-or-local#the-read-path-and-the-write-the-class-left-out) in Caching and sharding.

**Cache hit and cache miss.** A hit means the cache had the answer. A miss means it had nothing usable, absent or expired; what happens next is up to the app, which in cache-aside reads the database and fills the cache. Read: [Can another server see what this server cached?](/sessions/caching-sharding/03-shared-or-local#the-read-path-and-the-write-the-class-left-out) in Caching and sharding.

**Cache key.** The name a cache files a copy under. For a CDN it is usually the full URL, plus any headers or cookies you add, and every request with the same key gets the same copy. Read: [When is a CDN worth paying for?](/sessions/caching-sharding/02-cdn-worth-it) in Caching and sharding; [How much traffic does one IPL match generate?](/sessions/video-streaming/09-ipl-traffic) in Case study: video streaming.

**Cache stampede (thundering herd).** A hot key expires, and every request that arrives before someone refills it misses and asks the database the same question at once. Request coalescing, leases and serving the old copy while one request rebuilds all prevent it. Read: [What happens when a thousand requests miss at once?](/sessions/caching-sharding/07-stampede) in Caching and sharding.

**Canary release.** A new version goes to a small share first, and to everyone only once it has proved itself. A Route 53 weight gives it a share of lookups, not of users or requests; an ALB listener rule gives it a share of requests; a feature flag on a hash of the user ID gives it a stable group of users. Read: [Why keep GoDaddy and move only your DNS to Route 53?](/sessions/dns-load-balancing/07-move-only-dns) in DNS as a load balancer; [Why doesn't a 90/10 weight split requests 90/10?](/sessions/failover-and-layers/04-weighted-split) in Region failover and balancers at every layer.

**Candidate (ICE).** One address a phone might be reached at: its own address on the local network (host), its public address as a STUN server saw it (server-reflexive), or an address on a TURN server (relayed). Read: [How does a call find a working path between two phones?](/sessions/scaling-consistent-hashing/03-call-setup) in WebRTC, scaling and consistent hashing.

**Candidate (Raft).** A follower whose election timeout ran out with no word from the leader, now asking the other servers for votes to become leader. Read: [Who picks the new leader when the old one crashes?](/sessions/replication-cap-quorums/09-new-leader) in Replication, CAP and quorums.

**CAP theorem.** When messages between servers can be lost, no system can guarantee both consistency (every read behaves as if there were one copy) and availability (every working server answers). Partitions can't be ruled out, so the real choice is what each piece of data does during one: refuse on the cut-off side (C, called CP) or answer from it (A, called AP). With no partition a system can be both; the price then is latency, as PACELC says. Read: [Why can't replicas be fresh, fast and always answering?](/sessions/replication-cap-quorums/05-fresh-fast-available#what-cap-says-precisely) in Replication, CAP and quorums.

**Capacity (server).** How many requests a second a server can finish: worker slots ÷ service time. 20 slots at 200 ms finish 100 a second. Read: [What happens when requests arrive faster than a server finishes?](/sessions/uneven-load-lab/05-queues-grow) in Uneven load and the L7 proxy lab.

**Cardinality.** The number of distinct values a key takes in your data. Every row with the same value lands on the same shard, so cardinality caps how many shards can hold any data: a day-of-week key fills at most 7. High cardinality alone doesn't stop a few values from holding most rows. Read: [How do you split a database that outgrew one machine?](/sessions/caching-sharding/09-split-by-what) in Caching and sharding.

**Carrier-grade NAT.** An ISP puts many customers behind one more translating router of its own, so even a home router's outside address, or a phone's mobile-data address, may not be public. Read: [Why is your laptop's IP not the one websites see?](/sessions/network-fundamentals/09-private-addresses) in Network fundamentals.

**Catchment.** The networks whose best route leads to one anycast site. It stays the same however busy the site gets, and changes only when routes do. Read: [How can one IP address answer from a hundred cities?](/sessions/dns-load-balancing/05-anycast-routing) in DNS as a load balancer.

**CDN (content delivery network).** A network of servers in many cities that keeps copies of your content near users. The server a user talks to is an edge; your own servers are the origin. A CDN is a cache you rent, never the only copy. Read: [When is a CDN worth paying for?](/sessions/caching-sharding/02-cdn-worth-it) in Caching and sharding; [Where should a streaming platform store its data?](/sessions/video-streaming/04-where-video-lives) in Case study: video streaming.

**Celebrity problem.** One key, such as a famous account, draws far more traffic than the rest, so its shard runs hot. See Hot shard. Read: [What still breaks after you pick a good shard key?](/sessions/replication-cap-quorums/01-what-sharding-breaks) in Replication, CAP and quorums.

**Chunk (video).** The lecturer's word for a video segment. See Segment (video). Read: [Why cut every film into short pieces?](/sessions/video-streaming/03-cut-into-segments) in Case study: video streaming.

**Chunked transfer encoding.** An HTTP/1.1 body sent as chunks, each carrying its own size, with a zero-size chunk at the end, for a body whose size isn't known when sending starts. Read: [Why does one slow file hold up a whole page on HTTP/1.1?](/sessions/application-layer/06-http1-blocking) in Application layer protocols.

**CIDR block.** An address prefix written with its length, such as 198.51.100.0/24: the first 24 bits are fixed, so it covers 256 addresses. Classic firewalls and security groups match addresses or CIDR blocks, never names. Read: [What address should a partner's firewall allow?](/sessions/uneven-load-lab/03-partner-allow-list) in Uneven load and the L7 proxy lab.

**Client.** A program that asks for something. It is a role in one exchange, not a kind of machine. Read: [What happens when you tap "Place order"?](/basics#what-happens-when-you-tap-place-order) in Basics.

**Closed and open load models.** A closed load test has a fixed number of users, each waiting for its reply before sending again, so it sends less exactly when the system slows. An open test sends requests at a set rate whatever happened to the earlier ones, as real users arrive. Compare balancing policies with an open test. Read: [How do you know one balancing policy really beats another?](/sessions/uneven-load-lab/10-fair-comparison) in Uneven load and the L7 proxy lab.

**CNAME.** A DNS record that says "this name is an alias; ask about that one instead". The resolver then starts again with the target name. Read: [How does a resolver find amazon.com's address?](/sessions/application-layer/04-dns-hierarchy) in Application layer protocols.

**Codec.** The method that compresses video for storing and sending, such as H.264, VP9 or AV1: an encoder compresses, and a decoder on the viewer's device rebuilds the frames. It is different from the container (MP4, TS) that holds the encoded data. Read: [Why store every film in several qualities?](/sessions/video-streaming/02-quality-ladder) in Case study: video streaming; [How does a call find a working path between two phones?](/sessions/scaling-consistent-hashing/03-call-setup) in WebRTC, scaling and consistent hashing.

**Cohort.** A group of viewers with the same network (ASN), country, state, city and user type. JioHotstar scores each CDN for each cohort and shifts the cohort's share of traffic between CDNs during a match. Read: [What does Hotstar do when a CDN or a server struggles?](/sessions/video-streaming/10-steer-between-cdns) in Case study: video streaming.

**Cold start.** A freshly started server runs slower than usual for a while, with empty caches and a runtime still warming up. It is not the pipeline filling, which happens on a warm server too. Read: [What happens when requests arrive faster than a server finishes?](/sessions/uneven-load-lab/05-queues-grow) and [How can a server pass its health check and still fail searches?](/sessions/uneven-load-lab/09-ready-but-failing) in Uneven load and the L7 proxy lab.

**Collision.** Two inputs landing on the same hash output. With many inputs and few outputs it is normal: a good hash function spreads inputs evenly rather than avoiding collisions. Read: [How does a hash ring keep most users in place?](/sessions/scaling-consistent-hashing/08-hash-ring#what-makes-a-hash-function-good) in WebRTC, scaling and consistent hashing.

**Committed (Raft).** An entry from the current leader's term that a majority of all the servers, the leader included, have stored. Only then does the leader tell the app the write succeeded. Read: [Can a follower that missed a confirmed write become leader?](/sessions/replication-cap-quorums/10-missed-write) in Replication, CAP and quorums.

**Conflict (replication).** A record changed differently on each side of a partition, or two writes that together break a rule, such as two bookings for one berth. Nobody notices until the link heals and the copies compare. The fixes are to merge the changes, keep the last write, or hand it to the business, such as a refund. Read: [Which features can live with a stale answer?](/sessions/replication-cap-quorums/06-per-feature) in Replication, CAP and quorums.

**Connection ID.** A label on every QUIC packet, chosen by the side that receives it, so that side can find the connection even after the phone's address changes, as when it moves from Wi-Fi to mobile data. Read: [How does QUIC start faster and survive a network switch?](/sessions/application-layer/09-quic-setup-migration) in Application layer protocols.

**Connection table.** A layer 4 balancer's record of which backend it picked for each connection, one row per connection, so every later packet of that connection reaches the same backend. Read: [Why does a layer 4 balancer send all 20 searches to one server?](/sessions/failover-and-layers/08-per-connection) in Region failover and balancers at every layer.

**Connectivity check.** In WebRTC, a small STUN request sent from one phone's candidate straight to the other's, to test whether that pair of addresses works. Read: [How does a call find a working path between two phones?](/sessions/scaling-consistent-hashing/03-call-setup) in WebRTC, scaling and consistent hashing.

**Consensus.** Getting a group of servers to agree on a value, with no outside judge and some of them failing. Raft and Paxos are the best-known algorithms; Raft splits the job into leader election, log replication and safety. Read: [Can a follower that missed a confirmed write become leader?](/sessions/replication-cap-quorums/10-missed-write) in Replication, CAP and quorums.

**Consistency (CAP).** Every read behaves as if there were a single copy: once a write completes, no later read returns anything older, and once any read has returned the new value, no later read returns the old one. The formal name is linearizability; Gilbert and Lynch call it atomic consistency, and strong consistency usually means the same. It is not the C of ACID, which means the data obeys its rules. Read: [Why can't replicas be fresh, fast and always answering?](/sessions/replication-cap-quorums/05-fresh-fast-available#what-cap-says-precisely) in Replication, CAP and quorums.

**Consistency (immediate and eventual).** Immediate (strong) consistency means that once a write is confirmed, every later read returns it or something newer, wherever the read lands. Eventual consistency means copies may lag, but once writes stop and the copies can reach each other, they all catch up, with no promised deadline. Read: [Why did the app show the old price?](/sessions/caching-sharding/05-stale-price) in Caching and sharding; [Why can't replicas be fresh, fast and always answering?](/sessions/replication-cap-quorums/05-fresh-fast-available) in Replication, CAP and quorums.

**Consistent hashing.** Servers and keys are hashed onto the same range, drawn as a ring, and each key belongs to the first server position at or after its hash. When a server joins, the only keys that move are keys moving to it; when one leaves, only its keys move. With well-spread positions, adding a machine to N moves about 1/(N + 1) of the keys. Read: [How does a hash ring keep most users in place?](/sessions/scaling-consistent-hashing/08-hash-ring) and [What can virtual nodes still get wrong?](/sessions/scaling-consistent-hashing/10-vnode-limits#what-makes-hashing-consistent) in WebRTC, scaling and consistent hashing.

**Container (video).** The file that holds the encoded video, the audio and the timing that keeps them together, such as MP4 or a TS file. MP4 is a container, not a codec. Read: [Why store every film in several qualities?](/sessions/video-streaming/02-quality-ladder) in Case study: video streaming.

**Content-Length.** An HTTP header giving the body's size in bytes, so the receiver knows where a message ends on TCP's byte stream. It counts the body only, not the request line or headers. Read: [How does the server know where your request ends?](/sessions/network-fundamentals/05-where-requests-end) in Network fundamentals; [Why does one slow file hold up a whole page on HTTP/1.1?](/sessions/application-layer/06-http1-blocking) in Application layer protocols.

**Content Steering.** An HLS mechanism for switching CDNs: the master playlist offers each rung once per pathway, say one per CDN, and names a steering server whose small manifest ranks the pathways for the player. Read: [What does Hotstar do when a CDN or a server struggles?](/sessions/video-streaming/10-steer-between-cdns) in Case study: video streaming.

**Cookie.** A small token, about 4 KB, that a browser stores and sends with every matching request to the site that set it, until it expires. A login token usually lives here. Read: [Where can a copy of the data live?](/sessions/caching-sharding/01-where-copies-live) in Caching and sharding.

**Coordinated omission.** A closed load test sends less when the system slows, so the slow moments go missing from its numbers. Gil Tene's term. See Closed and open load models. Read: [How do you know one balancing policy really beats another?](/sessions/uneven-load-lab/10-fair-comparison) in Uneven load and the L7 proxy lab.

**Coordination service.** A small replicated store, such as ZooKeeper or etcd, whose job is to agree on facts like "who leads this shard". Servers that want to lead race to claim one record, and the winner leads while it keeps renewing its claim. It moves the election rather than removing it: the service itself elects a leader and agrees by majority, with Raft in etcd and Zab in ZooKeeper. Read: [Who picks the new leader when the old one crashes?](/sessions/replication-cap-quorums/09-new-leader) in Replication, CAP and quorums.

**Coordinator.** A server that sends one request to several others and gathers their replies. In two-phase commit it runs the prepare and commit rounds; in a quorum system it sends each read or write to the replicas and combines their answers. Read: [Why did the app show the old price?](/sessions/caching-sharding/05-stale-price) in Caching and sharding; [How many replicas must a read ask to see the latest write?](/sessions/replication-cap-quorums/08-read-quorums) in Replication, CAP and quorums.

**Core (of the internet).** The mesh of routers run by internet service providers (ISPs), the companies that carry traffic between the internet's edges. Read: [What is the journey of a request from your laptop to a server?](/sessions/network-fundamentals/03-request-journey) in Network fundamentals.

**CP and AP.** What one operation or setup does during a partition. CP refuses on the cut-off side to stay consistent; AP answers from it, possibly stale, or for writes accepts them and sorts out conflicts later. The label belongs to an API, not a whole company. Read: [Why can't replicas be fresh, fast and always answering?](/sessions/replication-cap-quorums/05-fresh-fast-available#what-cap-says-precisely) and [Which features can live with a stale answer?](/sessions/replication-cap-quorums/06-per-feature) in Replication, CAP and quorums.

**Cron job.** A task that runs on a timer, such as a job that rebuilds a cached leaderboard every 15 minutes. Read: [What happens when a thousand requests miss at once?](/sessions/caching-sharding/07-stampede) in Caching and sharding.

**Cross-zone load balancing.** Whether each balancer node spreads its traffic over the targets in every availability zone (on) or only over those in its own zone (off). With it off, an even split across nodes turns uneven across servers when zones hold different numbers of them. Read: [How do you point a name at a balancer whose IPs keep changing?](/sessions/dns-load-balancing/06-alias-records) in DNS as a load balancer; [Why can load still be uneven at every layer?](/sessions/failover-and-layers/10-still-uneven) in Region failover and balancers at every layer.

**Cumulative ACK.** A TCP acknowledgement names the first byte still missing, so one number confirms everything before it. While a gap exists, the receiver keeps repeating that number. Read: [How does the server know where your request ends?](/sessions/network-fundamentals/05-where-requests-end) in Network fundamentals; [How does the receiver know which bytes went missing?](/sessions/application-layer/01-missing-bytes) in Application layer protocols.

## D

**DASH (Dynamic Adaptive Streaming over HTTP).** An ISO standard that works like HLS: segments over plain HTTP, described by an XML manifest called an MPD (Media Presentation Description). Read: [How does the player know which piece to fetch next?](/sessions/video-streaming/05-hls-playlists) in Case study: video streaming.

**Data link layer.** The layer that moves a packet to the next device on the same link, wrapped in a frame addressed by MAC addresses: Ethernet or Wi-Fi. It is layer 2. Read: [Why does the MAC address change at every hop?](/sessions/network-fundamentals/07-mac-per-hop) in Network fundamentals.

**Data residency.** Rules on where data may be stored or processed, such as RBI's rule that payment data be stored only on systems in India. DNS routing steers users but can't enforce it; where the database and the servers that read it run does. India's term is data localisation. Read: [Which Route 53 routing policy fits which job?](/sessions/failover-and-layers/05-routing-policies) in Region failover and balancers at every layer.

**Datagram.** One self-contained message, the unit UDP sends, with no connection behind it. Read: [Why does one lost packet freeze a video call?](/sessions/application-layer/02-video-call-freeze) in Application layer protocols.

**Default gateway.** The router a device sends everything to that isn't on its own local network. Read: [How does a packet find a server it has never heard of?](/sessions/network-fundamentals/06-hop-by-hop) in Network fundamentals.

**Delegation (DNS).** A zone's owner hands part of its namespace to other servers, and authority stops at that cut. A referral is the parent pointing a resolver at those servers. Read: [How does a resolver find amazon.com's address?](/sessions/application-layer/04-dns-hierarchy) in Application layer protocols.

**Delegation set.** AWS's name for a hosted zone's four name servers. See Name server set. Read: [Why does Route 53 give every zone four name servers?](/sessions/dns-load-balancing/04-four-name-servers) in DNS as a load balancer.

**Destination rewriting.** A layer 4 balancer changes each packet's destination address and port to the chosen backend's, and remembers the choice in its connection table. It is NAT on the destination; a home router's NAT rewrites the source. Read: [Why does a layer 4 balancer send all 20 searches to one server?](/sessions/failover-and-layers/08-per-connection) in Region failover and balancers at every layer.

**DHCP (Dynamic Host Configuration Protocol).** The service that hands a device joining a network its address, subnet mask, default gateway and DNS servers, for a limited time called a lease. Read: [Why is your laptop's IP not the one websites see?](/sessions/network-fundamentals/09-private-addresses) in Network fundamentals.

**Distributed cache.** A shared cache split across several cache servers once it outgrows one machine, the same way you split a database. Read: [Can another server see what this server cached?](/sessions/caching-sharding/03-shared-or-local) in Caching and sharding.

**DNS (Domain Name System).** The system that turns a name like amazon.com into an IP address. A lookup tries caches first, ending at a resolver, which walks the root, TLD and authoritative servers when it has no copy. Read: [Where does the browser look for amazon.com's address first?](/sessions/application-layer/03-dns-caches) and [How does a resolver find amazon.com's address?](/sessions/application-layer/04-dns-hierarchy) in Application layer protocols.

**DNS geoproximity routing.** See Geoproximity routing. Read: [Which Route 53 routing policy fits which job?](/sessions/failover-and-layers/05-routing-policies) in Region failover and balancers at every layer; [What do you control when you buy a domain?](/sessions/application-layer/05-buying-a-domain) in Application layer protocols.

**DNS host.** Whoever runs your domain's authoritative servers. The registrar is often your DNS host too, but needn't be: moving DNS hosting means changing the name servers at the registrar, not transferring the domain. Read: [What do you control when you buy a domain?](/sessions/application-layer/05-buying-a-domain) in Application layer protocols; [Why keep GoDaddy and move only your DNS to Route 53?](/sessions/dns-load-balancing/07-move-only-dns) in DNS as a load balancer.

**DNS routing policy.** The rule a DNS host such as Route 53 uses to pick which record's value to return for each query: simple, failover, weighted, latency, geolocation (with a default record), geoproximity (with a bias) and a few more, combinable into a tree. Location-based policies see the resolver's address, not the user's, unless EDNS Client Subnet passes part of it on. Read: [What do you control when you buy a domain?](/sessions/application-layer/05-buying-a-domain) in Application layer protocols; [Which Route 53 routing policy fits which job?](/sessions/failover-and-layers/05-routing-policies) in Region failover and balancers at every layer.

**DNSSEC.** Signatures that let resolvers check a DNS answer is genuine. The registry holds a DS record pointing to the zone's signing key, so before moving DNS hosting, remove it: signing can't run at two hosts at once. Read: [Why keep GoDaddy and move only your DNS to Route 53?](/sessions/dns-load-balancing/07-move-only-dns) in DNS as a load balancer.

**Domino effect.** On a plain hash ring, a dead shard's whole arc goes to one neighbour, which may be overloaded and fail too, passing everything on to the next. Read: [What stops one dead shard from taking down the next?](/sessions/scaling-consistent-hashing/09-virtual-nodes) in WebRTC, scaling and consistent hashing.

**Don't Fragment (DF).** An IPv4 flag that forbids routers from splitting a packet. A router that can't fit such a packet on the next link drops it and reports back with an ICMP "fragmentation needed". See Path MTU discovery. Read: [How does a packet find a server it has never heard of?](/sessions/network-fundamentals/06-hop-by-hop) in Network fundamentals.

**Downsampling.** The lecturer's word for transcoding a video into lower rungs. See Transcoding. Read: [Why store every film in several qualities?](/sessions/video-streaming/02-quality-ladder) in Case study: video streaming.

**Dropped iteration.** A request a load generator was due to send but couldn't, because all its virtual users were busy. k6 counts it; it appears in no latency number, so flag the run. Read: [How do you know one balancing policy really beats another?](/sessions/uneven-load-lab/10-fair-comparison) in Uneven load and the L7 proxy lab.

**DTLS.** TLS adapted to UDP. Two WebRTC phones run a DTLS handshake over their working path, check each other's certificate against the fingerprint from signalling, and derive keys for SRTP. Read: [How does a call find a working path between two phones?](/sessions/scaling-consistent-hashing/03-call-setup) in WebRTC, scaling and consistent hashing.

**Duplicate ACK.** An ACK that repeats the number the sender last heard, carrying no data while the sender still has data out. Three of them trigger fast retransmit. Read: [How does the receiver know which bytes went missing?](/sessions/application-layer/01-missing-bytes) in Application layer protocols.

**Durability.** Once a database confirms a write or commits a transaction, the change survives a crash or a power cut. Losing an acknowledged write is a durability failure, separate from consistency. Read: [What survives if the whole server is destroyed?](/sessions/replication-cap-quorums/04-destroyed-server) and [How many replicas should confirm a write?](/sessions/replication-cap-quorums/07-confirm-a-write) in Replication, CAP and quorums.

## E

**ECMP (equal-cost multipath).** A router with several equally good paths to an address uses them all. It hashes each packet's flow, so every packet of one connection takes the same path and arrives in order; a few heavy flows can still hash onto one path. Read: [How do routers share traffic across equal paths?](/sessions/failover-and-layers/07-ecmp-paths) in Region failover and balancers at every layer.

**Edge (CDN).** The CDN server a user actually talks to, near them. Read: [When is a CDN worth paying for?](/sessions/caching-sharding/02-cdn-worth-it) in Caching and sharding.

**Edge (of the internet).** Where hosts live, in small local networks such as a home, a hostel floor or an office, each joined to the rest through a router. Read: [What is the journey of a request from your laptop to a server?](/sessions/network-fundamentals/03-request-journey) in Network fundamentals.

**EDNS Client Subnet.** A DNS option that lets a resolver pass on a shortened form of the user's address, so a location-based answer can match the user rather than the resolver. Read: [What do you control when you buy a domain?](/sessions/application-layer/05-buying-a-domain) in Application layer protocols.

**Egress.** Data sent from the cloud out to the internet, billed per gigabyte. It is one reason viewers don't stream straight from object storage. Read: [Where should a streaming platform store its data?](/sessions/video-streaming/04-where-video-lives) in Case study: video streaming.

**Elastic IP address.** A public IPv4 address allocated in your own AWS account, which you keep even if you rebuild what uses it. An NLB can use them, so a partner's allow list never has to change. Read: [What address should a partner's firewall allow?](/sessions/uneven-load-lab/03-partner-allow-list) in Uneven load and the L7 proxy lab.

**Election timeout.** How long a Raft follower waits without a message from the leader before it becomes a candidate. Each follower picks it at random from a range, so two rarely stand at once, and restarts it with every message from the leader. Read: [Who picks the new leader when the old one crashes?](/sessions/replication-cap-quorums/09-new-leader) in Replication, CAP and quorums.

**Encapsulation.** Each layer treats everything above it as data and puts its own header around it, so the request is wrapped again at every layer on the way down. Read: [Why does the MAC address change at every hop?](/sessions/network-fundamentals/07-mac-per-hop) in Network fundamentals.

**Ephemeral port.** A short-lived source port the operating system picks from its range for each new outgoing connection. Read: [Why does your request get cut into pieces?](/sessions/network-fundamentals/04-cut-into-pieces) in Network fundamentals.

**EtherType.** A field in the Ethernet header saying what the frame carries, such as 0x0800 for an IPv4 packet. Read: [Why does the MAC address change at every hop?](/sessions/network-fundamentals/07-mac-per-hop) in Network fundamentals.

**Evaluate Target Health.** A setting on a Route 53 alias record: Route 53 judges the alias by the health of the balancer it points at, taken from the ALB's own view of its targets. Every target group needs at least one healthy target, so a dead orders group can fail searches over too. Read: [How does Route 53 learn that a whole region is down?](/sessions/failover-and-layers/02-region-down) in Region failover and balancers at every layer.

**Eventual consistency.** See Consistency (immediate and eventual). Read: [Why did the app show the old price?](/sessions/caching-sharding/05-stale-price) in Caching and sharding.

**Eviction.** Removing entries from a full cache to make room; the eviction policy, such as LRU or LFU, decides which go. Only a new key arriving at a full cache forces one. Read: [What do you throw out when the cache is full?](/sessions/caching-sharding/04-the-cache-is-full-what-do) in Caching and sharding.

**Exponential backoff.** Retrying with a wait that roughly doubles each time. Real clients add jitter, a small random delay, so thousands of them don't retry in the same instant. Read: [Why did the app show the old price?](/sessions/caching-sharding/05-stale-price) in Caching and sharding.

## F

**Fail open.** When every target fails its health checks, an ALB sends requests to all of them anyway, in case the checks are what's broken; Envoy's panic threshold does the same. With crashed servers it only produces errors. Read: [How does Route 53 learn that a whole region is down?](/sessions/failover-and-layers/02-region-down) in Region failover and balancers at every layer; [How can a server pass its health check and still fail searches?](/sessions/uneven-load-lab/09-ready-but-failing) in Uneven load and the L7 proxy lab.

**Failover alias records.** Two Route 53 alias records for one name, a primary and a secondary, each pointing at one region's balancer. Route 53 answers with the primary while it is healthy and with the secondary only when it isn't; if both are unhealthy, with the primary. Read: [Why keep a standby copy in a second region?](/sessions/failover-and-layers/01-standby-region) and [How does Route 53 learn that a whole region is down?](/sessions/failover-and-layers/02-region-down) in Region failover and balancers at every layer.

**Fan-out and scatter-gather.** A request that has to touch more than one shard is a fan-out; a query that asks many shards and merges their results is a scatter-gather. When it needs every reply, it is only as fast as the slowest shard. Read: [Which key avoids asking every shard?](/sessions/caching-sharding/10-avoid-fan-out) in Caching and sharding.

**Fast retransmit.** TCP resends a segment as soon as three duplicate ACKs arrive, instead of waiting for its retransmission timer to run out. Read: [How does the receiver know which bytes went missing?](/sessions/application-layer/01-missing-bytes) in Application layer protocols.

**FCS (frame check sequence).** A 4-byte check over the whole frame, at its end, which the receiving card verifies. Read: [Why does the MAC address change at every hop?](/sessions/network-fundamentals/07-mac-per-hop) in Network fundamentals.

**FIN.** The TCP flag a side sends to close its direction of a connection. Like a SYN, it uses up one sequence number, so the other side can acknowledge it. Read: [How does the receiver know which bytes went missing?](/sessions/application-layer/01-missing-bytes) in Application layer protocols.

**Fingerprint.** A short hash that identifies a peer's encryption certificate. It travels in the WebRTC offer or answer, so the other phone can check the certificate during the DTLS handshake. Read: [How does a call find a working path between two phones?](/sessions/scaling-consistent-hashing/03-call-setup) in WebRTC, scaling and consistent hashing.

**Fixed window.** A rate limit that keeps one counter per caller per window, such as a second, reset when the window changes. It lets up to twice the limit through around a boundary. Read: [How do you stop one partner's bug from starving the others?](/sessions/uneven-load-lab/02-api-gateway) in Uneven load and the L7 proxy lab.

**Flow.** The packets of one connection, named by five values: the protocol and the source and destination addresses and ports. ECMP routers and layer 4 balancers hash them, so one flow keeps one path or one backend. Read: [How do routers share traffic across equal paths?](/sessions/failover-and-layers/07-ecmp-paths) in Region failover and balancers at every layer.

**Flow control (HTTP/2).** The receiver says how much data it is ready to take, so a fast sender can't flood it. HTTP/2 keeps a window for each stream and one for the whole connection, and the receiver adds room with WINDOW_UPDATE frames. Read: [How does HTTP/2 send a whole page over one connection?](/sessions/application-layer/07-http2-one-connection) in Application layer protocols.

**Follower.** A replica that copies the leader's writes in order and serves reads. See Leader-follower replication. Read: [What survives if the whole server is destroyed?](/sessions/replication-cap-quorums/04-destroyed-server) in Replication, CAP and quorums.

**Fragmentation.** Splitting an IPv4 packet into smaller packets, each with a copy of the IP header, because a link on the path has a smaller MTU. Fragments share an identification number, record a fragment offset in 8-byte units and set a more-fragments flag on all but the last; the destination puts them back together. Read: [How does a packet find a server it has never heard of?](/sessions/network-fundamentals/06-hop-by-hop) in Network fundamentals.

**Frame (data link).** The unit at layer 2: the packet plus a header naming the sending and receiving cards on this link (their MAC addresses) and an EtherType, with an FCS at the end. Read: [Why does the MAC address change at every hop?](/sessions/network-fundamentals/07-mac-per-hop) in Network fundamentals.

**Frame (HTTP/2).** The smallest unit HTTP/2 sends, starting with a 9-byte header that includes its stream ID. See Binary framing. Read: [How does HTTP/2 send a whole page over one connection?](/sessions/application-layer/07-http2-one-connection) in Application layer protocols.

**Frame (video).** One image in a video, a grid of pixels. Read: [Why is video harder to serve than JSON?](/sessions/video-streaming/01-why-video-is-hard) in Case study: video streaming.

**Frame (WebSocket).** The unit a WebSocket carries once the upgrade is done, with no per-message HTTP headers. The client masks every frame it sends; the server never does. Read: [How does a chat message reach the other phone?](/sessions/application-layer/10-chat-delivery) in Application layer protocols.

**Full duplex.** Both sides can send whenever they like over one connection, as on a WebSocket, instead of taking turns. Read: [How does a chat message reach the other phone?](/sessions/application-layer/10-chat-delivery) in Application layer protocols.

**Functional and non-functional requirements.** Functional requirements are the features and APIs, and whether each one reads data or changes it. Non-functional requirements say, per API, how fast, how available and how consistent it must be. Read: [Which features can live with a stale answer?](/sessions/replication-cap-quorums/06-per-feature) in Replication, CAP and quorums.

## G

**Garbage collection.** A language runtime, such as Java's or Go's, reclaiming memory the program no longer uses. Some of its phases pause the program, stalling every request in that process at once. Read: [What does P99 latency show that the average hides?](/sessions/dns-load-balancing/02-p99-latency) in DNS as a load balancer.

**Gateway.** The router a local network uses as its way out to the rest of the internet. Read: [What is the journey of a request from your laptop to a server?](/sessions/network-fundamentals/03-request-journey) in Network fundamentals.

**Geolocation routing.** A Route 53 policy that answers by where the query comes from, with rules per continent, country or US state; the smallest matching area wins while its record is healthy. Always add a default record: without one, a user who matches no rule gets no answer. Read: [Which Route 53 routing policy fits which job?](/sessions/failover-and-layers/05-routing-policies) in Region failover and balancers at every layer.

**Geoproximity routing.** A Route 53 policy that answers with the nearest resource by distance. A bias from -99 to 99 on each record grows or shrinks its area: Route 53 compares distance × (1 − bias ÷ 100), so borders can move a few cities at a time. Read: [Which Route 53 routing policy fits which job?](/sessions/failover-and-layers/05-routing-policies) in Region failover and balancers at every layer; [What do you control when you buy a domain?](/sessions/application-layer/05-buying-a-domain) in Application layer protocols.

**Global cache.** See Local cache and shared cache. Read: [Can another server see what this server cached?](/sessions/caching-sharding/03-shared-or-local) in Caching and sharding.

**Glue.** Addresses a parent zone sends along with a referral when the delegated name servers live inside the zone they serve, so the resolver can reach them without a circular lookup. Read: [How does a resolver find amazon.com's address?](/sessions/application-layer/04-dns-hierarchy) in Application layer protocols.

**gRPC.** Google's open-source RPC framework, the one the lecturer named. See RPC. Read: [Who picks the new leader when the old one crashes?](/sessions/replication-cap-quorums/09-new-leader) in Replication, CAP and quorums.

## H

**Hash function.** A function that takes any input and returns an output in a fixed, bounded range, the same output every time for the same input. A good one spreads inputs evenly over that range; collisions are normal. Read: [How does a hash ring keep most users in place?](/sessions/scaling-consistent-hashing/08-hash-ring#what-makes-a-hash-function-good) in WebRTC, scaling and consistent hashing.

**Hash ring.** The range of hash values drawn as a circle. Shards are hashed to positions on it, and a key belongs to the first position at or after its hash, wrapping past the end to the start; each shard owns the arc that ends at its position. Read: [How does a hash ring keep most users in place?](/sessions/scaling-consistent-hashing/08-hash-ring) in WebRTC, scaling and consistent hashing.

**Hash slots.** A fixed number of slots that every key hashes into, 16,384 in Redis Cluster, with a small table of which node owns which slot. Read: [Can another server see what this server cached?](/sessions/caching-sharding/03-shared-or-local) in Caching and sharding; [What can virtual nodes still get wrong?](/sessions/scaling-consistent-hashing/10-vnode-limits) in WebRTC, scaling and consistent hashing.

**Head-of-line blocking (HOL blocking).** One missing or slow item at the front of a queue holds up everything behind it, even items that are ready. In HTTP/1.1 a slow response holds up its connection (application-layer HOL); in TCP, so in HTTP/2, one lost packet holds up every stream (transport-layer HOL); in HTTP/3 only the streams whose bytes the packet carried wait. Read: [Why does one lost packet freeze a video call?](/sessions/application-layer/02-video-call-freeze), [Why does one slow file hold up a whole page on HTTP/1.1?](/sessions/application-layer/06-http1-blocking), [How does HTTP/2 send a whole page over one connection?](/sessions/application-layer/07-http2-one-connection) and [How does HTTP/3 stop one lost packet from stalling every stream?](/sessions/application-layer/08-http3-streams) in Application layer protocols.

**Headroom.** Spare capacity on every machine. Spreading load evenly doesn't create it, so add machines before shards fill up. To survive losing one of n servers, each must run at no more than (n − 1) ÷ n of its capacity: 67% for three. Read: [What can virtual nodes still get wrong?](/sessions/scaling-consistent-hashing/10-vnode-limits) in WebRTC, scaling and consistent hashing; [Why keep a standby copy in a second region?](/sessions/failover-and-layers/01-standby-region) in Region failover and balancers at every layer.

**Health check.** The load balancer sends each server a small test request on a schedule and stops sending traffic to one that fails a set number in a row. The other way round is a heartbeat, where each server reports in. A check proves only what it calls, so a readiness check should test what real requests need. Route 53 can run its own checks or, with Evaluate Target Health, read an ALB's. Read: [Why is adding app servers easy but splitting a database hard?](/sessions/scaling-consistent-hashing/06-stateless-or-stateful#how-does-the-load-balancer-know-who-is-alive) in WebRTC, scaling and consistent hashing; [How does Route 53 learn that a whole region is down?](/sessions/failover-and-layers/02-region-down) in Region failover and balancers at every layer; [How can a server pass its health check and still fail searches?](/sessions/uneven-load-lab/09-ready-but-failing) in Uneven load and the L7 proxy lab.

**Heartbeat.** A small message sent at a regular interval to say "I'm alive" or to report status. A Raft leader sends them to its followers, servers can send them to a load balancer, and video players send them with playback reports. Read: [Who picks the new leader when the old one crashes?](/sessions/replication-cap-quorums/09-new-leader) in Replication, CAP and quorums; [Why is adding app servers easy but splitting a database hard?](/sessions/scaling-consistent-hashing/06-stateless-or-stateful) in WebRTC, scaling and consistent hashing; [What does Hotstar do when a CDN or a server struggles?](/sessions/video-streaming/10-steer-between-cdns) in Case study: video streaming.

**Herding.** Many balancers, each counting only its own requests, all pick the same emptiest backend at once, which then becomes the busiest. Least requests at scale herds; two random choices herds far less. Read: [Why check two random servers instead of all of them?](/sessions/uneven-load-lab/07-two-choices) in Uneven load and the L7 proxy lab.

**Histogram (latency).** Counts of how many requests fell into each latency bucket. Percentiles can't be averaged, but histograms with the same buckets can be added across servers or minutes, and the percentile read from the total. Read: [What does P99 latency show that the average hides?](/sessions/dns-load-balancing/02-p99-latency) in DNS as a load balancer.

**HLS (HTTP Live Streaming).** Apple's streaming protocol: a master playlist lists the rungs, each rung's media playlist lists its segment addresses, and the segments are plain files fetched over HTTP. It serves films as well as live streams. Read: [How does the player know which piece to fetch next?](/sessions/video-streaming/05-hls-playlists) in Case study: video streaming.

**Hole punching.** Each phone behind a NAT sends a packet to the other's public address first. Its own outgoing packet creates a mapping in its NAT, so the other phone's packets arrive as replies instead of strangers. Read: [Why can't two phones just send each other packets?](/sessions/scaling-consistent-hashing/02-phone-to-phone) in WebRTC, scaling and consistent hashing.

**Horizontal scaling (scale out).** Adding machines and spreading the work across them. Something, usually a load balancer, then has to decide which machine gets each request; adding database machines also means copying or splitting the data. Read: [Should you buy a bigger server or add more servers?](/sessions/scaling-consistent-hashing/05-bigger-or-more) in WebRTC, scaling and consistent hashing.

**Host.** A device at either end of a conversation, sending or receiving data for itself: a laptop, a phone, a server. Read: [What is the journey of a request from your laptop to a server?](/sessions/network-fundamentals/03-request-journey) in Network fundamentals.

**Hosted zone.** Route 53's name for a zone: one domain's DNS records, "a file, not a server", which Route 53's servers read to answer. Route 53 gives each public hosted zone four name servers. It has nothing to do with an availability zone, and a private hosted zone answers only inside the VPCs you link it to. Read: [What do you control when you buy a domain?](/sessions/application-layer/05-buying-a-domain) in Application layer protocols; [What decides where a search goes before the load balancer?](/sessions/dns-load-balancing/03-before-the-balancer) and [Why does Route 53 give every zone four name servers?](/sessions/dns-load-balancing/04-four-name-servers) in DNS as a load balancer.

**Hot key.** One key that takes a large share of all reads. Its expiry is what sets off a cache stampede. Read: [What happens when a thousand requests miss at once?](/sessions/caching-sharding/07-stampede) in Caching and sharding.

**Hot set.** The data people actually read. A cache hurts most when the hot set is bigger than the cache. Read: [What do you throw out when the cache is full?](/sessions/caching-sharding/04-the-cache-is-full-what-do) in Caching and sharding.

**Hot shard.** One shard gets far more traffic than the others even though the data is spread evenly. Fixes are read replicas, caching the hot item, or splitting one hot write key into sub-keys. Read: [What still breaks after you pick a good shard key?](/sessions/replication-cap-quorums/01-what-sharding-breaks) in Replication, CAP and quorums; [How do you split a database that outgrew one machine?](/sessions/caching-sharding/09-split-by-what) in Caching and sharding.

**HPACK.** HTTP/2's header compression: a static table of 61 common header fields and a dynamic table of fields already sent on the connection, so a repeated header can shrink to a small number. Read: [How does HTTP/2 send a whole page over one connection?](/sessions/application-layer/07-http2-one-connection) in Application layer protocols.

**HTTP/1.1.** A text protocol that answers the requests on one connection one at a time, in order. Browsers open up to six connections per host to cope. Read: [Why does one slow file hold up a whole page on HTTP/1.1?](/sessions/application-layer/06-http1-blocking) in Application layer protocols.

**HTTP/2.** Sends many requests as interleaved streams of binary frames over one TCP connection. A single lost TCP packet still holds back every stream's bytes that arrive after it. Read: [How does HTTP/2 send a whole page over one connection?](/sessions/application-layer/07-http2-one-connection) in Application layer protocols.

**HTTP/3.** HTTP over QUIC, which runs on UDP. A lost packet holds back only the streams whose bytes it carried. Read: [How does HTTP/3 stop one lost packet from stalling every stream?](/sessions/application-layer/08-http3-streams) in Application layer protocols.

**HTTP cache.** The browser's own cache of files your server marked as reusable with the Cache-Control header, so they load from the device instead of being fetched again. Read: [Where can a copy of the data live?](/sessions/caching-sharding/01-where-copies-live) in Caching and sharding.

**HTTP message format.** An HTTP/1.1 request is a request line (method, target and version), header lines, a blank line and then the body. Every line up to and including the blank one ends with CRLF, carriage return and line feed. Read: [How does the server know where your request ends?](/sessions/network-fundamentals/05-where-requests-end) in Network fundamentals.

## I

**ICE (Interactive Connectivity Establishment).** WebRTC's procedure for finding a working path: pair local candidates with remote ones, drop pairs that can't work, test the rest in priority order with connectivity checks, and let the controlling phone nominate one that works. Read: [How does a call find a working path between two phones?](/sessions/scaling-consistent-hashing/03-call-setup) in WebRTC, scaling and consistent hashing.

**ICE restart.** New ICE credentials, freshly gathered candidates and a new offer and answer, all through signalling, then new connectivity checks: the fix when a call's working path stops working. Read: [How does a call find a working path between two phones?](/sessions/scaling-consistent-hashing/03-call-setup) in WebRTC, scaling and consistent hashing.

**ICMP (Internet Control Message Protocol).** The network's own error and test messages, such as "time exceeded" or "fragmentation needed". Read: [How does a packet find a server it has never heard of?](/sessions/network-fundamentals/06-hop-by-hop) in Network fundamentals.

**Idempotency.** A request is idempotent if sending it twice has the same effect as sending it once. "Set price to 280" is; "add ₹100" is not, so it needs an idempotency key. Read: [Why can one tap on Pay charge you twice?](/sessions/network-fundamentals/02-pay-twice) in Network fundamentals; [Why did the app show the old price?](/sessions/caching-sharding/05-stale-price) in Caching and sharding.

**Idempotency key (request ID).** A unique ID the client creates for one operation and sends with every retry of it, so the server returns the first result instead of acting twice. Read: [Why can one tap on Pay charge you twice?](/sessions/network-fundamentals/02-pay-twice) in Network fundamentals; [Why did the app show the old price?](/sessions/caching-sharding/05-stale-price) in Caching and sharding.

**In-flight request.** A request is in flight from when the balancer sends it to a backend until the balancer sees it end: answered, failed or given up on. Requests waiting in the backend's queue count too. It is a count at one moment, not a rate; AWS calls it outstanding requests and Envoy active requests. Read: [Why does one server drown when round robin is fair?](/sessions/dns-load-balancing/01-fair-but-slow) in DNS as a load balancer; [Why does the slow server hold four times as many requests?](/sessions/uneven-load-lab/04-in-flight) in Uneven load and the L7 proxy lab.

**IndexedDB.** A browser database for large structured data, such as offline content, kept per origin until cleared. Read: [Where can a copy of the data live?](/sessions/caching-sharding/01-where-copies-live) in Caching and sharding.

**Ingestion service.** The lecturer's name for the upload service. See Upload service. Read: [What happens between upload and ready to stream?](/sessions/video-streaming/07-upload-pipeline) in Case study: video streaming.

**Initial sequence number (ISN).** The starting number each side of a TCP connection picks and sends in its SYN; it numbers its bytes from there. Read: [How does the receiver know which bytes went missing?](/sessions/application-layer/01-missing-bytes) in Application layer protocols.

**Internet.** A network of networks, joined so that a machine on one can reach machines on the others. Read: [What is the journey of a request from your laptop to a server?](/sessions/network-fundamentals/03-request-journey) in Network fundamentals.

**Internet service provider (ISP).** A company that carries internet traffic. ISPs run the routers in the internet's core. Read: [What is the journey of a request from your laptop to a server?](/sessions/network-fundamentals/03-request-journey) in Network fundamentals.

**Invalidation.** Detecting that a cached copy is out of date, then removing or replacing it. DNS has no way to do it: an answer once handed out may be kept until its TTL ends. Read: [Why did the app show the old price?](/sessions/caching-sharding/05-stale-price) in Caching and sharding; [How long should resolvers keep your DNS answers?](/sessions/dns-load-balancing/08-choose-a-ttl) in DNS as a load balancer.

**IP address.** The address the network delivers packets to, usually one machine's: 32 bits in IPv4, written as four numbers from 0 to 255. Every packet carries a source and a destination address, and routers leave both unchanged unless NAT rewrites them. Read: [How does a packet find a server it has never heard of?](/sessions/network-fundamentals/06-hop-by-hop) in Network fundamentals.

**IPv6.** The newer version of IP, with 128-bit addresses written as groups of hex digits. With that many addresses every device can have a public one, so it needs no NAT. Read: [Why is your laptop's IP not the one websites see?](/sessions/network-fundamentals/09-private-addresses) in Network fundamentals.

## J

**Jitter buffer.** A short queue, often a few tens of milliseconds, where a call app holds arriving packets to smooth out uneven arrival times. Read: [Why can't a video call run over a WebSocket?](/sessions/scaling-consistent-hashing/01-video-over-websocket) in WebRTC, scaling and consistent hashing.

**JWT (JSON Web Token).** A signed token that says who the caller is, which a gateway can verify on its own. Read: [How do you stop one partner's bug from starving the others?](/sessions/uneven-load-lab/02-api-gateway) in Uneven load and the L7 proxy lab.

## K

**Keep-alive.** See Persistent connection. Read: [Why does one slow file hold up a whole page on HTTP/1.1?](/sessions/application-layer/06-http1-blocking) in Application layer protocols.

**Kernel.** The core of the operating system, which controls the hardware. TCP runs inside it: the handshake, cutting data into segments, numbering, resending and acknowledging. Programs reach it through system calls. Read: [What does "connection established" actually mean?](/sessions/network-fundamentals/08-connection-state) in Network fundamentals.

**Keyframe.** A video frame that can be decoded with no earlier frame. A segment that doesn't start with one can't be played without the segment before it, so Apple's HLS rules require every segment to start with one. Read: [Why cut every film into short pieces?](/sessions/video-streaming/03-cut-into-segments) in Case study: video streaming; [Why can't a video call run over a WebSocket?](/sessions/scaling-consistent-hashing/01-video-over-websocket) in WebRTC, scaling and consistent hashing.

## L

**L4 and L7 load balancer.** A layer 4 balancer, such as AWS's NLB, reads addresses and ports. It picks a server when a connection opens and sends that connection's every packet there, so it can't route by path or split one connection's requests, even when it ends TLS. A layer 7 balancer, such as an ALB, ends the client's TLS, reads each HTTP request (path, headers, cookies) and picks a server per request over its own connections. The line is whether the choice uses the request, not whether the bytes are encrypted. Read: [What is the journey of a request from your laptop to a server?](/sessions/network-fundamentals/03-request-journey) in Network fundamentals; [What can a balancer see at each layer?](/sessions/failover-and-layers/06-balancer-layers), [Why does a layer 4 balancer send all 20 searches to one server?](/sessions/failover-and-layers/08-per-connection) and [How does a layer 7 balancer split one connection's requests?](/sessions/failover-and-layers/09-per-request) in Region failover and balancers at every layer; [Does your API need a layer 4 or a layer 7 balancer?](/sessions/uneven-load-lab/01-layer-4-or-7) in Uneven load and the L7 proxy lab.

**Last write wins.** When copies disagree, keep the version with the later timestamp. The other write vanishes without an error, and drifting clocks can even pick the older one. Read: [How many replicas must a read ask to see the latest write?](/sessions/replication-cap-quorums/08-read-quorums) and [Which features can live with a stale answer?](/sessions/replication-cap-quorums/06-per-feature) in Replication, CAP and quorums.

**Latency.** How long one request takes, from sending it to getting the answer back. It improves with shorter distance and fewer round trips. Read: [Why does a fast server still feel slow?](/basics#why-does-a-fast-server-still-feel-slow) in Basics.

**Latency-based routing.** A Route 53 policy with one record per region: each query gets the region with the lowest measured network latency from the asker's network, which is not always the nearest on a map. With health checks it skips a failed region for the next fastest. Read: [Which Route 53 routing policy fits which job?](/sessions/failover-and-layers/05-routing-policies) in Region failover and balancers at every layer.

**Lazy invalidation.** With TTL, nothing removes an expired entry on a schedule: a read that finds it expired treats it as a miss and deletes it. Real caches such as Redis also clean up a few expired keys in the background. Read: [What could go wrong if cached copies just expire?](/sessions/caching-sharding/06-expiry) in Caching and sharding.

**Lazy loading.** See Cache-aside. Read: [Can another server see what this server cached?](/sessions/caching-sharding/03-shared-or-local#the-read-path-and-the-write-the-class-left-out) in Caching and sharding.

**Leader election.** How a Raft group picks a new leader when the old one stops sending heartbeats: a follower's random election timeout fires, it becomes a candidate, and it wins with votes from a majority of every server in the group, the dead leader included. Many systems hand the vote to a coordination service instead, which runs the same kind of election inside itself. Read: [Who picks the new leader when the old one crashes?](/sessions/replication-cap-quorums/09-new-leader) in Replication, CAP and quorums.

**Leader-follower replication.** One server, the leader, takes every write and sends it on to the followers, which apply the writes in the same order and serve reads. The older name is master-slave; some systems call the leader the primary. Read: [What survives if the whole server is destroyed?](/sessions/replication-cap-quorums/04-destroyed-server) in Replication, CAP and quorums.

**Leaderless and multi-leader replication.** Two other ways to keep copies in sync. With equal replicas, no server leads: the app talks to a coordinator that sends each write to every replica, as Cassandra does. In multi-leader, several servers accept writes, such as a leader in each city, so both sides of a partition can keep taking writes and their conflicts surface after the heal. Read: [What survives if the whole server is destroyed?](/sessions/replication-cap-quorums/04-destroyed-server#who-keeps-the-copies-in-sync) and [Which features can live with a stale answer?](/sessions/replication-cap-quorums/06-per-feature) in Replication, CAP and quorums.

**Lease (cache).** Facebook's memcache gives one reader that misses a token, and only the token holder refills the key; everyone else waits a moment and retries. It paces stampedes and blocks stale sets. Read: [What happens when a thousand requests miss at once?](/sessions/caching-sharding/07-stampede) and [Why did the app show the old price?](/sessions/caching-sharding/05-stale-price) in Caching and sharding.

**Lease (DHCP).** How long an address from DHCP stays the device's. By default the device asks to extend it halfway through. Read: [Why is your laptop's IP not the one websites see?](/sessions/network-fundamentals/09-private-addresses) in Network fundamentals.

**Least connections.** Send each new connection to the backend with the fewest open connections. It suits layer 4 and long sessions, where one connection is one unit of work; once HTTP connections are reused, it drifts from counting requests. Read: [Which backend should get the next request?](/sessions/uneven-load-lab/06-next-turn) in Uneven load and the L7 proxy lab.

**Least requests (least outstanding requests).** Send each request to the backend with the fewest in flight. The balancer counts its own sends and replies, asking nobody, and equal counts make each server's share follow its speed, so a slow server gets less. AWS's ALB calls it least outstanding requests. Read: [Which backend should get the next request?](/sessions/uneven-load-lab/06-next-turn) in Uneven load and the L7 proxy lab.

**LFU (least frequently used).** An eviction policy that removes the entry used the fewest times, breaking ties by recency. Read: [What do you throw out when the cache is full?](/sessions/caching-sharding/04-the-cache-is-full-what-do) in Caching and sharding.

**Linearizability.** The strongest promise for reads: once a write completes, no later read returns anything older, and once anyone has read the new value, nobody reads the old one again. It is the C in CAP, also called atomic consistency; the class's immediate consistency is its first rule. Read: [Why can't replicas be fresh, fast and always answering?](/sessions/replication-cap-quorums/05-fresh-fast-available#what-cap-says-precisely) and [How many replicas should confirm a write?](/sessions/replication-cap-quorums/07-confirm-a-write) in Replication, CAP and quorums.

**Listener and listener rule.** A listener is a balancer's process for one port and protocol, such as HTTPS on 443. An ALB's listener rules, checked in priority order, match each request's path or headers and forward it to a target group, or split it across weighted target groups. Read: [Why keep a standby copy in a second region?](/sessions/failover-and-layers/01-standby-region) and [How does a layer 7 balancer split one connection's requests?](/sessions/failover-and-layers/09-per-request) in Region failover and balancers at every layer.

**Little's law.** L = λ × W: the average number of requests in flight equals the arrival rate times the average response time. At 100 a second, 50 ms gives 5 in flight and 200 ms gives 20. Read backwards, W = L ÷ λ gives the response time without timing a single request. Read: [Why does the slow server hold four times as many requests?](/sessions/uneven-load-lab/04-in-flight) in Uneven load and the L7 proxy lab.

**Load balancer.** Software that spreads requests across interchangeable app servers and skips the dead ones. A shard router is different: it must send each key to the one shard that owns it, though the lecturer calls both the load balancer. Balancers work at different layers, each seeing a different unit: lookups, flows, connections or requests. Read: [Why is adding app servers easy but splitting a database hard?](/sessions/scaling-consistent-hashing/06-stateless-or-stateful) in WebRTC, scaling and consistent hashing; [What can a balancer see at each layer?](/sessions/failover-and-layers/06-balancer-layers) in Region failover and balancers at every layer.

**Load shedding.** Refusing some work quickly, as a bounded queue that answers 503 at once when full, so the requests already queued still finish in time. Read: [What happens when requests arrive faster than a server finishes?](/sessions/uneven-load-lab/05-queues-grow) in Uneven load and the L7 proxy lab.

**Local cache and shared cache.** A local cache lives inside one app server, and only that server can read it. A shared cache, which the lecturer calls a global cache, is one every app server reads, so a value one server stored is visible to all of them. Read: [Can another server see what this server cached?](/sessions/caching-sharding/03-shared-or-local) in Caching and sharding.

**Local storage and session storage.** Browser storage of 5 MiB per origin that is never sent with requests. Local storage is shared by every tab of the origin and lasts until cleared; session storage belongs to one tab and lasts until the tab closes. Read: [Where can a copy of the data live?](/sessions/caching-sharding/01-where-copies-live) in Caching and sharding.

**Log (Raft).** Each server's numbered list of the changes it has received, in order. Each entry has an index, its position, and the term of the leader that created it; a voter refuses a candidate whose log is less up to date than its own. Read: [Can a follower that missed a confirmed write become leader?](/sessions/replication-cap-quorums/10-missed-write) in Replication, CAP and quorums.

**Log replication.** How the leader makes every follower's log a copy of its own. Each entry goes out with the index and term of the one before it; a follower that doesn't hold that one refuses, and the leader steps back one entry at a time until the two logs meet. Read: [Can a follower that missed a confirmed write become leader?](/sessions/replication-cap-quorums/10-missed-write) in Replication, CAP and quorums.

**Long polling.** The client asks, and the server holds the request open until a message arrives or a timeout passes; then the client asks again. Read: [How does a chat message reach the other phone?](/sessions/application-layer/10-chat-delivery) in Application layer protocols.

**Lookup map.** The shard router stores which shard holds each key instead of computing it, so a new shard takes only new keys and no data moves. Every request still passes through the router, and every router's copy of the map must agree. Read: [How do you decide which shard holds each user?](/sessions/scaling-consistent-hashing/07-pick-a-shard) in WebRTC, scaling and consistent hashing.

**Lost update.** Two requests read the same count, both add one, and both write it back, so one change is lost and the count drifts for good. A lock or an atomic counter prevents it. Read: [What does an L7 proxy do with every request?](/sessions/uneven-load-lab/08-inside-the-proxy) in Uneven load and the L7 proxy lab.

**Low-Latency HLS.** An HLS mode that also publishes each segment as short partial segments, for example thirty 200 ms parts, and uses blocking playlist reload, so the newest picture appears long before its segment is finished. Read: [How do you stream a match that hasn't happened yet?](/sessions/video-streaming/08-live-streaming) in Case study: video streaming.

**LRU (least recently used).** An eviction policy that removes the entry used longest ago. A hash map plus a doubly linked list kept in order of use makes every get and put O(1). Read: [What do you throw out when the cache is full?](/sessions/caching-sharding/04-the-cache-is-full-what-do) in Caching and sharding.

## M

**MAC address.** The 48-bit address of a network card, meaningful only on one local link. A frame carries the MAC addresses of this hop's sender and receiver, so they change at every hop while the IP addresses stay. Read: [Why does the MAC address change at every hop?](/sessions/network-fundamentals/07-mac-per-hop) in Network fundamentals.

**Majority.** floor(N/2) + 1, the smallest count above half: 3 of 5, 4 of 7. Raft counts every server in the group, failed ones included. Groups have an odd size because a group of 2k + 1 survives k failures, and adding one more raises the majority without surviving any more. Read: [How many replicas must a read ask to see the latest write?](/sessions/replication-cap-quorums/08-read-quorums) and [Who picks the new leader when the old one crashes?](/sessions/replication-cap-quorums/09-new-leader) in Replication, CAP and quorums.

**Mapping and filtering (NAT).** Mapping is the NAT rewriting addresses and remembering each pair so replies find their way back. Filtering decides which packets from outside may use a mapping. They are separate behaviours, so a NAT is not a security promise. Read: [How does a whole hostel share one public IP?](/sessions/network-fundamentals/10-sharing-one-ip) in Network fundamentals; [Why can't two phones just send each other packets?](/sessions/scaling-consistent-hashing/02-phone-to-phone) in WebRTC, scaling and consistent hashing.

**Master playlist.** In HLS, the file that lists every rung of a video and points to each one's media playlist. The current spec calls it the multivariant playlist. Read: [How does the player know which piece to fetch next?](/sessions/video-streaming/05-hls-playlists) in Case study: video streaming.

**Master-slave.** The older name for leader-follower replication. See Leader-follower replication. Read: [What survives if the whole server is destroyed?](/sessions/replication-cap-quorums/04-destroyed-server) in Replication, CAP and quorums.

**Maximum segment size (MSS).** The most data bytes TCP puts in one segment: 1,460 on a 1,500-byte MTU (1,500 minus 20 for IP and 20 for TCP). Each side announces its own in its SYN. Read: [Why does your request get cut into pieces?](/sessions/network-fundamentals/04-cut-into-pieces#how-big-is-each-piece) and [What does "connection established" actually mean?](/sessions/network-fundamentals/08-connection-state) in Network fundamentals.

**Maximum transmission unit (MTU).** The biggest packet a link carries in one go: 1,500 bytes on Ethernet. Read: [Why does your request get cut into pieces?](/sessions/network-fundamentals/04-cut-into-pieces) in Network fundamentals.

**MCU (multipoint control unit).** A group-call server that, in its usual mixing form, decodes every incoming stream, combines the videos into one picture, mixes the audio, re-encodes, and sends each person one stream. Read: [What happens when ten people join the same call?](/sessions/scaling-consistent-hashing/04-group-calls) in WebRTC, scaling and consistent hashing.

**Media playlist.** In HLS, one rung's list of segment addresses in order, each after an EXTINF line giving its duration. In live streaming it keeps changing and players reload it. Read: [How does the player know which piece to fetch next?](/sessions/video-streaming/05-hls-playlists) and [How do you stream a match that hasn't happened yet?](/sessions/video-streaming/08-live-streaming) in Case study: video streaming.

**Media sequence number.** In a live HLS playlist, the number of the first listed segment (`EXT-X-MEDIA-SEQUENCE`); each later segment is one more. A player tracks the number of the next segment it needs, and segments that left the window before it reloaded are lost to it: count them by subtraction. Read: [How do you stream a match that hasn't happened yet?](/sessions/video-streaming/08-live-streaming) in Case study: video streaming.

**Mesh (video calls).** Every participant connects directly to every other: n(n-1)/2 links, and each phone uploads n-1 copies of its video, so its upload runs out first as the call grows. Read: [What happens when ten people join the same call?](/sessions/scaling-consistent-hashing/04-group-calls) in WebRTC, scaling and consistent hashing.

**Message queue.** A durable waiting list between services: one service appends a short message, and workers take messages off when they are free. It lets slow work such as transcoding happen after the request has returned. Read: [What happens between upload and ready to stream?](/sessions/video-streaming/07-upload-pipeline) in Case study: video streaming; [Why can one tap on Pay charge you twice?](/sessions/network-fundamentals/02-pay-twice) in Network fundamentals.

**Metadata.** Facts about films and viewers, such as titles, users and where each segment is stored, kept in a database while the video itself lives in object storage. Read: [Where should a streaming platform store its data?](/sessions/video-streaming/04-where-video-lives) in Case study: video streaming.

**Microservices and monolith.** A monolith is one program, built and deployed as one unit. Microservices split it into separate services that run on their own and talk over the network. Read: [Why can one tap on Pay charge you twice?](/sessions/network-fundamentals/02-pay-twice) in Network fundamentals.

**mod N.** Choosing a shard with key mod N, or hash(key) mod N. It spreads keys evenly, but going from 4 to 5 shards moves about 80% of them. Read: [How do you decide which shard holds each user?](/sessions/scaling-consistent-hashing/07-pick-a-shard#why-does-mod-n-move-almost-everyone) in WebRTC, scaling and consistent hashing.

**Monotonicity.** The property that makes hashing consistent: when a machine joins, the only keys that move are keys moving to it, and when one leaves, only its keys move. Read: [What can virtual nodes still get wrong?](/sessions/scaling-consistent-hashing/10-vnode-limits#what-makes-hashing-consistent) in WebRTC, scaling and consistent hashing.

**MSS.** See Maximum segment size. Read: [Why does your request get cut into pieces?](/sessions/network-fundamentals/04-cut-into-pieces#how-big-is-each-piece) in Network fundamentals.

**MTU.** See Maximum transmission unit. Read: [Why does your request get cut into pieces?](/sessions/network-fundamentals/04-cut-into-pieces) in Network fundamentals.

**Multipart upload.** Object storage takes a big file as parts, uploaded in parallel and in any order, and a failed part is retried alone instead of restarting from zero. Read: [What happens between upload and ready to stream?](/sessions/video-streaming/07-upload-pipeline) in Case study: video streaming.

**Multiplexing.** Interleaving frames from many streams on one connection, so a ready response can go first. Read: [How does HTTP/2 send a whole page over one connection?](/sessions/application-layer/07-http2-one-connection) in Application layer protocols.

**Multivalue answer.** A Route 53 policy that returns up to eight healthy records, each with its own health check, so a client whose first address fails can try another. AWS says it isn't a substitute for a load balancer. Read: [Which Route 53 routing policy fits which job?](/sessions/failover-and-layers/05-routing-policies) in Region failover and balancers at every layer.

**Multivariant playlist.** The current HLS spec's name for the master playlist. See Master playlist. Read: [How does the player know which piece to fetch next?](/sessions/video-streaming/05-hls-playlists) in Case study: video streaming.

**MX record.** A DNS record telling other mail servers where to deliver mail for a domain. The DNS host stores and serves it; mail servers do the delivering. Read: [What decides where a search goes before the load balancer?](/sessions/dns-load-balancing/03-before-the-balancer) in DNS as a load balancer.

## N

**Name server set.** The four name servers Route 53 gives each public hosted zone, under `.com`, `.net`, `.org` and `.co.uk`. Each is a name whose addresses are served by a worldwide anycast fleet, and each holds the whole zone, so one name's or one TLD's trouble doesn't take the zone down. AWS calls it a delegation set. Read: [Why does Route 53 give every zone four name servers?](/sessions/dns-load-balancing/04-four-name-servers) in DNS as a load balancer.

**NAPT.** RFC 3022's name for PAT. See NAT and PAT. Read: [How does a whole hostel share one public IP?](/sessions/network-fundamentals/10-sharing-one-ip) in Network fundamentals.

**NAT and PAT.** A router rewrites outgoing packets' private source address to its public one and remembers the mapping, so replies find their way back. Basic NAT rewrites only the address; PAT, which RFC 3022 calls NAPT, rewrites the port too, which is what lets a whole hostel share one public address. Read: [How does a whole hostel share one public IP?](/sessions/network-fundamentals/10-sharing-one-ip) in Network fundamentals.

**NAT rebinding.** A NAT forgets an idle mapping and gives your traffic a new public port, so the server sees a new address and port in the middle of a connection. Read: [How does QUIC start faster and survive a network switch?](/sessions/application-layer/09-quic-setup-migration) in Application layer protocols.

**Network layer.** The layer that moves packets across networks to the right machine, using IP addresses. It is layer 3. Read: [How does a packet find a server it has never heard of?](/sessions/network-fundamentals/06-hop-by-hop) in Network fundamentals.

**Network partition.** Servers that are up but can't reach each other. It is not a crash. Read: [Why can't replicas be fresh, fast and always answering?](/sessions/replication-cap-quorums/05-fresh-fast-available) in Replication, CAP and quorums.

**NLB (Network Load Balancer).** AWS's layer 4 balancer, named "network" though layer 4 is the transport layer. It picks a backend per TCP connection or UDP flow and never reads HTTP, even with a TLS listener, and it keeps one static IPv4 address per availability zone. Read: [What can a balancer see at each layer?](/sessions/failover-and-layers/06-balancer-layers) and [Why does a layer 4 balancer send all 20 searches to one server?](/sessions/failover-and-layers/08-per-connection) in Region failover and balancers at every layer; [What address should a partner's firewall allow?](/sessions/uneven-load-lab/03-partner-allow-list) in Uneven load and the L7 proxy lab.

**NODATA.** A DNS answer meaning the name exists but has no record of the type asked for. A cached one covers only that name and type. Read: [Where does the browser look for amazon.com's address first?](/sessions/application-layer/03-dns-caches) in Application layer protocols.

**NS delegation.** Keep a domain's registration where it is and change only the list of name servers it publishes, so the TLD's servers refer resolvers to the new DNS host. Copy every record to the new host first. Read: [Why keep GoDaddy and move only your DNS to Route 53?](/sessions/dns-load-balancing/07-move-only-dns) in DNS as a load balancer.

**NS record and SOA record.** The NS record lists a zone's name servers, kept in the zone itself as well as in the parent's referral; the SOA record holds the zone's settings. Route 53 writes both when it creates a hosted zone. Read: [Why does Route 53 give every zone four name servers?](/sessions/dns-load-balancing/04-four-name-servers) in DNS as a load balancer.

**NXDOMAIN.** A DNS answer meaning the name does not exist at all, for any record type. A cached one answers every later question about that name until it expires. Read: [Where does the browser look for amazon.com's address first?](/sessions/application-layer/03-dns-caches) in Application layer protocols.

## O

**Object storage.** A service that keeps very large files, called objects, under a key that looks like a path and returns each one over HTTP, such as Amazon S3. Video segments live here, never in the relational database. Read: [Where should a streaming platform store its data?](/sessions/video-streaming/04-where-video-lives) in Case study: video streaming.

**Offer and answer.** The two key WebRTC setup messages: the offer lists what one phone can send and receive (media, codecs, its fingerprint), and the answer says what the other accepts. Both are written in SDP. Read: [How does a call find a working path between two phones?](/sessions/scaling-consistent-hashing/03-call-setup) in WebRTC, scaling and consistent hashing.

**Onboarding rate.** New sessions per minute. JioHotstar scales login, the watch page and the homepage on it. Read: [What does Hotstar do when a CDN or a server struggles?](/sessions/video-streaming/10-steer-between-cdns) in Case study: video streaming.

**Origin.** The servers where the original content lives, which a CDN fetches from on a miss. Read: [When is a CDN worth paying for?](/sessions/caching-sharding/02-cdn-worth-it) in Caching and sharding; [How much traffic does one IPL match generate?](/sessions/video-streaming/09-ipl-traffic) in Case study: video streaming.

**Origin (browser).** A site's scheme, host and port together. Browser storage is kept per origin. Read: [Where can a copy of the data live?](/sessions/caching-sharding/01-where-copies-live) in Caching and sharding.

**Origin shield.** One last cache in front of the origin that other caches' misses go through, so the origin sees far fewer requests, as few as one. Read: [How much traffic does one IPL match generate?](/sessions/video-streaming/09-ipl-traffic) in Case study: video streaming.

**OSI model and TCP/IP model.** Two ways of splitting a network's work into layers: OSI has seven, and TCP/IP merges OSI's top layers into one application layer. People still use OSI's numbers, so the application layer is layer 7. Read: [What is the journey of a request from your laptop to a server?](/sessions/network-fundamentals/03-request-journey) in Network fundamentals.

**Outstanding requests.** AWS's name for in-flight requests. See In-flight request. Read: [Why does one server drown when round robin is fair?](/sessions/dns-load-balancing/01-fair-but-slow) in DNS as a load balancer.

## P

**PACELC.** If there is a partition, choose availability or consistency; else, running normally, choose latency or consistency. Partitions are rare, so the "else" case is the usual one. A design gets one letter pair for each half: PC/EC never trades consistency away, PA/EL trades it both times (Cassandra's defaults), and the mixed pairs exist too. Read: [Why can't replicas be fresh, fast and always answering?](/sessions/replication-cap-quorums/05-fresh-fast-available#no-partition-still-a-trade-off) in Replication, CAP and quorums.

**Packager.** The server that cuts the transcoded live stream into segments and writes the playlists, appending each segment as soon as it is complete. Read: [How do you stream a match that hasn't happened yet?](/sessions/video-streaming/08-live-streaming) in Case study: video streaming.

**Packet.** A segment with an IP header in front: the network-layer unit, carrying source and destination IP addresses. Read: [How does a packet find a server it has never heard of?](/sessions/network-fundamentals/06-hop-by-hop) in Network fundamentals.

**Partition key.** See Shard key. Read: [Why is adding app servers easy but splitting a database hard?](/sessions/scaling-consistent-hashing/06-stateless-or-stateful) in WebRTC, scaling and consistent hashing.

**Partition tolerance.** The ability to keep going through a network partition. It is a property of the design; a partition is the event it handles. Read: [Why can't replicas be fresh, fast and always answering?](/sessions/replication-cap-quorums/05-fresh-fast-available) in Replication, CAP and quorums.

**Passive outlier detection.** The proxy counts each backend's failures in a row on real requests (5xx answers, broken connections, passed deadlines), ejects one that reaches a threshold from new picks for a cooldown, then lets it back; a good answer resets the count. Envoy's defaults: 5 consecutive 5xx, a 30-second base ejection, at most 10% of hosts out at once. Read: [How can a server pass its health check and still fail searches?](/sessions/uneven-load-lab/09-ready-but-failing) in Uneven load and the L7 proxy lab.

**Path MTU discovery.** The sender sets DF, and when a router reports "fragmentation needed", it lowers its packet size for that path until packets fit the smallest link. If those reports are blocked, big packets vanish silently: a path MTU black hole. Read: [How does a packet find a server it has never heard of?](/sessions/network-fundamentals/06-hop-by-hop) in Network fundamentals.

**Paxos.** The older, better-known consensus algorithm, built around agreeing on a single value. Read: [Can a follower that missed a confirmed write become leader?](/sessions/replication-cap-quorums/10-missed-write) in Replication, CAP and quorums.

**Peer-to-peer (P2P).** Only the two devices take part, with no server in between. WebRTC sends call media this way when it can. Read: [Why can't two phones just send each other packets?](/sessions/scaling-consistent-hashing/02-phone-to-phone) and [Why can't a video call run over a WebSocket?](/sessions/scaling-consistent-hashing/01-video-over-websocket) in WebRTC, scaling and consistent hashing.

**Percentile and P99.** Line up a window's requests from fastest to slowest: the pth percentile is the time p% of them finish within. P50, the median, is where half finish; P99 is where the slowest 1% begins. Percentiles can't be averaged across servers or minutes, and fast errors pull them down, so read them beside the error rate. Read: [What does P99 latency show that the average hides?](/sessions/dns-load-balancing/02-p99-latency) in DNS as a load balancer; [How do you know one balancing policy really beats another?](/sessions/uneven-load-lab/10-fair-comparison) in Uneven load and the L7 proxy lab.

**Persistent connection.** HTTP/1.1 keeps a connection open after a response by default, so the next request skips a new handshake. It is also called keep-alive. A new DNS answer can't move an open connection, so after a failover it keeps going to the old place until it closes. Read: [How does the server know where your request ends?](/sessions/network-fundamentals/05-where-requests-end) in Network fundamentals; [Why does one slow file hold up a whole page on HTTP/1.1?](/sessions/application-layer/06-http1-blocking) in Application layer protocols; [Why do shoppers still get errors after Route 53 fails over?](/sessions/failover-and-layers/03-failover-delay) in Region failover and balancers at every layer.

**Pipeline filling.** For the first response time after traffic starts, no answers come back, because no request has finished yet. It happens on a perfectly warm server, unlike a cold start. Read: [What happens when requests arrive faster than a server finishes?](/sessions/uneven-load-lab/05-queues-grow) in Uneven load and the L7 proxy lab.

**Pipelining.** HTTP/1.1 lets the browser send several requests without waiting for each response, but responses must still come back in order, so a slow one still blocks the rest. Read: [Why does one slow file hold up a whole page on HTTP/1.1?](/sessions/application-layer/06-http1-blocking) in Application layer protocols.

**Playhead.** The current playback position. The player keeps it, not the server. Read: [How does the player know which piece to fetch next?](/sessions/video-streaming/05-hls-playlists) in Case study: video streaming.

**Polling.** The client keeps asking the server whether anything is new. Nearly every answer is no, and a message can wait a full interval. A live HLS player polls its playlist the same way. Read: [How does a chat message reach the other phone?](/sessions/application-layer/10-chat-delivery) in Application layer protocols; [How do you stream a match that hasn't happened yet?](/sessions/video-streaming/08-live-streaming) in Case study: video streaming.

**Port.** A number that gets bytes to the right program on a machine. The destination port comes from the URL (80 for http, 443 for https); the source port is an ephemeral one the operating system picks. Read: [Why does your request get cut into pieces?](/sessions/network-fundamentals/04-cut-into-pieces) in Network fundamentals.

**Power of two choices (P2C).** Draw two backends at random and send the request to the one with fewer in flight. The work per pick stays constant, the busiest backend never wins against a different one, and balancers herd far less. With n requests on n servers, one random pick leaves the busiest about ln n ÷ ln ln n; two picks cut it to about ln ln n ÷ ln 2. Read: [Why check two random servers instead of all of them?](/sessions/uneven-load-lab/07-two-choices) in Uneven load and the L7 proxy lab.

**Pre-signed URL.** A time-limited upload link the upload service signs after its checks, so the creator's app can send a file, or one part of it, straight to object storage. Read: [What happens between upload and ready to stream?](/sessions/video-streaming/07-upload-pipeline) in Case study: video streaming.

**Primary.** Another name for the leader, the copy that takes writes. See Leader-follower replication. Read: [What survives if the whole server is destroyed?](/sessions/replication-cap-quorums/04-destroyed-server) in Replication, CAP and quorums.

**Private and public addresses.** A public address is one that routers across the internet can reach. A private address comes from three ranges RFC 1918 sets aside (10.0.0.0/8, 172.16.0.0/12 and 192.168.0.0/16), which any network may reuse and the internet never routes. Read: [Why is your laptop's IP not the one websites see?](/sessions/network-fundamentals/09-private-addresses) in Network fundamentals.

**Process.** A running program, with its own private memory that is wiped when it stops. Read: [What is actually running on that server?](/basics#what-is-actually-running-on-that-server) in Basics.

**Protocol.** A set of rules both sides agree on, such as HTTP or TCP. Read: [Why does your request get cut into pieces?](/sessions/network-fundamentals/04-cut-into-pieces) in Network fundamentals.

**Push notification.** When a phone's app isn't connected, the server asks Apple's or Google's push service (APNs or FCM) to notify it, over the one connection each phone keeps to its platform's push service. Delivery is best effort, so the app catches up from its own server. Read: [How does a chat message reach the other phone?](/sessions/application-layer/10-chat-delivery) in Application layer protocols.

## Q

**QoS routing manager.** JioHotstar's system that scores every CDN for every cohort from players' heartbeats (playback failures, rebuffering and round-trip time) and shifts each cohort's traffic between CDNs during a match. QoS is quality of service; the lecturer called it the QoS manager. Read: [What does Hotstar do when a CDN or a server struggles?](/sessions/video-streaming/10-steer-between-cdns) in Case study: video streaming.

**QPACK.** HTTP/3's header compression. Like HPACK it keeps a table of headers, but table changes travel in order on their own encoder stream, so only a request stream that needs a missing insertion waits. Read: [How does HTTP/3 stop one lost packet from stalling every stream?](/sessions/application-layer/08-http3-streams) in Application layer protocols.

**QUIC.** A transport protocol on UDP that brings back what TCP gave (connections, acknowledgements, resends, flow and congestion control), adds TLS 1.3 encryption, and keeps order per stream instead of per connection. HTTP/3 runs on it. Read: [How does HTTP/3 stop one lost packet from stalling every stream?](/sessions/application-layer/08-http3-streams) and [How does QUIC start faster and survive a network switch?](/sessions/application-layer/09-quic-setup-migration) in Application layer protocols.

**Quorum.** How many replicas must confirm a write (W) or answer a read (R). With N replicas, R + W > N makes every read share at least one server with every completed write; that overlap alone doesn't promise a fresh read. A majority is floor(N/2) + 1. Read: [How many replicas must a read ask to see the latest write?](/sessions/replication-cap-quorums/08-read-quorums) in Replication, CAP and quorums.

**Quota.** A second, slower limit per caller, such as calls per month, that enforces what the caller paid for; the rate limit protects the servers. Read: [How do you stop one partner's bug from starving the others?](/sessions/uneven-load-lab/02-api-gateway) in Uneven load and the L7 proxy lab.

## R

**Raft.** A consensus algorithm built around one leader per term. Followers elect a leader with random election timeouts and majority votes, refusing candidates whose logs are behind their own, and the leader counts an entry as committed only once a majority of servers store it. Read: [Who picks the new leader when the old one crashes?](/sessions/replication-cap-quorums/09-new-leader) and [Can a follower that missed a confirmed write become leader?](/sessions/replication-cap-quorums/10-missed-write) in Replication, CAP and quorums.

**RAM.** Fast, small, expensive memory that is volatile: it is wiped when the process stops or the power goes. Read: [Why keep the menu in RAM?](/basics#why-keep-the-menu-in-ram) in Basics.

**Rate limit.** A cap on how many calls one caller may make per unit of time, counted with a fixed window or a token bucket and enforced with 429. A per-caller limit across many gateway nodes needs one shared count, updated in one atomic step. Read: [How do you stop one partner's bug from starving the others?](/sessions/uneven-load-lab/02-api-gateway) in Uneven load and the L7 proxy lab.

**Read path.** The steps a read takes: ask the cache and return the value on a hit; on a miss, read the database, fill the cache and return it. Read: [Can another server see what this server cached?](/sessions/caching-sharding/03-shared-or-local#the-read-path-and-the-write-the-class-left-out) in Caching and sharding.

**Read repair.** When a quorum read gets replies that disagree, the coordinator writes the newest value back to the stale replicas it asked. Cassandra does this. Read: [How many replicas must a read ask to see the latest write?](/sessions/replication-cap-quorums/08-read-quorums) in Replication, CAP and quorums.

**Read replica.** A copy of a shard used to spread its reads, the class's fix for a hot shard. It helps reads only: every write still has to reach every copy. Read: [What still breaks after you pick a good shard key?](/sessions/replication-cap-quorums/01-what-sharding-breaks) in Replication, CAP and quorums.

**Readiness and liveness.** A liveness check asks whether the process still runs; if it fails, restart it. A readiness check asks whether the server should get traffic now; if it fails, stop routing to it but keep it running. A readiness check proves only what it calls, so test what real requests need, such as the server's own index, not a database every server shares. Read: [How can a server pass its health check and still fail searches?](/sessions/uneven-load-lab/09-ready-but-failing) in Uneven load and the L7 proxy lab.

**Receive buffer and send buffer.** A socket's two buffers. The send buffer holds bytes the app handed over that the other side hasn't acknowledged yet, so lost ones can go out again; the receive buffer holds bytes that arrived and wait for the app to read them. Read: [What does "connection established" actually mean?](/sessions/network-fundamentals/08-connection-state) in Network fundamentals; [How does the receiver know which bytes went missing?](/sessions/application-layer/01-missing-bytes) in Application layer protocols.

**Recursive and iterative query.** The phone asks its resolver one recursive question and gets a final answer; the resolver does the legwork with iterative queries, each server returning whatever it knows, an answer or a referral. Read: [How does a resolver find amazon.com's address?](/sessions/application-layer/04-dns-hierarchy) in Application layer protocols.

**Referral.** A DNS server's reply "I don't know, but these servers do", naming the servers for the next zone down. Read: [How does a resolver find amazon.com's address?](/sessions/application-layer/04-dns-hierarchy) in Application layer protocols.

**Region (AWS).** A separate geographic area built to fail independently, such as us-east-1 in Northern Virginia or ap-south-1 in Mumbai, each holding at least three availability zones. Read: [Why does one server drown when round robin is fair?](/sessions/dns-load-balancing/01-fair-but-slow) in DNS as a load balancer; [Why keep a standby copy in a second region?](/sessions/failover-and-layers/01-standby-region) in Region failover and balancers at every layer.

**Registrar and registry.** A registry runs a top-level domain: the list of every name registered under it and the TLD servers. A registrar such as GoDaddy sells names to the public and passes each registration to the registry. The registrar is never asked during a lookup. Read: [What do you control when you buy a domain?](/sessions/application-layer/05-buying-a-domain) in Application layer protocols; [Why keep GoDaddy and move only your DNS to Route 53?](/sessions/dns-load-balancing/07-move-only-dns) in DNS as a load balancer.

**Registry lock.** The registry refuses changes to a domain, its name servers included, until an extra manual check with the registrar confirms them. It guards against hijacking. Read: [Why keep GoDaddy and move only your DNS to Route 53?](/sessions/dns-load-balancing/07-move-only-dns) in DNS as a load balancer.

**Relay server.** See TURN server. Read: [How does a call find a working path between two phones?](/sessions/scaling-consistent-hashing/03-call-setup) in WebRTC, scaling and consistent hashing.

**Replica.** One copy of the data, live on its own server, used for durability and extra read capacity. It is not a backup. Read: [What survives if the whole server is destroyed?](/sessions/replication-cap-quorums/04-destroyed-server) in Replication, CAP and quorums.

**Replication.** Keeping the same data on several machines. Every copy holds everything, so copies help with reads and survive failures but add no room; real systems both shard and replicate. Read: [What survives if the whole server is destroyed?](/sessions/replication-cap-quorums/04-destroyed-server) in Replication, CAP and quorums; [How do you split a database that outgrew one machine?](/sessions/caching-sharding/09-split-by-what) in Caching and sharding.

**Replication factor (N).** How many servers hold a copy of one row, the leader included where there is one. N is per shard: 12 shards of N = 5 need 60 servers when each holds one copy. Every copy fills disk, so usable space is raw space ÷ N. Read: [What survives if the whole server is destroyed?](/sessions/replication-cap-quorums/04-destroyed-server) and [How many replicas must a read ask to see the latest write?](/sessions/replication-cap-quorums/08-read-quorums) in Replication, CAP and quorums.

**Request and response.** A request is the message a client sends; a response is the server's answer, or an error. The client always starts. Read: [What happens when you tap "Place order"?](/basics#what-happens-when-you-tap-place-order) in Basics.

**Request coalescing.** When several requests miss on the same key, the first starts the rebuild and the rest wait for its result instead of each asking the database. CDNs do the same and call it request collapsing. Read: [What happens when a thousand requests miss at once?](/sessions/caching-sharding/07-stampede) in Caching and sharding; [How much traffic does one IPL match generate?](/sessions/video-streaming/09-ipl-traffic) in Case study: video streaming.

**Request collapsing.** CloudFront's name for request coalescing at a CDN edge. See Request coalescing. Read: [How much traffic does one IPL match generate?](/sessions/video-streaming/09-ipl-traffic) in Case study: video streaming.

**Resharding.** Moving rows to different shards, because the key was bad or servers were added, while requests keep arriving. Read: [What still breaks after you pick a good shard key?](/sessions/replication-cap-quorums/01-what-sharding-breaks) in Replication, CAP and quorums; [Which key avoids asking every shard?](/sessions/caching-sharding/10-avoid-fan-out) in Caching and sharding.

**Resolution.** The size of a video frame in pixels: 1080p is 1920 × 1080, and 4K is 3840 × 2160, four times as many. Read: [Why is video harder to serve than JSON?](/sessions/video-streaming/01-why-video-is-hard) in Case study: video streaming.

**Resolver.** The DNS server that looks up names on its users' behalf and caches the answers for everyone who uses it, walking the hierarchy from the root when it has no copy. One resolver address is often many caches, so repeated lookups can show different TTLs. Read: [Where does the browser look for amazon.com's address first?](/sessions/application-layer/03-dns-caches) and [How does a resolver find amazon.com's address?](/sessions/application-layer/04-dns-hierarchy) in Application layer protocols; [Why does dig show a different TTL every time you run it?](/sessions/dns-load-balancing/09-ttl-countdown) in DNS as a load balancer.

**Response time (W).** How long one request takes from send to answer, including any time it waits in a queue. See Service time. Read: [Why does the slow server hold four times as many requests?](/sessions/uneven-load-lab/04-in-flight) in Uneven load and the L7 proxy lab.

**Retransmission timer.** How long TCP waits for an acknowledgement before resending a segment. Fast retransmit resends sooner. Read: [Why does one lost packet freeze a video call?](/sessions/application-layer/02-video-call-freeze) in Application layer protocols.

**Retry-After.** A header on a 429 or 503 reply saying how long to wait before trying again, as a number of seconds or a date. Read: [How do you stop one partner's bug from starving the others?](/sessions/uneven-load-lab/02-api-gateway) in Uneven load and the L7 proxy lab.

**Reverse proxy.** A server that receives clients' requests on behalf of the servers behind it, its upstreams, passing each one on or answering it itself. A layer 7 load balancer is one. Read: [What is the journey of a request from your laptop to a server?](/sessions/network-fundamentals/03-request-journey) in Network fundamentals; [Where can a copy of the data live?](/sessions/caching-sharding/01-where-copies-live) in Caching and sharding; [How does a layer 7 balancer split one connection's requests?](/sessions/failover-and-layers/09-per-request) in Region failover and balancers at every layer; [What does an L7 proxy do with every request?](/sessions/uneven-load-lab/08-inside-the-proxy) in Uneven load and the L7 proxy lab.

**Root server.** The top of the DNS hierarchy: it knows only who runs each top-level domain and refers resolvers to them. There are 13 root server identities, run by 12 organisations and announced by anycast from about two thousand places. Read: [How does a resolver find amazon.com's address?](/sessions/application-layer/04-dns-hierarchy) in Application layer protocols.

**Round robin.** Sending each request to the next server in turn, whoever sent it. It is the ALB's default and suits stateless app servers, not shards, which need every request for a key to reach the same place. It counts turns, never time, so a slow server keeps getting its full share. Read: [How do you decide which shard holds each user?](/sessions/scaling-consistent-hashing/07-pick-a-shard) and [What can virtual nodes still get wrong?](/sessions/scaling-consistent-hashing/10-vnode-limits#which-approach-fits-which-servers) in WebRTC, scaling and consistent hashing; [Why does one server drown when round robin is fair?](/sessions/dns-load-balancing/01-fair-but-slow) in DNS as a load balancer; [Which backend should get the next request?](/sessions/uneven-load-lab/06-next-turn) in Uneven load and the L7 proxy lab.

**Round trip time (RTT).** The time for a message to reach the other side and an answer to come back. Every extra network call costs at least one. Read: [What is the journey of a request from your laptop to a server?](/sessions/network-fundamentals/03-request-journey) in Network fundamentals; [Why does one lost packet freeze a video call?](/sessions/application-layer/02-video-call-freeze) in Application layer protocols.

**Route 53.** AWS's authoritative DNS hosting service. It answers for the zones its customers host on it, from servers worldwide, and can pick each answer by routing policy and health. It is not a central directory every lookup passes through. Read: [What decides where a search goes before the load balancer?](/sessions/dns-load-balancing/03-before-the-balancer) in DNS as a load balancer.

**Router.** A device that passes data from one network to another, choosing each packet's next hop from its routing table. Read: [What is the journey of a request from your laptop to a server?](/sessions/network-fundamentals/03-request-journey) and [How does a packet find a server it has never heard of?](/sessions/network-fundamentals/06-hop-by-hop) in Network fundamentals.

**Routing table.** A list of address ranges, each with the next hop and the link to reach it, that a router or a host looks a packet's destination up in. Read: [How does a packet find a server it has never heard of?](/sessions/network-fundamentals/06-hop-by-hop) in Network fundamentals.

**RPC (remote procedure call).** Code on one machine calls a function that runs on another as if it were local. The arguments are still serialized and cross the network, and the call can time out. Raft servers use it to ask for votes. Read: [Who picks the new leader when the old one crashes?](/sessions/replication-cap-quorums/09-new-leader) in Replication, CAP and quorums.

**Rung.** One version of a video in its bitrate ladder, at a set resolution and bitrate. See Bitrate ladder. Read: [Why store every film in several qualities?](/sessions/video-streaming/02-quality-ladder) in Case study: video streaming.

## S

**SACK (selective acknowledgement).** A TCP option where the receiver also reports which later byte ranges it already holds, so the sender resends only the gap. Read: [How does the receiver know which bytes went missing?](/sessions/application-layer/01-missing-bytes) in Application layer protocols.

**Salting.** Changing a hash function's input, such as hashing "S1#0", "S1#1" and "S1#2", to get several unrelated positions for one shard from one function. Read: [What stops one dead shard from taking down the next?](/sessions/scaling-consistent-hashing/09-virtual-nodes) in WebRTC, scaling and consistent hashing.

**Scalable video coding (SVC).** Encoding one video stream in layers: a base layer every receiver can decode and extra layers that add resolution or frame rate. An SFU drops the layers a viewer can't use. Read: [What happens when ten people join the same call?](/sessions/scaling-consistent-hashing/04-group-calls) in WebRTC, scaling and consistent hashing.

**Scatter-gather.** See Fan-out and scatter-gather. Read: [Which key avoids asking every shard?](/sessions/caching-sharding/10-avoid-fan-out) in Caching and sharding.

**SDP (Session Description Protocol).** The plain-text format a WebRTC offer and answer are written in. Read: [How does a call find a working path between two phones?](/sessions/scaling-consistent-hashing/03-call-setup) in WebRTC, scaling and consistent hashing.

**Secure DNS.** The browser sends its DNS questions encrypted over HTTPS straight to a chosen provider's resolver, such as Cloudflare's or Google's, so the operating system's cache and the router never see them. Read: [Where does the browser look for amazon.com's address first?](/sessions/application-layer/03-dns-caches) in Application layer protocols.

**Segment (TCP).** A piece of the byte stream plus a TCP header carrying ports, sequence number, acknowledgement number, flags, window and checksum. TCP cuts data into segments no bigger than the MSS. Read: [Why does your request get cut into pieces?](/sessions/network-fundamentals/04-cut-into-pieces) in Network fundamentals.

**Segment (video).** A short file holding a few seconds of video, cut by time. The player fetches them one at a time and may switch rungs between them. The lecturer called them chunks. Read: [Why cut every film into short pieces?](/sessions/video-streaming/03-cut-into-segments) in Case study: video streaming.

**Selective Forwarding Unit (SFU).** A group-call server: each phone uploads its video once, and the SFU forwards the right streams to each viewer without decoding them. Read: [What happens when ten people join the same call?](/sessions/scaling-consistent-hashing/04-group-calls) in WebRTC, scaling and consistent hashing.

**Semi-synchronous replication.** The leader confirms a write once one follower has it, so every acknowledged write exists on two machines. It is still lost if both copies are, or if a follower without it becomes leader. MySQL's semisynchronous replication works this way. Read: [How many replicas should confirm a write?](/sessions/replication-cap-quorums/07-confirm-a-write#leader-plus-one-saved-means-two-copies) in Replication, CAP and quorums.

**Sequence number.** The position in the byte stream of a segment's first data byte. TCP numbers bytes, not segments, starting from each side's initial sequence number. Read: [Why does your request get cut into pieces?](/sessions/network-fundamentals/04-cut-into-pieces) in Network fundamentals; [How does the receiver know which bytes went missing?](/sessions/application-layer/01-missing-bytes) in Application layer protocols.

**Server.** A program that waits for requests and answers them. The word also means the machine it runs on. Read: [What happens when you tap "Place order"?](/basics#what-happens-when-you-tap-place-order) in Basics.

**Server-sent events (SSE).** One HTTP response that stays open, with the server writing an event into it whenever something happens. Server to client only. Read: [How does a chat message reach the other phone?](/sessions/application-layer/10-chat-delivery) in Application layer protocols.

**Server-side ad insertion.** A server stitches ad segments into the playlist in place of a break. In client-side insertion, the player cuts away to an ad at the marker instead. Read: [How do you stream a match that hasn't happened yet?](/sessions/video-streaming/08-live-streaming) in Case study: video streaming.

**Service time.** How long one request holds a worker slot, not counting time spent waiting for one. It equals the response time when nothing waits. Read: [Why does the slow server hold four times as many requests?](/sessions/uneven-load-lab/04-in-flight) and [What happens when requests arrive faster than a server finishes?](/sessions/uneven-load-lab/05-queues-grow) in Uneven load and the L7 proxy lab.

**Session ticket.** An opaque blob a server hands a client during one connection, so the next connection can recover the secret and settings they agreed. In QUIC it is what makes 0-RTT possible. Read: [How does QUIC start faster and survive a network switch?](/sessions/application-layer/09-quic-setup-migration) in Application layer protocols.

**Shard.** One slice of a database's rows; together the shards hold every row once. A shard can itself be copied onto several replicas. Read: [How do you split a database that outgrew one machine?](/sessions/caching-sharding/09-split-by-what) in Caching and sharding.

**Shard key.** The column, or set of columns, whose value decides which shard a row lives on: every row with the same value lands on the same shard. It must pass four tests: even data and load, high cardinality, present in almost every read and write, and never changing. The lecturer also says sharding key or partition key. Read: [How do you split a database that outgrew one machine?](/sessions/caching-sharding/09-split-by-what) and [Which key avoids asking every shard?](/sessions/caching-sharding/10-avoid-fan-out) in Caching and sharding; [Should chat messages be sharded by user or by conversation?](/sessions/replication-cap-quorums/02-chat-shard-key) in Replication, CAP and quorums.

**Shard router.** Whatever maps a key to the shard that owns it. Unlike a load balancer, it can't send a request to just any copy. Read: [Why is adding app servers easy but splitting a database hard?](/sessions/scaling-consistent-hashing/06-stateless-or-stateful) in WebRTC, scaling and consistent hashing; [How do you split a database that outgrew one machine?](/sessions/caching-sharding/09-split-by-what) in Caching and sharding.

**Sharding.** Splitting a database's rows across machines by a key, so no single machine holds all the data or takes all the load. It is also called horizontal scaling of data. Read: [How do you split a database that outgrew one machine?](/sessions/caching-sharding/09-split-by-what) in Caching and sharding.

**Sharding key.** See Shard key. Read: [How do you split a database that outgrew one machine?](/sessions/caching-sharding/09-split-by-what) in Caching and sharding.

**Shuffle sharding.** Giving each customer its own small random set of shared resources, so a flood aimed at one customer hits few others. Route 53 gives every domain four of 2,048 virtual name servers, sharing at most two with any other. Read: [Why does Route 53 give every zone four name servers?](/sessions/dns-load-balancing/04-four-name-servers) in DNS as a load balancer.

**Signalling.** Whatever channel an app picks to carry WebRTC setup messages, such as the offer, the answer and candidates, from one phone to the other before media flows. Read: [How does a call find a working path between two phones?](/sessions/scaling-consistent-hashing/03-call-setup) in WebRTC, scaling and consistent hashing.

**Signed URL.** An address that carries its own policy or expiry time and a signature, so a copied link stops working once it expires. Read: [What does your browser download when you press Play?](/sessions/video-streaming/06-inspect-a-stream) in Case study: video streaming.

**Simulcast.** Each phone uploads its video at two or three qualities at once, so an SFU can send each viewer the one that fits. Read: [What happens when ten people join the same call?](/sessions/scaling-consistent-hashing/04-group-calls) in WebRTC, scaling and consistent hashing.

**Single point of failure.** One part whose failure stops the whole system, such as one master server for every name on the internet would be. Read: [Where does the browser look for amazon.com's address first?](/sessions/application-layer/03-dns-caches) in Application layer protocols.

**Sliding window (live playlist).** A live playlist lists only the last few segments: new ones are added at the end and old ones drop off the top. A player that falls behind the window, say after 40 seconds without signal, can't fetch the segments that left it. Read: [How do you stream a match that hasn't happened yet?](/sessions/video-streaming/08-live-streaming) in Case study: video streaming.

**Slow start.** A backend that has just started or come back gets a small share of new requests that grows over a window, so a cold server warms up on light traffic. Read: [How can a server pass its health check and still fail searches?](/sessions/uneven-load-lab/09-ready-but-failing) in Uneven load and the L7 proxy lab.

**SNI (Server Name Indication).** The server name a client usually sends unencrypted at the start of the TLS handshake. Some firewalls allow traffic by domain by reading it. Read: [What address should a partner's firewall allow?](/sessions/uneven-load-lab/03-partner-allow-list) in Uneven load and the L7 proxy lab.

**Socket.** The kernel's record for one end of a connection, holding the two ends' addresses, the sequence numbers, and a send and a receive buffer. A connection is socket state on each end, not a reserved path. A server binds a socket to a port and listens on it for new connections. Read: [What does "connection established" actually mean?](/sessions/network-fundamentals/08-connection-state) in Network fundamentals.

**Split vote.** No candidate reaches a majority in a Raft term, so the term ends without a leader and a new election starts. Random election timeouts make it rare, not impossible. Read: [Who picks the new leader when the old one crashes?](/sessions/replication-cap-quorums/09-new-leader) in Replication, CAP and quorums.

**SRTP.** The encrypted form WebRTC media travels in, using keys from the DTLS handshake. Read: [How does a call find a working path between two phones?](/sessions/scaling-consistent-hashing/03-call-setup) in WebRTC, scaling and consistent hashing.

**Stale data (stale read).** A value that a newer write has already replaced, read from a cache or a replica that hasn't caught up. Read: [Why did the app show the old price?](/sessions/caching-sharding/05-stale-price) in Caching and sharding; [Why can't replicas be fresh, fast and always answering?](/sessions/replication-cap-quorums/05-fresh-fast-available) in Replication, CAP and quorums.

**Stale set.** A rare cache-aside race: a reader misses and reads the old value, a writer updates the database and deletes the key, then the reader's late set puts the old value back into the cache. Read: [Why did the app show the old price?](/sessions/caching-sharding/05-stale-price) in Caching and sharding.

**Stateless and stateful servers.** A stateless server keeps nothing about a client from one request to the next, so any copy can take any request. A stateful one keeps data that later requests depend on, such as a database's rows, so each request must reach a server that holds its data. Read: [Why is adding app servers easy but splitting a database hard?](/sessions/scaling-consistent-hashing/06-stateless-or-stateful) in WebRTC, scaling and consistent hashing.

**Sticky sessions.** Sending each user to the same app server every time, so that server's local cache or in-memory session stays useful to them. An ALB does it with a cookie, bypassing its routing algorithm, so a newly added server gets only clients with no binding yet. Read: [Can another server see what this server cached?](/sessions/caching-sharding/03-shared-or-local) in Caching and sharding; [How does a layer 7 balancer split one connection's requests?](/sessions/failover-and-layers/09-per-request) in Region failover and balancers at every layer.

**Stream (HTTP/2 and QUIC).** One request and its response, with its own stream ID; frames of different streams interleave on one connection. In QUIC each stream keeps its own order, so a loss on one doesn't hold up the others. Read: [How does HTTP/2 send a whole page over one connection?](/sessions/application-layer/07-http2-one-connection) and [How does HTTP/3 stop one lost packet from stalling every stream?](/sessions/application-layer/08-http3-streams) in Application layer protocols.

**Strong consistency.** Usually means linearizability; the class uses it for immediate consistency, linearizability's first rule. See Linearizability and Consistency (immediate and eventual). Read: [Why can't replicas be fresh, fast and always answering?](/sessions/replication-cap-quorums/05-fresh-fast-available) in Replication, CAP and quorums.

**STUN server (Session Traversal Utilities for NAT).** A server that answers one question: which public address and port did your packet come from? A phone offers that address to the other phone as a candidate. Read: [How does a call find a working path between two phones?](/sessions/scaling-consistent-hashing/03-call-setup) in WebRTC, scaling and consistent hashing.

**Subnet.** A smaller network inside a bigger one, behind its own router. Its subnet mask says which addresses belong to it. Read: [What is the journey of a request from your laptop to a server?](/sessions/network-fundamentals/03-request-journey) and [Why is your laptop's IP not the one websites see?](/sessions/network-fundamentals/09-private-addresses) in Network fundamentals.

**Subnet mask.** It splits an IP address into a network part, shared by every device on the network, and a host part, different for each device. 255.255.255.0 is 24 ones then 8 zeros, also written /24. Usable hosts = 2^(host bits) minus 2. Read: [Why is your laptop's IP not the one websites see?](/sessions/network-fundamentals/09-private-addresses) in Network fundamentals.

**Symmetric NAT.** A NAT that gives each destination a different public port, so the address a STUN server saw is no use to the other phone and the call needs a TURN server. Read: [How does a call find a working path between two phones?](/sessions/scaling-consistent-hashing/03-call-setup) in WebRTC, scaling and consistent hashing.

**SYN.** The TCP flag ("synchronise") that opens a connection; it carries the sender's initial sequence number. See Three-way handshake. Read: [What does "connection established" actually mean?](/sessions/network-fundamentals/08-connection-state) in Network fundamentals.

**Synchronous and asynchronous communication.** In synchronous communication the caller sends a request and waits until the reply comes back. In asynchronous communication it moves on without waiting, for example by dropping an event into a queue for a worker to handle later. Read: [Why can one tap on Pay charge you twice?](/sessions/network-fundamentals/02-pay-twice) in Network fundamentals.

**Synchronous replication.** The leader confirms a write only after every follower has confirmed it. If followers confirm once they have applied it, a read on any follower afterwards is fresh, but one follower or link down stops every write, and the slowest follower sets the pace. Also called write-all. Read: [How many replicas should confirm a write?](/sessions/replication-cap-quorums/07-confirm-a-write#leader-plus-all-fresh-after-saved-slow-before-it) in Replication, CAP and quorums.

**System call.** A program's door into the kernel, such as socket() or connect(). Read: [What does "connection established" actually mean?](/sessions/network-fundamentals/08-connection-state) in Network fundamentals.

## T

**Tail latency.** The slow end of the latency distribution: P99, P99.9 and the slowest request. A user who makes many requests, or a page that waits on many calls, meets it far more often than 1% of the time: 20 requests meet the slowest 1% about 18% of the time. Read: [What does P99 latency show that the average hides?](/sessions/dns-load-balancing/02-p99-latency) in DNS as a load balancer.

**Target duration.** The longest a segment in an HLS playlist may last, in whole seconds. A live player waits at least that long after a reload that brought something new before asking again. Read: [How do you stream a match that hasn't happened yet?](/sessions/video-streaming/08-live-streaming) in Case study: video streaming.

**Target group.** The servers behind one service on an AWS load balancer, such as the search servers. A listener rule picks the group, then the group's routing algorithm picks the server. Read: [Why keep a standby copy in a second region?](/sessions/failover-and-layers/01-standby-region) in Region failover and balancers at every layer.

**TCP (Transmission Control Protocol).** The transport protocol that delivers a byte stream reliably and in order, using sequence numbers, cumulative ACKs and retransmission. It runs in the operating system's kernel. Read: [Why does your request get cut into pieces?](/sessions/network-fundamentals/04-cut-into-pieces) in Network fundamentals; [How does the receiver know which bytes went missing?](/sessions/application-layer/01-missing-bytes) in Application layer protocols.

**Term (Raft).** A numbered election period with at most one leader. Each server votes at most once per term, and every log entry records the term of the leader that created it. Read: [Who picks the new leader when the old one crashes?](/sessions/replication-cap-quorums/09-new-leader) in Replication, CAP and quorums.

**Three clocks of a DNS failover.** Why users still see errors after Route 53 fails over: the health check clock (from the crash until Route 53 answers with the standby), the resolver TTL clock (until the last cached old answer expires) and the connection reuse clock (until the last open connection to the old region closes). Read: [Why do shoppers still get errors after Route 53 fails over?](/sessions/failover-and-layers/03-failover-delay) in Region failover and balancers at every layer.

**Three-way handshake.** SYN, then SYN+ACK, then ACK: each side picks an initial sequence number and confirms the other's, costing one round trip before data flows. TLS adds its own handshake on top. Read: [What does "connection established" actually mean?](/sessions/network-fundamentals/08-connection-state) in Network fundamentals.

**Throughput.** How many requests a system finishes per second. For a network link, the data it actually delivers per second. Read: [Why does a fast server still feel slow?](/basics#why-does-a-fast-server-still-feel-slow) in Basics; [Why is video harder to serve than JSON?](/sessions/video-streaming/01-why-video-is-hard) in Case study: video streaming.

**Thundering herd.** See Cache stampede. Read: [What happens when a thousand requests miss at once?](/sessions/caching-sharding/07-stampede) in Caching and sharding.

**Time to live (TTL).** In a cache or DNS, how long a copy may be served after it is stored; after that it has expired. A resolver's answer shows what its copy has left, counting down; a record that steers traffic needs a short one, at the price of more lookups. In an IP packet, a counter every router lowers by 1, dropping the packet at 0 so a loop can't keep it alive. Read: [What could go wrong if cached copies just expire?](/sessions/caching-sharding/06-expiry) in Caching and sharding; [Where does the browser look for amazon.com's address first?](/sessions/application-layer/03-dns-caches) in Application layer protocols; [How long should resolvers keep your DNS answers?](/sessions/dns-load-balancing/08-choose-a-ttl) and [Why does dig show a different TTL every time you run it?](/sessions/dns-load-balancing/09-ttl-countdown) in DNS as a load balancer; [How does a packet find a server it has never heard of?](/sessions/network-fundamentals/06-hop-by-hop) in Network fundamentals.

**TLD server.** The DNS server for a top-level domain such as .com or .in. It refers resolvers to the domain's authoritative servers. Read: [How does a resolver find amazon.com's address?](/sessions/application-layer/04-dns-hierarchy) in Application layer protocols.

**TLS termination.** The balancer holds the site's certificate and ends the client's TLS connection itself, decrypting each request before passing it on. An ALB does it so it can read requests; an NLB with a TLS listener does it too but still never reads HTTP. Read: [What can a balancer see at each layer?](/sessions/failover-and-layers/06-balancer-layers) and [How does a layer 7 balancer split one connection's requests?](/sessions/failover-and-layers/09-per-request) in Region failover and balancers at every layer.

**TLS (Transport Layer Security).** The encryption under HTTPS. Over TCP it runs its own handshake after TCP's and sends data in encrypted records, which changes the byte counts TCP carries. QUIC builds TLS 1.3 into its own handshake. Read: [How does the server know where your request ends?](/sessions/network-fundamentals/05-where-requests-end) and [What does "connection established" actually mean?](/sessions/network-fundamentals/08-connection-state) in Network fundamentals.

**Token bucket.** A rate limit with no window edges. Each caller's bucket holds up to B tokens and refills at r a second; each call takes one, and a call that finds it empty gets 429. It allows bursts up to B and an average of r. Read: [How do you stop one partner's bug from starving the others?](/sessions/uneven-load-lab/02-api-gateway) in Uneven load and the L7 proxy lab.

**Top-level domain (TLD).** The last part of a domain name: generic ones such as .com and .org, and country-code ones such as .in. A registry runs each, and its TLD servers answer for it. Read: [How does a resolver find amazon.com's address?](/sessions/application-layer/04-dns-hierarchy) and [What do you control when you buy a domain?](/sessions/application-layer/05-buying-a-domain) in Application layer protocols.

**Transaction.** A group of queries that a database treats as one unit: all of them take effect or none do. See ACID. Read: [Why does every fix in system design create a new problem?](/sessions/network-fundamentals/01-new-problems) in Network fundamentals.

**Transcoding.** Making a new encoded version of a video at another resolution, bitrate or codec. For films, platforms make every rung once, after upload, because converting per request repeats the same heavy work for every viewer; a live stream is transcoded continuously as it arrives. The lecturer called it downsampling. Read: [Why store every film in several qualities?](/sessions/video-streaming/02-quality-ladder) and [What happens between upload and ready to stream?](/sessions/video-streaming/07-upload-pipeline) in Case study: video streaming.

**Transport layer.** The layer that carries data between two programs, reliably (TCP) or not (UDP), using port numbers. It is layer 4. Read: [Why does your request get cut into pieces?](/sessions/network-fundamentals/04-cut-into-pieces) in Network fundamentals.

**Trickle ICE.** Sending each candidate through signalling the moment it is found, so testing can start while gathering continues. Read: [How does a call find a working path between two phones?](/sessions/scaling-consistent-hashing/03-call-setup) in WebRTC, scaling and consistent hashing.

**Tunable consistency.** Choosing R and W, in Cassandra per request through its consistency level, to make a quorum system favour fast writes or fast reads while keeping R + W > N. Read: [How many replicas must a read ask to see the latest write?](/sessions/replication-cap-quorums/08-read-quorums#tuning-r-and-w) in Replication, CAP and quorums.

**TURN server (Traversal Using Relays around NAT).** A relay that forwards media between two phones when no direct path works, as behind a symmetric NAT. Read: [How does a call find a working path between two phones?](/sessions/scaling-consistent-hashing/03-call-setup) in WebRTC, scaling and consistent hashing.

**Two-phase commit (2PC).** A coordinator runs two rounds. In the first, every participant saves the change durably and votes; in the second, it tells all of them to commit only if every vote was yes, and to abort otherwise. Writes wait for the slowest participant, locks stay held while prepared, and participants are stuck if the coordinator dies. Read: [Why did the app show the old price?](/sessions/caching-sharding/05-stale-price) in Caching and sharding; [What still breaks after you pick a good shard key?](/sessions/replication-cap-quorums/01-what-sharding-breaks) in Replication, CAP and quorums.

## U

**UDP (User Datagram Protocol).** A transport protocol that sends each datagram on its own: no handshake, no sequence numbers, no acknowledgements, no resends and no ordering, in an 8-byte header. Video calls, DNS and QUIC build on it. Read: [Why does one lost packet freeze a video call?](/sessions/application-layer/02-video-call-freeze) in Application layer protocols.

**Unicast.** One address, one place: the normal case, as opposed to anycast. Read: [How can one IP address answer from a hundred cities?](/sessions/dns-load-balancing/05-anycast-routing) in DNS as a load balancer.

**Upload service.** The part of a streaming backend that creators reach. It checks the upload, stores the original and its metadata row, then publishes an event so transcoding happens later. The lecturer called it the ingestion service. Read: [What happens between upload and ready to stream?](/sessions/video-streaming/07-upload-pipeline) in Case study: video streaming.

**Upstream deadline.** How long a proxy waits for a backend before giving up on that attempt, answering the client with 504 and counting the request out. Set it above healthy answers' times and below the client's own timeout; the backend may still finish, so retry only what is safe to repeat. Read: [What does an L7 proxy do with every request?](/sessions/uneven-load-lab/08-inside-the-proxy) in Uneven load and the L7 proxy lab.

**Utilization.** Arrival rate ÷ capacity. At 100% any slowdown starts a queue, and above it the queue grows by arrivals minus capacity every second. With random arrivals, queues form well below 100%, so plan peak load well below capacity. Read: [What happens when requests arrive faster than a server finishes?](/sessions/uneven-load-lab/05-queues-grow) in Uneven load and the L7 proxy lab.

## V

**Vertical scaling (scale up).** Replacing a machine with a stronger one. It is easy, but there is a ceiling and the price can climb. Read: [Should you buy a bigger server or add more servers?](/sessions/scaling-consistent-hashing/05-bigger-or-more) in WebRTC, scaling and consistent hashing.

**Virtual node (vnode).** One of many positions a physical machine owns on the hash ring. With many small arcs, a dead machine's keys spread over many neighbours and a newcomer takes a little from many. Read: [What stops one dead shard from taking down the next?](/sessions/scaling-consistent-hashing/09-virtual-nodes) in WebRTC, scaling and consistent hashing.

**Volatile memory.** Memory that is wiped when the process stops or the power goes. RAM is volatile; disk is persistent. Read: [Why keep the menu in RAM?](/basics#why-keep-the-menu-in-ram) in Basics.

**VPC (virtual private cloud).** A private network you define inside AWS for your servers. A private hosted zone answers only inside the VPCs linked to it. Read: [What decides where a search goes before the load balancer?](/sessions/dns-load-balancing/03-before-the-balancer) in DNS as a load balancer.

## W

**WAL (write-ahead log).** A file on disk where the database appends a record of every change, flushed before a commit is reported. It protects against a crash or a power cut, not against losing the disk or the machine. Read: [What survives if the whole server is destroyed?](/sessions/replication-cap-quorums/04-destroyed-server) in Replication, CAP and quorums; [How do you count views without drowning the database?](/sessions/caching-sharding/08-write-back) in Caching and sharding.

**Warming.** Getting each new segment into CDN caches before viewers ask for it. Read: [How much traffic does one IPL match generate?](/sessions/video-streaming/09-ipl-traffic) in Case study: video streaming.

**WebRTC (Web Real-Time Communication).** The standard for calls in browsers and apps: a server checks who you are, lets you into the room and passes the call details, then the media goes peer to peer when it can. Read: [Why can't a video call run over a WebSocket?](/sessions/scaling-consistent-hashing/01-video-over-websocket) and [How does a call find a working path between two phones?](/sessions/scaling-consistent-hashing/03-call-setup) in WebRTC, scaling and consistent hashing.

**WebSocket.** One long-lived connection, started by an HTTP upgrade (status 101), on which either side can send at any moment. It runs from client to server, not peer to peer. Read: [How does a chat message reach the other phone?](/sessions/application-layer/10-chat-delivery) in Application layer protocols.

**Weighted round robin.** Each backend gets as many turns per round as its weight: weights 2, 2 and 1 give A, B, C, A, B. NGINX's smooth version spreads a heavy backend's turns out. Weights suit differences known in advance, such as a smaller machine or a canary; they can't follow a server that slows at run time. Read: [Which backend should get the next request?](/sessions/uneven-load-lab/06-next-turn) in Uneven load and the L7 proxy lab.

**Weighted routing.** A Route 53 policy that gives each lookup one record with probability weight ÷ sum of weights. It splits lookups, not users or requests: one resolver's answer covers everyone behind it for the TTL, and one lookup can lead to one request or a hundred. To split requests by weight, use weighted target groups on an ALB listener rule. Read: [Why doesn't a 90/10 weight split requests 90/10?](/sessions/failover-and-layers/04-weighted-split) in Region failover and balancers at every layer.

**Window (TCP).** How many bytes, counting from the acknowledgement number, the receiver has room for right now, so the sender doesn't flood it. Every ACK carries one. Read: [Why does your request get cut into pieces?](/sessions/network-fundamentals/04-cut-into-pieces) in Network fundamentals; [How does the receiver know which bytes went missing?](/sessions/application-layer/01-missing-bytes) in Application layer protocols.

**Worker slots.** How many requests a server works on at once, such as its worker threads, each holding one request. A request that finds every slot busy waits in the server's queue. Read: [Why does the slow server hold four times as many requests?](/sessions/uneven-load-lab/04-in-flight) and [What happens when requests arrive faster than a server finishes?](/sessions/uneven-load-lab/05-queues-grow) in Uneven load and the L7 proxy lab.

**Working set.** The rows and indexes your queries read often. A database wants enough RAM to hold it. Read: [Should you buy a bigger server or add more servers?](/sessions/scaling-consistent-hashing/05-bigger-or-more) in WebRTC, scaling and consistent hashing; [Where can a copy of the data live?](/sessions/caching-sharding/01-where-copies-live) in Caching and sharding.

**Write-around (course meaning).** No TTL: a scheduled job rebuilds the cached value and overwrites it, so readers don't miss unless the key is lost. Most industry writing uses the term for writes that go straight to the database and skip the cache. Read: [What happens when a thousand requests miss at once?](/sessions/caching-sharding/07-stampede) in Caching and sharding.

**Write-back.** A write lands in the cache first and is written to the database later. It is fast, but a crash loses the writes not yet flushed, a durability failure. Read: [How do you count views without drowning the database?](/sessions/caching-sharding/08-write-back) in Caching and sharding.

**Write-through (course meaning).** The same write goes through to the cache and the database, kept in step with two-phase commit so neither commits while the other aborts. Writes are slow, and a reader can still briefly see the new value in one and the old in the other. In industry the term is looser: update the cache whenever you write the database, with no 2PC. Read: [Why did the app show the old price?](/sessions/caching-sharding/05-stale-price) in Caching and sharding.

## X

**X-Forwarded-For.** A header a layer 7 balancer adds with the address of whoever connected to it, since the backend's own connection comes from the balancer. Trust only the entry your balancer appended, the last one; earlier entries came from the client and can be made up. Read: [How does a layer 7 balancer split one connection's requests?](/sessions/failover-and-layers/09-per-request) in Region failover and balancers at every layer.

## Z

**Zone apex.** The bare domain, such as `example.com`, with nothing in front. DNS forbids a CNAME there; a Route 53 alias record works. Read: [How do you point a name at a balancer whose IPs keep changing?](/sessions/dns-load-balancing/06-alias-records) in DNS as a load balancer.

**Zone (DNS).** The part of the DNS namespace one set of authoritative servers answers for, such as amazon.com's records. Its owner can delegate parts of it to other servers. Read: [Where does the browser look for amazon.com's address first?](/sessions/application-layer/03-dns-caches) and [How does a resolver find amazon.com's address?](/sessions/application-layer/04-dns-hierarchy) in Application layer protocols.
