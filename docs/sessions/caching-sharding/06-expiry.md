---
title: "What could go wrong if cached copies just expire?"

actors: [phone, app, cache, db]
focus: cache
---

:::: beat
The class's board held four cached entries, each stamped with the moment it stops being valid: `a` on 3 December at 10:00 PM, `b` on 10 December at 11:00 PM, `c` on 12 December at 12:01 PM and `m` on 15 December at 11:59 PM.

That stamp comes from the entry's **time to live (TTL)**: how long a copy may be served after it is stored. Keeping the cache in step with the database on every write turned out to be hard (see [Why did the app show the old price?](/sessions/caching-sharding/05-stale-price)). TTL is the cheaper deal: nothing promises the copy is current, but it stops being used when its time runs out.

::: fig
<Board src="/boards/L05/ttl-four-entries.jpg" at="1:26:30" caption="Four cached entries, each with its own expiry date. Above them, a:10 cached with a one-hour lifetime." />
:::

::: predict
It is 11:01 PM on 10 December, and `b` expired a minute ago. Nobody has asked for it. Should something refresh `b` now, delete it now, or leave it alone?
:::
::::

> TTL answers one question: may this copy still be served? Removing the copy and fetching a new one are separate decisions.

## How TTL works

:::: beat
Each entry stores either an exact expiry ("valid until 10 Dec, 11:00 PM") or the time it was stored plus a duration ("valid for 1 hour"). Every read checks the clock:

- **Present and not expired:** a hit.
- **Present but expired:** a miss. The value still sits in memory, but it must not be used.

The lecturer estimated that TTL handles invalidation in 80 to 90% of cases. That is his estimate, not a survey, but TTLs are everywhere: DNS records and HTTP caches use them too.

Nothing has to coordinate. In TTL-only caching, a write to the database never touches the cache, and each copy just stops being trusted on schedule. The price is staleness: a change made right after a copy was stored stays invisible until that copy expires.

So TTL gives **eventual consistency**: copies may lag the database for a while, then catch up. With a fixed expiry, a copy that was current when stored stops being served at most one TTL after a change (a slow refill can stretch that; the last check below shows how). The board labels it exactly that, "TTL (Eventual Consistency)".

::: fig
```seq
note db: ₹280 at 9:04
app -> cache: 9:05 get
cache --> app: ₹250 till 9:10
app -> cache: 9:11 get
cache --> app: expired: miss
app -> db: read price
db --> app: ₹280
app -> cache: set till 9:21
```
:::
::::

How long should a TTL be? The class's answer: there is no generic number. Ask how fast this data changes, what a stale copy costs and who reads it. A live cricket score might get a few seconds, a restaurant's "open now" flag a minute, its photo gallery a day.

## Should anything happen at expiry?

Back to `b` at 11:01 PM. Students gave three reasons not to refresh each entry the moment it expires:

1. **The next read is when it matters.** That read makes the entry the most recently used one again, which is exactly when a fresh copy pays off.
2. **Nobody may read it again.** Refreshing it then is a database query for nothing.
3. **Entries expire every second.** New entries arrive all the time, so a job on a fixed schedule is early for some and late for others. To be exact it would have to run every second: "a brutal waste of resources", in the lecturer's words.

The class's conclusion: with TTL, invalidation is **lazy**. A read that finds the entry expired treats it as a miss and deletes it. Whether a new copy goes in, and when, is a separate refill decision; the lecturer noted it might happen in the background.

