---
title: "How many replicas should confirm a write?"

actors: [app, {id: leader, label: "Leader", icon: db}, {id: f1, label: "Follower 1", icon: db}, {id: f2, label: "Follower 2", icon: db}, {id: f3, label: "Follower 3", icon: db}]
focus: leader
---

:::: beat
A shopping site keeps its orders on a shard with one leader and three followers. All four servers hold the same value, a = 10. A customer's write sets a to 20. The leader writes it to its own disk and sends it to every follower. At some point it has to tell the app "saved", and the customer sees "Order placed".

::: fig
```seq
app -> leader: set a = 20
leader -> leader: write to own disk
leader -> f1: copy a = 20
leader -> f2: copy a = 20
leader -> f3: copy a = 20
f1 --> leader: have it
note app: "saved" when?
```
:::

::: predict
The leader could say "saved" after its own write, after the first follower confirms, or after all three. Which would you pick for orders, and what goes wrong with each of the other two?
:::
::::

## What the leader is really choosing

The lecturer listed three ways to run replicas: leader-follower, equal replicas behind a coordinator, and several leaders. He tested the first, which he called the simplest and most widely used. In the class's model, every write goes to the leader and reads go to the followers, as set up in [What survives if the whole server is destroyed?](/sessions/replication-cap-quorums/04-destroyed-server). Sharding has already spread the writes across shards, so the followers are there to spread the reads.

When the lecturer reached the strictest option, he corrected himself mid-sentence: "You're anyways writing in all the slaves." The copying never changes. What changes is how many **acknowledgements** (acks: replies that say "I have it") the leader collects before it answers.

> Every policy sends the write to every follower; the only choice is how many confirmations the leader waits for before it says "saved".

Databases name the two ends of this range: answering without waiting for any follower is **asynchronous replication**, and waiting for followers first is **synchronous replication**. Waiting for just one is often called semi-synchronous.

Other texts use other names. Master and slave are leader and follower. Write-all is leader plus all. Leader only includes followers that copy the leader's writes in batches on a timer: a longer gap widens both the stale window and how many confirmed writes a leader crash can lose. The board's "no consistency" for leader only means that loss, the durability failure explained below.

:::: beat
Follow one write through its life. Each row is a moment, and the policy named on it is the one that would say "saved" at that moment. Under every policy but the last, the copying carries on after "saved".

Ask the same five questions of each policy:

1. What does "saved" promise?
2. Can a read on a follower still return 10?
3. What if the leader fails right now?
4. Can a write still finish if one follower is unreachable?
5. Which step waits on the network?

The class rated the leader only, leader + 1 and leader + all rows; the majority row, 3 of 4 servers, gets its answers after them.

::: fig One write, a = 10 to 20
```strip
[before] L 10 | F1 10 | F2 10 | F3 10
[leader only] *L 20 | F1 10 | F2 10 | F3 10
[leader + 1] *L 20 | *F1 20 | F2 10 | F3 10
[majority] *L 20 | *F1 20 | *F2 20 | F3 10
[leader + all] *L 20 | *F1 20 | *F2 20 | *F3 20
> each policy says "saved" at its own row
```
:::
::::

## Leader only: fast until the leader dies

:::: beat
Start with the healthy case. The lecturer asked the class whether this design gives immediate or eventual consistency, and the class settled on eventual. Reads keep running on the followers while the leader copies the write out, so Follower 3 can answer 10 for a moment after the customer saw "saved". If nothing fails, every follower reaches 20. That is **eventual consistency**: once writes stop, every copy ends up with the same value, with no promised deadline.

Reads are fast because one follower answers alone, without waiting for any other server. Writes are fast because the leader waits only for its own disk.

::: fig
<Board src="/boards/L06/async-scorecard.jpg" at="1:52:00" caption="Leader only: one write arrow to the leader, three read arrows to the followers. An acknowledged write can be lost if the leader fails before copying it, a durability failure; the board labels it 'No consistency (data loss)'. Availability high, read and write latency very low." />
:::
::::

:::: beat
Then the question a student had raised earlier: the leader says "saved", then crashes before any copy arrives.

Whether the write survives depends on what happens next. If the leader restarts with its disk intact, its write-ahead log still holds a = 20. The write is lost only if that disk is gone, or if a follower that never got it becomes the new leader and the old leader's extra write is thrown away when it rejoins.

That loss is a **durability** failure: a write the customer was told is saved is gone for good. The lecturer rated it "no consistency". Reads do return 10 after a confirmed 20, but losing the write is the deeper failure.

The board's "high availability" also needs a limit: writes need a reachable leader. While a crashed leader is being replaced, no write finishes. Reads carry on.

::: fig
```seq
app -> leader: set a = 20
leader -> leader: write to own disk
leader --> app: saved
leader -x f1: copy a = 20
bad leader: crashes
note f1,f3: all followers still 10
```
:::
::::

**Leader only, in five answers:**

1. "Saved" promises one copy, on the leader's disk.
2. A follower read can return 10.
3. If the leader fails now, the write survives only if the leader comes back with its disk before a follower replaces it.
4. One follower down changes nothing for writes.
5. No step waits on the network.

