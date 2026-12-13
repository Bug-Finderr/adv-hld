---
title: "What stops one dead shard from taking down the next?"

actors: [{id: router, label: "Shard router", icon: lb}, {id: s0, label: "Shard 0", icon: db}, {id: s1, label: "Shard 1", icon: db}, {id: s2, label: "Shard 2", icon: db}, {id: s3, label: "Shard 3", icon: db}]
focus: s1
---

:::: beat
The ring from [How does a hash ring keep most users in place?](/sessions/scaling-consistent-hashing/08-hash-ring) is live. Four shards sit at hash positions 110 (S2), 330 (S0), 651 (S3) and 890 (S1), in a range of 0 to 1023. The **shard router**, whatever maps a key to its shard, sends each user to the first position at or after the user's hash. (The lecturer calls it the load balancer, as he does the app tier's.) S3 owns the biggest **arc**, the stretch of hashes from 331 to 651: 321 positions.

The lecturer set the scene. Every shard runs at 60 to 80% of its capacity, comfortable. Then S3's load keeps climbing until it runs out of memory and crashes, while the others still have room.

::: fig
```seq
router -> s3: user 1271 (hash 380)
bad s3: crashed
router -x s3: health check
router -> router: drop S3 from the list
```
:::

::: predict
The router drops S3. Where do S3's users go now, and what happens to the shard that gets them?
:::
::::

## The domino effect

:::: beat
The router health-checks every shard and removes a dead one from its list. With 651 gone, a hash of 380 finds no position at or after it until 890. All of 331 to 651 walks clockwise to S1.

S1 jumps from 239 positions to 560, more than half the ring. It gets reads for users whose rows sit on S3, now unreachable, and writes it was never sized for. S1 runs out of capacity and crashes too. Now everything from 331 to 890 walks on to S2 at 110: 804 of 1,024 positions. S2 falls, S0 is left alone, and the whole system is down. This is the **domino effect** a student had predicted.

::: fig Positions owned as shards fall
```strip
[running] S2: 244 | S0: 220 | S3: 321 | S1: 239
[S3 dies] S2: 244 | S0: 220 | !S3 | *S1: 560
[S1 dies] *S2: 804 | S0: 220 | !S3 | !S1
> hashes 0 to 1023; a dead shard's whole arc lands on the next shard clockwise
```
:::
::::

:::: beat
Notice what moved: requests, not data. When the router sends S3's arc to S1, S1 does not have those users' rows. Reads miss, and writes create rows on S1 while S3's disk still holds the old ones.

::: fig
<Board src="/boards/L04/domino.jpg" at="2:29:10" caption="Every arc hatched as overloaded. The green arc (the server at 651) passes to the pink server at 890, and the next arrow carries load on around the ring: the domino effect." />
:::

A student suggested replicas: keep a copy of each shard's data on another machine. The lecturer said that doesn't solve this problem. A replica is a clone, so if S3 can't fit 120 GB on a 100 GB machine, neither can its replica. That is right about storage. Replicas still help with the missing-data half: in ring stores the next machines clockwise usually hold copies, so whoever takes over S3's arc can often answer its reads, as long as its copy is fresh enough.
::::

