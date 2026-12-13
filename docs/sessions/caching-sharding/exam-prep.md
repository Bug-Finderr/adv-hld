---
title: "Exam and assignment prep"
order: 2
---

# Exam and assignment prep

## What the assignment tests

The coding problems test cache mechanics, not the class's architecture diagrams:

- LRU lookups, moves and evictions in O(1) each, with a hash map and a doubly linked list, and LFU eviction with ties going to the least recently used: [What do you throw out when the cache is full?](/sessions/caching-sharding/04-the-cache-is-full-what-do)
- Fixed expiry from when an entry is stored, kept separate from eviction: [What could go wrong if cached copies just expire?](/sessions/caching-sharding/06-expiry)
- Hits, database reads and evictions, counted as three different things.
- Several app servers, each with its own independent cache: [Can another server see what this server cached?](/sessions/caching-sharding/03-shared-or-local)

## Common traps

### Expiry and eviction

- **Expiry is not eviction.** Removing an expired entry is not an eviction. Only removing a live entry to make room counts.
- **Purge before you evict.** If expired entries still sit in a full cache when a new key arrives, you count an eviction that should not count, and you may throw out a live entry while a dead one stays.
- **A hit doesn't have to extend the TTL.** Fixed expiry is set when the entry is stored; sliding expiry restarts on every access. Read which one the problem uses.
- **The boundary.** Whether an entry that expires at T is still valid at exactly T is a convention. Find the spec's rule and code exactly that.

### Order, gets and updates

- **Equal timestamps.** Unless the spec says otherwise, calls with the same time are handled one after another, in input order.
- **Two kinds of get.** A plain cache `get` that misses returns nothing and stores nothing. A read path that misses goes to the database, stores the value and may evict. Check which one the problem describes.
- **Updates.** Updating a live key takes no new slot, so it never evicts. It touches the value, the recency order, the count and the expiry, and each is a separate rule: in LFU, an update may keep the count or add one.

### Data structures

- **The lowest LFU bucket can empty through expiry**, not only through gets. Don't let the smallest count you remember point at an empty bucket.
- **Finding expired entries fast.** Scanning the whole cache on every call is O(n). Also keep entries ordered by expiry: a min-heap works in general, at O(log n) per insert and removal, and when expiry order always matches insertion order, a plain queue is enough.
- **Stale expiry records.** Evicting or rewriting a key leaves its old record in the heap or queue. When you pop a record, check that it still matches the live entry's expiry before deleting anything.

### Several servers

- **Separate servers, separate caches.** A key cached on server 1 is a miss on server 2 unless server 2 stored its own copy. Each server has its own capacity, recency order and expiry times, and should use memory only for the entries it actually holds, not reserve its full capacity up front.

## Practice questions

**1. LRU with expiry.** An LRU cache on the read path holds 3 entries. Each is valid for 4 seconds from when it is stored, and an entry expiring at T is gone at T. Reads: t=0 A, t=1 B, t=2 C, t=4 D, t=5 A, t=6 B. Which keys are cached after t=6, and how many LRU evictions happened?

::: details Answer
- t=0, 1, 2: A, B, C stored, expiring at 4, 5 and 6.
- t=4 D: A expires first, freeing a slot. D stored, expiring at 8.
- t=5 A: B expires. A stored again, expiring at 9.
- t=6 B: C expires. B stored again, expiring at 10.

Cached: D, A and B. LRU evictions: zero. Every removal was an expiry.
:::

**2. Wrong order.** Same reads, but the code checks "is the cache full?" before removing expired entries. What goes wrong?

::: details Answer
At t=4, 5 and 6 the cache looks full, so it evicts the least recently used entry each time. Those happen to be the expired ones, so the contents end up the same, but it reports 3 evictions instead of 0. With a different read order it would also evict a live entry and keep a dead one.
:::

**3. Plain gets, updates and expiry.** An LRU cache with room for 3 sits behind a plain `get` and `put`.

- A `put` stores a key for 6 seconds and makes it the most recent. A `put` of a live key replaces the value and restarts its clock, taking no new slot.
- A `get` hit returns the value and makes it the most recent, leaving its expiry alone. A miss returns nothing and stores nothing.
- An entry expiring at T is gone at T, and expired entries are removed before each call.
- Calls: t=0 put A=1, t=1 put B=2, t=2 put C=3, t=3 get A, t=4 put B=5, t=5 put D=4, t=6 get A, t=6 get C, t=10 get B, t=10 get D.

What does each get return, and which keys left by eviction and which by expiry?