## Leader plus one: "saved" means two copies

:::: beat
The lecturer's "one small change": the leader still sends the write to all three followers, but says "saved" as soon as any one of them confirms. Every acknowledged write now exists on two machines.

What if the leader crashes before any follower confirms? The app gets no reply, and **no reply means the outcome is unknown.** The leader wrote it, and a follower may hold it and later lead. The lecturer said the user then knows the write was unsuccessful, but it may well survive. A blind retry could place the order twice. So the app sends a unique **request ID**, also called an idempotency key, with the order, the server stores it with the order, and a retry with the same ID gets the first result back if the order exists. [Why can one tap on Pay charge you twice?](/sessions/network-fundamentals/02-pay-twice) explains these IDs.

::: fig
```seq
app -> leader: set a = 20
leader -> f1: copy
leader -> f2: copy
leader -> f3: copy
f1 --> leader: have it
leader --> app: saved
f2 --> leader: have it, later
```
:::
::::

A student asked: what if both die? If the leader and the one follower holding the write both lose their copies, the write is gone. Waiting for more followers makes that less likely; nothing makes it impossible. A second copy also helps only if the new leader has it. Whether a follower without it can win depends on how many servers lack the write: in the class's five-server bank example, the three followers that missed it can elect one of their own ([Can a follower that missed a confirmed write become leader?](/sessions/replication-cap-quorums/10-missed-write)).

:::: beat
Count the servers: a write needs two, the leader and any one follower; a read still needs one. So reads are still eventual.

Now reads and writes cost different amounts, and a student pushed the lecturer to rate them separately:

- **Write availability: decent.** With one follower down, either of the other two can confirm. A leader cut off from all three can still write locally but never gets a confirmation, so writes stop.
- **Write latency: decent.** The leader waits for the fastest follower. With 10 or 100 followers, that is still one reply.
- **Reads: unchanged**, very available and very fast.

::: fig
<Board src="/boards/L06/semisync-scorecard.jpg" at="1:59:30" caption="Leader plus one: the write goes to all three followers and one confirmation comes back. Writing on master plus one slave, reading from one slave: write availability and latency decent, reads very high and very low. Consistency still eventual." />
:::
::::

**Leader plus one, in five answers:**

1. "Saved" promises two copies.
2. A follower read can return 10.
3. If the leader fails now, the write survives if the new leader has it.
4. One follower down is fine.
5. Writes wait for the fastest follower.

## Leader plus all: fresh after "saved", slow before it

:::: beat
For immediate consistency the lecturer tried the brute-force fix: wait for every follower. This is not two-phase commit, though he called it that: no follower votes on the write, and the leader only waits to hear that the copies landed.

If each follower confirms only once it has applied the write, a read on any follower after "saved" returns 20, in this model with no failover. Writes pay for it:

- **Write availability: very low.** One follower or one link down, and no write finishes.
- **Write latency: very high.** The slowest follower decides.
- **Reads: unchanged**, still one follower each.

::: fig
<Board src="/boards/L06/sync-all-followers.jpg" at="2:05:00" caption="Leader plus all: the write goes to every follower and the leader waits for every confirmation (the hourglass). The box says consistency is now immediate. Write availability very low and latency very high; reads stay very high and very low." />
:::
::::

:::: beat
"Every follower confirmed" raises a question: confirmed what? A follower can reply when it has received the write, when the write is on its disk, or when it has **applied** it, meaning queries on that follower can now see it. Only the last makes its reads fresh. A follower that has 20 on disk but hasn't applied it still answers 10.

Even waiting for every follower to apply doesn't make every read fresh while the write is in progress. One reader sees 20 on Follower 1, then 10 on Follower 3: time ran backwards for them. The policy's promise held, since "saved" hadn't been sent. A stronger promise did not: once anyone has read 20, nobody reads 10 again, which is what **linearizable** reads guarantee. Getting that takes rules on the read side too, which the next unit starts on.

::: fig 20, then 10
```seq
leader -> f1: copy a = 20
f1 -> f1: apply
f1 --> leader: applied
app -> f1: read a
f1 --> app: 20
leader -> f2: copy a = 20
f2 --> leader: applied
app -> f3: read a
f3 --> app: 10
leader -> f3: copy a = 20
f3 -> f3: apply
f3 --> leader: applied
leader --> app: saved
```
:::
::::

**Leader plus all, in five answers:**

1. "Saved" promises every copy.
2. A follower read returns 20 once "saved" is sent, if acks mean applied.
3. If the leader fails now, every survivor has the write.
4. One follower down stops all writes.
5. Writes wait for the slowest follower.

::: fold The majority row, in five answers | 3 of 4, not rated in class
The majority row, which the class didn't rate here, sits between leader plus one and leader plus all:

1. "Saved" promises three of four copies.
2. Follower 3 can still return 10.
3. If the leader fails now, two followers have the write, and any majority of the four servers includes one of them.
4. One follower down is fine.
5. Writes wait for the second-fastest follower.

