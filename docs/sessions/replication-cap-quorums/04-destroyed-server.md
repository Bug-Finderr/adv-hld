---
title: "What survives if the whole server is destroyed?"

actors: [app, db, {id: co, label: "Coordinator", icon: lb}, {id: r1, label: "Replica 1", icon: db}, {id: r2, label: "Replica 2", icon: db}]
focus: db
---

:::: beat
One database machine holds a value, a = 10. A query updates it to 15, the database says "committed", and the app tells the user the change is saved. A minute later the power goes off, and the machine restarts. Some time after that, the machine itself is destroyed.

::: fig
```seq
app -> db: set a = 15
db -> db: commit
db --> app: committed
bad db: power cut
db -> db: restart
bad db: machine destroyed
```
:::

::: predict
After the restart, does a read return 15 or 10? Once the machine is gone, what could still return 15?
:::
::::

## Committed means it survives a restart

:::: beat
**ACID** names the four guarantees a database transaction gives: atomicity, consistency, isolation and durability. The lecturer circled the D. **Durability** means that once the database says a transaction is committed, the change survives a crash or a power cut.

A student answered that committed data is stored on disk. The lecturer added the catch: for speed, databases do reads and writes in RAM first and **flush** changed data to disk later. If "committed" meant only that RAM had changed, a power cut would wipe the new value.

::: fig
<Board src="/boards/L06/wal-ram-disk.jpg" at="0:43:30" caption="The D of ACID circled. One server: in the upper box, RAM, a goes from 10 to 15; in the lower box, the disk, a is still 10. The transcript says 50; the board says 15. Moments later the lecturer crossed out the whole server." />
:::
::::

