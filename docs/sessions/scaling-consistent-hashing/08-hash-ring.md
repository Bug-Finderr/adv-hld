---
title: "How does a hash ring keep most users in place?"

actors: [{id: router, label: "Shard router", icon: lb}, {id: s0, label: "Shard 0", icon: db}, {id: s1, label: "Shard 1", icon: db}, {id: s2, label: "Shard 2", icon: db}, {id: s3, label: "Shard 3", icon: db}, {id: s4, label: "Shard 4", icon: db}]
focus: router
---

:::: beat
Users' rows are split over four shards, S0 to S3, by `user_id`, the **shard key** (the lecturer here calls it the sharding key). In front of them run many **shard routers**, whatever maps a key to its shard, spread around the world. The lecturer calls them load balancers, the same name he gives whatever spreads requests over app servers; this page keeps the two apart.

[How do you decide which shard holds each user?](/sessions/scaling-consistent-hashing/07-pick-a-shard) tried two rules, and each failed one test. `user_id mod 4` is a formula every router can compute, but adding a fifth shard moves about 80% of users. A lookup map moves nobody, but every router holds its own copy of a per-user map, and copies can disagree.

::: fig What the router needs
| Rule | Every router computes it | Adding a shard moves |
|---|---|---|
| `user_id mod N` | yes | about 80% of users |
| Lookup map | no, each router holds a copy | nobody |
| Wanted | yes | a small slice |
:::

::: predict
`mod N` broke because the number of shards sits inside the formula. What could you take the mod by instead, so that adding a shard changes almost nothing?
:::
::::

## What makes a hash function good?

:::: beat
The lecturer asked for a definition of a hash function. A student offered "same input, same output". True, he said, but that is a property of every mathematical function: `sqrt(16)` is 4 on every call. A **pure function**, one whose output depends only on its input, always behaves that way.

His definition: a **hash function** takes any input, from an unbounded range, and returns an output in a fixed, bounded range. `a mod n` is one. `a` can be any integer, and the output is always between 0 and n - 1.

That is why a hash map uses one. Inside, it is an array of slots, called **buckets**, whose size is fixed at any moment (a growing hash map rebuilds itself into a bigger array), and the hash function turns any key into a valid bucket index.

::: fig
<Board src="/boards/L04/hash-buckets.jpg" at="2:11:10" caption="Keys K1 to K8 in five buckets, two, one, two, two and one per bucket. Right: any input goes into h(x) and comes out between a and b; a % n comes out between 0 and n - 1." />
:::

::: predict
Eight keys go into five buckets. Can a good hash function avoid collisions? What would a bad one look like?
:::
::::

Many inputs share few outputs, so two keys landing in one bucket, a **collision**, is normal. Eight keys in five buckets means at least three of them land where another key already is. On the board the eight keys land two, one, two, two and one per bucket, and the lecturer called that a good hash function. The bad one sends all eight to one bucket and leaves four empty. **A good hash function spreads its inputs evenly over its range; it does not avoid collisions.** You don't design one: well-studied hash functions already do this, and you call one from a library.

Spreading evenly is also what a load balancer wants, which is why the lecturer said load balancing is based on hashing. That holds for routing by key, as a shard router does. Many load balancers use no hash at all: NGINX's default is weighted round robin, and its `least_conn` method picks the server with the fewest active connections, adjusted for server weights ([NGINX docs](https://nginx.org/en/docs/http/ngx_http_upstream_module.html)); [Which backend should get the next request?](/sessions/uneven-load-lab/06-next-turn) compares these rules.

`user_id mod N` is a hash function too, and now its flaw has a name. N, the number of shards, sits inside it. Change N and you have a different function, so almost every output changes; the lecturer called it **inconsistent**. NGINX's docs say the same of its plain `hash` method: adding or removing a server "may result in remapping most of the keys".

> Take the number of shards out of the function: hash everything into one fixed range that never changes, and let only the list of shards change.

