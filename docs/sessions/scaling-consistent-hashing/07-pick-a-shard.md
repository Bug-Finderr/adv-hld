---
title: "How do you decide which shard holds each user?"

actors: [{id: r1, label: "Shard router 1", icon: lb}, {id: r2, label: "Shard router 2", icon: lb}, {id: meta, label: "Metadata DB", icon: db}, {id: s0, label: "Shard 0", icon: db}, {id: s1, label: "Shard 1", icon: db}, {id: s4, label: "Shard 4", icon: db}]
focus: r1
---

:::: beat
A database is split across four machines, S0 to S3, by `user_id`; each holds a **shard**, a slice of the rows. The **shard router**, whatever maps a key to its shard, needs a rule that turns a user ID into a shard number. The lecturer calls this the load balancer too, the name he also gives the box in front of the app servers. The simplest rule is `user_id mod 4`: user 45 goes to S1, and every read for user 45 finds it there. Then the data outgrows four machines, S4 is added, and the rule becomes `user_id mod 5`. The lanes show S0, S1 and S4.

::: fig
```seq
r1 -> r1: 45 mod 4 = 1
r1 -> s1: read user 45
s1 --> r1: found
note s4: S4 added
r1 -> r1: 45 mod 5 = 0
r1 -> s0: read user 45
bad s0: not here
```
:::

::: predict
After the switch to `mod 5`, roughly what fraction of all users sit on the wrong shard until their data is moved?
:::
::::

## mod N spreads users evenly, if the IDs cooperate

:::: beat
The lecturer asked what rule the router should run. Students suggested consistent hashing; he started with the simplest rule instead, and assumed `user_id` had already been chosen as the **shard key** (his word is partition key), the column whose value decides each row's shard.

`mod` gives the remainder after dividing: 45 = 11 × 4 + 1, so `45 mod 4` is 1. `user_id mod 4` is always 0, 1, 2 or 3, one value per shard. With sequential IDs the users cycle through the shards: 1 to S1, 2 to S2, 3 to S3, 4 to S0, 5 to S1 again, and so on to 11 on S3. Over many users, each shard gets about a quarter.

::: fig
<Board src="/boards/L04/mod4-cycle.jpg" at="1:45:50" caption="The router computing userId % 4: IDs 4, 8, 12 on shard 0; 1, 5, 9 on shard 1; 2, 6, 10 on shard 2; 3, 7, 11 on shard 3." />
:::

That evenness holds only if the IDs are spread evenly. The lecturer assumed sequential IDs and noted that real ones need not be. Patterns break it: if every ID were even, `mod 4` would only ever give 0 or 2, and S1 and S3 would sit empty. Hashing the ID first scrambles patterns like these; [How does a hash ring keep most users in place?](/sessions/scaling-consistent-hashing/08-hash-ring) covers what makes a hash function good.

