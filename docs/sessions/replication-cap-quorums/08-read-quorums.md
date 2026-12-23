---
title: "How many replicas must a read ask to see the latest write?"

actors: [{id: co, label: "Coordinator", icon: lb}, {id: r1, label: "Replica 1", icon: db}, {id: r2, label: "Replica 2", icon: db}, {id: r3, label: "Replica 3", icon: db}, {id: r4, label: "Replica 4", icon: db}, {id: r5, label: "Replica 5", icon: db}]
focus: co
---

:::: beat
The class's example has seven replicas, all holding a = 10. A write sets a to 20. A **coordinator**, the server that sends each request to the replicas and gathers their replies, sends the write to all seven and reports success once four confirm: replicas 1, 4, 6 and 7. The other three have not applied it yet and still hold 10. Then a read arrives and asks one replica, replica 3.

::: fig
<Board src="/boards/L06/quorum-write-only.jpg" at="2:09:00" caption="Seven replicas after w(a→20). The write goes to all seven (up arrows); four confirm (down arrows) and show 20. The other three still show 10." />
:::

::: predict
What does the read on replica 3 return? How many replicas would a read have to ask to be sure of getting 20?
:::
::::

## Four numbers: N, majority, W and R

[How many replicas should confirm a write?](/sessions/replication-cap-quorums/07-confirm-a-write) ended on a trade: make reads cheap by making writes pay, or the reverse. A student proposed the middle: write to more than half the servers and read from more than half. The lecturer called this a **quorum** and built it from four numbers.

- **N, the replication factor** (the lecturer wrote x): how many servers hold a copy, the leader included where there is one. A leader with three followers is N = 4.
- **Majority:** floor(N/2) + 1, the smallest count above half. 4 of 7, 3 of 5, 3 of 4.
- **W:** how many confirmations the coordinator waits for before reporting the write as done.
- **R:** how many replies a read waits for before it answers.

**N is per shard.** When a database is split into **shards**, slices of the data on different machines, every shard has its own group of N copies, so N says how many copies of one row exist, not how many servers the database has. When each server holds one shard's copy, the servers needed are shards times N: 12 shards, each a leader with 4 followers, is N = 5 and 60 servers. Many systems instead put copies of several shards on each server, and then capacity sets the server count; a problem that doesn't say so assumes one copy per server. Watch the wording: "a leader and 4 replicas" uses replica for followers only, and N still counts the leader.

W counts acknowledgements, not deliveries. The write still goes to all N. In the lecturer's words, waiting for four "doesn't mean that other servers are not going to get that update"; they get it in the background.

The coordinator from [What survives if the whole server is destroyed?](/sessions/replication-cap-quorums/04-destroyed-server) is what does the counting: the lecturer said it runs each read or write on one or several servers, depending on how you configure it. In his model a read goes to all N and the first R replies count. That is one way to do it, not part of the definition; a system can ask just R replicas.

## Three reads against the same write

:::: beat
Keep the write from the opening: W = 4, confirmed by replicas 1, 4, 6 and 7. Try three read sizes.

- **R = 1.** The read lands on replica 3 and returns 10. A majority write alone doesn't make reads fresh.
- **R = 3.** Replicas 2, 3 and 5 can answer first, and all three hold 10. Four plus three is seven, so the read can miss the write entirely.
- **R = 4.** Any four replicas must include at least one of 1, 4, 6 and 7. With replies from 1, 2, 3 and 5, the read gets one 20 and three 10s.

::: fig Seven replicas, W = 4
```strip
[after the write] *1: 20 | 2: 10 | 3: 10 | *4: 20 | 5: 10 | *6: 20 | *7: 20
[R = 1] 3: 10
[R = 3] 2: 10 | 3: 10 | 5: 10
[R = 4] *1: 20 v2 | 2: 10 v1 | 3: 10 v1 | 5: 10 v1
> R = 4 is the smallest read that can't miss 1, 4, 6 and 7; v2 is the newer version
```
:::
::::

