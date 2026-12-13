---
title: "Go deeper"
order: 4
---

# Go deeper

## Caching

- [Storage quotas and eviction criteria (MDN)](https://developer.mozilla.org/en-US/docs/Web/API/Storage_API/Storage_quotas_and_eviction_criteria): the real limits for local storage, session storage and IndexedDB in each browser, and when browsers delete a site's data.
- [HTTP caching, RFC 9111](https://www.rfc-editor.org/rfc/rfc9111.html): the standard behind `Cache-Control`, `s-maxage` and `private`, and the rules for when a shared cache such as a CDN may store and reuse a response.
- [Fastly's June 8, 2021 outage summary](https://www.fastly.com/blog/summary-of-june-8-outage): a short incident report on how one customer's valid settings change made 85% of a CDN's network return errors.
- [Cache-aside pattern (Microsoft)](https://learn.microsoft.com/en-us/azure/architecture/patterns/cache-aside): the read path, delete on write, and the ordering traps, with the trade-offs spelled out.
- [Key eviction (Redis)](https://redis.io/docs/latest/develop/reference/eviction/): every eviction policy, why Redis's LRU is approximate, and how its LFU counts decay.
- [Scaling Memcache at Facebook (NSDI 2013)](https://www.usenix.org/system/files/conference/nsdi13/nsdi13-final170_update.pdf): one shared cache at huge scale, including the leases that curb stampedes and stop stale sets, and the daemon that turns database commits into cache deletes.
- [Cache made consistent (Meta)](https://engineering.fb.com/2022/06/08/core-infra/cache-made-consistent/): how Meta measures cache inconsistency in production, and the race where a slow refill puts an old value back.
- [Caching challenges and strategies (AWS)](https://builder.aws.com/content/3K9TeXp6strMiJ4vhakpRD7BQWO/caching-challenges-and-strategies): what goes wrong with caches in a large fleet, from local copies to soft and hard TTLs.
- [Redis persistence](https://redis.io/docs/latest/operate/oss_and_stack/management/persistence/): RDB snapshots against the append-only file, and how much each can lose in a crash.

## Sharding

- [Choose a shard key (MongoDB)](https://www.mongodb.com/docs/manual/core/sharding-choose-a-shard-key/): cardinality, frequency and keys that only go up, from a real sharded database.
- [The Tail at Scale (Google)](https://research.google/pubs/the-tail-at-scale/): why a request that waits on many servers is slow far more often than any one server.
- [Sharding and IDs at Instagram (talk slides)](https://media.postgresql.org/sfpug/instagram_sfpug.pdf): how Instagram put the shard number inside every ID it generated.
