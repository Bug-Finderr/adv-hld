---
title: "Why does every fix in system design create a new problem?"

actors: [phone, app, {id: s1, label: "Shard 1", icon: db}, {id: s2, label: "Shard 2", icon: db}, {id: leader, label: "Leader", icon: db}, {id: f1, label: "Follower 1", icon: db}]
---

:::: beat
The class started its design work with a messaging app like WhatsApp: millions of users and billions of messages, all stored on the app's servers. The lecturer's premise was that one database machine can't hold and serve that much, so the messages have to be spread over several. Each machine holds a **shard**, a slice of the rows, and one property of each message, the **shard key**, decides which shard stores it. The lecturer drew a load balancer in front of the shards, receiving each write and sending it on by its key; here the app server plays that part.

The lecturer offered four candidates: message ID, user ID, the date it was sent, and its length (short messages on one shard, long ones on another). Three or four students suggested message ID or conversation ID.

::: fig
```seq
phone -> app: A sends B "hi"
app -> app: which shard?
note s1,s2: billions of messages, split by key
```
:::

::: predict
Pick one key: message ID, user ID, date, length or conversation ID. Then name one screen in the app that your choice makes slow.
:::
::::

## What one database gave you for free

Before splitting anything, look at what you are about to lose. A **transaction** is a group of queries that a relational database such as MySQL or PostgreSQL treats as one unit. It comes with four guarantees, known as **ACID**:

- **Atomic.** The changes commit together or not at all.
- **Consistent.** Every commit leaves the data obeying the rules you declared, such as the lecturer's bank rule that a balance never drops below the minimum.
- **Isolated.** Transactions running at the same time are kept from interfering with each other, to a degree you choose.
- **Durable.** Once the database reports a commit, the change survives a crash.

On one machine, one database engine sees every change and decides whether the whole group commits. The lecturer credited the shared operating system, RAM and locks. Spread the rows over machines and no single engine sees both halves of a change, so all four guarantees become hard work.

::: fold What a real database does | failed statements, the log, isolation levels
**A failed statement.** Atomic is about what commits. What happens right after one statement fails depends on the database. PostgreSQL rejects further statements until you roll back, either wholly or to a savepoint set earlier. MySQL's InnoDB often undoes only the failed statement and lets your code decide ([PostgreSQL](https://www.postgresql.org/docs/current/tutorial-transactions.html), [InnoDB](https://dev.mysql.com/doc/refman/8.4/en/innodb-error-handling.html)). If your code commits anyway, InnoDB keeps the statements that succeeded. So when a step you need has failed, roll the whole transaction back yourself. The lecturer put it more simply: one failed query rolls everything back.

**Reaching disk.** By default PostgreSQL writes the commit's log record to disk before it reports success, while the changed rows may still sit in memory; after a crash it replays the log. With asynchronous commit switched on, it reports success first, so a crash can lose the newest commits ([PostgreSQL](https://www.postgresql.org/docs/current/wal-async-commit.html)). The lecturer said the data is flushed to disk; strictly, the log goes first and the data follows later.