What makes "committed" safe anyway is the **write-ahead log (WAL)**: a file on disk where the database appends a record of every change. A database stores tables in **data pages**, fixed-size blocks of rows. The WAL's rule, in [PostgreSQL's words](https://www.postgresql.org/docs/current/wal-intro.html): changes to the data files "must be written only after those changes have been logged", that is, after the log records describing them reach permanent storage.

Under PostgreSQL's default setting, a commit waits until its log records are on disk, then reports success. The data page holding a can stay old on disk for a while. After a crash, the database reads the log and redoes every committed change the pages are missing, which PostgreSQL calls roll-forward recovery. Appending to one log file is much cheaper than writing every changed page at every commit, which is why databases work this way.

The lecturer described the WAL as the log a database uses to roll back a transaction that half failed. Its main job is crash recovery.

:::: beat
Trace the board's update through a power cut, then through losing the machine.

::: fig The board's update, with the log added
| Moment | RAM | Data page on disk | WAL on disk |
|---|---|---|---|
| Before | a = 10 | a = 10 | nothing new |
| Commit, "saved" sent | a = 15 | a = 10, not flushed yet | a = 15 |
| Power cut | wiped | a = 10 | a = 15 |
| Restart, log replayed | a = 15 | a = 15 | a = 15 |
| Machine destroyed | gone | gone | gone |
:::
::::

::: fold When "committed" does not wait for the disk | synchronous_commit, data loss
Durable commits are a setting. PostgreSQL's `synchronous_commit` is `on` by default ([WAL settings](https://www.postgresql.org/docs/current/runtime-config-wal.html)). Turn it `off` and a commit may return success before its log records reach disk. A crash inside that window, at most three times `wal_writer_delay`, loses those transactions even though the app was told they committed. It does not corrupt the database: recovery replays the log up to the last record that made it to disk ([asynchronous commit](https://www.postgresql.org/docs/current/wal-async-commit.html)). Teams use it for data they can afford to lose, such as page-view logs.
:::

## A log on the same machine dies with it

The log protects against a crash or a power cut because the disk survives them. It does nothing when the disk or the whole machine is lost: the data pages, the log and everything else on that server go together. The lecturer's examples were a data centre damaged in a war, a tsunami, an earthquake, and the plainest one, a disk that wears out, because disks have a working life too.

Sharding doesn't help here. It splits the rows so that each row lives on exactly one machine. Lose that machine and its rows are gone; the other shards hold other rows.

> A log protects a machine's data from a crash; only a copy on another machine protects it from losing the machine.

## Replication: the same data on several machines

**Replication** means keeping the same data on several machines. Each copy is a **replica**. It buys two things.

1. **Better odds, not a guarantee.** "Nothing guarantees anything," the lecturer said: keep the same data on 100 servers and all 100 can still be destroyed. Copies in different buildings or regions are far less likely to be lost together than copies in one rack.
2. **More read capacity.** Reads can be spread across the copies. The lecturer went back to his drawing of the hot shard from the start of the class, in [What still breaks after you pick a good shard key?](/sessions/replication-cap-quorums/01-what-sharding-breaks), and circled the overloaded shard: give it replicas and its reads can be shared out. Replicas spread reads, not writes, because every copy still has to apply every write.

Copies cost disk. Every copy holds all of its shard's data, so keeping each item on N machines, a **replication factor** of N, fills N times the space. Twelve disks of 4 TB are 48 TB raw. With one copy of each item they hold 48 TB of distinct data; with three copies of each, 16 TB. Usable space is raw space divided by N. Copies buy survival and reads, never room.

A cache is a copy too, a kind of replication for reads, but a partial one: it holds only the data read recently and drops entries when it fills. It adds read capacity. Kept only in RAM, as caches usually are, it loses everything on a restart, so it never stands in for a replica when the point is keeping data safe ([Where can a copy of the data live?](/sessions/caching-sharding/01-where-copies-live)).

:::: beat
Should you shard or replicate? Both: they solve different problems. The lecturer drew one database holding A, B and C, then split it, then copied it whole, then did both: each shard gets at least one replica, so its data can survive a lost machine and its reads have more than one server to go to.

::: fig
<Board src="/boards/L06/shard-plus-replicate.jpg" at="0:48:10" caption="Top row: sharding splits ABC into A, B and C. Middle row: replication copies ABC whole. Bottom row: both together, each shard with its own replica." />
:::
::::

:::: beat
Side by side, each tool fixes what the other can't, and each brings a problem of its own.

::: fig Two tools, two problems
| | Sharding | Replication |
|---|---|---|
| What it does | Splits the rows across machines | Copies the same rows to several machines |
| Each row lives on | One shard; routing maps each key to it | Every replica of its shard |
| Solves | Data, reads or writes too big for one machine | Losing a machine; more reads than one machine can serve |
| Does not solve | Losing a machine | Too much data; heavy writes |
| Disk used | Each row once | Each row N times: usable space is raw ÷ N |
| New problem | Hot shards, fan-out, cross-shard transactions | Keeping the copies in sync |
:::
::::

## Who keeps the copies in sync?

A student named the new problem as soon as copies appeared: keeping them in sync. When a write changes one copy, the others must follow, and a read in between can see the old value. What that costs is the subject of [Why can't replicas be fresh, fast and always answering?](/sessions/replication-cap-quorums/05-fresh-fast-available). First, whose job is it?

The lecturer asked whether the app server should do it, writing to every replica itself. No: it already carries the business logic, the APIs and the computation, and it talks to many shards. The database servers own the job. The class named three ways to organise them.

:::: beat
**Equal replicas behind a coordinator.** Every replica is equal, and the app talks only to a **coordinator**, which in the lecturer's version is one of the database servers given that role. The coordinator does three jobs:

- picks which replicas handle each request,
- combines their replies into one answer,
- makes sure every write reaches all replicas eventually, including the ones it did not wait for.

How many replies are enough is the question of [How many replicas must a read ask to see the latest write?](/sessions/replication-cap-quorums/08-read-quorums)

::: fig
```seq
app -> co: write a = 15
co -> r1: a = 15
co -> r2: a = 15
r1 --> co: ok
co --> app: ok
r2 --> co: ok, later
app -> co: read a
co -> r1: read a
r1 --> co: 15
co --> app: 15
```
:::
::::

::: fold How Cassandra does it | sends to all, hints, repair
Apache Cassandra is built this way: "Write operations are always sent to all replicas", however many replies the client waits for ([Cassandra docs](https://cassandra.apache.org/doc/latest/cassandra/architecture/dynamo.html)). A replica that was down and missed a write is caught up later in two ways. The coordinator keeps notes, called hints, of writes the replica missed and replays them when it returns, but only on a best-effort basis ([hints](https://cassandra.apache.org/doc/latest/cassandra/managing/operating/hints.html)). A repair job that compares replicas fixes whatever the hints missed.
:::

:::: beat
**Leader-follower.** One server, the **leader**, takes every write, applies it and sends it on to the others, the **followers**, which apply the leader's writes in the same order. The lecturer gave its old name, master-slave, and used both names through the class, while calling follower the better word. This session says leader and follower throughout. The **primary** in [Why did the app show the old price?](/sessions/caching-sharding/05-stale-price) is the leader under another name.

Who serves reads varies. In the class's model the leader takes only writes and the followers serve all reads, so each new follower adds read capacity. In general a leader can serve reads too: MongoDB sends reads to the primary unless you ask otherwise, because its secondaries may be behind ([read preference](https://www.mongodb.com/docs/manual/core/read-preference/)). The rest of this session uses the class's model.

**Multi-leader.** Several servers accept writes. The class only named it.

::: fig Three ways to organise copies
```strip
[equal replicas] app -> *Coordinator -> Replica 1 | Replica 2 | Replica 3
[leader-follower] writes -> *Leader -> Follower 1 | Follower 2
[multi-leader] writes -> *Leader 1 | *Leader 2
> the app never writes to every copy itself
```
:::
::::

::: check A database runs PostgreSQL with default settings. It commits a = 15 and loses power before the data page is written. What does a read return after the restart? What changes if `synchronous_commit` is off?
15. The commit waited until its log record was on disk, and the restart replays the log into the data page. With `synchronous_commit` off, "committed" may have come back before the log record reached disk. If the power cut hit in that window, the read returns 10 even though the user was told the change was saved. The database is still intact; that one transaction is lost.
:::

::: check A new phone launch sends a flood of reads for one product, and its shard's CPU is maxed. Do more shards help, or more replicas? What if the flood were writes to one counter?
Replicas. The shard key decides where the product lives, so it stays on one shard however many shards you add. Replicas of that shard let its reads spread across several machines. For a flood of writes, replicas don't help: every replica applies every write. That needs the hot key split into sub-keys, from [What still breaks after you pick a good shard key?](/sessions/replication-cap-quorums/01-what-sharding-breaks).
:::

::: check A view counter uses a write-back cache that keeps counts only in RAM, with no copy of its own, and flushes them to the database once a minute. The database has three replicas. The cache server crashes. What is lost, and why don't the replicas help?
Every view counted since the last flush. Those writes lived only in the cache's RAM and never reached the database, so no replica ever saw them. Replication protects what the database already has. The cache side is covered in [How do you count views without drowning the database?](/sessions/caching-sharding/08-write-back).
:::