::: fold Where patterned IDs come from | auto-increment steps, UUIDs
MySQL can make a server step its auto-increment IDs by 10 instead of 1; teams do this so several servers, each with its own starting offset, never hand out the same ID. Its [docs](https://dev.mysql.com/doc/refman/8.4/en/replication-options-source.html) show one such server producing 1, 11, 21, 31. If your users are created through that server, `mod 4` sends them to S1, S3, S1, S3, and S0 and S2 never get one. Any step that shares a factor with N leaves some shards empty.

Many systems don't use sequential IDs at all, but random UUIDs (128-bit IDs generated at random) or IDs built from a timestamp. Random ones spread well under `mod N`; timestamp-based ones may not, depending on how their bits are laid out.
:::
::::

**Round robin** rotates per request: the first request to server 1, the second to server 2, whoever sent them. `user_id mod N` is fixed per key: user 45 lands on S1 every time. A shard needs exactly that; round robin suits app servers, where any copy can answer. The lecturer called `mod N` round robin because the IDs cycle, and a student rightly objected that requests arrive in any order. Round robin and its rivals for app servers are in [Which backend should get the next request?](/sessions/uneven-load-lab/06-next-turn)

## Why does mod N move almost everyone?

:::: beat
Before trying it, students predicted the trouble: adding a server means relocating data, maybe downtime, and a crashed server breaks things too. The board's six users show how much moves when S4 is added.

| User | mod 4 | mod 5 | Moves? |
|---|---|---|---|
| 45 | 1 | 0 | yes |
| 41 | 1 | 1 | no |
| 39 | 3 | 4 | yes |
| 50 | 2 | 0 | yes |
| 52 | 0 | 2 | yes |
| 53 | 1 | 3 | yes |

::: fig
<Board src="/boards/L04/mod4-six-users.jpg" at="1:50:00" caption="The six users under userId % 4: 52 on shard 0; 45, 41 and 53 on shard 1; 50 on shard 2; 39 on shard 3." />
:::

Five of six move. Only 41 stays.

In general, going from N to N + 1 shards, a key stays only if `k mod N` equals `k mod (N + 1)`. Over a long run of consecutive IDs, that holds for about 1/(N + 1) of them. From 4 to 5 shards, about 20% stay and **80% of the users move**, usually taking most of the data with them, and almost every shard sends data to almost every other. The rule has N inside it, so changing N changes the answer for nearly everyone.

::: fold Why about 1/(N + 1) stay | a 20-ID check
The remainders by 4 and by 5 repeat together every 20 IDs. In any run of 20 consecutive IDs, only those whose `id mod 20` is 0, 1, 2 or 3 have the same remainder by 4 as by 5, so 4 of 20 stay: 1/5. The same argument gives N stayers in every N × (N + 1) IDs, which is 1/(N + 1).
:::
::::

:::: beat
Moving that much data need not stop the system. MongoDB [migrates data in the background](https://www.mongodb.com/docs/manual/core/sharding-balancer-administration/) while the old shard keeps serving, and pauses reads and writes to that collection on the giving shard only briefly, at the switch. Still, copying most of a database costs bandwidth and load for a long time, and every step can go wrong. The lecturer said it means downtime: stop the system, redistribute, restart.

A crash can change N too. The lecturer's point was conditional: the trouble comes if the number changes. If S2 dies and the router renumbers the three survivors 0 to 2 and switches to `mod 3`, about 75% of users go to a shard that doesn't hold their data. A short blip shouldn't change N at all.

::: fig
<Board src="/boards/L04/mod-reshuffle.jpg" at="1:49:30" caption="userId % 5 after shard 4 joins: 50 and 45 on shard 0, 41 on 1, 52 on 2, 53 on 3, 39 on the new shard 4. The curved arrows on the left sketch data moving between shards." />
:::
::::

> Whatever decides a user's shard must give every router the same answer, and changing the fleet should change as few answers as possible.

`mod N` passes the first test, since every router computes the same formula, and fails the second.

## A map instead of a formula

:::: beat
So drop the formula and store the answer. The router keeps a **lookup map** from each user ID to its shard. The board's map: users 50 and 41 on S0, 49 and 45 on S1, 47 and 30 on S2, 39 and 31 on S3. When S4 is added, existing users stay where they are and new users, such as 65 and 70, go to S4. No data moves.

::: fig
<Board src="/boards/L04/lookup-map.jpg" at="1:52:50" caption="The lookup map: 50 and 41 on shard 0, 49 and 45 on 1, 47 and 30 on 2, 39 and 31 on 3, new users 65 and 70 on the new shard 4." />
:::

A student predicted hot shards. Asked why, he said old shards would hold old accounts that might no longer be used. The lecturer agreed: in many apps the recent sign-ups are the active ones, and few people who opened a Facebook account 10 or 20 years ago still use it. So the newest shard gets hammered while old ones idle. Treat that as a guess about the workload, true for some apps, not a law. Even a perfectly even split of users can leave one shard far busier, because owning users and carrying their load are different things; [What stops one dead shard from taking down the next?](/sessions/scaling-consistent-hashing/09-virtual-nodes) works through it in "Owning a key is not carrying its load".

The lecturer's fix is to **rebalance periodically**: every six months or a year, he suggested, at the quietest hour, move some recent users to other shards and update the map. He kept that job separate from adding a shard. In practice you rebalance when the numbers show a shard running hot, not only by the calendar, and some databases do it for you: MongoDB's [balancer](https://www.mongodb.com/docs/manual/core/sharding-balancer-administration/) starts moving data as soon as a new shard leaves the cluster uneven.
::::

:::: beat
Where does the map live? The lecturer kept it in a database and had the router load it into RAM at startup, so each lookup is an in-memory hash map read.

A student worried that the router would become the single source of truth for this data. It shouldn't. The metadata database owns the map; routers only cache it. A new user's entry is written to the metadata database before the router relies on it, so restarting a router loses nothing.

::: fig
```seq
meta -> r1: load map at startup
r1 -> meta: save user 65 → 4
r1 -> s4: create user 65
r1 -> r1: user 45 → 1
r1 -> s1: read user 45
s1 --> r1: found
```
:::
::::

## Every request passes through the router

:::: beat
::: predict
A student said storing the map would make the router too heavy. Is the real problem the memory, the number of requests, or something else? Does your answer change between one router and twenty?
:::

**Memory is fine.** Another student pointed out that 10 million user IDs at 16 bytes each fit easily: that is 160 MB. The lecturer scaled it to a billion users: 16 GB. That counts the IDs alone; shard numbers and the hash map's own overhead can multiply it, yet it still fits in one large machine's RAM. And with a billion users you are among the biggest apps on earth.

**Requests are the limit.** Every request passes through the router before it reaches a shard, so a router must be very light; the lecturer said ideally it holds no data at all, since every lookup adds time. What sets its load is not how many users are registered but how many requests arrive per second and how much work each takes. Past what one machine can handle, requests time out. So you run many routers, spread across the world near your users.

::: fig
<Board src="/boards/L04/every-request.jpg" at="1:58:10" caption="Every request scribbled through the one router before it reaches any shard: the router, not the map's size, is the bottleneck." />
:::
::::

:::: beat
**Consistency is the real cost.** Now every router holds a copy of the map, and copies can disagree. Say a rebalance moves user 45 from S1 to S4. Shard router 1 has the new map; shard router 2 doesn't yet. Shard router 2 sends user 45's reads to S1, which finds no such user, so the app shows a 404, not found; a new row written through shard router 2 lands on S1, where later reads will never look. Even a single router's copy can lag its database while a migration runs.

::: fig
```seq
meta -> r1: user 45 now on 4
r1 -> s4: read user 45
s4 --> r1: found
r2 -> s1: read user 45, old map
bad s1: not here, 404
```
:::
::::

Real systems keep the map and let the shards check. A shard rejects or redirects a request for data it no longer owns, or one routed with an old version of the map, and the router fetches the new map and retries. A stale map then usually costs a retry instead of a wrong answer. The lecturer took the consistency problem as the reason load balancers avoid holding data at all.

::: fold How real systems live with stale maps | MongoDB, Redis Cluster
- **MongoDB.** Its routers cache the shard map from config servers. If a router's map version doesn't match the shard's, the shard fails the request with [`StaleConfig`](https://www.mongodb.com/docs/manual/core/sharded-cluster-config-servers/), and the router refreshes its map and retries, up to a limit.
- **Redis Cluster.** A node asked about a key it doesn't own replies [`MOVED`](https://redis.io/docs/latest/operate/oss_and_stack/reference/cluster-spec/) with the slot number and the address of the node that does. The client retries there and updates its own map. While a slot is still moving, a node may answer `ASK` instead. The client then sends that one command to the new node, preceded by an `ASKING` command, and keeps its map as it was.
:::

With one router the map is a perfectly good design. The lecturer's wider point: no design is always bad or always good, only a trade-off, like the speed-or-reliability choice in [Why can't a video call run over a WebSocket?](/sessions/scaling-consistent-hashing/01-video-over-websocket). Here the map is simple and moves no data when you add shards, and it makes keeping the copies in sync your problem, a much harder one once you run several routers. The next unit removes the map: every router computes the answer, and adding a shard moves only a slice of the users.

::: check A database runs on 9 shards with `user_id mod 9` and adds a 10th. About what share of users must move? What if instead one of 10 shards crashes and the router drops to `mod 9`?
About 90% either way. Going from 9 to 10, a key keeps its shard only if its remainders by 9 and 10 match, which holds for about 1 in 10 keys. Going from 10 to 9 works out the same: whichever shard died and however the survivors are renumbered, about 1 key in 10 still lands on the machine that holds it.
:::

::: check User 45 opens the app five times in a row. Where do the five requests go under per-request round robin across four app servers, and under `user_id mod 4` across four shards? Which rule suits which tier?
With no other traffic, round robin spreads them: four different servers, then back to the first. Other users' requests in between only change which servers they hit. `user_id mod 4` sends all five to S1. Shards need that stickiness, because only S1 holds user 45. App servers are fine with round robin, because any of them can answer.
:::

::: check DNS is also a huge map, from names to addresses, copied into caches all over the world. Why can DNS live with stale copies when a shard router's map can't, unless the shards help?
DNS records carry a TTL (time to live, how long a cache may keep the answer), and caches are allowed to be stale until it runs out. So whoever moves a service plans around it: the old address keeps working, or refuses requests, until the TTL has passed. A stale shard map gives no such warning. It silently reads from the wrong shard or writes rows where later reads won't look. A router can live with a stale map if the shards check ownership and reject or redirect, as MongoDB and Redis Cluster do. Otherwise each move needs a careful handover, such as writing to both shards and switching reads only once every router has the new map. DNS caching is covered in [Application layer protocols](/sessions/application-layer/).
:::
