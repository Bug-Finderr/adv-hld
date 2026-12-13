---
title: "Cheat sheet"
order: 3
---

# Cheat sheet

## Where copies live

| Topic | Remember |
|---|---|
| Every place | Device storage and the browser's HTTP cache, DNS caches (browser, OS, router, resolver), CDN, load balancer as reverse proxy, app server memory, a cache server such as Redis, the database's own buffer pool |
| Device storage | Cookies about 4 KB each, sent with matching requests. Session storage 5 MiB per origin, one tab. Local storage 5 MiB per origin, all tabs. IndexedDB up to 60% of the disk in Chrome. The user controls all of it |
| Database memory | Saves only the disk read; each query still costs a connection, CPU and a round trip. Size RAM for the working set, not the whole disk |
| CDN | Copies near users, at edges. Reuse is decided by `Cache-Control`, the cache key and the CDN's own settings, not "static only". Anything personal is `private` or `no-store`, with caching off for that route in the CDN too. Justify by user location, traffic and cost. An outage takes your site down or floods the origin |
| Local vs shared | Local: only its own server reads it. Shared (the course says global): every server reads it. Distributed: split across several machines |

## Reading and evicting

| Topic | Remember |
|---|---|
| Cache-aside | Read: cache first, on a miss the database, then store. Write: update the database, then delete the key. The class's version skips the delete |
| Two kinds of get | Plain get: a miss returns nothing and stores nothing. Read path: a miss loads, stores and may evict |
| Eviction | Needed because RAM costs far more than disk. LRU is the usual choice: hash map plus doubly linked list, O(1). LFU: count buckets, ties go to the least recent |
| Three decisions | Expiry: may this copy still be served? Eviction: memory is full, which entry goes? Refill: who fetches a new copy, and when? Purge expired entries before evicting |

## Stale data and writes

| Topic | Remember |
|---|---|
| Stale data | Writes that skip the cache leave an old copy behind. Fix: invalidation, by deleting on write, expiring, or both |
| Write to both? | A lost ack looks like a failed write, and a rollback can fail too. The cache and the database share no transaction manager |
| Guarantees | Backoff: when to retry. Idempotency: is a repeat safe. 2PC: both commit or neither. Isolation: what readers see mid-write. Durability: what survives a crash |
| Write-through (course) | Cache and database updated together with 2PC: atomic and slow, still not visible everywhere at the same instant, and Redis can't take part. Industry meaning: update the cache whenever you write the database, no 2PC |
| Consistency | Immediate (the course's term): once a write is confirmed, every later read sees it, whichever copy answers. Eventual: copies lag, then catch up |

## Freshness strategies

| Topic | Remember |
|---|---|
| TTL | Per-entry expiry, set by how fast the data changes and what staleness costs. Eventual: stale up to one TTL, longer if a slow refill stores an old value. Expired entries removed lazily on read; Redis also samples |
| Stampede | A hot key expires and every request during the rebuild runs the same query. Shared or local doesn't fix it; limiting rebuilders does: per-server coalescing (one per server), a shared lock or lease (one in total, while the lock holds) |
| Write-around (course) | No TTL; a scheduled job rebuilds and overwrites. Stale up to one interval plus the rebuild time, frozen if runs fail, so alert on age. Industry meaning: writes skip the cache |
| Write-back | Writes land in the cache and are flushed to the database later. Fast. RAM-only loses writes on a crash; AOF or a durable log shrinks the loss. For views, never for money |
| Pick a strategy | Must be exact: read the primary database in the same transaction, with a lock or conditional update. Some staleness is fine: TTL. Expensive and widely read: scheduled refresh. A flood of writes, loss is fine: write-back |

## Sharding

| Topic | Remember |
|---|---|
| Sharding | Split rows across machines; replication copies them instead. Same key value, same shard |
| Shard key tests | 1. Even data and load. 2. High cardinality. 3. In almost every request. 4. Never changes. Try to break each candidate |
| Hashing | Cannot raise cardinality: 3 inputs give at most 3 outputs. Adding a column to the key can |
| Fan-out | A request that touches more than one shard; it waits for the slowest. Without the key, every shard. Scatter-gather for rare queries; a lookup table or the shard inside the ID for common ones |
| Banking | List the requests first; `user_id` is in all four. Each transfer is stored on both users' shards: the money moves atomically, and the history rows are written after it, once each |
