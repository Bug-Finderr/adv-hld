---
title: "What do you throw out when the cache is full?"

actors: [phone, app, cache, db]
focus: cache
---

:::: beat
A food delivery app keeps menus, restaurant pages and computed stats in a cache with 5 GB of RAM. Everything it would like to keep there adds up to 12 GB. A customer opens a menu nobody has asked for in a while. The cache misses, the app reads the menu from the database, and goes to store it. There is no room.

::: fig
```seq
phone -> app: open menu
app -> cache: get menu:4
cache --> app: miss
app -> db: read menu:4
db --> app: menu
app -> cache: set menu:4
bad cache: no room
cache -> cache: evict something
```
:::

::: predict
Which entry would you delete to make room, and how would you know it's the right one?
:::
::::

## Why a cache fills up

A cache earns its place through the four savings in [Where can a copy of the data live?](/sessions/caching-sharding/01-where-copies-live). The class then turned it around: every solution brings its own problems. When the lecturer asked for caching's problems, the first answers were more benefits, and he pointed out those were solutions, not problems. The two real ones are limited space, which this unit covers, and stale data, which the next unit, [Why did the app show the old price?](/sessions/caching-sharding/05-stale-price), takes on.

> A cache always has limited capacity, because RAM costs far more than disk.

:::: beat
Keeping your whole database in RAM means paying for the data twice: once on disk and once in memory that costs many times more per gigabyte. You can always buy more RAM; the lecturer's point is that the bill grows fast. So a cache holds a slice of the data, and sooner or later something must go.

Deciding what to remove to make space is called **eviction**. The rule you use is the **eviction policy**. The goal is to delete the entry least likely to be asked for again. Delete something that will be asked for in a minute and you have sabotaged your own cache.

Limited space hurts most when the data people actually read, the **hot set**, is bigger than the cache. In the class's example, 5 GB of the 12 GB gets nearly all the reads and the other 7 GB is rarely touched, so a 5 GB cache serves almost everyone and eviction mostly throws out cold entries. (Keys and bookkeeping take memory too, so in practice you want the hot set comfortably smaller than the cache, not equal to it.)

::: fig
<Board src="/boards/L05/eviction-capacity.jpg" at="0:55:10" caption="5 GB of cache against 12 GB of data; LRU underlined; the LFU counterexample on the right." />
:::
::::

## Which entry goes?

::: fold Which policy? | LRU, LFU, FIFO
| Policy | Removes | Fails when |
|---|---|---|
| LRU, least recently used | The entry used longest ago | A big one-time scan pushes out the hot set |
| LFU, least frequently used | The entry used the fewest times | Plain LFU: a new item is suddenly popular but has few uses so far |
| FIFO, first in first out | The entry stored longest ago | An old entry is still popular |
| MRU, most recently used | The entry used most recently | Almost always; it only fits loops that cycle through more data than fits |

The class also named MFU and LIFO. They exist; you will rarely pick them.
:::

LFU (least frequently used: evict the entry used the fewest times) sounds smart, so look at the class's counterexample. A cache holds ten videos: nine have millions of views, one has 100. LFU throws out the one with 100. But that video is in the cache because someone asked for it recently. Maybe it was uploaded five minutes ago and is about to go viral. A count says how many, not when. Real LFU implementations soften this by letting counts decay over time, so old popularity cannot protect a key forever.

**LRU (least recently used: evict the entry used longest ago) is the usual starting point**, and the class's default. It keeps what was used recently, which matches how most people browse. The exact version below is the one you code in interviews; real cache servers approximate it.