This page uses the range 0 to 1023. The board never fixed one; it wrote "a to b". In a real system or an exercise, the spec sets the range, and every router must use the same one.

## Put the shards on the same range

:::: beat
Here is the new move: hash the shards before any user arrives. Pass each shard's ID through the hash function. On the board, h(S1) gave r, h(S2) gave p, h(S3) gave q and h(S4) gave t. Hash outputs come in no useful order, so sort them, and keep each value's owner beside it: p, q, r, t belong to S2, S3, S1, S4.

Call each value a **position**. The sorted list of positions, each with its shard, is the whole routing table. It has one entry per shard, however many users there are.

::: fig
<Board src="/boards/L04/sorted-owners.jpg" at="2:14:20" caption="Each server's ID hashed, in no particular order; below, the values sorted as p, q, r, t with their owners S2, S3, S1, S4 kept underneath." />
:::
::::

:::: beat
With numbers, using the lecturer's made-up values: S2 hashes to 110, S0 to 330, S3 to 651 and S1 to 890.

| Position | 110 | 330 | 651 | 890 |
|---|---|---|---|---|
| Shard | S2 | S0 | S3 | S1 |

A request arrives with a user ID. Hash the user ID into the same range, then apply one rule: **the user belongs to the first position at or after their hash. Past the last position, wrap around to the first.** A hash that lands exactly on a position belongs to that position's shard.

- User 1271 hashes to 380. The first position at or after 380 is 651, so S3.
- User 107 hashes to 1018. No position is at or after 1018, so wrap to 110: S2.

::: fig
```seq
router -> router: hash(1271) = 380
router -> s3: user 1271 (380 to 651)
gap
router -> router: hash(107) = 1018
router -> router: none at or after, wrap
router -> s2: user 107 (1018 to 110)
```
:::
::::

:::: beat
The same rule runs for a new user and a returning one. The first time user 1271 signs up, the router computes S3 and the row is created there. Every later read computes S3 again and finds it. The router stores nothing about the user, so twenty routers with the same function, range and position list all give the same answer.

Either direction can define a ring, provided every write and every read uses the same one. This page uses the next position, the common choice. The lecturer first said a user goes to the previous server, then switched to the next one; his worked examples ask for "the nearest greater" position.

::: fig
<Board src="/boards/L04/ring-lookups.jpg" at="2:22:30" caption="Both lookups. 380 goes to 651, S3. The second row repeats the label u:1271, but the calculation and the lecturer's words are user 107: 1018 is past 890, so it wraps to 110, S2." />
:::
::::

## Why draw it as a ring?

:::: beat
Because the end wraps to the start, the sorted list is easiest to picture as a circle: the **hash ring**. Start at 0 at the top and go clockwise to 1023, which is followed by 0 again. Each shard owns the **arc**, the stretch of positions, that ends at its own position and starts just after the previous one.

| Shard | Owns hashes | Positions |
|---|---|---|
| S2 | 891 to 1023, then 0 to 110 | 244 |
| S0 | 111 to 330 | 220 |
| S3 | 331 to 651 | 321 |
| S1 | 652 to 890 | 239 |

::: fig
<Board src="/boards/L04/hash-ring.jpg" at="2:25:00" caption="The four positions on a ring starting at 0. Each coloured arc is the range owned by the server at its clockwise end; the lecturer named 331 to 651 for the green one." />
:::
::::

Does the router scan the whole list for every request? No. Finding the first position at or after a value in a sorted list is a **binary search**: O(log N) for N positions. A few dozen positions take a handful of comparisons.

::: fold Binary search, worked and in code | trace, TreeMap, bisect
For 380 in [110, 330, 651, 890], the middle is 330, smaller than 380, so 110 and 330 are out. Of what's left, 651 is the smallest position at least 380: S3.

