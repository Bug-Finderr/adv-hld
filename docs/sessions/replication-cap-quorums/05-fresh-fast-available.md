---
title: "Why can't replicas be fresh, fast and always answering?"

actors: [app, {id: leader, label: "Leader", icon: db}, {id: f1, label: "Follower 1", icon: db}, {id: f2, label: "Follower 2", icon: db}]
focus: f2
---

:::: beat
A shard keeps three copies of its data: a **leader** that takes every write, and two **followers** that copy the leader's writes and serve reads. All three hold a = 10. The app writes a = 20 to the leader, which passes it on. Before the write reaches Follower 2, a read lands there and gets 10. No server crashed and no cable was cut.

::: fig
```seq
app -> leader: a = 20
leader --> app: ok
leader -> f1: a = 20
app -> f2: read a
f2 --> app: 10
leader -> f2: a = 20
note f2: nothing failed
```
:::

::: predict
Is that 10 a bug? What would you have to give up so that every read returns 20?
:::
::::

[Caching and sharding](/sessions/caching-sharding/) met the same disagreement between a cache and its database. Its strictest fix, a write-through cache with two-phase commit, makes sure neither side commits without the other. But every write then waits for both, so the class kept it for rare cases ([Why did the app show the old price?](/sessions/caching-sharding/05-stale-price)). Replicas have the same problem with more copies. This unit is about what fixing it costs.

## Stale with nothing broken

:::: beat
A **stale read** returns a value that a newer write has already replaced. This one needs no failure, only timing: copying a write to another machine takes time, and a read can land in the gap.

::: fig
<Board src="/boards/L06/stale-read-healthy.jpg" at="0:51:00" caption="The write a:20 (green) goes to the top replica, which now holds 20. The read a? (pink) goes to the lower-left replica, which answers a:10. Nothing on the board has failed." />
:::
::::

The lecturer set out the two ways to run the copying.

- **Write one copy, copy the rest later.** The write is quick. Until the others catch up, reads on them are stale.
- **Write every copy and wait for all of them** before telling the app "done". Reads after "done" are fresh, but every write waits for the slowest copy, and more copies mean a longer wait: he contrasted 3 replicas with 10.

Waiting for every copy is not two-phase commit, though the lecturer called it that. In 2PC, separate databases each vote on whether one transaction commits, and any of them can say no. Followers don't vote: they apply the writes the leader sends, in the leader's order. Other designs wait for a majority of the copies rather than all of them, which later units cover.

These two ways give the class's two words for freshness. **Eventual consistency**: if writes stop and the copies can reach each other, they all end up with the same value. It promises no deadline. A few milliseconds on a healthy network is typical, but that is an illustration, not a promise, and a cut-off copy stays behind for as long as the cut lasts.

**Immediate consistency**, also called strong consistency: once a write is confirmed, every later read returns it, or something newer, wherever the read lands.

In the class's model any follower may answer a read, so immediate consistency means the leader waits until every follower has applied the write before confirming. [How many replicas should confirm a write?](/sessions/replication-cap-quorums/07-confirm-a-write) shows what even that leaves open.

## Cut one follower off

:::: beat
The lecturer first drew the healthy case: the leader sends the write to both followers, and whether it waits for them or not, both reach 20 in the end.

::: fig
```seq
app -> leader: a = 20
leader -> f1: a = 20
leader -> f2: a = 20
ok f1,f2: both reach 20
```
:::
::::

:::: beat
Then he set Follower 2 back to 10 and crossed out its link to the leader. Follower 2 is still running, and clients can still reach it. It just can't hear the leader. This is a **network partition**: servers that are up but can't reach each other.

::: fig
```seq
app -> leader: a = 20
leader -> f1: a = 20
f1 --> leader: ok
leader -x f2: a = 20
app -> f2: read a
note f2: answer 10, or refuse?
```
:::

Networks do split. A network is many routers, links and protocols, and any of them can fail through a bug, a bad configuration or a cut cable; [Network fundamentals](/sessions/network-fundamentals/) follows a packet through them hop by hop.
::::

:::: beat
A read arrives at Follower 2. The lecturer offered three options.

1. **Shut the whole system down** until the link heals.
2. **Refuse reads on Follower 2** until it catches up.
3. **Answer with 10.**

Option 1 is never the answer. Imagine ChatGPT or a cloud provider stopping every service because one link broke, the lecturer said: every company built on them would stop too. He called the ability to keep going through a partition **partition tolerance**.

Option 2 chooses **consistency**: Follower 2 can't know what it missed, so it refuses rather than guess. It gives up **availability** on that server: the server is up and the request reached it, yet it says no.

Option 3 keeps availability and gives up consistency. A user can get 20 from Follower 1 and then 10 from Follower 2: "Same user, different server, different data," in the lecturer's words.

::: fig
<Board src="/boards/L06/partition.jpg" at="1:06:00" caption="w:20 reaches the leader and the left follower, now 20. The red cross cuts the right follower, which still holds 10. The orange read reaches it anyway: should it be answered?" />
:::
::::