::: fold How Redis does it | maxmemory, allkeys-lru, sampling
Redis, a widely used cache server, sets no memory limit on 64-bit machines out of the box, so it evicts nothing until you set one with `maxmemory`. The default policy in its [config file](https://github.com/redis/redis/blob/7.4.0/redis.conf), `noeviction`, then refuses commands that add data while reads keep working. Its [eviction docs](https://redis.io/docs/latest/develop/reference/eviction/) call `allkeys-lru` a good default when you have no reason to prefer another. Managed Redis services may ship other defaults.

Its LRU is approximate: it samples a few keys at a time (5 by default), keeps a pool of the best candidates, and evicts the least recently used in that pool. Exact LRU would cost more memory per key.

Its [LFU](https://redis.io/docs/latest/develop/reference/eviction/#lfu-eviction) keeps a small counter per key that decays while the key goes unused (by default, once a minute), and a new key starts with a small [head-start count](https://github.com/redis/redis/blob/7.4.0/redis.conf) (5) so it is not thrown out at once.
:::

If you suspect LRU is the problem, the class's advice is to look first at slow queries, schema design, client or CDN caching and your own algorithms. Swapping the policy rarely moves the needle.

## How LRU works in O(1)

:::: beat
This is a classic coding round question, and the assignment builds on it. O(1) means every call takes the same few steps, however many entries the cache holds. You need two structures working together.

- A **hash map** from each key to that key's node in a list, so finding the node takes one step.
- A **doubly linked list** that keeps nodes in order of use, most recent first. On a hit, unlink the node and move it to the front. Each node knows both neighbours, so that is also one step. With only forward pointers you would have to walk from the front to find the node before it.
- To evict, drop the node at the back and delete its key from the map.

::: fig How LRU works in O(1)
```strip
[hash map] menu:42 | menu:7 | menu:9
[list, before] menu:42 <-> menu:7 <-> menu:9
[get menu:9] *menu:9 <-> menu:42 <-> menu:7
> a hit moves the node to the front; the back is what gets evicted
```
:::
::::

:::: beat
Trace it with room for three entries. Cover the last column and call each row before you read it.

Steps 4 and 5 store nothing: a hit only changes the order. Then watch menu:3. It was stored after menu:1 and menu:2, yet it is the first to go, because both others were used again after it. LRU cares about the last use, not the order things were stored.

Interviewers usually ask for `get` and `put`. `get` looks the key up in the map and, on a hit, moves its node to the front. `put` does the same for a key it finds; a new key gets a fresh node at the front, after a full cache drops the node at the back. Every move is one step, so both are O(1).

::: fig Trace, room for 3
| Step | Request | Result | Cache after, most recent first |
|---|---|---|---|
| 1 | menu:1 | miss, store | 1 |
| 2 | menu:2 | miss, store | 2, 1 |
| 3 | menu:3 | miss, store | 3, 2, 1 |
| 4 | menu:1 | hit, to front | 1, 3, 2 |
| 5 | menu:2 | hit, to front | 2, 1, 3 |
| 6 | menu:4 | miss, full: evict 3 | 4, 2, 1 |
| 7 | menu:3 | miss, full: evict 1 | 3, 4, 2 |
:::
::::

:::: beat
**LFU** adds one dimension. Group keys into buckets by how many times they have been used, keep each bucket in recency order, and remember the smallest count that has any keys. Evict from the back of that bucket, so ties go to the least recent.

In this exact version a new key starts in bucket 1, which resets the smallest count to 1. A hit moves a key up one bucket; if that empties the lowest bucket, the smallest count goes up by one. Add expiry and one more case appears: if every key in the lowest bucket expires, the smallest count you remembered is wrong until you move it up to the next bucket that has keys, or reset it when the cache is empty.

::: fig LFU buckets, room for 3
```strip
[put P, Q, R] {count 1} R <-> Q <-> P
[get Q] {count 1} R <-> P | {count 2} *Q
[get Q, get R] {count 1} P | {count 2} *R | {count 3} Q
[put S] !P | {count 1} *S | {count 2} R | {count 3} Q
> P was alone in the lowest bucket, so it goes; S starts at count 1
```
:::
::::

## The rules a real cache has to spell out

:::: beat
A trace on paper hides decisions that code has to make. These are the ones people get wrong, for a cache that holds a fixed number of entries, as in interviews and most exercises.

- **Only a new key arriving at a full cache can force an eviction.** An entry removed because it expired was not evicted. If expired entries are cleared first, as exercises usually specify, the new key may fit with nothing evicted at all. Expiry is its own decision, covered in [What could go wrong if cached copies just expire?](/sessions/caching-sharding/06-expiry).
- **Updating a key that is already cached never evicts anything.** It takes no new slot. (A cache limited by bytes, like Redis, is different: a bigger value can push others out.) An update touches four things at once: the value, the key's place in the recency order, its count and its expiry time. Each is a rule you choose or read from the spec. LRU usually treats an update as a use. For LFU, some designs add one to the count and others keep it.
- **What a miss does depends on the interface**, the two kinds of get from [Can another server see what this server cached?](/sessions/caching-sharding/03-shared-or-local). On a full read path, a miss goes on to the database, stores the result and may evict. The app does that itself in cache-aside; a read-through cache does it behind its own interface. A plain key-value `get` that misses returns nothing and stores nothing; only `put` adds entries.
- **Memory follows what is stored.** Many small caches, one per app server, cost memory for the entries they actually hold and the expiry records they keep. Build each one's structures as keys arrive instead of reserving every cache's full capacity up front.

::: fig What each call does
| Call | Key cached and live | Key absent |
|---|---|---|
| Read path `get` (cache-aside or read-through) | Hit: mark as used | Load from database, store, maybe evict |
| Plain `get` | Hit: mark as used | Return nothing, store nothing |
| `put` | Update in place, never evicts | Store; evict only if still full after clearing expired entries |
:::
::::

::: check Your cache is 5 GB, your data is 12 GB, and 4 GB of it gets 99% of reads. Will eviction hurt?
Usually not. The hot set fits, so LRU keeps it and mostly cold entries get evicted. The exception is a big one-time scan, such as a nightly report reading every menu once: under LRU those reads are the most recent, so they can push the hot set out until normal traffic refills it.
:::

::: check An LRU cache with room for 3 holds C, B, A, most recent first. A has expired, and expired entries are cleared before each call. Then `put B` with a new value, then `put D`. What is left, and how many evictions happened?
Zero evictions. Clearing removes A, and that is expiry, not eviction. Updating B takes no new slot and moves it to the front: B, C. D fits in the space A left: D, B, C. If you counted one eviction, you either treated A's removal as an eviction or let the update push something out.
:::

::: check An LFU cache with room for 3 runs: put A, put B, put C, get A, put B with a new value, get C, put D. Which key leaves if an update keeps its count? Which if an update counts as a use?
If updates keep the count, the counts are A 2, B 1, C 2, so B is alone in the lowest bucket and goes. If updates count as a use, all three sit at count 2, and the tie goes to the least recently used of them: A, last touched before B's update and C's read. Same calls, different victim, which is why the update rule has to be written down.
:::