[How many replicas must a read ask to see the latest write?](/sessions/replication-cap-quorums/08-read-quorums) builds on that overlap.
:::

::: fold How real databases wait | PostgreSQL, MySQL, timeouts
**PostgreSQL** calls its followers standbys. The setting `synchronous_commit` decides what a synchronous standby must confirm: `remote_write` (received and handed to its file system, not necessarily on disk yet), `on`, the default (flushed to durable storage), or `remote_apply` (applied, so queries on it see the change). Only `remote_apply` makes reads there fresh, and only on the standbys whose replies counted for that commit; every other standby may lag ([WAL settings](https://www.postgresql.org/docs/current/runtime-config-wal.html)).

Which standbys count, and how many, is set by `synchronous_standby_names`, so "synchronous" need not mean all. `FIRST 2 (s1, s2, s3)` waits for the two highest-priority standbys that are connected and streaming, and s3 steps in if one drops; `ANY 2 (s1, s2, s3)` waits for any two, a quorum. PostgreSQL has no automatic timeout: when too few eligible standbys remain, its docs warn that commits "may never be completed" until you lower the count or fail over ([synchronous replication](https://www.postgresql.org/docs/current/warm-standby.html#SYNCHRONOUS-REPLICATION)).

**MySQL's** semisynchronous replication is the leader-plus-one policy. The source waits until a replica (one by default, configurable) confirms the transaction is written to its relay log and flushed to disk, not applied. If no replica confirms within a timeout, the source drops back to asynchronous replication until one catches up ([MySQL docs](https://dev.mysql.com/doc/refman/8.4/en/replication-semisync.html)). The timeout keeps writes flowing by quietly giving up the guarantee you were paying for.

A timed-out wait is itself an unknown outcome: the leader has the write, and it may still reach the followers. MongoDB says so outright: a write that times out waiting for confirmations is not undone ([write concern](https://www.mongodb.com/docs/manual/reference/write-concern/)).
:::

## The scorecard

:::: beat
Ratings are relative, for this layout: one leader, three followers, each read served by one follower, and the leader up and reachable.

::: fig The class's three policies
| | Leader only | Leader + 1 | Leader + all |
|---|---|---|---|
| "Saved" promises | One copy | Two copies | Every copy |
| Follower read after "saved" | Can return 10 | Can return 10 | 20, if acks mean applied |
| Write avail&shy;ability | High while the leader is up | Decent: any 1 of 3 | Very low: any 1 down blocks |
| Write latency | Very low: own disk | Decent: fastest reply | Very high: slowest reply |
| Read avail&shy;ability | Very high | Very high | Very high |
| Read latency | Very low | Very low | Very low |
:::

**A worked example, with made-up numbers.** The leader's own disk write takes 1 ms. The followers confirm 3, 4 and 40 ms after it sends; the third sits in a busy rack.

- Leader only: about 1 ms.
- Leader + 1: about 1 + 3 = 4 ms.
- Leader + all: about 1 + 40 = 41 ms, and if the third follower is unreachable, until a timeout or forever.

Waiting for all means waiting for the slowest.
::::

## Three trade-offs and one open question

The lecturer closed this stretch by naming three trade-offs now on the board:

1. During a network partition, consistency or availability.
2. With no partition, consistency or latency, the trade PACELC adds. Both are in [Why can't replicas be fresh, fast and always answering?](/sessions/replication-cap-quorums/05-fresh-fast-available)
3. Reads against writes. Leader + all makes reads cheap and fresh by making writes slow and fragile.

His question: can reads and writes both be decent? A student had already guessed the answer: write to more than half, read from more than half. That is [How many replicas must a read ask to see the latest write?](/sessions/replication-cap-quorums/08-read-quorums) What happens when the leader actually dies is [Who picks the new leader when the old one crashes?](/sessions/replication-cap-quorums/09-new-leader)

::: check Leader plus one. The leader sends the write to all three followers, then crashes before any confirmation arrives. Was an acknowledged write lost, and what should the app do?
No acknowledged write was lost, because none was acknowledged. But the outcome is unknown: the leader wrote it, and a follower may hold it and become the new leader. The app retries with the same request ID. The server stored that ID with the order, so if the order survived, the retry gets the first result back instead of placing a second order.
:::

::: check PostgreSQL runs with `synchronous_commit = on` and one synchronous standby. Right after "saved", can a read on that standby return 10?
Yes, briefly. `on` waits until the standby has the change on durable storage, not until it has applied it, so queries there see 20 only after replay. `remote_apply` waits for that, at the cost of slower commits.
:::

::: check A shard has 10 followers. Nine confirm within 5 ms; one, in a slow rack, takes 200 ms. Compare write latency under leader + 1 and leader + all, then say what happens to writes under each if the slow follower goes down.
Leader + 1: at most 5 ms of waiting, set by the fastest follower; the slow one never matters, and its outage changes nothing. Leader + all: about 200 ms on every write, and once it goes down no write finishes until it returns or is taken out of the set the leader waits for.
:::
