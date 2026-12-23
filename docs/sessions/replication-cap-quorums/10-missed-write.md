---
title: "Can a follower that missed a confirmed write become leader?"

actors: [app, {id: leader, label: "Leader", icon: db}, {id: f1, label: "Follower 1", icon: db}, {id: f2, label: "Follower 2", icon: db}, {id: f3, label: "Follower 3", icon: db}, {id: f4, label: "Follower 4", icon: db}]
focus: f2
---

:::: beat
The bank's account data is one shard, one slice of the database, copied on five servers: a **leader**, the one copy that takes writes, and four **followers** that copy it and serve reads. The leader ran a transaction, deposit ₹500 and withdraw ₹200, taking the balance from ₹1,000 to ₹1,300. It told the app "done" after one follower confirmed, then crashed. Among the survivors only Follower 1 has the transaction; Followers 2, 3 and 4 still show ₹1,000. Follower 2 drew the shortest **election timeout**, the silence a follower waits through before standing for leader: 100 ms, so it moves first. It starts **term** 2, the next numbered election, votes for itself and asks the other four servers. The crashed leader never answers.

::: fig
```seq
bad leader: crashed
note f1: has ₹1,300
f2 -> f2: term 2, vote for self
f2 -x leader: vote for me?
f2 -> f1: vote for me?
f2 -> f3: vote for me?
f2 -> f4: vote for me?
```
:::

::: predict
Follower 1 has the transaction; Followers 3 and 4 don't. How does each one vote, and can Follower 2 win?
:::
::::

## Voters compare logs, not clocks

:::: beat
Each server keeps a **log**: the numbered list of changes it has received, in order. Each **entry** in it has an **index**, its position in the list, and the **term** of the leader that created it.

::: fig Logs when Follower 2 asks
| Server | Index 1 | Index 2 |
|---|---|---|
| Leader (down) | set ₹1,000, term 1 | transaction, term 1 |
| Follower 1 | set ₹1,000, term 1 | transaction, term 1 |
| Followers 2, 3, 4 | set ₹1,000, term 1 | missing |
:::

A vote request carries the index and term of the candidate's last entry. The voter compares them with its own last entry and **refuses if its own log is more up to date**. Raft defines "more up to date" exactly:

1. The log whose last entry has the later term wins, even if it is shorter.
2. If the last terms are equal, the longer log wins: the one whose last entry has the higher index.

A tie is up to date enough, so a voter that hasn't already voted in this term says yes.

No wall-clock time is involved. Server clocks drift apart, and a timestamp says when a server wrote something, not which leader's history it belongs to.
::::

## How a stale candidate wins

:::: beat
Follower 2's last entry is index 1, term 1.

- **Follower 1** ends at index 2, term 1: same term, longer log. It refuses.
- **Followers 3 and 4** end at index 1, term 1, exactly like Follower 2. They vote yes.

Follower 2 has its own vote plus two: 3 of 5. It leads term 2, and its log has no ₹1,300.

::: fig
```seq
f2 -> f1: vote? my log ends at 1
f1 --> f2: no, mine is newer
f2 -> f3: vote? my log ends at 1
f3 --> f2: yes
f2 -> f4: vote? my log ends at 1
f4 --> f2: yes
bad f2: 3 of 5, leads term 2 without ₹1,300
```
:::
::::

:::: beat
The ₹1,300 entry isn't erased yet: it sits on Follower 1 and on the old leader's disk until the new leader brings their logs in line with its own.

Students kept asking why voters don't just pick the server with the latest change. No voter has the whole picture: each compares only its own log with the candidate's. Follower 1 knows its log is newer than Follower 2's, but Followers 3 and 4 have never seen Follower 1's. Finding the newest would mean hearing every server's last index and term before anyone votes, and a crashed server never answers, so the election could wait forever. Meanwhile, as the lecturer put it, every passing millisecond means actual users waiting.

::: fig
<Board src="/boards/L06/stale-candidate-wins.jpg" at="2:36:40" caption="Follower 2 stands as candidate C (orange arrow). Follower 1, holding 1,000 + 500 − 200 = 1,300, refuses (red arc and crosses). The green arcs are the yes replies from Followers 3 and 4; ticks mark the servers backing the candidate." />
:::
::::

## The fix: confirm only after a majority holds it

The election did what its rules say. The mistake came earlier, when the leader said "done". Raft's leader tells the app a write succeeded only after **a majority of all the servers, the leader included, store the entry**: 3 of 5, the leader plus two followers. An entry from the leader's own term that it has stored on a majority is **committed**. When a student suggested writing to half the followers, the lecturer answered "majority of the slaves"; what counts is servers, 3 of 5, not followers.

> Confirm a write only after a majority holds it. A winner also needs a majority of votes, so at least one voter holds the write and refuses a candidate that lacks it.

