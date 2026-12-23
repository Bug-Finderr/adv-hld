---
title: "What can virtual nodes still get wrong?"

actors: [{id: router, label: "Shard router", icon: lb}, {id: s0, label: "Shard 0", icon: db}, {id: s1, label: "Shard 1", icon: db}, {id: s2, label: "Shard 2", icon: db}, {id: s3, label: "Shard 3", icon: db}, {id: s4, label: "Shard 4", icon: db}]
focus: s4
---

:::: beat
Take the twelve-position ring from [What stops one dead shard from taking down the next?](/sessions/scaling-consistent-hashing/09-virtual-nodes). Four machines, S0 to S3, each own three **virtual nodes**: positions on a ring of hashes 0 to 1023, each belonging to one machine. The **shard router** (whatever maps a key to its shard; the lecturer calls it the load balancer, as he does the app tier's) sends each user to the first position at or after the user's hash.

S1 is nearly full, so you add a fifth machine, S4. The router passes S4's ID through the same three hash functions, h, h' and h''. As the lecturer said when a student asked which functions a new server uses, no new code is needed. S4 lands at 160, 470 and 760. (Like every hash on this page, these are made-up values, a separate example from S4 at 50 on the plain ring.)

::: fig
```seq
note s1: nearly full
router -> router: h(S4) = 160
router -> router: h'(S4) = 470
router -> router: h''(S4) = 760
router -> s4: start moving users
```
:::

::: predict
The ring's twelve positions are 50 S3, 110 S2, 190 S0, 250 S1, 330 S0, 412 S2, 510 S3, 590 S0, 651 S3, 710 S1, 789 S2, 890 S1. Which machines hand users to S4? Is S1 one of them?
:::
::::

## Adding a shard, worked

:::: beat
Each new position falls inside an existing arc and takes its front part: the stretch from the previous position up to the new one.

| S4's position | Falls inside | S4 takes | From |
|---|---|---|---|
| 160 | 111 to 190 | 111 to 160 | S0, 50 positions |
| 470 | 413 to 510 | 413 to 470 | S3, 58 positions |
| 760 | 711 to 789 | 711 to 760 | S2, 50 positions |

Afterwards S0 owns 190 positions, S1 220, S2 171, S3 285 and S4 158. Every user who moved went to S4, and nobody moved between the old machines. That is 158 of 1,024 positions, about 15% of users if their hashes spread evenly, near the 1/5 you would expect on average when a fifth machine joins.

::: fig
```seq
router -> s4: 111 to 160 (was S0)
router -> s4: 413 to 470 (was S3)
router -> s4: 711 to 760 (was S2)
bad s1: nothing moved, still full
```
:::
::::

S1 got nothing. A new machine usually takes slices from several machines, but not equal slices, and it can miss the one you added it for. Here it took from three machines and none of them was S1. The lecturer said that adding a server reduces every existing server's load equally, then, minutes later, warned that you have no control over which server it helps.

> Virtual nodes make the split fair on average, but they choose nothing for you and add no capacity.

## Fair only on average

:::: beat
Positions come out of a good hash function, so they behave as if random. That is the point, and also the limit. Averaged over many rings the split is fair; any one ring is lumpy. The lecturer's example was four machines with 15%, 25%, 30% and the rest instead of 25% each. After S4 joined, this ring gives S3 about 28% of positions and S4 about 15%, where five equal shares would be 20%. Nothing stops one machine landing on two or three neighbouring positions, which merge into one bigger arc; the lecturer imagined S2 getting three in a row.

Positions are not the end of it either. More positions mean more users only on average, and one hot key overloads its shard however the ring is cut. [What stops one dead shard from taking down the next?](/sessions/scaling-consistent-hashing/09-virtual-nodes) separates positions, data and work in "Owning a key is not carrying its load".

::: fig
<Board src="/boards/L04/vnode-count.jpg" at="3:09:40" caption="Users hashed with g to 197, 703 and 790, all reaching S1; at the right, 16 to 32 positions per server underlined." />
:::
::::

Two levers help. **More positions per machine** smooth the split; the lecturer said 16 to 32 per server is typical in production. And **machines need not be equal**: a server with twice the CPU and RAM can take twice the positions, so it owns about twice the ring. Amazon's Dynamo lets each node's number of virtual nodes be decided "based on its capacity" ([Dynamo paper, §4.2](https://www.allthingsdistributed.com/files/amazon-dynamo-sosp2007.pdf)).

::: fold How many positions per machine? | Cassandra, NGINX, cost
- **Cassandra** ships with 16 tokens per node in its [config file](https://cassandra.apache.org/doc/latest/cassandra/managing/configuration/cass_yaml_file.html). Its [production guide](https://cassandra.apache.org/doc/latest/cassandra/getting-started/production.html) compares 1, 4, 8 and 16: 8 spreads the workload with about 10% variance between machines, 16 suits clusters that grow and shrink often but not ones over about 50 nodes, and "more tokens leads to sharing data with more peers, and results in decreased availability". With more positions, each machine shares data with more peers, so any two machines failing together are more likely to hold copies of the same keys, leaving those keys with fewer live copies than reads and writes may require.
- **NGINX's** `hash ... consistent` uses the ketama method with 160 points per server at the default weight ([docs](https://nginx.org/en/docs/http/ngx_http_upstream_module.html)). It only routes requests and stores no data, so many points cost it little.
- **The cost of more:** a bigger list to store, search and keep identical on every router, more arcs touched by each join or leave, and, in a database, more machines streaming data to and from each other when membership changes.

So the lecturer's 16 to 32 is one reasonable range, not a rule; databases often choose fewer.
:::

## Why not place a shard by hand?

::: predict
You know S1 is the hot one. Why let a hash pick S4's positions, instead of placing one inside S1's arc yourself?
:::

:::: beat
A student asked exactly this. Put a position at 230 by hand, say, and S4 takes 191 to 230 from S1.

The lecturer answered with an analogy. `sqrt()` is a function: deploy it on every server and they all give the same answer, with no data to share. Now hard-code `sqrt(200)` to return 11 and `sqrt(400)` to return 21. Those exceptions are data, a table that every server needs and that must stay identical everywhere. Hand-placed servers, he said, bring back the lookup map's consistency problem.

::: fig
<Board src="/boards/L04/sqrt-exceptions.jpg" at="3:13:30" caption="A sqrt function written once with binary search (BS), then two hard-coded exceptions: sqrt(200) gives 11 and sqrt(400) gives 21." />
:::
::::

The analogy overstates it. The ring's position list is already shared data: every router needs the same list, updated when a machine joins or leaves for good. A hand-placed position is one more entry in a list of a few dozen, not a per-user table, so real systems allow it: Cassandra's `initial_token` setting lets an operator [specify a node's tokens manually](https://cassandra.apache.org/doc/latest/cassandra/managing/configuration/cass_yaml_file.html). Automatic placement is the default because new machines can join without anyone choosing spots. Cassandra's [shipped config](https://github.com/apache/cassandra/blob/cassandra-5.0/conf/cassandra.yaml) goes further and turns on an allocator that picks a new node's tokens to balance the load.

Hand placement also has a limit of its own: it moves an arc, not a key's traffic. If S1 is full because of one celebrity account, the celebrity either stays on S1 or moves to S4 with the slice. Either way, all of its requests still land on one machine.

## Spreading load is not spare capacity

:::: beat
Look back at S1's crash on the twelve-position ring. S3 went from 343 positions to 444, about 29% more. If its load grows with its positions and it was at 85% of capacity, it is now at about 110%: it falls over, and its arcs move on to the survivors. Virtual nodes stopped one neighbour taking everything; they did not make room.

Even a perfect spread can't make room. When one of N equally loaded machines dies, the rest go from load L to L × N/(N - 1). Four machines at 80% become three at about 107%.

::: fig Even a perfect spread overloads
```strip
[running] S0: 80% | S1: 80% | S2: 80% | S3: 80%
[S1 dies] *S0: 107% | !S1 | *S2: 107% | *S3: 107%
> load as a share of each machine's capacity; each survivor takes exactly a third of S1's load
```
:::

So keep **headroom**, spare capacity on every machine, and add machines before shards fill up, as the lecturer urged. A student asked whether one position per server could ever be enough. Yes, he said, if your servers have plenty of spare capacity and you add servers before they fill up.
::::

## What makes hashing "consistent"?

The property that earns the name is **monotonicity**, from the 1997 paper that introduced consistent hashing ([Karger et al.](https://people.csail.mit.edu/karger/Papers/web.pdf)). When a machine joins, the only keys that move are keys moving to it; no key moves between machines that were already there. When a machine leaves, only its keys move. With well-spread positions, adding a machine to N moves about 1/(N + 1) of the keys, and removing one of N moves about 1/N.

A ring with one position per machine already has this property: S4 at 50 took keys only from S2, and all of them went to S4. Virtual nodes add balance, not consistency. The paper's own construction already gave each machine several points for that reason; later systems such as Chord and Dynamo call them virtual nodes. The lecturer defined consistent hashing as the whole arrangement, virtual nodes included.

::: fold Keeping the ring in code | ordered map, wrap, empty ring, overflow
- **Structure.** Keep each position with its machine in a balanced ordered map, such as Java's `TreeMap` or C++'s `std::map`. Lookup, insert and delete each take O(log V), where V is the number of positions on the ring. A sorted array also looks up in O(log V), but inserting or deleting shifts every later entry: O(V).
- **Lookup.** Find the first position at or after the key's hash, an exact match included. If there is none, wrap to the smallest position. Return the machine, not the position.
- **Join and leave.** Adding a machine inserts all of its positions. Removing one deletes all of them; a leftover position keeps attracting keys for a machine that is gone.
- **Empty ring.** With no machines, nothing owns anything. Check for it before the lookup: Java's `firstEntry()` returns null on an empty map, and C++'s `begin()` equals `end()`, which you must not dereference.
- **Order matters.** After a join or a leave, the same key can route somewhere else. Process joins, leaves and lookups in the order they happen.
- **Ties.** Two positions can hash to the same value. Decide what happens; real systems detect or break such ties.
- **Arithmetic.** A hash formula that multiplies can overflow a 32-bit integer in an intermediate product, before the final mod brings the value back into range. Do the arithmetic in 64-bit integers.
- **Range.** The spec sets the range; 0 to 1023 is this page's choice.
:::

## Which approach fits which servers?

:::: beat
The lecturer's closing point: no approach is bad in itself, only a better or worse fit. Round robin and the lookup map are simpler than the ring, need no binary search, and don't leave arcs uneven. For app servers, [Which backend should get the next request?](/sessions/uneven-load-lab/06-next-turn) weighs round robin against rules that count unfinished requests.

::: fig Which routing fits
| Servers | Route with | Why |
|---|---|---|
| Stateless app servers | Round robin, or least requests | Any copy can answer |
| Shards behind one router | A lookup map | Simple; only one copy of the map |
| Shards behind many routers | A hash ring with virtual nodes | Routers share a short list; growth moves a slice |
:::

The ring is one way to shard, not the only one. **Key ranges** cut the key values into contiguous ranges and give each shard some of them, as MongoDB's ranged sharding does with its chunks. **Fixed hash slots** hash every key into a fixed number of slots, 16,384 in Redis Cluster, and keep a small table of which node owns which slot. The lecturer said sharding a database requires consistent hashing.
::::

::: fold Key ranges and hash slots | MongoDB, Redis Cluster
- **Key ranges.** [MongoDB's ranged sharding](https://www.mongodb.com/docs/manual/core/ranged-sharding/) keeps neighbouring key values together, so a query for a narrow range of keys goes to one shard or a few. A key that only goes up, such as a timestamp, sends every new write to the last range; MongoDB's answer is to hash the key first.
- **Hash slots.** [Redis Cluster](https://redis.io/docs/latest/operate/oss_and_stack/reference/cluster-spec/) computes `CRC16(key) mod 16384` (hashing only the part inside the first pair of braces, when that part isn't empty), and each primary node owns a set of slots. The slot count never changes, so a key's slot never changes; adding a node means moving some whole slots to it and updating the slot table.

Both keep a small shared table, much like the ring's position list, and both let an operator decide exactly what moves.
:::

::: check Start from the twelve-position ring. Users hash to 150, 210, 700 and 800. Where does each go now, after S4 joins at 160, 470 and 760, and after S1 then leaves?
Now: 150 to S0 (190), 210 to S1 (250), 700 to S1 (710), 800 to S1 (890). After S4 joins: 150 moves to S4 (160); the other three stay on S1. After S1 leaves, all three of its positions go: 210 goes to S0 (330), 700 to S4 (760), and 800 finds nothing at or after it, since 789 is smaller, so it wraps to 50: S3. The user at 150 stays on S4 throughout.
:::

::: check Every machine leaves until the ring is empty, and then a request arrives. What should the lookup return, and what does code that only handles the wrap do?
There is no owner, so the lookup must say so, with an error or an agreed "no machine" value. Code that searches, finds nothing at or after the hash and wraps to the first entry breaks: there is no first entry. In Java `firstEntry()` returns null and reading its value throws; in C++ dereferencing `begin()` of an empty map is undefined behaviour.
:::

::: check Four shards run at 85%, each with 16 well-spread virtual nodes. One dies and its load spreads perfectly evenly. Are the other three safe?
No. 85% × 4/3 is about 113%, so all three overload, even with a perfect spread. Virtual nodes decide where the load goes, not whether there is room for it. For four machines to survive losing one, each must run at 75% or less, and in practice well below.
:::
