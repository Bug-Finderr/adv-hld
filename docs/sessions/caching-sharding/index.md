---
title: "Caching and sharding"
date: "2026-12-03"
part: "cache"
summary: "Where copies of data can live, what to evict, why copies go stale and what each fix really guarantees, stampedes and write-back, then how to pick a shard key by trying to break it."
---

## You'll be able to

- Follow a request from phone to database, name every place a copy could answer it, and say who can read each copy and what clears it.
- Decide whether a CDN is worth paying for, and tell from a response's `Cache-Control` header, the CDN's cache key and its settings whether an edge may share it.
- Build an LRU or LFU cache with expiry, and keep expiry, eviction and refill as three separate decisions.
- Explain why a cache shows an old value, why "write to both places" fails across machines, and what retries, idempotency and two-phase commit each guarantee.
- Stop a stampede on an expensive key, and choose TTL, scheduled refresh (the course's write-around) or write-back per feature, from what a stale read and a lost write would cost.
- Choose a shard key by listing the requests first, then testing each candidate for even data and load, high cardinality, presence in almost every request and never changing.

## The story so far

[WebRTC, scaling and consistent hashing](/sessions/scaling-consistent-hashing/) spread requests over many stateless app servers and used consistent hashing to decide which server owns which key. Two problems were left. Every request still pays for a trip to the database, and the database itself will soon outgrow one machine.

This session answers both. **Caching** keeps copies of hot data close, so most reads can stop before the database. **Sharding** splits the database across machines so it can keep growing. Along the way you meet the class's own examples (a coding contest leaderboard, view counts on a viral reel and a bank's transfers), plus a live cricket scorecard and a food delivery app's menu prices. It uses DNS from [Application layer protocols](/sessions/application-layer/).

[Replication, CAP and quorums](/sessions/replication-cap-quorums/) picks up where this ends: what sharding breaks, and how to keep several copies of each shard in agreement.