:::: beat
Three replies say 10 and one says 20. The answer is 20. The lecturer said 10 at first, then corrected himself: "sorry 20". The reader doesn't take a vote. It keeps the **newest version**: replica 1's reply carries version 2, the others version 1. Among the replies, only those from replicas in both sets carry the latest write, and there may be just one.

::: fig
<Board src="/boards/L06/quorum-overlap.jpg" at="2:11:50" caption="The read (pink) gets replies from replicas 1, 2, 3 and 5. Replica 1, circled, is in both the write set (shaded) and the read set, so the read returns 20. Below: R + W > x." />
:::
::::

## Why two big enough sets always share a server

> On a fixed set of N replicas, if R + W > N, every read's replies include at least one replica that confirmed the last completed write.

The reason is counting, which the lecturer called the pigeonhole principle. List the W servers that confirmed the write and the R servers that answered the read: that is R + W names for only N servers, so if R + W > N, some server is named twice. More precisely, the two sets share at least R + W − N servers. With 4 + 4 = 8 names for 7 servers, they share at least one. With 4 + 3 = 7, they may share none.

Two majorities always overlap, because each is more than half. That is why a majority on both sides is the balanced choice.

### How does the reader know which reply is newest?

Each value carries a **version**: a number that goes up with every write to that key, or a timestamp. The reader compares versions and keeps the highest. The lecturer's answer was "using the logs", which only works if the logs put the writes in order.

