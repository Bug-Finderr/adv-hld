---
title: "Cheat sheet"
order: 3
---

# Cheat sheet

## Calls

| Topic | Remember |
|---|---|
| Chat vs video | Chat puts reliability first: a WebSocket over TCP. A call puts speed first: media over UDP, with recovery that gives up at a deadline |
| A lost frame | Wait briefly in a jitter buffer, ask for a resend (NACK) only if it can arrive before the frame is due on screen, otherwise skip it. If later frames were built on it, ask for a fresh keyframe |
| WebSocket | Reliable and ordered, over TCP or inside an HTTP/2 or HTTP/3 stream, so it can never skip a lost message. A TCP ack means the server got the bytes; a "delivered" tick needs the app's own acknowledgement |
| Media via a server | Setup over HTTP on TCP, media over UDP through the server. Costs latency, central bandwidth and congestion |
| Peer to peer | The server keeps setup; media goes straight between the phones. Usually, not always, the shortest path. A running call outlives the signalling server only until something needs a new message, such as an ICE restart after a network switch |
| Client vs server | A server listens on a known port; a client connects out. An established connection matches only its own two endpoints |
| What lets a packet in | NAT mapping translates private to public and back. NAT filtering decides which outside senders may use a mapping; some NATs let anyone. A firewall adds its own rules |
| Hole punching | Each phone sends first, so its own NAT treats the other's packets as replies. The sending does the work; a dropped first packet doesn't matter. Works through strict filtering; can fail with per-destination ports (symmetric NAT); fails if UDP is blocked |
| Signalling | The app's own channel carries the offer and answer (in SDP: codecs, ICE credentials, certificate fingerprint) and the candidates. Never media. Need not stay open, but must be trusted, since it carries the fingerprints |
| STUN | Tells a device its own public address and port. Also carries ICE's checks. Does not pass one phone's address to the other |
| ICE | Gathers host, server-reflexive and relayed candidates, checks pairs with acknowledged STUN requests, nominates one, chosen mainly by priority, not measured speed. A network switch usually needs an ICE restart through signalling |
| TURN | Relays media when no direct pair works, or to hide IP addresses. Ports 3478 (UDP, TCP) and 5349 (TLS, DTLS); 443 is an optional deployment some networks still block. Every relayed byte costs the operator |
| Security | DTLS handshake checks certificates against the fingerprints, then media flows as SRTP. Never unencrypted |
| Mesh | Every pair connected: n(n-1)/2 links, n-1 uploads per phone. Fine for 2 or 3 people |
| SFU | One upload per phone; forwards without decoding and picks what each person gets. A star. Simulcast: each sender uploads 2 or 3 qualities. One point of failure for the call |
| MCU | Decodes, mixes and re-encodes: one stream each way per phone, heavy server CPU, extra delay |

## Scaling

| Topic | Remember |
|---|---|
| Two pressures | Too many requests: scale the app servers. Too much data: scale the database. Load decides it, not the number of users |
| Vertical | A bigger machine. No routing or code changes. Do it first while it fits the budget and removes the bottleneck. Has a ceiling and only delays growth. Compare the cost of usable capacity, not RAM alone |
| Horizontal | More machines, of any size. Needs something to route requests and, for data, a way to split it. With spare capacity, and copies of any data, it can also survive one machine failing |
| Database sizing | Disk follows all the data. RAM follows the working set, the rows and indexes read often. CPU follows queries per second and their cost |
| Stateless | Handling a request needs no session kept from earlier requests, so any copy can answer. Reading a shared database doesn't change that |
| Four meanings of state | Request independence. Session affinity (a client must return to one server). Replicated state (same data everywhere, kept in sync). Partitioned state (different data per machine: shards, open WebSockets) |
| After splitting data | Place existing rows on their shard, create new rows there, route every read there, and spread data and requests evenly |
| Load balancer vs shard router | Load balancer: spreads requests over interchangeable servers (fairness). Shard router: maps a key to the shard that owns it (correctness). The lecturer calls both the load balancer. Routing can live in clients, a proxy such as `mongos`, or any node |
| Health checks | Noticing takes intervals and thresholds: AWS's load balancer defaults to a check every 30 s and 2 failures, about a minute. A blip need not change membership |

## Choosing a shard

| Topic | Remember |
|---|---|
| mod N | Fixed per key, not round robin. Even only if the IDs are. From N to N + 1 shards about 1/(N + 1) of keys stay, so about N/(N + 1) move: 80% from 4 to 5. A crash changes N too, if the router drops the dead shard |
| Lookup map | Each user's shard stored in a database, loaded into the router's RAM. Adding a shard moves nobody; new shards may run hot; rebalance now and then |
| Router limits | Memory is fine (a billion 16-byte IDs is 16 GB). Request rate is the limit, so you run many routers, and their copies of the map can disagree: 404s, rows written to the wrong shard |
| Stale maps | Shards check ownership or the map's version and reject or redirect (MongoDB's `StaleConfig`, Redis Cluster's `MOVED`); the router refreshes and retries |

## Hash ring and virtual nodes

| Topic | Remember |
|---|---|
| Hash function | Any input to a fixed range. Collisions are normal; a good one spreads inputs evenly. Use a library's |
| Ring lookup | Hash machines and keys into one fixed range. Owner: the first position at or after the key's hash, an exact match included; past the largest, wrap to the smallest. Binary search: O(log V) for V positions |
| Consistent | Monotonic: when a machine joins, only keys moving to it move; when one leaves, only its keys move. Expected movement about 1/(N + 1) on a join, 1/N on a leave |
| Plain ring's problems | A dead shard's whole arc lands on one neighbour, which can fall in turn (the domino effect). A new shard relieves only the arc it lands in |
| Requests vs data | When the router drops a dead shard, its requests move at once; its data stays on the dead disk unless a replica holds a copy. A blip need not change membership |
| Virtual nodes | Each machine at several positions (salted hashes); a lookup returns the machine. A death usually spreads over several survivors, and a join usually takes slices from several machines. Shares are fair only on average |
| How many | The lecturer: 16 to 32. Cassandra ships 16 and its guide compares 1, 4, 8 and 16, warning that more costs availability. NGINX: 160 points per server. Bigger machines can take more |
| Positions, data, work | Owning more of the ring, storing more rows and doing more work are three different things. One hot key overloads its shard however the ring is cut |
| Headroom | Virtual nodes move load; they add no capacity. Losing one of N machines at load L leaves N - 1 at L × N/(N - 1): four at 80% become three at about 107% |
| Which approach | Stateless app servers: round robin or least connections. Shards behind one router: a lookup map works. Shards behind many routers: a ring with virtual nodes. Key ranges (MongoDB) and fixed hash slots (Redis Cluster's 16,384) are other ways to shard |