::: fold "Stop reads there and build a new replica" | a student's idea
A student suggested stopping reads on the cut-off follower and creating a new follower. The first half is option 2. The second half helps only sometimes. A new follower must copy the whole shard before it can serve, which takes time and loads whichever server it copies from. Then it must keep receiving the leader's new writes, directly or through another follower, so if the cut separates two data centres, a new follower on the far side is cut off too. And it changes nothing about Follower 2 meanwhile, which must keep refusing. For a short partition, waiting is cheaper. For a follower lost for hours, a replacement restores read capacity.
:::

## What CAP says, precisely

The **CAP theorem**, proved by Seth Gilbert and Nancy Lynch in 2002, says: when messages between servers can be lost, no system can guarantee both of these.

- **C, consistency:** every read behaves as if there were a single copy. Once a write completes, no later read returns anything older, and once any read has returned the new value, no later read returns the old one. The formal name is **linearizability**; Gilbert and Lynch call it atomic consistency, and "strong consistency" usually means the same. The class's immediate consistency is the first of its two rules. C describes what clients see, not what the copies store: copies differ while a write is on its way, as long as no read can tell. It is not the C of ACID, which means the data obeys its rules.
- **A, availability:** every request that reaches a server that has not failed gets a real answer, not an error. The definition sets no deadline, but the answer must come even if the partition never heals, so a server that waits for the heal before replying is not available.

The lecturer taught it as the popular slogan: of consistency, availability and partition tolerance, pick two. Eric Brewer, who first stated the conjecture, wrote in 2012 that this "2 of 3" formulation "was always misleading". You don't get to rule partitions out, so the real choice is what each piece of data does during one: refuse on the cut-off side (C) or answer from it (A). "Partition tolerance" is a property of the design; a partition is the event it handles.

Choosing C during a partition is called **CP**, and choosing A is called **AP**. Like the choice, the label belongs to one operation or one setup, not a whole company: [Which features can live with a stale answer?](/sessions/replication-cap-quorums/06-per-feature) gives each API its own. And CAP forces the choice only while a partition lasts. With none, a system can be consistent and available at once; the price then is time, the next section's subject.

> During a partition, a cut-off replica can't promise both an answer and the latest value. With no partition, you still choose between fast and fresh.

Choosing C stops only the side that can't reach the leader. Follower 1 still hears it, so it keeps answering reads. Its answers are as fresh as the copying policy from the first section makes them: guaranteed fresh only if the leader waits for Follower 1 to apply each write before confirming it. Whether writes continue depends on how many confirmations the leader waits for, the subject of [How many replicas should confirm a write?](/sessions/replication-cap-quorums/07-confirm-a-write)

Writes face the same choice. Under C, the cut-off side refuses writes, or holds them until it can reach a majority again; in practice C looks like a request that blocks, or an error after a timeout. Under A, the cut-off side accepts writes on its own. That needs a design where it is allowed to, and it leaves conflicts to sort out after the heal, as [Which features can live with a stale answer?](/sessions/replication-cap-quorums/06-per-feature) shows.

A student asked whether a crashed server is a partition. No: a partition is a broken network between servers that are still running. A crashed server can't answer anyone, so there is no choice to make. But from the leader's side the two look identical: silence. The leader can only guess from how long the silence lasts, which is why failure detection runs on timeouts, as in [Who picks the new leader when the old one crashes?](/sessions/replication-cap-quorums/09-new-leader)

::: fold The precise wording | Gilbert and Lynch, Brewer, "CA"
Gilbert and Lynch's theorem: "It is impossible in the asynchronous network model to implement a read/write data object that guarantees" availability and atomic consistency "in all fair executions (including those in which messages are lost)" ([paper](https://cs.nyu.edu/~apanda/classes/sp25/papers/gilbert02brewers.pdf)). Their availability is "every request received by a non-failing node in the system must result in a response", and they note it "puts no bound on how long" that may take. A server that answers after an hour counts as available; a user would not agree, which is one reason real systems use timeouts.

Brewer's retrospective, [CAP Twelve Years Later](https://sites.cs.ucsb.edu/~rich/class/cs293b-cloud/papers/brewer-cap.pdf) (IEEE Computer, 2012), makes two points worth keeping. Partitions are rare, so there is little reason to give up C or A when there isn't one. And a "CA" design is not a third option: "If the choice is CA, and then there is a partition, the choice must revert to C or A."
:::

## No partition, still a trade-off

:::: beat
Partitions are rare. The lecturer imagined a few a day against millions of queries, so 99.999% of queries see a healthy network, a made-up figure to make the point. Then he asked: with no partition, do we get consistency and availability for free? A student suggested durability would be the price. It isn't: the replicas are all there, so nothing is less durable. What you pay is **latency**, the time each request takes.

For every follower to return the new value once a write is confirmed, the leader must wait until every follower has applied it. Each write then takes as long as the slowest follower. Skip the wait and the write is fast, but reads can be stale until the copies catch up.

::: fig
<Board src="/boards/L06/pacelc-wait.jpg" at="1:30:20" caption="No partition. The write w:20 reaches the leader, both followers apply it and send acks back (green arrows), and only then does the app get its tick. The warning sign is latency; below it, C vs L." />
:::
::::