::: fold What replicas fix and what they don't | ready copy, reads, storage
- **A ready copy.** Dynamo and Cassandra write each key to the next few machines clockwise. Dynamo skips positions so the copies land on distinct physical machines ([Dynamo paper, §4.3](https://www.allthingsdistributed.com/files/amazon-dynamo-sosp2007.pdf)), and production setups also spread them across racks and data centres. When S3 dies, the machine that takes over its arc usually already holds a copy, though that copy may lag behind S3's last writes.
- **Read capacity.** Reads can go to any copy, so replicas share the read load.
- **Not storage, not writes.** Full copies add no room for more data, and every write still has to reach every copy. A full shard is full on all its replicas.

Replication brings its own questions, such as how fresh each copy must be. [Replication, CAP and quorums](/sessions/replication-cap-quorums/) takes them on.
:::

::: fold Owning a key is not carrying its load | positions, data, work, health
Three quantities get blurred in stories like this one.

- **Positions owned:** how much of the ring a shard's arcs cover. Set by where the hashes land.
- **Data stored:** how many rows and bytes. With well-spread user hashes, users follow positions, but only on average, and users differ in size.
- **Work done:** requests per second times the cost of each. One celebrity account can outweigh thousands of quiet users, and no hash function splits a single key.

On the plain ring S3 owns 321 positions and S0 owns 220, so even perfectly spread users give S3 about 46% more of them. And "the newest users are the busiest", from the lookup-map discussion, is a guess about one kind of workload, not a law.

Four questions that sound alike have different answers:

| Question | Decided by |
|---|---|
| Which shard owns this key? | The ring: positions and membership |
| Which machines have its data? | Replication and migration |
| Who can answer right now? | Health, replicas, and how fresh the answer must be |
| Which shard is overloaded? | Request rate, cost per request, data size, hardware |

The domino effect touches all four. When S3 dies, ownership of its arc moves to S1 at once. The data does not, unless S1 already held a copy. Without it, S1 can't answer those reads correctly, and the extra requests overload it whether it can or not. Fixing one row of the table leaves the others broken.

Real stores also keep "who can answer right now" apart from "who owns this key". A missed health check is not proof of death: it may be a blip or a restart. How long spotting a dead machine takes depends on the check interval and how many failures count, about a minute with AWS's load balancer defaults; [Why is adding app servers easy but splitting a database hard?](/sessions/scaling-consistent-hashing/06-stateless-or-stateful#how-does-the-load-balancer-know-who-is-alive) covers how. In Amazon's Dynamo an outage "rarely signifies a permanent departure" and does not reshuffle the ring; an operator removes a machine for good with an explicit membership change ([Dynamo paper, §4.8.1](https://www.allthingsdistributed.com/files/amazon-dynamo-sosp2007.pdf)). The class let the health check both detect the failure and change the ring.
:::

## Why add a shard at all?

::: predict
On this ring, adding S4 moved only part of S2's arc, about 18% of users. A student said: only a little data moves, so it's fine. Is the problem solved?
:::

:::: beat
The lecturer answered with a question: why are you adding a shard in the first place? Not at random. You add one because some shards are about to run out.

His scene: three shards at 85 to 95% of capacity and one at 50%. On this ring, say S0, S3 and S1 are nearly full and S2, the shard at 110, is half full. S4 hashes to 50, inside S2's arc, and takes 891 to 1023 and 0 to 50. S2 keeps 60 of its 244 positions; if its load follows its positions, it falls from 50% to about 12%. (The lecturer guessed 20 to 25%.) S0, S3 and S1 lose nothing. Three shards are still about to fall over, and the one that was fine now has even more room.

::: fig
<Board src="/boards/L04/s4-helps-one.jpg" at="2:37:20" caption="The new server, top, lands just before the server at 110 and takes only part of that server's arc, hatched purple. The servers at 330, 651 and 890 are untouched. The board renumbers the servers here." />
:::
::::

Moving little data was the goal against `mod N`, but it is not why you add a shard. You add it to relieve the shards that need relief, and here the hash chose S2.

:::: beat
What would the ideal look like? The lecturer gave two cases.

- **A shard joins:** it takes a little from every shard. Four at 85 to 95% would all drop to about 75 to 80%. Still busy, but no longer about to run out.
- **A shard dies:** its load spreads over all the survivors instead of landing on one.

Perfect is unrealistic, he added. If a new shard relieves two or three of the full ones, or a dead one's load reaches two or three survivors, that is already a good place to be.

::: fig
<Board src="/boards/L04/ideal-add-remove.jpg" at="2:44:00" caption="Two drawings side by side. Left, the ideal addition: four full servers, one new server, and below, all four a little lower. Right, drawn at 2:47:50, the ideal removal: the crossed-out server's load goes to every survivor." />
:::
::::

## Many small arcs instead of one big one

A student asked the question the fix has to answer: if a dead shard's load should go to several shards, how would the router know where to send each piece? The router knows only one rule, the first position at or after the hash. So the pieces have to be built into the ring.

:::: beat
Both problems have one cause: each shard owns **one big contiguous arc**. When it dies, the whole arc goes to one neighbour; when a newcomer lands, it splits one arc. So give each shard **many small arcs**, spread around the ring.

Build it from the ring you have. Keep the four positions from the hash function h. Add a second hash function, h' ("h dash"), and pass the same four shard IDs through it: four more positions. Add a third, h'', for four more. That makes twelve positions in the same range, 0 to 1023, on four machines. The lecturer first said four functions, then corrected himself: three, the original plus two, because each machine should appear three times.

::: fig Three functions, twelve positions
```strip
[h] 110 S2 | 330 S0 | 651 S3 | 890 S1
[h'] 50 S3 | 190 S0 | 412 S2 | 710 S1
[h''] 250 S1 | 510 S3 | 590 S0 | 789 S2
[sorted] 50 S3 | 110 S2 | 190 S0 | 250 S1 | 330 S0 | 412 S2 | 510 S3 | 590 S0 | 651 S3 | 710 S1 | 789 S2 | 890 S1
> the h positions stay where they were; each machine now appears three times
```
:::
::::

:::: beat
"Do we have 12 servers? No, we have 4," the lecturer stressed. Each position is a **virtual node**: a spot on the ring that belongs to a physical machine. (Cassandra calls them tokens.) A lookup works exactly as before and returns the machine, not the position. Hashes 197, 703 and 790 land at 250, 710 and 890: three different virtual nodes, one machine, S1.

Which function hashes the users, then? A student asked. Any function, the lecturer said, even a separate one (the board calls it g), as long as it outputs into the same range and every router uses the same one. Shards and users don't have to share a formula.

::: fig
<Board src="/boards/L04/hprime-group.jpg" at="2:54:30" caption="Top: the original four positions. Below: the twelve-position array, with the four h' outputs circled: 50 (S3), 190 (S0), 412 (S2), 710 (S1)." />
:::
::::

::: fold One function, many inputs | salting, seeds
Real code doesn't keep three hash functions. It keeps one and changes the input: hash `"S1#0"`, `"S1#1"` and `"S1#2"`, and you get three unrelated positions for S1. Changing the input this way is called **salting**. The lecturer's examples were hashing x + 4 or 100x instead of x, or changing the function's seed. The salted inputs must all differ: 100x equals x when x is 0, so shard 0 would get the same position twice. A new shard later uses the same salts, so it needs no new code. Every router must use the same salts, or they place the virtual nodes differently and disagree about owners.

<Board src="/boards/L04/salting.jpg" at="3:00:10" caption="h(x + 4) and h(100x): one hash function, different inputs. Below, g() for users beside the h, h' and h'' table." />
:::

:::: beat
Nobody arranges the positions; they land where the hashes put them. One machine can even get two neighbouring positions, which merge into one bigger arc. That didn't happen here, but S3's position at 50 owns the wrapping stretch 891 to 1023 and 0 to 50, so S3 ends up with more than the others.

| Shard | Arcs | Positions |
|---|---|---|
| S0 | 111 to 190, 251 to 330, 511 to 590 | 240 |
| S1 | 191 to 250, 652 to 710, 790 to 890 | 220 |
| S2 | 51 to 110, 331 to 412, 711 to 789 | 221 |
| S3 | 891 to 1023 and 0 to 50, 413 to 510, 591 to 651 | 343 |

::: fig
<Board src="/boards/L04/vnode-ring.jpg" at="3:04:20" caption="The fragmented ring before any failure: twelve short arcs, each labelled with its machine and marked with a small box in its colour (S1 yellow, S3 pink, S2 blue, S0 green). Arc lengths are not to scale." />
:::
::::

## What happens when S1 dies now?

:::: beat
Crash S1, whose three arcs sit in three different places. Each arc walks to the next position clockwise, and each time that position belongs to a different machine.

| S1's arc | Goes to | Extra positions |
|---|---|---|
| 191 to 250 | S0 (at 330) | +60 |
| 652 to 710 | S2 (at 789) | +59 |
| 790 to 890 | S3 (at 50, after wrapping) | +101 |

Afterwards S0 owns 300 positions, S2 280 and S3 444. On the plain ring, S3's death put all 321 of its positions on S1. Here the dead shard's 220 split three ways.

::: fig
```seq
router -x s1: health check
router -> s0: 191 to 250
router -> s2: 652 to 710
router -> s3: 790 to 890
note s0: 240 + 60
note s2: 221 + 59
note s3: 343 + 101
```
:::
::::

> Give each machine many small arcs, and a dead machine's load can spread over several survivors instead of toppling its one neighbour.

:::: beat
These numbers count positions, not measured traffic, and the split is uneven: S3, already the biggest, takes the largest share. Virtual nodes spread a failure; they don't create room to absorb it. A joining machine works in reverse: its positions land in several places, and each can take a slice from a different neighbour. [What can virtual nodes still get wrong?](/sessions/scaling-consistent-hashing/10-vnode-limits) works an addition through and looks at what is still left to chance.

::: fig
<Board src="/boards/L04/vnode-crash.jpg" at="3:07:50" caption="The same ring after S1 crashes: S1's three markers are crossed out, and each curved arrow carries one yellow arc's load to a different neighbour." />
:::
::::

::: check On the twelve-position ring, S0 crashes instead. Where do its three arcs go?
111 to 190 goes to S1 at 250, 251 to 330 to S2 at 412, and 511 to 590 to S3 at 651: +80 positions each, to three different survivors. Afterwards S1 owns 300, S2 301 and S3 423.
:::

::: check The plain ring has two problems, one shown by S3 crashing and one by S4 arriving. Name both, and the single cause behind them.
When a shard dies, its whole arc lands on one neighbour, which can overload and die in turn: the domino effect. When a shard joins, it splits one arc and relieves only that arc's owner, which may not be a shard that needed help. Both come from each machine owning one big contiguous arc.
:::

::: check On the plain ring, S1 keeps a full replica of S3's data. S3 dies. What does the replica fix, and what doesn't it?
It fixes the missing data: S1 can answer reads for S3's users, as long as its copy is up to date. It doesn't fix capacity. S1 still takes 560 positions' worth of requests, including all of S3's writes, and if it was at 60 to 80% before, it can still overload and pass the arc on to S2.
:::