**How isolated is isolated?** The degree you choose is called the isolation level. At MySQL's weakest, READ UNCOMMITTED, one transaction can read another's half-done changes. PostgreSQL never allows that, even when you ask for that level ([PostgreSQL](https://www.postgresql.org/docs/current/transaction-iso.html)).
:::

## Test the key against the home screen

:::: beat
A key is only as good as the requests it serves, so start from what the user sees. Open WhatsApp and the first screen lists your chats: profile picture, name, latest message, read or unread, newest first. In the class's design every message lives on the servers, so this screen is read from the shards each time the app opens.

Shard by conversation ID. A chats with B, C and D, and each conversation has its own ID, so A-B can land on one shard, A-C on another and A-D on a third. To draw A's home screen, the app must ask every shard that might hold one of A's chats and merge the answers by time. A request that has to go to several shards is a **fan-out**. It is only as fast as the slowest shard, and if the screen needs every chat, it fails when any one shard is down.

::: fig
```seq
phone -> app: open chat list
app -> s1: A's chats?
app -> s2: A's chats?
s1 --> app: A-B
s2 --> app: A-C, A-D
app --> phone: merged by time
```
:::

::: fold Does the real WhatsApp work like this? | history on the phone
No. Its [privacy policy](https://www.whatsapp.com/legal/privacy-policy) says WhatsApp deletes messages from its servers once they are delivered, so your history lives on your phone. The class's exercise assumes an app that keeps every message on its servers.
:::
::::

:::: beat
Message ID is worse. One conversation's messages can land on several shards, so opening a single chat fans out too. Date and length fail the same way, since one chat spans many dates and lengths, and date also sends all of today's writes to one machine. The tests that rule these keys out are in [How do you split a database that outgrew one machine?](/sessions/caching-sharding/09-split-by-what) and [Which key avoids asking every shard?](/sessions/caching-sharding/10-avoid-fan-out).

::: fig
<Board src="/boards/L01/inbox-fan-out.jpg" at="0:21:00" caption="The candidate keys at the right, with message ID underlined. The drawing puts whole conversations, A-B, A-C and A-D, on different shards, so one inbox read fans out to three." />
:::
::::

## User ID splits one message across two shards

:::: beat
So shard by user ID. All of A's chats now live on one shard, and the home screen is one read. But a conversation belongs to two people. If Shard 1 holds A's data and Shard 2 holds B's, the "hi" that A sends B must be written to both.

What if only one write lands? Shard 1 says A sent "hi"; Shard 2 has no such message. A's screen shows it as sent, and B never sees it. The data now contradicts itself.

::: fig
```seq
phone -> app: A sends B "hi"
app -> s1: add to A's chats
s1 --> app: ok
app -x s2: add to B's chats
bad s2: no "hi" for B
```
:::
::::

:::: beat
Both writes must land or neither, which is what one database's transaction used to give you. The lecturer named **two-phase commit (2PC)** as one way to get it back: a coordinator asks both shards to prepare the write and vote, and tells both to commit only if both vote yes. It costs extra round trips, holds locks while it waits, and a shard that voted yes can be stuck if the coordinator dies before the shard learns the outcome. How it works, and where it gets stuck, is in [Why did the app show the old price?](/sessions/caching-sharding/05-stale-price).

The lecturer added that other ways exist, which the earlier HLD course covered.

::: fig
<Board src="/boards/L01/dual-write-2pc.jpg" at="0:23:50" caption="Sharded by user: SendMsg(A to B, Hi) writes the same Hi to A's shard and to B's shard, with 2PC at the fork. Scatter-Gather is noted below for group chats." />
:::

::: fold Another way: copy B's message later | no 2PC, safe retries
A common alternative accepts a short delay instead: store the message and a note that B's copy is still owed in one local transaction on A's shard, then retry that copy until it lands, with Shard 2 skipping a copy it already holds (the idea in [Why can one tap on Pay charge you twice?](/sessions/network-fundamentals/02-pay-twice)). B sees "hi" late, but the note survives a crash, so the copy is never forgotten.
:::
::::

Neither key is free. Conversation ID makes the most common read slow; user ID makes every message two writes, usually on different shards, that can half-fail. You are choosing which problem you would rather solve. [Should chat messages be sharded by user or by conversation?](/sessions/replication-cap-quorums/02-chat-shard-key) works the chat key through in full.

::: fold Group chats | scatter-gather
Group chats change the picture again. Copying each group message to every member's shard turns one message in a 200-member group into 200 writes, so a design may store it once, on the sender's shard. Then one group's messages sit on several shards, and loading the group means fetching from each and sorting by send time. A query that asks many shards and merges their results is called **scatter-gather**.
:::

## Copies fix reads and lost sites, then disagree

:::: beat
Next the lecturer asked: why keep the same data on two servers? Not for backup, he said. A **backup** lets you restore data after losing it. **Replication** keeps live copies on several servers, so the system can keep answering reads while one copy fails, and take writes again once another copy takes over. It does two jobs:

- **Spread the reads.** Millions of reads aimed at one machine make it the bottleneck, and eventually it falls over. Say one machine can serve 10,000 reads a second and users send 30,000. How many copies do you need, and how many if one may fail at any time? Three copies at 10,000 each just cope, with no headroom; a fourth leaves room for one to fail. Throughput goes up, and requests spend less time queuing at a busy machine.
- **Survive losing a site.** If the only machine is destroyed, the data is gone. Copies in other cities survive. That protects only what was already copied: a copy that lags behind misses the newest writes.

Then the lecturer named the pattern the whole course follows: in high level design you don't really get a solution to a problem; "in fact, you have a new set of problems." Replication solved read load and lost sites, and brought problems of its own.

> Every fix brings new problems, and the skill is choosing which ones you can live with.

Copies must stay in sync. In the usual setup one copy, the **leader** (the lecturer says master), takes every write, and the **followers** copy each write from it a moment later. Reads can go to any copy.

::: fig
<Board src="/boards/L01/leader-dies.jpg" at="0:30:30" caption="Three machines hold the same data, A. Writes enter the top one, the leader, and the two below copy it. Then the leader is struck through, and the question becomes 'Distributed Consensus Algo'." />
:::
::::

:::: beat
Now kill the leader for good: its machine and its disk are gone. It had confirmed message #10 to the phone, then died before any follower copied it. Follower 1 holds writes up to #9; Follower 2, further behind, up to #7. Before reading on, decide which follower should take over and what happens to #10.

::: fig
```seq
phone -> app: send #10
app -> leader: write #10
leader --> app: ok
app --> phone: sent
leader -x f1: copy #10
bad leader: crashes
note f1: up to #9
```
:::

Follower 1 is the most up to date, so it is the natural choice. Until it is promoted, nobody takes writes. But #10 exists on no surviving copy. The phone was told "sent" and the message is gone, because the leader confirmed before any follower had it. No choice of new leader can bring it back. Follower 2 must catch up on #8 and #9 from the new leader. And both followers must agree on who leads: if each decides it is the leader, both accept writes and the copies drift apart.
::::

## Picking a new leader takes more than a quorum

A student asked whether this was just quorums. A **quorum** is how many copies must agree, for example to confirm a write or answer a read, before the system trusts the result; the earlier HLD course covered quorums for reads and writes. The lecturer pointed out what it had not covered: how a new leader is chosen when the old one dies.

The survivors must agree on exactly one leader and on which writes count. Getting machines to agree on one value despite crashes is **consensus**. Consensus algorithms such as Raft do use a quorum: a copy becomes leader only with votes from a majority. But a rule for how many copies confirm a write does not, on its own, say who leads or which writes count. The lecturer said the class may implement one such algorithm. [How many replicas should confirm a write?](/sessions/replication-cap-quorums/07-confirm-a-write) covers quorums, and [Who picks the new leader when the old one crashes?](/sessions/replication-cap-quorums/09-new-leader) covers leader election.

::: fold Where 2PC fits | commit, not election
Keep 2PC apart from both. It decides whether one write that spans several shards commits everywhere or nowhere, and plain 2PC can leave shards waiting if its coordinator dies at the wrong moment ([Gray and Lamport](https://www.microsoft.com/en-us/research/publication/consensus-on-transaction-commit/)). Leader election decides who takes writes next. Neither recovers a write that no surviving copy holds.
:::

## The rest of the course is more of the same

:::: beat
This unit met two chains, and [Why can one tap on Pay charge you twice?](/sessions/network-fundamentals/02-pay-twice) meets a third. Each block of the course takes one of them a step further.

::: fig Every fix brings the next problem
```strip
[too much data] shard it -> one message hits two shards -> 2PC or safe retries
[too many reads] copy it -> copies disagree when the leader dies -> consensus
[lost replies] retry -> one payment charged twice -> idempotency
```
:::
::::

::: fold The course map | part one, part two
Part one revises the foundations. Two classes on computer networks come first, this session and [Application layer protocols](/sessions/application-layer/). The lecturer's reason: the network can account for much of a request's waiting, especially over long distances, so it holds much of the room to optimise. Then comes a fast revision of the earlier HLD course (caching, scaling, replication, quorums and the vocabulary used later), which became [WebRTC, scaling and consistent hashing](/sessions/scaling-consistent-hashing/), [Caching and sharding](/sessions/caching-sharding/) and [Replication, CAP and quorums](/sessions/replication-cap-quorums/). A case study the earlier course had not done closes part one: [Case study: video streaming](/sessions/video-streaming/).

Part two is the advanced material, in the order the lecturer gave it.

| Block | What it covers |
|---|---|
| Load balancing | How balancers are configured in production, L4 vs L7, balancing that starts at DNS resolution, weighted round robin, least connections, health checks, and what happens when a server or the balancer itself dies. Consistent hashing stays in the revision. It became [DNS as a load balancer](/sessions/dns-load-balancing/), [Region failover and balancers at every layer](/sessions/failover-and-layers/) and [Uneven load and the L7 proxy lab](/sessions/uneven-load-lab/). |
| Distributed transactions | Advanced partitioning, hot shards, skewed workloads, cross-shard and scatter-gather queries, implementing 2PC |
| Distributed consensus | How the survivors agree on a new leader, possibly implementing one algorithm |
| Large-scale data processing | How systems like Hive, MapReduce and Spark are built: partitioning, fault tolerance, efficiency |
| Microservices | Two classes: ways to split a monolith, then how services talk, through queues and remote procedure calls |
| Sync vs async, ambiguous output | Steps that half-succeed, and how to debug them |
| Idempotency and retries | Making repeated requests harmless |
| Cloud cost optimisation | Spending less compute by building efficiently |

<Board src="/boards/L01/course-map.jpg" at="3:05:10" caption="The course map as the lecturer scrolled back to it: CN, three HLD 101 revision classes bracketed, a case study, then load balancer (DNS, L4 vs L7) and distributed transactions (ACID)." />
:::

::: fold Big data and the bill, previewed | sorting, petabytes, cost
"Large" can mean two things. A stock exchange receives a flood of orders every second: the request rate is the problem. Analytics such as sales or click-through rates means scanning a huge pile of stored data: the size is the problem. Large-scale data processing is about the second kind.

Sorting shows why it is hard. On one machine, sorting a list is a solved exercise: an n log n algorithm, a quadratic one for tiny lists, counting sort when the values fall in a small known range. Now give each of 1,000 servers a few terabytes and ask for everything sorted and stored in order across them: the first million values on the first server, the next million on the second, and so on. Sorting each server's own data is not enough, because the first server's largest value may belong on the last one. Try it with two servers of three values each, already sorted locally: the first holds 3, 8, 12 and the second 1, 5, 9. Which values have to move? Sorted across both, the first must hold 1, 3, 5 and the second 8, 9, 12, so 8 and 12 move one way and 1 and 5 the other: four of the six values cross the network. Data has to move between machines, and moving it costs network time and money.

<Board src="/boards/L01/global-sort.jpg" at="0:33:00" caption="Large Scale Data Processing: one long ordered array drawn over a row of databases. The order has to hold across machines, not just within each." />

Real analytics data is messier: logs, clicks, mouse hovers, right-clicks and many other events, queried with SQL over petabytes. The class named Hive, MapReduce and Spark: Hive and Spark SQL accept SQL, while MapReduce and Spark spread the processing over many machines. The course's block studies how to build such a system: partition the data, survive failures, run efficiently. The lecturer suggested distributed sort or word count as first exercises.

His larger example: a company buys user data from many vendors, a cab-booking app perhaps, strips each person's name, email and address while keeping the ride data, and sells the result to AI labs. The data runs to hundreds of petabytes and the job has a deadline of three or four days. A student asked why the rush, and the lecturer separated two questions. The deadline is the buyer's requirement. The time it takes is a computing problem: every record must be scanned, much of it is unstructured, and the same personal detail turns up under different names in different tables and documents. When part of the job fails, it must redo the affected work without restarting the whole job.

The lecturer's rough figure was about 10⁹ simple operations a second. Treat it as an illustration, not a hardware limit; jobs this big are usually held up by disk and network. Reading 100 PB at a generous 1 GB a second takes over three years on one machine, and about 28 hours spread evenly over 1,000 machines, if nothing fails and nothing has to move.

Cost optimisation in this course means using less compute by building efficiently, not swapping EC2 for another compute service or RDS for another database. A student suggested autoscaling; the lecturer filed that under deployment. The sorting job is his example: a different algorithm, or less data moved between machines, gives a very different bill. Two cheap habits for write-heavy systems: batch writes instead of running one query per request, and when only trends matter, store a sample of 10 to 20% of events. A sample shows the trend approximately and can miss rare events; the lecturer said it gives the exact same trends. [How do you count views without drowning the database?](/sessions/caching-sharding/08-write-back) works through batching.
:::

::: check Someone runs a DELETE on the wrong table on the leader. Do the followers save the data?
No. The followers copy the delete within moments, because copying every write is their job. A backup taken before the mistake is what saves you. Replication protects against losing a machine or a site, not against a bad write.
:::

::: check You shard the messages by date instead. Which requests get worse?
Opening any chat whose history spans several days can now ask several shards, and so can the home screen. All of today's messages also go to one shard, which takes every new write while the others sit idle.
:::

::: check With user ID as the key, A sends B "hi". Shard 1 confirms; Shard 2's reply never comes. What does the app know about B's copy?
Nothing for sure. The write may have landed with its reply lost, or never arrived. Writing it again blindly can store "hi" twice; giving up can lose it. From here, retry with the same message ID, so Shard 2 can spot a copy it already holds. 2PC would have prevented this state: Shard 1 commits only after Shard 2 has voted yes, so Shard 2 already holds "hi" ready to commit, and the coordinator keeps sending the decision until Shard 2 confirms.
:::
