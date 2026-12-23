---
title: "How do you count views without drowning the database?"

actors: [phone, app, cache, {id: worker, label: "Flush job"}, db]
focus: cache
---

:::: beat
A reel goes viral. A thousand people a second start watching it, and every play is a write: add one to the reel's view count. The simplest design sends each one straight to the database.

::: fig
```seq
phone -> app: play reel 42
app -> db: views + 1
db --> app: committed
phone -> app: 1,000 more plays
app -> db: 1,000 × (views + 1)
bad worker,db: all on one row
```
:::

::: predict
Must every one of those writes reach the database the moment it happens? What would you give up to stop it?
:::
::::

## Why one popular counter hurts

:::: beat
The same flood hits a YouTube video or a live match. The trouble with a counter is that every write lands on the same row.

- **Writers queue on one row.** In PostgreSQL, an `UPDATE` [locks the row](https://www.postgresql.org/docs/current/explicit-locking.html) until its transaction ends, so the second increment waits for the first to commit, and the third for the second. More cores don't help: increments to one row go one at a time.
- **Each commit waits for the disk.** By default a commit is reported only after its record in the **write-ahead log** (WAL), a file the database appends every change to, is [flushed to disk](https://www.postgresql.org/docs/current/wal-async-commit.html). The table's own pages don't have to be written at commit; they are [written later](https://www.postgresql.org/docs/current/wal-intro.html). The cost each writer waits for is the log flush.

::: fig One row, one increment at a time
```strip
[row views:42] *+1 committing | ~+1 waiting | ~+1 waiting | ~+1 waiting
[each +1] lock row -> add 1 -> flush log to disk -> unlock
> about 1 ms each, one after another: roughly 1,000 a second on this row
```
:::

Put the two together. If each increment holds the row for about a millisecond, mostly waiting for that flush, one row manages roughly a thousand increments a second, however big the server. Past that, writers pile up, connections fill, and every other query waiting for a connection slows down. Plain reads of the count still work, since row locks don't block readers. The class blamed disk reordering and locks; the lock part holds in the narrower form above, and the disk cost is the log flush.
::::

The class listed ways out. Spread the count over more servers, since each handles only so many writes; in practice that means splitting one counter into several rows and adding them up on read. **Batch**: each app server adds up a second's plays and sends one `+ 37` instead of 37 separate `+ 1` writes. **Sample**: record one play in ten and multiply by ten, so the count becomes an estimate. Or take the per-play counting off the database, which is the one the class drew.

## Write-back: count in RAM, write later

:::: beat
Keep the counter in the cache. Each play is one increment in RAM: Redis's [`INCR`](https://redis.io/docs/latest/commands/incr/) is a single O(1) step and atomic, so many app servers can hit it at once without losing counts. A scheduled job, a cron job like the leaderboard's in [What happens when a thousand requests miss at once?](/sessions/caching-sharding/07-stampede), moves the count into the database every minute or so. Instead of 1,000 writes a second, the database sees one write per reel per minute; the class suggested every one, two or five minutes.

This is **write-back**: the write lands in the cache first and is written back to the database later. It flips the usual arrangement, where the database holds the truth and the cache holds a copy. Until the next flush, the only record of those plays is in the cache's RAM.

::: fig
```seq
phone -> app: play reel 42
app -> cache: INCR views:42
ok cache: in RAM, O(1)
gap
worker -> cache: GETDEL views:42
cache --> worker: 58,213
worker -> db: views + 58,213
ok worker,db: once a minute
```
:::

The flush job has a trap of its own. Reading the count and then setting it to zero is two steps, and plays that land between them are wiped out. Two ways avoid that:

- [`GETDEL`](https://redis.io/docs/latest/commands/getdel/) returns the value and deletes the key in one step; the next `INCR` starts again from zero. If the job dies before its database write lands, those plays are gone.
- Read the count, write it to the database, then subtract exactly that amount with `DECRBY`. If the job dies after the database write but before subtracting, the next run counts those plays again. This one also assumes only one flush job runs at a time; two overlapping runs would both flush the same plays.

For views, either is tolerable. For money, neither is.
::::

## What can be lost

> With write-back, the cache holds the only copy of recent writes; if it keeps them only in RAM, a crash loses them.

At 1,000 plays a second and a one-minute flush, a crash just before an on-time flush loses up to 60,000 views; a late or failed flush leaves more at risk. The class's case for accepting that: cache servers rarely crash, the count exists to show a trend, and a viral reel stays viral with some views missing. What people read from it is how fast it is growing.

In this RAM-only design, lost views never come back, so the stored count never catches up with what really happened. The lecturer was explicit that this is not even **eventual consistency**, the promise that once writes stop, every read comes to reflect all of them: here some acknowledged writes are gone for good. Strictly, that is a failure of **durability**, whether acknowledged writes survive a crash. Either way, this design fits only data you can afford to lose.

:::: beat
The board from class: three app servers increment the counter `c` in the cache's RAM, and a job moves it to the database. The rising line is what the number is for.

::: fig
<Board src="/boards/L05/write-back-counter.jpg" at="2:05:50" caption="Write-back: app servers increment c in RAM, flushed to the database later. Top right, 10,76,321 and 10,76,300 for the same reel, both shown as 10.7L." />
:::

::: fold How much can you lose? | flush interval, AOF, replicas
The loss window is a setting, not a law. The safer setups hand back some of the speed you came for.

| Setup | A cache crash loses |
|---|---|
| RAM only, flushed every minute | Up to a minute of writes, more if a flush fails |
| A shorter flush interval | Less, at the cost of more database writes |
| [Redis RDB snapshots](https://redis.io/docs/latest/operate/oss_and_stack/management/persistence/) | Everything since the last snapshot, usually minutes: little help with a one-minute flush |
| Redis AOF (append-only file), synced every second | About one second of writes. AOF is off unless you turn it on |
| AOF synced on every write | Nothing acknowledged, but every write waits for the disk again |
| A replica of the cache | Less, but [Redis replication is asynchronous](https://redis.io/docs/latest/operate/oss_and_stack/management/replication/): writes acknowledged just before a failover can still vanish |
| Every play written to a durable, replicated log first, counted from there | Very little, and you pay to run the log |

The cache-side options protect counts only while they sit in the cache. The hand-off needs its own care: a flush job that takes a batch and dies loses it, and a cache restored from a snapshot taken before a flush counts that batch again. Exact counting needs the batch kept somewhere durable until the database confirms it, and a database write that is safe to repeat.

Databases make the same trade. PostgreSQL's [asynchronous commit](https://www.postgresql.org/docs/current/wal-async-commit.html) reports success before the log reaches disk, and a crash in that gap loses those transactions.
:::
::::

## What is a view, anyway?

:::: beat
The board has two counts for the same reel, 10,76,321 and 10,76,300, as two people's phones might show it. Both display as **10.7L** (10.7 lakh, about 1.07 million), so nobody reads the last digits.

::: fold Reading the board's numbers | lakh, truncation, 321 vs 21
Indian digit grouping puts a comma after the last three digits, then after every two: 10,76,321 is 1,076,321, about 10.76 lakh. Showing it as 10.7L is truncation; rounding would give 10.8L. The lecturer's spoken example had 321 views missing, while the board's numbers differ by 21.
:::

Before any of that, someone has to define one view. Does a replay on the same phone count? The same account on two devices? Only unique viewers? Plays by bots? [YouTube](https://support.google.com/youtube/answer/2991785?hl=en) counts a view when playback starts, then filters plays it judges low quality, and may slow, freeze or adjust a count while it checks. That is a product decision, made before any storage question.

After that, four separate things can make a screen disagree with the real count. Write-back adds to the delay, since the database trails by about one flush interval, and in its RAM-only form it is the only one of these that loses views.

::: fig Why two screens disagree
| Cause | Example | Comes right later? |
|---|---|---|
| Display | 10,76,321 shown as 10.7L | The full number still exists |
| Delay | One phone's copy is a minute older | Yes, once copies catch up |
| Filtering | Bot plays removed after checking | Corrected on purpose, sometimes downward |
| Loss | The cache died before the flush | No, never |
:::

So a shortened number on screen says nothing about whether views were lost. The lecturer's view was that not even the creator sees one true count. The class drew the line between data like this and data that must be exact: like and comment counts should be consistent, views need not be.
::::

## Which strategy when?

:::: beat
Asked which strategy to use, the lecturer answered "depends on the use case" and gave four cases. Here they are, with what each actually guarantees.

::: fig Choosing a write strategy
| Need | Use | What you pay |
|---|---|---|
| Never stale: a bank balance, stock at checkout | Skip the cache and read the primary database | Every such read hits the database |
| Some staleness is fine, and data differs in how fresh it must be: product pages, profiles | TTL, a lifetime on each entry ([What could go wrong if cached copies just expire?](/sessions/caching-sharding/06-expiry)) | Stale for about one TTL, longer if a slow refill stores an old value |
| Expensive to compute, read by many: the contest leaderboard ([What happens when a thousand requests miss at once?](/sessions/caching-sharding/07-stampede)) | Scheduled refresh, the class's write-around | Stale for one interval plus the rebuild while runs are on time, longer if they fail; rebuilds even when nothing changed |
| A flood of writes, and losing some is fine: views | Write-back | Writes held only in RAM, or a batch the flush job drops, are gone for good |
:::

For the first row, read the primary copy, not a read replica (a read-only copy that can lag behind). When the read leads to a change, such as taking the last item in stock, check and change in one transaction, with a row lock or a conditional update, so two checkouts can't both take it. The lecturer's answer here was write-through with two-phase commit (2PC). A plain cache such as Redis can't take part in 2PC, and even where it applies, 2PC slows writes and doesn't make every reader see both changes at the same instant. How 2PC works is in [Why did the app show the old price?](/sessions/caching-sharding/05-stale-price), and [Replication, CAP and quorums](/sessions/replication-cap-quorums/) uses it across database shards.

In an interview the answer is never one strategy for the whole app. Name the data, what a stale read costs and what a lost write costs, then choose per feature: the balance read from the primary, product pages on a TTL, the leaderboard on a schedule, views written back.
::::

::: check A wallet app uses write-back for top-ups to take load off its database. What breaks?
If the cache keeps them only in RAM, a crash loses top-ups that customers were already told had succeeded, and they never reach the database. Money someone paid disappears from their balance. Even a cache that logs to disk leaves the hand-off to the database to get exactly right. A balance needs every top-up committed to the database before you tell the customer yes.
:::

::: check The class said like and comment counts should be consistent, then suggested keeping like counts in the cache, the same as views. Is that a contradiction?
There is a tension, and the class left it open. One way out is to separate two things. The record that you liked a reel is your own action: you see the filled heart, you can undo it, and it must neither vanish nor count twice, so store it durably. The number beside the heart is a total over millions of such records. It can lag or be cached and flushed like a view count, and if a cache dies it can be rebuilt from the records.
:::

::: check The counters move from one cache server to a cluster that places keys with consistent hashing. What does the flush job now have to do?
Each counter lives on whichever server the ring maps its key to (see [WebRTC, scaling and consistent hashing](/sessions/scaling-consistent-hashing/)). The job must visit every server, or work out each key's server from the ring, and take each count there. In this RAM-only design with no replicas, if a server dies between flushes, its pending counts are lost, and its keys start again from zero on the next server along the ring.
:::
