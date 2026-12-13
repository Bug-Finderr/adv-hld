---
title: "What still breaks after you pick a good shard key?"

actors: [app, {id: router, label: "Shard router", icon: lb}, {id: s1, label: "Shard 1", icon: db}, {id: s2, label: "Shard 2", icon: db}, {id: s3, label: "Shard 3", icon: db}, {id: s4, label: "Shard 4", icon: db}]
focus: s2
---

:::: beat
An e-commerce site shards its product catalogue by product ID over four shards. The key passes the four tests from [How do you split a database that outgrew one machine?](/sessions/caching-sharding/09-split-by-what): data and requests spread evenly, there are millions of distinct products, almost every request carries a product ID, and a product's ID never changes. For months each shard takes about a quarter of the traffic. Then a new iPhone launches. Everyone opens the same product page, and the shard holding that one product starts timing out while the other three carry their usual load.

::: fig
```seq
app -> router: 100 requests
router -> s1: 8
router -> s2: 76
router -> s3: 8
router -> s4: 8
bad s2: hot shard
```
:::

::: predict
The key passed every test. What changed, and what would you do for the shard that is melting?
:::
::::

The lecturer opened with a rule from earlier classes, taught in [Network fundamentals](/sessions/network-fundamentals/): every fix brings its own problems. Sharding fixed "the data no longer fits on one machine", and this unit is about what it breaks.

A student's first answer was a bad key. Every row with the same key value lands on one shard, so a key with only a few distinct values allows only that many shards, and at worst you cannot add a useful one at all ([How do you split a database that outgrew one machine?](/sessions/caching-sharding/09-split-by-what)). The lecturer set that aside: assume you chose the key well. Four problems remain.

> A good shard key decides where data lives. It cannot decide where the traffic goes, or how many shards one action touches.

## Hot shards: the key was fine, the traffic changed

:::: beat
A **hot shard** is a shard that gets far more traffic than the others even though the data is spread evenly. The key decides which shard holds each product. It cannot decide how many people want the same product at the same moment, and a hash never splits one key: every request for that iPhone lands on the one shard that holds it.

Social media has the same shape. An account with millions of followers posts, and the server holding that post gets a stampede. This is the **celebrity problem**. Usually the reads spike, because everyone views the post. Sometimes the writes do too, because everyone likes it.

::: fig
<Board src="/boards/L06/hot-shard.jpg" at="0:07:40" caption="Top: requests spread evenly over four shards. Bottom: the same four shards after one key goes viral; the bundle of arrows into the second shard is the hot shard." />
:::

Three fixes, each for a different kind of heat:

- **Read replicas**, the class's fix. Copy the hot shard onto more machines and spread its reads over the copies. [What survives if the whole server is destroyed?](/sessions/replication-cap-quorums/04-destroyed-server) builds this. It helps reads only: every write still has to reach every copy.
- **Cache the hot item.** A product page read a million times is the ideal cache entry, and a cache in front of the database absorbs those reads ([Where can a copy of the data live?](/sessions/caching-sharding/01-where-copies-live)).
- **Split one hot write key into sub-keys.** Store a celebrity post's like count as ten counters, `post42#0` to `post42#9`. Each like adds to one of them at random, and the ten sub-keys hash to different places, so the writes spread over several shards. The cost moves to reads: the total is now the sum of all ten. Amazon's DynamoDB docs call this [write sharding](https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/bp-partition-key-sharding.html).

::::

## Moving data while it is being used

**Resharding** means moving rows to different shards. You need it for two reasons:

- **The key was bad**: missing from many requests, too few distinct values, or a value that changes. You pick a better key and redistribute nearly all the data.
- **You add servers.** This is the usual case. Consistent hashing gives each server several points on a ring, called virtual nodes, and each key belongs to the first point at or after its hash ([WebRTC, scaling and consistent hashing](/sessions/scaling-consistent-hashing/)). When a server joins or leaves, only the slices next to its points change owner; every other key stays where it was.