The entry is on 3 of 5 servers and a winner needs 3 of 5 votes. 3 + 3 > 5, so at least one voter holds the entry, its log is more up to date than any candidate's that lacks it, and it refuses. This is the overlap behind R + W > N in [How many replicas must a read ask to see the latest write?](/sessions/replication-cap-quorums/08-read-quorums), with the commit majority as W and the vote majority as R.

That argument covers this crash: one confirmed write, one election. The general case is in a fold further down.

:::: beat
Replay the crash with the leader waiting for a second follower, Follower 3, before saying "done". Apart from that rule, both columns follow Raft: a server logs an entry first and applies it only once it is committed.

::: fig The same crash, two rules for "done"
| Stage | Leader plus one | Majority, as in Raft |
|---|---|---|
| Holding the entry at "done" | Leader, Follower 1 | Leader, Followers 1 and 3 |
| App hears "done" after | 2 of 5 | 3 of 5 |
| Survivors holding it | Follower 1 | Followers 1 and 3 |
| Follower 2 campaigns in term 2 | 3 and 4 vote yes: wins 3 of 5 | 1 and 3 refuse: at most 2, loses |
| Next leader | Follower 2, term 2 | Follower 1 or 3, in a later term |
| Recovery | Transaction deleted from Follower 1's log | Transaction copied to Followers 2 and 4 |
| Every server ends at | ₹1,000, though the app heard "done" | ₹1,300 |
:::

Follower 2 can still lead later, once its log catches up. The cost: each write waits for a second follower, and writes stop when three of five are down, a trade [How many replicas should confirm a write?](/sessions/replication-cap-quorums/07-confirm-a-write) weighs.
::::

## Repairing the logs after the vote

:::: beat
**Log replication** is how the new leader makes every follower's log a copy of its own. It sends new entries together with the index and term of the entry just before them, and the follower runs one check:

- **Match:** it has an entry at that index with that term, so it accepts. If one of its later entries conflicts with the leader's (same index, different term), it deletes that entry and everything after it, then appends the entries it is missing.
- **No match:** it refuses. The leader steps back one entry and tries again, until the two logs meet.

Because every accepted copy passes this check, two logs that hold an entry with the same index and term hold the same command there and agree on everything before it. Raft calls this **log matching**.

Take the majority history. Follower 2's bid fails, a later timer fires, and Follower 1 wins term 3. As the Raft paper has every new leader do, it starts its term with an entry that changes nothing, a **no-op**, here at index 3 (the fold below says why). To show a conflict, suppose the old leader had also logged a ₹50 withdrawal just before crashing and copied it nowhere. Index 1 matches everywhere, so the figure skips it.

::: fig The new leader repairs two logs
| Server | Index 2 | Index 3 |
|---|---|---|
| Follower 1, new leader | transaction, term 1 | no-op, term 3 |
| Follower 4, behind | missing | missing |
| Old leader, back up | transaction, term 1 | −₹50, term 1, uncommitted |
:::

- **Follower 4** has no index 2, so it refuses index 3 sent with "before it: index 2, term 1". The leader steps back to "before: index 1, term 1", which matches, and Follower 4 appends indexes 2 and 3.
- **The old leader** gets index 3 with "before it: index 2, term 1", which matches. Its own index 3 has term 1 where the leader's has term 3, so it deletes the withdrawal and appends the no-op. The app was never told the withdrawal happened.
::::

The unsafe history repairs the same way, and that is where ₹1,300 finally disappears: Follower 2 puts its first term-2 entry at index 2, and Follower 1, whose index 2 has term 1, deletes the transaction and takes it. The repair did its job; the leader-plus-one "done" was the bug, since by Raft's rules that entry was never committed.

The class's servers changed the balance at once, which deleting a log entry can't undo: one more reason Raft applies only after commit.

**Repair never removes a committed entry.** A leader never deletes entries from its own log, followers delete only entries that conflict with the leader's, and every new leader already holds every entry committed before its term, a property the [Raft paper](https://raft.github.io/raft.pdf) calls **leader completeness**. Only uncommitted entries get overwritten.

::: fold Does this hold after any run of crashes? | leader completeness, Figure 8
The overlap argument above covers one crash. For any run of crashes, section 5.4.3 of the Raft paper proves leader completeness, and the proof needs one more rule: a leader counts copies only for entries from its own term.

A new leader may find entries from earlier terms in its log that it can't tell are committed. It may not decide by counting copies. The Raft paper's Figure 8 shows why, with five servers S1 to S5:

1. S1 leads term 2 and copies an entry to index 2 on S2 only.
2. S1 crashes. S5 wins term 3 with votes from S3, S4 and itself, whose logs are no newer than its own, and stores a different entry at index 2, on itself only.
3. S5 crashes. S1 restarts, wins term 4 and keeps copying its term-2 entry, which now sits on S1, S2 and S3: a majority.
4. S1 crashes again and S5 comes back. S5 can win: its last entry is from term 3, later than the last entries on S2, S3 and S4, so all three vote yes. As leader it overwrites index 2 everywhere with its term-3 entry.