Libraries do this for you: `ceilingEntry` on Java's `TreeMap`, `lower_bound` on C++'s `std::map`, `bisect_left` in Python. When the hash is past the last position, each reports that nothing was found (null, the end, or an index equal to the list's length), and your code wraps to the first entry.
:::

## Won't the first or last shard always be hot?

A student predicted two problems: one crash would topple the next shard in a domino effect, and the first or last shard would always be hot. The domino effect is real, and [What stops one dead shard from taking down the next?](/sessions/scaling-consistent-hashing/09-virtual-nodes) takes it on. The hot end is not, because of the hash.

If you split users by ID range, new sign-ups get the newest IDs and all land on the last shard; [How do you split a database that outgrew one machine?](/sessions/caching-sharding/09-split-by-what) shows that trap. Here the router hashes the ID before placing it, and a good hash scatters neighbouring inputs. Users 1270, 1271 and 1272 land at unrelated points on the ring, so this week's sign-ups spread over every arc.

The arcs themselves need not come out equal, though. With only four positions, S3's arc covers 321 positions and S0's covers 220, so even perfectly spread user hashes give S3 about 46% more users than S0. The lecturer said the arcs would be roughly equal. Owning more of the ring, storing more rows and doing more work are three different things; [What stops one dead shard from taking down the next?](/sessions/scaling-consistent-hashing/09-virtual-nodes) separates them in "Owning a key is not carrying its load".

## What moves when a fifth shard joins?

:::: beat
The shards fill up, and S4 joins. The router places it the only way it places anything: hash its ID with the same function. It lands at 50.

As the lecturer described it, adding a shard uses the function you already have. Hash the new shard, insert one entry into the sorted list, and every router with the updated list computes the same new answers.

::: fig
<Board src="/boards/L04/s4-hash.jpg" at="2:39:50" caption="The new server S4 goes through the same hash function and lands at 50." />
:::
::::

:::: beat
Position 50 falls inside S2's arc. Hashes 891 to 1023 and 0 to 50, 184 positions, now belong to S4; S2 keeps 51 to 110. Only users in that stretch move, and all of them move to S4. S0, S3 and S1 keep every user they had. User 107, at 1018, now goes to S4; user 1271 stays on S3.

That is 184 of 1,024 positions, about 18% of users if their hashes spread evenly, against about 80% under `mod 4` to `mod 5`. S2 still has to copy those users' rows to S4, so some data moves, but only between two shards.

::: fig
```seq
router -> router: add position 50, owner S4
router -> s4: user 107 (1018 to 50)
router -> s3: user 1271 (380 to 651)
note s2: keeps 51 to 110
ok s0,s1: no change
```
:::
::::

So which shard did S4 relieve? Only S2. If S2 was the one shard with room to spare and the other three were nearly full, S4 helped nobody who needed it. [What stops one dead shard from taking down the next?](/sessions/scaling-consistent-hashing/09-virtual-nodes) starts there.

::: check On the four-shard ring (110 S2, 330 S0, 651 S3, 890 S1), which shard owns hash 700? Hash 900? Hash 330?
700: the first position at or after 700 is 890, so S1. 900: nothing is at or after 900, so wrap to 110: S2. 330: an exact match counts, so S0.
:::

::: check A teammate says their hash function sends 8 keys into 5 buckets with no collisions at all. Should you be impressed?
No, it can't be true: with 8 keys and 5 buckets, at least 3 keys must land in a bucket that already holds one. Collisions are not the test. Look at how evenly the keys spread: 2, 1, 2, 2, 1 per bucket is a good function, 8, 0, 0, 0, 0 a bad one.
:::

::: check Twenty routers share the ring. One of them never got the update that S4 joined at 50. What happens to user 107?
That router still wraps 1018 to 110 and sends user 107 to S2. Once the user's row has moved to S4, or was created there, reads through that router miss or see an old copy, and writes through it land on S2 where the other routers won't look. That is, unless the shards check ownership and redirect stale requests, as [How do you decide which shard holds each user?](/sessions/scaling-consistent-hashing/07-pick-a-shard) describes; then the stale router pays an extra round trip instead. Every router must have the same function, the same range and the same position list. The list is tiny compared with a per-user map, but it still has to reach every router.
:::