:::: beat
On the board, three servers each have three points, and green is the new one. Its three slices come from two different servers. That is the usual pattern: with virtual nodes a new server takes slices from several servers, though how much each one loses depends on where the new points land ([Cassandra's docs](https://cassandra.apache.org/doc/latest/cassandra/architecture/dynamo.html)).

::: fig
<Board src="/boards/L06/reshard-ring.jpg" at="0:11:20" caption="Three servers, three points each on the ring; green is new. Arrows carry slices to green from both old servers. The traffic arrow on the left: requests keep arriving during the move." />
:::

Copying a slice is easy. Copying it while users keep using it is the hard part. The lecturer first said reads keep arriving during the move, then corrected himself: writes too. Reads alone would be simple, since the old owner can keep answering until the copy is done. A write breaks that. If a row has already been copied and a write then updates it on the old owner, the new copy is stale, and switching now loses the write.

::::

:::: beat
The lecturer's answer: switch some requests off for a while, and let the product decide which. Three common options:

| Option | What users notice | Fits when |
|---|---|---|
| Pause the affected requests | Requests for the moving slice wait or fail | The move is short, or the product can say "try again" |
| Read-only window | Reads work; writes to the moving slice are refused | Edits can wait, as in a catalogue |
| Copy, then switch | Almost nothing; writes pause briefly at the switch | The slice must keep taking writes |

Copy-then-switch works in stages. The old owner keeps serving while the slice is copied in bulk. Every change made meanwhile is replayed onto the new owner until it has nearly caught up. Then writes to the slice pause for a moment, the last changes are applied, and the shard router starts sending that slice to its new owner.

::: fig Copy, then switch
```strip
[1. bulk copy] *old owner serves | new owner: copying
[2. catch up] *old owner serves | new owner: replaying changes
[3. switch] ~old owner: writes paused | *new owner: last changes
[4. done] !old owner | *new owner serves
> the pause in step 3 covers applying the last changes and switching the route
```
:::
::::

::: fold A real tool that does this | Vitess
Vitess, a sharding layer for MySQL, splits shards this way. Its [resharding guide](https://vitess.io/docs/user-guides/configuration-advanced/resharding/) says the copy runs online without blocking reads or writes, and you switch replica reads first, then writes. Its [Reshard reference](https://vitess.io/docs/reference/vreplication/reshard/) describes the write switch: stop writes on the source, wait for the target to catch up to that point, and give up with an error if that takes longer than a timeout, 30 seconds by default.
:::

## When one request or action spans shards

Fan-out is the third problem: even with a good key, some requests need several shards or all of them, and such a request waits for the slowest reply ([Which key avoids asking every shard?](/sessions/caching-sharding/10-avoid-fan-out)). If it needs every shard's answer, one shard being down fails it; some databases can return what the live shards have instead, as MongoDB does with [`allowPartialResults`](https://www.mongodb.com/docs/manual/reference/command/find/).

The fourth problem is harder. A **transaction** is a group of changes that commit together or not at all: if a step you need fails, you roll the transaction back and none of its changes stay. Inside one database the transaction machinery does that undoing for you. It still costs something, since locks, a log write and keeping transactions apart all take time, but one machine decides the outcome.

A good key can still split one action across two shards. Shard a bank by user ID, as [Which key avoids asking every shard?](/sessions/caching-sharding/10-avoid-fan-out) did, and a transfer from A to B debits A's balance on A's shard and credits B's on B's shard.

:::: beat
The lecturer drew the naive way to do it. A **coordinator**, here the app server, sends one change to each shard and waits for both acknowledgements, or acks. Even when both succeed, a student asked, why is it slow? Because the coordinator waits for the slower of two machines instead of one.

When one side fails, it gets worse. Retry the failed side? Roll back the side that worked? The rollback is another network call with its own ack, and that ack can be lost too. Meanwhile the retry may succeed. In the figure, B ends up credited, but the coordinator cannot tell whether A's debit was undone: either the transfer happened correctly, or B received ₹500 that A never paid.

::: fig
```seq
app -> s1: debit A ₹500
app -> s3: credit B ₹500
s1 --> app: ok
s3 --> app: failed
app -> s3: retry credit
app -> s1: undo debit
s1 -x app: ack
s3 --> app: ok, late
bad app: which state?
```
:::
::::

:::: beat
**Two-phase commit (2PC)** replaces this naive path: in round one every shard saves the change durably and votes, and only if every vote is yes does round two tell them all to commit, so no shard commits while another aborts. [Why did the app show the old price?](/sessions/caching-sharding/05-stale-price) walks through both rounds. The lecturer described run, retry and roll back under the name 2PC; it is the approach 2PC exists to replace.

::: fig
<Board src="/boards/L06/cross-shard-retry.jpg" at="0:17:00" caption="The coordinator (green box) sends one query to each database. The top reply comes back; the bottom one is crossed out. One side worked, the other did not." />
:::

2PC's guarantee is not free, and the costs grow with every shard in the transaction:

- **Waiting on the slowest shard.** A commit needs a yes from every participant, so one slow shard holds it up, and that shard cannot release its locks until the commit message reaches it. Each participant and the coordinator also write to their logs on disk.
- **Locks held while prepared.** A shard that voted yes keeps the rows it changed locked until the decision arrives. Other transactions that want to change those rows wait.
- **Stuck if the coordinator dies.** A yes vote is a promise to commit if told, so a prepared shard cannot abort on its own, and it cannot commit either, because it does not know what the others voted. It holds its locks until the coordinator recovers and sends the decision. PostgreSQL's docs warn that a prepared transaction ["continues to hold whatever locks it held"](https://www.postgresql.org/docs/current/sql-prepare-transaction.html).

::::

::: fold Rough numbers | a simplified model
Say a round trip to a fast shard takes 5 ms and to a slow one 40 ms. A change on one shard costs about one round trip: 5 ms. 2PC over two fast shards needs two rounds: about 10 ms. Put one slow shard in and both rounds wait for it: about 80 ms. This model waits for every reply in both rounds and ignores executing the change and writing logs, so it is an illustration, not a lower bound. Gray and Lamport's [Consensus on Transaction Commit](https://arxiv.org/abs/cs/0408036) analyses the real message and log costs.
:::

So the best key still leaves you some rare actions that span shards. Keep them rare, and when one is unavoidable, pay for 2PC knowingly.

::: check One shard sits at 90% CPU, nearly all of it writes to one celebrity post's like counter. Will read replicas help?
No. Replicas spread reads; every write still has to reach every copy. Split the counter into sub-keys that spread over several shards, and accept that reading the total now sums every sub-key. A cache helps the people viewing the post, not the people liking it.
:::

::: check You add a fourth server to a ring of three, each server with many points. Which data moves, and from where?
Only the slices next to the new server's points move to it; every other key stays put. Those slices come from whichever servers owned them, usually several, in proportions that depend on where the new points land. The copying still happens while reads and writes arrive, so you still pick a pause, a read-only window or copy-then-switch.
:::

::: check In 2PC both shards voted yes, then the coordinator crashed before sending its decision. What can each shard do on its own?
Nothing safe. Each promised to commit if told, so aborting alone could break that promise if the coordinator had logged a commit. Committing alone could be wrong too, since a shard cannot know whether every vote arrived. Each waits, holding its locks, until the coordinator recovers, reads its log and sends the decision.
:::