An entry on a majority was erased. So Raft's rule is that a leader counts copies only for entries from its own current term; once one of those is on a majority, it and every entry before it are committed. Had S1 put a term-4 entry on a majority in step 3, S5 could no longer collect three votes and the term-2 entry would have been safe. To reach that point quickly, a new Raft leader adds a no-op entry at the start of its term (section 8).
:::

## Replicated, committed, applied, answered

:::: beat
Four moments that are easy to blur:

::: fig One entry's life
| Moment | What has happened | What it promises |
|---|---|---|
| Replicated | The entry is saved in some server's log on disk | Nothing yet; it can be overwritten |
| Committed | The leader has its own term's entry on a majority | It is never overwritten; every later leader has it |
| Applied | A server runs it on its own data: the balance there becomes ₹1,300 | Reads on that server show it |
| Answered | The leader replies "done" to the app | The app can rely on it |
:::

A Raft leader doesn't run a command first, as the class's leader did: it appends the command, copies it, applies it once committed, then answers. Followers learn the commit point from the leader's next message and apply later, in log order, so the app can hear "done" while a follower still reads ₹1,000.
::::

## Consensus, and Raft's three parts

:::: beat
Getting a group of servers to agree on a value, with no outside judge and some of them failing, is **consensus**. A replicated log needs that agreement again and again: which entry sits at each index. Raft is one algorithm for it, and it splits the problem into the three parts on the class's board:

1. **Leader election:** at most one leader per term, as in [Who picks the new leader when the old one crashes?](/sessions/replication-cap-quorums/09-new-leader)
2. **Log replication:** the leader makes every follower's log match its own, so every server runs the same entries in the same order.
3. **Safety:** a committed entry is never lost or replaced. The vote check and the majority commit rule provide it.

That split is Raft's, not every algorithm's. **Paxos**, the older and better-known algorithm, is built around agreeing on a single value.

::: fold How Paxos differs | single value, Multi-Paxos
At its core, Paxos gets a group to agree on one value ([Paxos Made Simple](https://lamport.azurewebsites.net/pubs/paxos-simple.pdf)). Systems build a log by running one separate instance of it for each log position, often called Multi-Paxos. A single leader there is what keeps the instances making progress, but Paxos stays safe without one, so "elect a leader" is not one of its safety parts the way it is in Raft.
:::

::: fig
<Board src="/boards/L06/raft-three-parts.jpg" at="2:41:40" caption="Top: Follower 1 holds 1,300 and refuses candidate C (red arc and cross); the two green arcs are the other followers' yes replies. Below: leader election, log replication and safety, grouped under RAFT as Raft's own split of the problem." />
:::
::::

A later class, possibly with another instructor, may have you implement Raft, the lecturer said. Start from what is here (terms, random timeouts, the log check, the current-term majority commit, the repair loop) and Figure 2 of the [Raft paper](https://raft.github.io/raft.pdf), which fits the core rules on one page.

::: check Follower 3's log ends at index 7, term 3. Follower 4's ends at index 9, term 2. Follower 3 asks for Follower 4's vote in a new term, and Follower 4 hasn't voted in it yet. Does Follower 3 pass the log check?
Yes. The later last term wins whatever the length, so Follower 3's log is more up to date. Length only breaks a tie between equal last terms. If Follower 3 wins, Follower 4's entries that conflict with its log will be replaced during repair.
:::

::: check Under Raft's majority rule, the leader stores a new entry on itself and Follower 1, then crashes before saying "done". Can the entry be lost, and is that a bug?
It can be lost: Follower 2 can win with votes from Followers 3 and 4, and repair then overwrites the entry on Follower 1. It is not a bug, because the entry was never committed and nobody was told it succeeded. The app saw no reply, so the outcome is unknown, not failed. It retries with the same request ID. If the entry did survive after all, or the leader committed it and crashed before answering, the servers, which keep each applied request ID and its result as part of their replicated data, return the earlier result instead of applying it twice (Raft paper, section 8). [Why can one tap on Pay charge you twice?](/sessions/network-fundamentals/02-pay-twice) explains request IDs.
:::

::: check Raft told the app "done" for ₹1,300. A moment later, a read on Follower 4 returns ₹1,000. Has Raft lost the write?
No. Committed means the entry is on a majority of logs, and Follower 4 may not be in that majority yet, or may hold it but not have applied it. It catches up from the leader's next messages. A read that must see ₹1,300 goes to the leader, which first confirms with a majority that it still leads; a newly elected leader also commits its start-of-term entry first, so it knows what is committed. A plain follower read is fine only where a stale answer is acceptable. Some Raft systems, etcd among them, let a follower serve a fresh read by first asking the leader how far the log is committed and waiting until it has applied that far.
:::
