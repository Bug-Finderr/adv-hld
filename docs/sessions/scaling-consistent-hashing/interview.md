---
title: "Interview angle"
order: 1
---

# Interview angle

When a design has data split across machines (a sharded database, a distributed cache, chat servers holding connections) or live audio and video, say these out loud without being asked:

1. **How a key finds its machine.** "I'll shard by `user_id` and route with a hash ring with virtual nodes, so adding a machine moves only the keys that go to it, about 1/(N + 1) of them."
2. **What happens when a machine dies:** how you notice, where its requests go, where its data lives, and the spare capacity you keep.
3. **For calls, the path the media takes:** peer to peer when a direct path works, a TURN relay when it doesn't, an SFU for groups.
4. **Scale up first** while a bigger machine fits the budget and fixes the bottleneck, and say what would make you scale out.

::: details "Why not just use hash(key) mod N?"
**Because N is inside the formula: change N and almost every key moves.**

- From 4 to 5 shards a key stays only if both remainders match, about 1 in 5, so about 80% of keys move, between almost every pair of shards.
- A crash that drops N does the same: from 4 to 3, about 75% move.
- A hash ring uses a fixed range, and only keys in the new machine's arcs move, all of them to it. Expect about 1/(N + 1) of keys on a join and 1/N on a leave.
- Don't call mod N round robin. It is fixed per key, so one user's requests always reach one shard, which is exactly what a shard needs.
:::

::: details "Why not keep a table of which user lives on which shard?"
**With one router it works. With many, their copies can disagree.**

- A per-user map moves nobody when a shard joins: new users go to the new shard, which may run hot until you rebalance.
- Memory is rarely the problem. A billion 16-byte IDs is 16 GB, before shard numbers and overhead. Request rate is, since every request passes a router, so you run many.
- A router with an old map reads from the wrong shard and gets a 404, or writes rows where later reads won't look.
- Real systems let the shards check: a shard rejects or redirects a request for data it no longer owns, or one routed with an old map version (MongoDB's `StaleConfig`, Redis Cluster's `MOVED`), and the router refreshes.
- A hash ring needs only a short shared list of positions instead of a per-user map.
:::

::: details "Two students on different campuses start a video call. How does it connect, and what if one is behind a strict firewall?"
**Setup through your server, media peer to peer when ICE finds a direct path, a TURN relay when it doesn't.**

- **Signalling** over the app's own channel, a WebSocket or HTTPS, carries the offer and answer in SDP (codecs, certificate fingerprint) and each phone's candidate addresses.
- Each phone learns its public address from a **STUN** server. **ICE** pairs host, public and relayed candidates and checks them with acknowledged STUN requests, which also punch the holes through both NATs. It nominates a working pair, chosen mainly by priority, not measured speed.
- A **DTLS** handshake checks the fingerprints, then media flows as encrypted **SRTP** over UDP.
- If UDP is blocked, or one NAT changes ports per destination while the other filters strictly, the call goes through **TURN**: port 3478 over UDP or TCP, 5349 over TLS. Some operators also run TURN on 443, the HTTPS port, which some networks still block. Every relayed byte costs you, so place relays near users.
- Name the failure cases: if signalling dies mid-call, media keeps flowing, but a phone that switches networks usually needs an ICE restart, which can't happen without signalling.
:::

::: details "Now the call has 50 people."
**A mesh can't carry it. Use an SFU.**

- A mesh needs 50 × 49 / 2 = 1,225 connections, and each phone uploads 49 copies of its video: 73.5 Mbps at 1.5 Mbps per camera.
- With an SFU each phone uploads once, or 2 or 3 qualities with simulcast. The SFU forwards a subset (the active speaker, thumbnails) at qualities each device can take.
- An MCU mixes everything into one stream per person. Use it only for clients that can take one stream, such as phone dial-in: it costs heavy server CPU and adds delay.
- The SFU is now a single point of failure for the room. Say how a room moves to another SFU through signalling, and spread rooms across SFUs, for example by hashing the room ID.
:::

::: details "Your one app server is at 90% CPU. Bigger server or more servers?"
**A bigger one first, if it fits the budget and fixes the bottleneck.**

- Check what is saturated first. If the database is at 100%, a bigger app server changes nothing.
- A bigger machine needs no load balancer and no code change: a few clicks and a few extra dollars, as the lecturer put it.
- It runs out: there is a ceiling, and the biggest machines can carry a price premium. Compare the cost of the capacity you need, plus what running several machines costs.
- One machine can't survive its own failure. That alone can justify a second.
- For a database, RAM has to hold the working set, the rows and indexes read often, and CPU follows the query load.
:::

::: details "A shard on your ring dies. Walk me through it."
**Once the router drops it, its requests move at once. Its data doesn't.**

- Noticing takes a few failed health checks. A short blip shouldn't change who owns what; Amazon's Dynamo keeps a temporary outage apart from removing a machine for good.
- On a plain ring the whole arc lands on the next shard, which can overload and pass it on: the domino effect. With virtual nodes the dead machine's arcs usually go to several survivors, still not equally.
- The new owner needs the data. Replicas on the next distinct machines clockwise give it a ready copy, possibly slightly behind.
- None of this adds capacity. Four machines at 80% become three at about 107%. Keep headroom, and add machines before shards fill up.
:::

::: details "How many virtual nodes per server, and what does more cost?"
**Enough to smooth the split, and databases often choose fewer than you'd guess.**

- The lecturer said 16 to 32. Cassandra ships with 16 tokens per node; its production guide compares 1, 4, 8 and 16, and warns that more tokens mean sharing data with more peers and lower availability. NGINX's consistent hash uses 160 points per server, since it routes requests and stores no data.
- More positions smooth the split and spread a failure wider. They cost a bigger list to keep identical on every router and, in a database, more machines streaming data on every membership change.
- Give a machine with twice the capacity about twice the positions.
:::

::: details Twist: "The app servers now keep each user's session in memory. Does round robin still work?"
**No. The app tier now needs session affinity.**

- Round robin sends users to servers that don't hold their session.
- One way out: sticky sessions, routing each user back to the same server by a cookie or a hash of the user ID. Sessions vanish when that server dies, and load can drift unevenly.
- The usual answer: move sessions to a shared store such as Redis or the database, so the servers are stateless again and any of them can answer.
- Say it precisely: a request now depends on session state kept on one server, which is exactly what stateless rules out.
:::

::: details Twist: "You added a server to relieve the hot shard, and it didn't help."
**The hash chose its positions, and they missed the hot shard, or the heat is one key.**

- Virtual nodes split the ring fairly only on average. A new machine can take slices from three machines and none from the one you meant to relieve.
- Check whether the load comes from many users or one hot key. No placement splits a single key's traffic.
- Options: place a position by hand inside the hot shard's arc (Cassandra's `initial_token` allows it), or, for one hot key, cache it or spread its reads over replicas.
:::