Timestamps read from clocks need care, because servers' clocks drift apart. Suppose one coordinator's clock runs 50 ms slow. A write of 25 at real time 100 ms is stamped 100 by an accurate coordinator; a write of 30 at real time 120 ms is stamped 70 by the slow one. Readers keep 25, the older write, and 30 disappears with no error. Cassandra resolves conflicts exactly this way, latest timestamp wins, and its docs say its correctness depends on the clocks, so keep them in sync with a service such as NTP ([Cassandra docs](https://cassandra.apache.org/doc/latest/cassandra/architecture/dynamo.html)).

## Tuning R and W

:::: beat
Hold R + W > N and slide the two numbers against each other. The lecturer drew this as bars: one write and x reads, then two writes and fewer reads, down to writing on all of them and reading one. For N = 5:

| W | R | Faster side | Can be down: writes / reads | Fits |
|---|---|---|---|---|
| 1 | 5 | Writes, by far | 4 / 0 | Heavy writes, rare reads |
| 2 | 4 | Writes | 3 / 1 | Mostly writes |
| 3 | 3 | Even | 2 / 2 | Even mix |
| 4 | 2 | Reads | 1 / 3 | Mostly reads |
| 5 | 1 | Reads, by far | 0 / 4 | A product catalogue |
| 2 | 3 | | | **Not safe:** 2 + 3 = 5 |

Writes keep working with up to N − W servers down, and reads with up to N − R. With W = 1, a confirmed write sits on one server until the background copies land. The lecturer's rule of thumb: for read-heavy work push W up, for write-heavy work push R up, and for an even mix use a majority both ways.

::: fig
<Board src="/boards/L06/quorum-tuning.jpg" at="2:16:30" caption="R + W > x, then the trade-off as bars. Top: one write and x reads, write latency very low and read latency very high. With two writes the smallest safe read is x − 1; the second bar's label says x + 1." />
:::
::::

## What R + W > N does not promise

The rule guarantees overlap with every completed write. It does not make every read fresh. Problems on R + W > N usually assume one completed write with nothing racing it; outside that case, the arithmetic is not enough.

:::: beat
Take N = 5, W = 3, R = 3. A write of 20 reaches replicas 1 and 2, then times out before a third confirms, and for now it gets no further. The client hears an error, yet two replicas hold 20, and the outcome is unknown, as with any missing reply. Now two majority reads can disagree: one asks replicas 1, 3 and 4 and returns 20; the next asks 3, 4 and 5 and returns 10. Both obeyed R + W > N, and a reader saw the value go backwards.

Cassandra handles this with **read repair**. When replies disagree, the coordinator writes the newest value to the stale replicas it asked, and by default waits until enough of those writes succeed to meet the read's consistency level before answering, so a second quorum read can't return something older than the first ([read repair](https://cassandra.apache.org/doc/latest/cassandra/managing/operating/read_repair.html)).

Two writes racing on the same key, and replicas being added or replaced, are also outside the rule. Protocols such as Raft close these gaps with a leader, an ordered log and a careful procedure for changing members; [Can a follower that missed a confirmed write become leader?](/sessions/replication-cap-quorums/10-missed-write) reuses this unit's overlap to show how.

::: fig
```seq
co -> r1: a = 20
co -> r2: a = 20
bad co,r2: 2 of 3 acks, timed out
co -> r1: read a
co -> r3: read a
co -> r4: read a
ok co: newest is 20
co -> r3: read a
co -> r4: read a
co -> r5: read a
bad co: newest is 10
```
:::
::::

::: fold Cassandra and MongoDB | consistency level, write concern, read concern
**Cassandra** has no leader. Each keyspace has a replication factor, and each request picks a **consistency level**: `ONE`, `TWO`, `THREE`, `QUORUM` (a majority of the replicas), `ALL` or `LOCAL_QUORUM` (a majority in the coordinator's data centre), among others. Writes always go to every replica whatever the level; the level is how many replies to wait for. Reads go only to as many replicas as the level needs, and may try one more if those are slow (speculative retry). Its docs state the rule in the same form, W + R > RF ([Cassandra docs](https://cassandra.apache.org/doc/latest/cassandra/architecture/dynamo.html)).

**MongoDB** is leader-follower. A replica set has one primary that takes every write, and reads go to the primary by default ([read preference](https://www.mongodb.com/docs/manual/core/read-preference/)). Its settings are not R and W:

- **Write concern** `w: 1` confirms once the primary has the write, and the docs warn it can be rolled back if the primary steps down before copying it. `w: "majority"`, the default in most setups, confirms once a majority of the voting members that hold data have durably written it to their log, the oplog. The docs call this count the calculated majority: the smaller of a majority of all voting members and the number of voting members that hold data. With arbiters, voters that hold no data, that can mean every data holder. Since MongoDB 8.0 they apply it afterwards, so a secondary can still return the old value right after the confirmation ([write concern](https://www.mongodb.com/docs/manual/reference/write-concern/)).
- **Read concern** `"majority"` does not ask a majority of servers. The one node serving the read returns data that a majority has already acknowledged. Outside multi-document transactions, that data won't be rolled back, but it may not be the newest write ([read concern "majority"](https://www.mongodb.com/docs/manual/reference/read-concern-majority/)).
:::

::: check N = 6. What is a majority, and is W = 3, R = 4 safe? How many servers can be down while writes still finish, and while reads do?
A majority is floor(6/2) + 1 = 4. 3 + 4 = 7 > 6, so every read shares at least 7 − 6 = 1 server with every completed write: safe. Writes still finish with up to 6 − 3 = 3 servers down; reads with up to 6 − 4 = 2.
:::

::: check Under "latest timestamp wins", coordinator B's clock runs 30 ms fast and A's is correct. B writes "blue" at real time 0; A writes "red" at real time 10 ms. Which value do readers get?
Blue. B stamps its write 30, A stamps its write 10, so blue looks newer although red was written later. Red is lost without any error. A leader that numbers writes in the order it accepts them avoids this; timestamp-based systems ask you to keep clocks in sync.
:::

::: check A product catalogue with N = 3 is read millions of times a day and edited a few times a day. Pick W and R, and say what one replica outage does under your choice.
W = 3, R = 1: every read is one fast reply, and 3 + 1 = 4 > 3. The cost is that while any one replica is down, edits can't complete. If edits can't wait, W = 2, R = 2 survives one outage on both sides, at the price of every read asking two replicas.
:::