Daniel Abadi named this **PACELC**, said "pass-elk": if there is a **P**artition, how does the system trade **A**vailability against **C**onsistency; **E**lse, running normally, how does it trade **L**atency against **C**onsistency ([Abadi, IEEE Computer, 2012](https://www.cs.umd.edu/~abadi/papers/abadi-pacelc.pdf)). His point: "As soon as a DDBS [a distributed database system] replicates data, a tradeoff between consistency and latency arises", partition or not.

The write-through cache with 2PC from the start of this unit is the same choice, consistency over latency: every write waits for both the cache and the database, even on a perfect network.

:::: beat
A worked example, with made-up numbers. The leader's own write takes 1 ms. Follower 1 confirms 3 ms after the leader sends; Follower 2 sits in another data centre and confirms after 40 ms. The network is healthy.

::: fig Same shard, same healthy network
| Leader waits for | Each write takes | Can a follower read be stale? |
|---|---|---|
| Nobody; copies go in the background | about 1 ms | Yes, until each follower applies the write: a few ms on Follower 1, tens of ms on Follower 2 |
| Both followers to apply it | about 41 ms | Not once the write is confirmed |
:::

You pay 40 ms on every write to buy fresh follower reads, or you skip it and live with staleness. The lecturer's warning for interviews: candidates who know CAP talk only about partitions and forget the latency that keeping copies fresh costs on an ordinary day.
::::

:::: beat
A design gets one letter pair for each half. **PC/EC** never trades consistency away: it refuses during a partition and pays latency on an ordinary day. **PA/EL** trades it both times, for answers during a partition and for speed otherwise. The mixed pairs exist too. No label is free: each letter pair is a trade.

::: fig PACELC labels, with Abadi's 2012 examples
| Label | During a partition | Running normally | Examples, default settings |
|---|---|---|---|
| PA/EL | Answers, maybe stale | Fast, maybe stale | Dynamo, Cassandra, Riak |
| PC/EC | Refuses rather than go stale | Consistent, at a latency cost | VoltDB/H-Store, Megastore, BigTable, HBase |
| PA/EC | Consistency suffers first | Consistent, at a latency cost | MongoDB |
| PC/EL | Refuses rather than weaken its usual promise | Fast, maybe stale | Yahoo's PNUTS |
:::

A label describes one configuration, and settings move it: Cassandra buys consistency with latency by involving more copies per request, and MongoDB's writes now wait for a majority by default in most setups.
::::

**Reading the nearest copy** is the everyday L choice. A read served in the user's own region skips the round trip to the leader, but if copies go out in the background, that copy can be behind, so the read can be stale. A copy is stale only between a write and its arrival, so a key written often lags often and a quiet key reads fresh. Eventual consistency promises convergence, not wrong answers.

::: fold Where the waiting sits | all, majority, reads, regions
The 41 ms comes from one design: wait for every follower, then read from any one. Move the waiting and the bill changes.

- **Wait for a majority.** Leader plus Follower 1 is 2 of 3 copies, so writes take about 4 ms here. Follower 2 still lags, so a read that lands there can be stale unless reads change too.
- **Move the waiting to reads.** Write to some copies, and make each read ask several and keep the newest. Reads get slower, writes faster. [How many replicas must a read ask to see the latest write?](/sessions/replication-cap-quorums/08-read-quorums) shows when the two groups must overlap.
- **Where the copies sit.** If the leader and one other copy are in the same region, a majority completes without crossing regions, and the far copy catches up later. If the leader sits alone in its region, every write pays a round trip to another region to reach a majority.

PACELC is a frame for asking where the waiting happens, not a fixed price.
:::

::: check Follower 2 is cut off from the leader, but clients can still reach it. You choose consistency. Which servers stop answering reads, and can the leader tell whether Follower 2 crashed?
Only Follower 2 refuses. Follower 1 can still hear the leader, so it keeps answering reads, though they are guaranteed fresh only if the leader waits for Follower 1 to apply each write. The leader can't tell: a crashed follower and a cut-off one both look like silence. It can only guess from how long the silence lasts.
:::

::: check A teammate proposes a "CA" design: consistent and available, and partitions are rare enough to ignore. What happens when one occurs?
The design still has to do something with the cut-off replica: answer from what it has, or refuse. That is exactly the C or A choice, made by accident instead of on purpose. As Brewer put it, a CA design reverts to C or A when a partition comes. What you can choose is what each piece of data does when it happens.
:::

::: check Three app servers each keep their own in-memory cache of a product's price, and nothing invalidates one server's copy when another sees a change. The price changes. A user refreshes three times and lands on a different server each time. What can they see?
Different prices on different refreshes: a server that cached the price before the change keeps serving the old one, while a server that missed and read the database shows the new one. These are copies that nothing keeps in step, so which value you get depends on which server answers, the same stale read as a lagging follower with no leader working to close the gap. Local caches are compared with a shared one in [Can another server see what this server cached?](/sessions/caching-sharding/03-shared-or-local).
:::