Reason 3 overstates one thing: removing expired entries on time needs no scan every second. Keep a **min-heap** of expiry times, a structure that always hands you the earliest one first (the priority queue students suggest below). A cleanup step then handles only the records that are due, never the whole cache. Real caches mix both styles. [Redis](https://redis.io/docs/latest/commands/expire/) deletes an expired key when a client touches it, and also periodically tests a few random keys that have a TTL, because some will never be read again.

What stays wasteful is eager *refilling*: a database query, maybe an expensive computation, for every expired entry whether or not anyone reads it again. The exception is a few hot, expensive keys, where waiting for a reader to miss is the dangerous part: that is the next unit, [What happens when a thousand requests miss at once?](/sessions/caching-sharding/07-stampede)

So for `b`: leaving it alone, the class's answer, is fine, and deleting it now is fine too. Refetching it now is the waste, since nobody may ever read it.

## Three decisions, not one

:::: beat
A student noticed the cost of lazy expiry: an expired entry keeps using memory until someone reads it. Should TTL clear entries fast to save space? The lecturer said no: space is not TTL's job. The **eviction policy** frees space, and under LRU entries nobody reads drift to the back and get pushed out.

That splits one vague job into three:

::: fig Three separate decisions
| Decision | Question it answers | Made by |
|---|---|---|
| Expiry | May this copy still be served? | The TTL |
| Eviction | Memory is full: which entry goes? | The eviction policy, such as LRU |
| Refill | A copy is missing: fetch a new one, when, and who? | The app on a miss, or a background job |
:::
::::

:::: beat
One catch the class skipped. LRU ranks entries by last use, not by expiry. An entry used a second before it expired sits at the front, so when space runs out LRU may throw out a valid entry and keep the dead one. A careful cache **purges** expired entries first and evicts only if it still needs room, which is why the eviction rules in [What do you throw out when the cache is full?](/sessions/caching-sharding/04-the-cache-is-full-what-do) clear expired entries before evicting.

::: fig Room for 3, a new entry arrives
```strip
[before, newest first] ~menu:9 expired <-> menu:4 <-> menu:7
[evict first] *menu:2 <-> ~menu:9 expired <-> menu:4 | !menu:7
[purge first] *menu:2 <-> menu:4 <-> menu:7 | !menu:9
> evicting first throws out menu:7, still valid, and keeps the dead menu:9
```
:::

Refill, the third decision, belongs to the app in cache-aside. As the two kinds of get in [Can another server see what this server cached?](/sessions/caching-sharding/03-shared-or-local) showed, the cache only answers "miss"; the app decides whether to read the database and store a new copy.
::::

## Why doesn't the cache sync itself?

:::: beat
Students asked why the app server has to do all this. They proposed three alternatives:

- **Cache first.** The app writes the new value to the cache, and the cache updates the database. The lecturer's catch: the cache keeps data in RAM, so a crash before it passes the write on loses it. This idea returns as write-back in [How do you count views without drowning the database?](/sessions/caching-sharding/08-write-back)
- **Database first.** The app writes the database, and the database pushes the new value into the cache.
- **The cache refreshes itself.** It keeps a priority queue of expiry times and refetches each expired entry from the database on its own.

One student objected that syncing breaks reading right after writing. Compare the two directions: cache first, the next read from the cache already sees the new value; database first, a read sees the old value until the push lands, so old or new depends on timing. The lecturer's reply: TTL already serves old values after a write, and we accepted that. Read-after-write is not the reason.

::: fig
<Board src="/boards/L05/ttl-sync-directions.jpg" at="1:35:10" caption="Top: the app writes a:20 to the cache, which syncs the database; normalised tables sit behind it. Bottom: the app writes the database; the cache says a:10 until the database pushes the change." />
:::
::::

The real reason is the tables on the right of that board. `a = 10` is a toy. A real cached value is often computed. The lecturer's example is a team's chance of winning a Test match, worked out from historical results, the current players' form and the coach's record. Those facts sit in **normalised** tables, each fact stored once. No table holds the answer; code computes it from many rows.

The database could compute it (PostgreSQL can run almost any logic; even Redis runs scripts). Keeping it out is a choice: the lecturer's rule is **one layer of intelligence, the application**. The database answers queries, the cache returns a value for a key, and the app does every calculation. Put the same logic in three places and, when a number comes out wrong, you will not know which copy broke it.

::: fold Can the database at least send deletes? | Facebook, invalidation
Facebook's 2013 paper describes a daemon beside each database that reads committed statements and sends the caches deletes for the keys the app named in them ([Scaling Memcache at Facebook](https://www.usenix.org/system/files/conference/nsdi13/nsdi13-final170_update.pdf), section 4.1). That pipeline carries deletes, never new values; the app rebuilds the value on the next read.
:::

::: fold Coding a cache with expiry | boundary, overwrite, heap
A spec must answer questions a diagram never asks. This trace picks one set of answers: room for 3, a 10-second TTL from when an entry is stored, an entry that expires at T is gone at T, expired entries purged before anything else, reads that go through the cache, and a min-heap of (expiry, key) records.

| t | Call | What happens | Cache after, newest first (expiry) |
|---|---|---|---|
| 0 | read A | Miss: read database, store | A (10) |
| 2 | read B | Miss: store | B (12), A (10) |
| 3 | put A | New value; its clock restarts. Heap still holds the old record (10, A) | A (13), B (12) |
| 5 | read C | Miss: store | C (15), A (13), B (12) |
| 8 | read B | Hit; expiry stays 12 | B (12), C (15), A (13) |
| 10 | read D | Record (10, A) pops, but A now expires at 13: skip it. Miss, cache full: evict A, the least recent. Its record (13, A) stays in the heap | D (20), B (12), C (15) |
| 12 | read E | B expires at 12: purged, not evicted. E misses, stored | E (22), D (20), C (15) |
| 12 | read F | Same second, handled after the call above. Miss, cache full: evict C, the least recent | F (22), E (22), D (20) |

Each row is a choice your spec must state:

- **The boundary.** Here an entry that expires at 12 is gone at 12. Some systems keep it valid through 12. Off-by-one bugs live here.
- **Fixed or sliding.** With fixed expiry, a hit leaves the expiry alone, as at t = 8. Sliding expiry restarts the clock on every access, as login sessions often do; a busy entry then never expires and can stay stale forever, so if freshness needs an upper bound, use fixed expiry or cap sliding expiry with an absolute limit ([Microsoft's caching docs](https://learn.microsoft.com/en-us/aspnet/core/performance/caching/memory) warn about exactly this).
- **What an overwrite does.** Here `put` restarts the clock. In Redis, a plain [`SET`](https://redis.io/docs/latest/commands/set/) discards the old TTL entirely unless you pass `KEEPTTL`.
- **Stale heap records.** Rewriting or evicting a key leaves its old record in the heap. Check a popped record against the live entry before deleting anything.
- **Equal timestamps.** Calls with the same time are handled in arrival order.
:::

::: check Two app servers each keep their own copy of `price:42` with a 10-minute TTL. Server 1 stored it at 9:00, server 2 at 9:07. The price changes at 9:08. When does every user see the new price?
Not until 9:17, assuming each server refetches from the database once its copy expires. Server 1's copy expires at 9:10 and server 2's at 9:17, so between those times a user can see the new price on one request and the old price on the next, depending on which server the load balancer picks. Each server's copy has its own expiry, its own recency order and its own capacity.
:::

::: check Two caches get the same calls. Each has room for 3 and a fixed 8-second TTL, an entry is gone at its expiry time, and expired entries are removed before each call. One evicts by LRU, the other by LFU with ties going to the least recently used. An update restarts the clock and makes the entry the most recent, but keeps its LFU count; gets are plain lookups. Calls: put A at 0, put B at 1, get A at 2 and 3, put C at 4, put B with a new value at 5, put D at 6, get A and get C at 7, put E at 8. Which key does each cache remove at 6 and at 8, and which removals are evictions?
LRU: B's update at 5 made it the most recent, so at 6 the order is B, C, A, and A is evicted. At 7, `get A` misses and `get C` moves C to the front. At 8 nothing has expired, so E evicts B. Two evictions; it holds E, C and D.

LFU: at 6 the counts are A 3, B 1 (the update kept its count) and C 1. B and C tie, and C was touched less recently, so C is evicted. At 7, `get A` hits, since A is valid until 8. At 8, A's expiry arrives and it is purged before anything else, so E fits with nothing evicted. One eviction; it holds E, D and B.

A was the LFU cache's most used key and still left: a high count protects an entry from eviction, not from expiry.
:::

::: check Profiles are cached with a 10-minute TTL. A user changes their name. Can anyone see the old name for longer than 10 minutes?
Yes. The 10-minute bound counts from when the copy was stored and holds only if the copy was current then. Suppose a reader missed, fetched the old name and stalled; the rename commits; then the slow reader stores the old name with a fresh 10-minute clock. The old name now lasts 10 minutes plus the gap between the rename committing and the slow store. A copy read from a database replica that was behind adds the replica's lag in the same way.
:::
