---
title: "WebRTC, scaling and consistent hashing"
date: "2026-12-02"
part: "lb"
summary: "Why calls send media over UDP and peer to peer, how WebRTC gets through NATs, mesh vs SFU, scaling up or out, and how a hash ring with virtual nodes decides which shard holds each user."
---

## You'll be able to

- Explain why a WebSocket is the wrong carrier for a call's video, and what a receiver does about a lost frame.
- Follow a call from joining the room to encrypted media: signalling, STUN, hole punching, ICE's checks, and TURN when no direct path works.
- Choose a mesh, an SFU or an MCU for a group call, and back the choice with connection and upload counts.
- Decide whether to scale up or out, and explain why splitting a database is harder than adding app servers.
- Show with numbers why `user_id mod N` moves most users when a shard joins, and what goes wrong when several routers each hold a lookup map.
- Route keys on a hash ring by hand, with and without virtual nodes, through exact matches, wrap-around, joins and leaves.
- Keep apart owning a key, storing its data and carrying its load, and say what virtual nodes can't fix.

## The story so far

This class came straight after [Application layer protocols](/sessions/application-layer/); the one scheduled between them was cancelled, so there is nothing to catch up on. It opened with 15 minutes of revision from that session and [Network fundamentals](/sessions/network-fundamentals/); reread those first if UDP, NAT or WebSockets feel hazy.

The first half finishes the networking thread with live video calls: why their media shouldn't use a WebSocket, how two phones behind NATs reach each other, and what changes when ten people join. Then the lecturer turned to revising high level design and listed it on the board: scaling, load balancing, caching (eviction and invalidation), sharding, and replication (CAP and quorums). Fault tolerance gets no class of its own, he said, though case studies may bring it in. This session covers scaling, routing and consistent hashing; the course's later load-balancing classes, starting with [DNS as a load balancer](/sessions/dns-load-balancing/), assume you already know consistent hashing, so this is where you learn it.

Along the way you meet the class's own examples: two friends on Bangalore campuses with the call's server in the USA, Scaler's database tables, user 100's profile, and six users moving from `mod 4` to `mod 5`.

The lecturer planned caching and sharding next, replication after it, then a case study, and that is how it went: [Caching and sharding](/sessions/caching-sharding/), [Replication, CAP and quorums](/sessions/replication-cap-quorums/) and [Case study: video streaming](/sessions/video-streaming/).