::: details Answer
- t=0 to 2: A, B and C stored, expiring at 6, 7 and 8.
- t=3 get A: returns 1. A becomes the most recent; its expiry stays 6.
- t=4 put B=5: an update, so no new slot. B's clock restarts, now expiring at 10, and it becomes the most recent.
- t=5 put D: the cache is full and nothing has expired. C goes, the least recent, even though A expires sooner: LRU ranks by use, not by expiry. D expires at 11.
- t=6 get A: A expired at 6 and is removed. Nothing returned: the read at 3 did not extend its clock.
- t=6 get C: nothing. C was evicted at 5.
- t=10 get B: its restarted clock ran out at exactly 10. Nothing.
- t=10 get D: returns 4, valid until 11.

Evicted: C. Expired: A and B.
:::

**4. LFU ties.** LFU, room for 3: put A, put B, put C, get A, get A, get B, put D. Which key is evicted? Then put E: which now? Separately, with room for 2: put X, put Y, put Z. Which goes?

::: details Answer
- Before put D, the counts are A 3, B 2, C 1, so C is evicted. D starts at 1.
- Put E: A 3, B 2, D 1, so D is evicted.
- X and Y tie at count 1, so recency breaks the tie and X, the less recent, is evicted.
:::

**5. Two servers, round robin.** A load balancer alternates reads between two app servers: the 1st, 3rd, 5th and 7th go to server 1, the rest to server 2. Each server keeps its own LRU cache on the read path, with room for 2.

- Entries last 6 seconds from when they are stored, and a hit leaves the expiry alone.
- An entry expiring at T is gone at T, and expired entries are removed before each read.
- Reads: t=0 P, t=1 P, t=2 Q, t=3 Q, t=4 R, t=5 P, t=6 P, t=7 P.

How many reads reach the database? How many would with one shared cache of room 4, the same memory in total?

::: details Answer
- Server 1 sees P at 0, Q at 2, R at 4 and P at 6, and all four miss. At 4 it is full, so P is evicted; at 6, P misses again and Q is evicted.
- Server 2 sees P at 1, Q at 3, P at 5 and P at 7. P hits at 5, since its copy is valid until 7. At 7 that copy expires, so the read misses.
- Local caches: 7 of the 8 reads reach the database, and server 1 evicts twice.
- Shared cache: P at 0, Q at 2 and R at 4 miss, and the reads at 1, 3 and 5 hit. P expires at 6, so that read misses, and the one at 7 hits. 4 database reads, no evictions.

Round robin made every key pay a first miss on each server that saw it, and P took a slot on both, which pushed server 1 into evicting. Each copy also kept its own clock: server 2's P lasted until 7, the shared copy until 6.
:::

**6. MCQ: Which strategy can lose writes the user was already told succeeded?**

(a) TTL with cache-aside\
(b) write-through with 2PC\
(c) scheduled refresh\
(d) write-back

::: details Answer
(d) Write-back. Writes wait in the cache until the next flush; if the cache keeps them only in RAM, a crash loses them. Persistence, such as Redis's append-only file, shrinks that window.
:::

**7. MCQ: What does two-phase commit guarantee?**

(a) every reader sees the new value on both participants at the same instant\
(b) no participant commits while another aborts\
(c) progress even if the coordinator crashes\
(d) a retried "add ₹100" is applied only once

::: details Answer
(b). A reader can still see one participant change before the other, and a participant that voted yes waits if the coordinator dies. A retried "add ₹100" needs its own protection, usually an idempotency key.
:::

**8. MCQ: In the course's terms, a leaderboard cached with no TTL and rebuilt by a job every 15 minutes is which strategy? What does the same word usually mean in industry writing?**

(a) write-through\
(b) write-around\
(c) write-back\
(d) cache-aside

::: details Answer
(b) Write-around. In most industry writing, write-around means something narrower: writes go straight to the database and skip the cache, which is filled some other way, usually on a read miss. In an interview, describe the mechanism, not just the label.
:::

**9. Hashing and cardinality.** A shard key has 64 distinct values. You hash it into a range of 0 to 1,000,000 and use 128 servers. At most how many servers hold data?

::: details Answer
64. A hash function gives the same output for the same input, so 64 inputs give at most 64 distinct outputs, and those can reach at most 64 servers, fewer if two map to the same one.
:::

**10. MCQ: Which is NOT required of a good shard key?**

(a) high cardinality\
(b) present in almost every request\
(c) being the primary key of the users table\
(d) never changing

::: details Answer
(c). `user_id` is the primary key of `users` and a foreign key in other tables; a good key doesn't have to be the primary key of anything.
:::
