---
title: "Exam and assignment prep"
order: 2
---

# Exam and assignment prep

## What the assignment tests

The class's assignment is 24 multiple-correct questions: each describes a system and lists statements, and you pick every one that is true. The first half is on CAP and PACELC, the second on replication. The units teach each idea:

- **What CAP's C and A mean:** linearizability and its other names, C against eventual consistency and against ACID's C, why waiting for the heal isn't availability, and C and A both holding when there is no partition: [Why can't replicas be fresh, fast and always answering?](/sessions/replication-cap-quorums/05-fresh-fast-available)
- **Choosing C or A during a partition, for reads and for writes:** refusing, waiting or answering stale, and the CP and AP labels, in the same unit. A whole data centre cut off with its own users, and writes taken on both sides then merged after the heal: [Which features can live with a stale answer?](/sessions/replication-cap-quorums/06-per-feature)
- **PACELC:** what coordination costs on a healthy network, reading the nearest copy, and the labels PA/EL, PC/EC, PA/EC and PC/EL: [Why can't replicas be fresh, fast and always answering?](/sessions/replication-cap-quorums/05-fresh-fast-available)
- **Matching the choice to the feature:** whether a stale or conflicting value is a problem for this API: [Which features can live with a stale answer?](/sessions/replication-cap-quorums/06-per-feature)
- **Replication against sharding:** what each solves, the disk copies use, and why a cache is a copy but not a backup: [What survives if the whole server is destroyed?](/sessions/replication-cap-quorums/04-destroyed-server) and [How do you split a database that outgrew one machine?](/sessions/caching-sharding/09-split-by-what)
- **The class's write policies under their other names:** what each promises for stale reads, lost writes, availability and latency: [How many replicas should confirm a write?](/sessions/replication-cap-quorums/07-confirm-a-write)
- **Replication factor:** counted per shard, leader included, and the servers a sharded, replicated database needs: [How many replicas must a read ask to see the latest write?](/sessions/replication-cap-quorums/08-read-quorums)
- **Failover:** electing a new leader, the old leader rejoining as a follower, coordination services such as ZooKeeper, and why groups have an odd size: [Who picks the new leader when the old one crashes?](/sessions/replication-cap-quorums/09-new-leader)

Course problems use the class's model: a write is confirmed, then reads follow, with nothing racing them. [How many replicas should confirm a write?](/sessions/replication-cap-quorums/07-confirm-a-write) adds finer points, such as a reader seeing 20 and then 10 while a write is still in progress. They are true, but they don't overturn the class's ratings in a question set in that model.

**Raft leader election, from the video streaming assignment.** The [Case study: video streaming](/sessions/video-streaming/) class posted a coding problem that simulates Raft's leader election round by round. Raft's election is taught here: terms, one vote per term, a majority of every server and split votes in [Who picks the new leader when the old one crashes?](/sessions/replication-cap-quorums/09-new-leader), and the log check in [Can a follower that missed a confirmed write become leader?](/sessions/replication-cap-quorums/10-missed-write). The "Raft elections" traps below collect the details.

### Other names for the same ideas

| Other names | This site says |
|---|---|
| Master, slave | Leader, follower |
| Followers that copy in batches on a timer | Leader only: asynchronous replication |
| Master plus one slave | Leader plus one: semi-synchronous |
| Write-all | Leader plus all |
| Immediate consistency | Every read after "saved" sees the write |
| Eventual consistency | Copies agree once writes stop; reads can lag |
| No consistency | Writes can be lost: dropped on purpose, or a confirmed write lost in a crash |
| Linearizable, atomic, strong consistency | CAP's C |
| Replication factor x, x-way replication | N: every copy of one shard's data, leader included |
| CP, AP | Consistency or availability chosen during a partition, per operation |
| PA/EL, PC/EC, PA/EC, PC/EL | PACELC: the partition choice, then the normal-running one |
| A split between sites | A partition with users on both sides |

### Also revise: the exercises the lecturer pointed back to

The lecturer closed by sending everyone back to the coding exercises from the two previous classes:

- **An LRU cache whose entries expire.** LRU lookups, moves and evictions in O(1) each, with a hash map and a doubly linked list: [What do you throw out when the cache is full?](/sessions/caching-sharding/04-the-cache-is-full-what-do). The lecturer's rule for expiry: an entry found in the cache after its expiry counts as a miss, even though it still sits in memory. Removing it is not an eviction: [What could go wrong if cached copies just expire?](/sessions/caching-sharding/06-expiry)
- **An LFU cache on each of several servers, entries expiring.** LFU eviction, with ties going to the least recently used, and every server keeping its own cache: [Can another server see what this server cached?](/sessions/caching-sharding/03-shared-or-local). The lecturer's stated aim is the idea this session builds on: copies that nothing keeps in step drift apart, so the same read can return different values depending on which server answers. The last check in [Why can't replicas be fresh, fast and always answering?](/sessions/replication-cap-quorums/05-fresh-fast-available) makes the same point about replicas.
- **A shard router on a hash ring with virtual nodes,** which the exercise calls a load balancer. Routing a key to a machine, and machines joining and leaving: [WebRTC, scaling and consistent hashing](/sessions/scaling-consistent-hashing/). The fact this session reuses: when a server joins or leaves, only the slices next to its points change owner, and every other key stays put ([What still breaks after you pick a good shard key?](/sessions/replication-cap-quorums/01-what-sharding-breaks)).

The detailed traps for both cache exercises, from the order of expiry and eviction to which boundary counts as expired, are on the [Exam and assignment prep](/sessions/caching-sharding/exam-prep) page of [Caching and sharding](/sessions/caching-sharding/). Follow each problem's own spec for its conventions.

## How to read a multiple-correct question

- **Judge each statement on its own.** One true statement says nothing about its neighbours; any number of them can be true.
- **Name the situation before you judge:** partition or healthy network, read or write, which side of a split, which write policy. Many wrong statements are true in a different situation.
- **Weigh the strength words.** "Can" and "may" are true if it happens at least sometimes. "Always", "never", "guarantees", "every" and "only" need a rule with no exceptions, and one exception makes them false.
- **Check a label against the behaviour,** not the product's name: what does the system do during the partition, and what does it do otherwise?

## Common traps

### Quorums

- **R + W must be strictly greater than N.** Equal is not enough: 2 + 3 with N = 5 can miss.
- **N counts every copy, leader included.** A leader with 3 followers is N = 4, and "a leader and k replicas" is N = k + 1.
- **N is per shard.** Every shard has its own N copies. When each server holds one shard's copy, the servers needed are shards times N; N itself is never the database's server count.
- **Majority is floor(N/2) + 1:** 3 of 5, 4 of 6, 4 of 7.
- **W counts confirmations, not deliveries.** The write still goes to all N; W is how many replies to wait for.
- **The reader keeps the newest version,** not the most common value. One new reply among three old ones still wins.
- **R + W > N gives overlap, not a fresh read every time.** It promises that a read's replies include a replica that confirmed the last *completed* write. A write that failed partway, two writes racing, or replicas being replaced can still give stale or disagreeing reads.
- **Clock timestamps can pick the wrong winner** when clocks drift.

### Replication and failover

- **Copies cost disk.** Usable space is raw space divided by N, and every write is applied N times. Copies add survival and read capacity, never room or write capacity.
- **A cache is a copy, not a backup.** It holds only part of the data, and the database stays the source of truth.
- **Copying in batches on a timer is asynchronous replication.** The longer the gap, the staler follower reads get and the more confirmed writes a leader crash can lose.
- **No reply means unknown, not failed.** The write may have landed. Retry with the same request ID.
- **Losing an acknowledged write is a durability failure.** The lecturer called it "no consistency". Reads do return the old value after a confirmed write, but the defining failure is that the write is gone for good.
- **An ack can mean received, on disk or applied.** Only an applied write shows up in that replica's reads.
- **Waiting for every follower** still lets one reader see 20, then 10, while the write is in progress.
- **Coordination services run elections too.** ZooKeeper or etcd often decide who leads, and each is itself a group of servers voting by majority.
- **Groups have an odd size because of votes, not speed.** 2k + 1 servers survive k failures; a sixth server beside five raises the majority to 4 and survives no more. An even group split in half leaves neither side a majority.

### Raft elections

- **The majority counts every server, the dead leader included:** 3 of 5, the candidate's own vote among them. Crashed servers count in N but never vote.
- **Count each voter once.** A repeated request gets the same answer from the same voter and adds no vote.
- **A candidate has already voted for itself,** so it refuses every rival in the same term.
- **A refusal doesn't spend a vote.** A voter that refused one candidate's log can still vote for the next one.
- **Compare the last term before the last index.** A later last term wins at any length; with equal terms, the higher last index wins; a tie is enough for a yes.
- **Every vote resets in a new term,** which is why a split vote can be retried.
- **The election ends at a majority.** Replies and requests after that change nothing.
- **Random timeouts make split votes rare, not impossible.** Raft draws a new timeout at every election.

### CAP and PACELC

- **A crashed server is not a partition.** A partition is working servers that can't reach each other. From the outside both look like silence.
- **The C in CAP is not the C in ACID.** CAP's C means every read behaves as if there were one copy.
- **CAP's availability sets no deadline,** but waiting until the partition heals is not availability: the heal may never come. Blocking, or an error after a timeout, is what choosing C looks like.
- **CAP forces a choice only during a partition.** With none, C and A can both hold, and the price is latency, which PACELC adds.
- **Under C, what stops depends on the write rule.** With majority confirmation, the side holding the leader and a majority keeps confirming writes and the other side refuses. A leader cut off from its majority can't confirm anything, and under leader plus all, one cut-off follower blocks every write.
- **CP and AP label an operation or a setup,** not a company. "Is system X consistent or available?" usually has the answer "it depends on the API".
- **A for writes can mean conflicts after the heal.** Unrelated writes combine cleanly, but a record changed on both sides, or two writes that break one rule together, needs a fix: counters, carts and sets can be merged; last write wins drops one write without an error; a seat or a last item can't be merged, so it needs C.
- **Eventual promises convergence, not wrong answers.** Copies agree once writes stop. A copy is stale between a write and its arrival, so a key written often can lag often, but a quiet key reads fresh.
- **Each PACELC letter pair is a trade.** No design is consistent, available and fast in every case for free. With no partition, freshness costs latency, not durability, and how much depends on where the waiting sits.

### Coding problems

- **Clear only what a round touched.** When rounds are many and each touches few servers, resetting state for every server at the start of each round can cost far more than the rounds' own work. Keep a list of what the round changed and reset only that.

## Practice questions

**1. N = 5, W = 3. What is the smallest R that guarantees every read overlaps the last completed write?**

::: details Answer
R = 3, because 3 + 3 = 6 > 5. R = 2 gives 5, which is not more than 5.
:::

**2. A Raft group has 6 servers. How many votes does a candidate need, and how many failed servers can the group survive?**

::: details Answer
4 votes, floor(6/2) + 1. It survives 2 failures, the same as a group of 5, which is why groups usually have an odd size.
:::

**3. MCQ: The best shard key for a Slack-like app whose traffic is mostly large channels:**

(a) user_id\
(b) message_id\
(c) conversation_id\
(d) timestamp

::: details Answer
(c) conversation_id. Each channel's messages are stored once, on one shard, so sending and opening a channel each touch one shard. The sidebar, which needs a little from every channel you belong to, comes from a separate store keyed by user.
:::

**4. Leader-follower, and the leader acknowledges a write alone. It crashes before copying it, its disk is lost, and a follower that never got the write becomes leader. Which guarantee was broken?**

::: details Answer
Durability: a write the user was told is saved has vanished. The lecturer called it a loss of consistency. Had the leader come back with its disk intact before anyone replaced it, the write would have survived. The fix is to confirm only after a majority holds the write, and to have voters refuse a candidate whose log is behind theirs. Waiting for one follower helps, but the write can still be lost if a different follower wins the election.
:::

**5. A partition cuts one replica of a train-booking shard off from the leader. On that replica, should seat confirmation refuse or answer? Train search?**

::: details Answer
Seat confirmation refuses: choose consistency, so no seat sells twice. The side with the leader and a majority keeps confirming seats. Train search answers: choose availability. The list can be stale, and a recently cancelled train can still show up, so the booking step checks the live record before it sells anything.
:::

**6. A leader has four followers, which confirm a write after 2, 5, 9 and 60 ms. Ignoring the leader's own write, how long does the app wait under leader plus one, a majority, and leader plus all?**

::: details Answer
- **Leader plus one:** 2 ms, the fastest follower.
- **Majority:** N = 5, so 3 servers must hold it: the leader plus the two fastest followers, 5 ms.
- **Leader plus all:** 60 ms, the slowest. If that follower is down, no write finishes.
:::

**7. N = 5, W = 3, R = 3. A write of 20 reaches replicas 1 and 2, then times out before a third confirms and gets no further. The others still hold 10. One read asks replicas 1, 3 and 4; the next asks 3, 4 and 5. What do they return, and was R + W > N broken?**

::: details Answer
The first returns 20, since replica 1 has the newer version. The second returns 10. The rule wasn't broken: it promises overlap with *completed* writes, and this write never completed. The client heard a timeout, so the outcome is unknown. Cassandra's read repair fixes this case by writing the newest value back to the stale replicas it asked before answering.
:::

**8. A candidate's last log entry is at index 5, term 4. The voter's last entry is at index 6, term 4, and it hasn't voted in this term. Does it vote yes?**

::: details Answer
No. The last terms are equal, so the longer log is more up to date, and the voter's is longer. It refuses. Length only breaks a tie: had the candidate's last entry been from term 5, it would win the comparison at any length.
:::

**9. Three app servers each keep their own cache of a product's price, valid for 60 seconds, and nothing clears one server's copy when the price changes. The price goes from ₹250 to ₹280. Server 1 cached ₹250 just before the change; server 2 has never cached it. A user's next two requests land on servers 1 and 2. What do they see?**

::: details Answer
₹250 from server 1, which keeps serving its copy until it expires, then ₹280 from server 2, which misses and reads the database. Same user, same query, different answers, because which value you get depends on which server answers.
:::

**10. MCQ: A ring has three servers with several points each. A fourth server joins. Which keys change owner?**

(a) all keys, because the hash changes\
(b) only the keys in the slices next to the new server's points\
(c) only the keys of the server just after the new one\
(d) none until the servers restart

::: details Answer
(b). Each key belongs to the first point at or after its hash, so only keys whose first point is now one of the new server's change owner. With several points spread around the ring, those slices usually come from several servers. Every other key stays where it was.
:::

**11. MCQ: Which does a write-ahead log on the database's own disk protect against?**

(a) a power cut\
(b) a destroyed disk\
(c) a destroyed data centre\
(d) all three

::: details Answer
(a). The log is on the same machine, so it survives a crash or a power cut but not losing the disk or the building. Only a copy on another machine protects against that.
:::

**12. MCQ: During a partition, a cut-off follower answers reads with what it has. Which statement is true?**

(a) the system has given up partition tolerance\
(b) that follower chose availability over consistency\
(c) the system is "CA"\
(d) durability is lost

::: details Answer
(b). It answers, so it is available, but it may return a value a newer write has already replaced. Partition tolerance is what lets the rest keep running, and a "CA" design has to pick C or A the moment a partition happens.
:::

**13. Edits on both sides. Pick every correct statement.** A note-taking app keeps every note in two regions, and both regions accept edits during a partition. While the regions can't talk, a user renames the same note on a laptop in one region and on a phone in the other, and adds a different tag on each.

(a) The app chose availability for edits.\
(b) After the heal, last write wins keeps both new names.\
(c) Had one region refused edits until the link came back, that would be a CP choice for edits.\
(d) The two added tags can be merged without losing either.\
(e) During the partition, every read was guaranteed to return the user's latest rename.

::: details Answer
(a), (c) and (d).

- (a) Yes. Each region accepted writes it couldn't share with the other.
- (b) No. Last write wins keeps one name and drops the other without an error.
- (c) Yes. Refusing a write that can't be coordinated is choosing consistency.
- (d) Yes. Additions to a set combine: keep both. Removals are harder, since a merge can bring a deleted tag back, as Dynamo's carts did.
- (e) No. Each region knew only its own rename until the heal, so a read could return the other one.
:::

**14. Which label? Pick every correct statement.** A store sends every write for an item to that item's home region and copies it to the other regions in the background. Reads are served by the nearest region. During a partition, writes to items whose home region is on the other side are refused.

(a) Running normally, it trades consistency for latency.\
(b) During a partition, every operation stays available.\
(c) Its PACELC label is PC/EL.\
(d) A user who writes in one region and then reads in another can see the older value.\
(e) "PC" means its reads become linearizable during a partition.

::: details Answer
(a), (c) and (d).

- (a) Yes. Nearest-region reads skip the wait for the home region, so they can lag.
- (b) No. Writes to items homed across the split are refused.
- (c) Yes. It refuses rather than accept writes it can't coordinate (PC), and serves fast, possibly stale reads otherwise (EL). Abadi gave Yahoo's PNUTS this label.
- (d) Yes. Background copying leaves a window after every write.
- (e) No. PC only means it keeps its usual consistency guarantee by refusing some requests. Its reads were never linearizable, and a partition doesn't make them so.
:::

**15. Planning copies. Pick every correct statement.** A team has 36 servers, each with an 8 TB disk. Every row must be stored on 4 servers, and each server holds the copy of exactly one shard.

(a) The database can have 9 shards.\
(b) It can hold 288 TB of distinct data.\
(c) With W = 3 and R = 1 inside a shard, every read overlaps the last completed write.\
(d) A shard can lose 3 of its servers and still hold every row it had confirmed, if all its copies had caught up.\
(e) Storing every row on 3 servers instead, on the same 36 servers, would leave room for more distinct data.

::: details Answer
(a), (d) and (e).

- (a) Yes. 36 servers divided by 4 copies per shard.
- (b) No. 36 times 8 TB is 288 TB raw, but each row is stored 4 times: 72 TB of distinct data.
- (c) No. 3 + 1 = 4, which is not more than N = 4.
- (d) Yes. One of the 4 copies is left. Writes stop, though, if they need a majority: 3 of 4.
- (e) Yes. 288 TB divided by 3 is 96 TB, more than 72 TB, paid for with one copy fewer: less survival and read capacity.
:::

**16. Two sites or three? Pick every correct statement.** A Raft group has 6 servers, 3 in each of two data centres. The company considers adding a 7th server in a third site.

(a) With 6 servers, a candidate needs 4 votes.\
(b) If the link between the two data centres breaks, the 3 servers on one side can still elect a leader.\
(c) 6 servers survive more failed servers than 5 do.\
(d) With the 7th server, the group keeps a leader when either data centre is cut off.\
(e) With the 7th server, losing only the third site leaves the group able to elect a leader.

::: details Answer
(a), (d) and (e).

- (a) Yes. floor(6/2) + 1 = 4.
- (b) No. Each side has 3, one short of 4, so neither side can elect a leader, and writes that need a majority stop on both sides.
- (c) No. Needing 4 votes, 6 servers survive 2 failures, the same as 5.
- (d) Yes. A majority of 7 is 4. Whichever data centre is cut off, the other one's 3 plus the third site make 4.
- (e) Yes. 6 servers remain, and 4 are enough.
:::

**17. A Raft election, vote by vote.** Seven servers, S1 to S7, with each one's last log entry as (term, index): S1 (3, 8), S2 (3, 6), S3 (2, 11), S4 (3, 8), S5 (3, 7) but crashed, S6 (1, 5), S7 (3, 8). Logs don't change between rounds, and each round is a new term. Requests are delivered in the order listed, "S2 → S3" meaning S2 asks S3 for its vote.

- Round 1, candidates S2 and S6: S2 → S3, S6 → S7, S2 → S1, S6 → S2, S2 → S5, S2 → S3, S2 → S6.
- Round 2, candidates S3 and S7: S3 → S6, S7 → S1, S3 → S4, S7 → S4, S7 → S2, S3 → S2.

For each request, does the voter say yes, and why? Who leads, and when?

::: details Answer
A majority of 7 is 4. S5 counts in the 7 but never votes.

| Request | Answer | Why | Votes so far |
|---|---|---|---|
| Round 1 starts | | Each candidate votes for itself | S2 1, S6 1 |
| S2 → S3 | Yes | S2's last term, 3, beats S3's 2, whatever the index | S2 2 |
| S6 → S7 | No | S7's (3, 8) is ahead of S6's (1, 5) | |
| S2 → S1 | No | Same last term, and S1's index 8 beats 6 | |
| S6 → S2 | No | S2 is a candidate and has voted for itself | |
| S2 → S5 | No reply | S5 has crashed | |
| S2 → S3 | Yes again | The same voter twice adds nothing | S2 still 2 |
| S2 → S6 | No | S6 has voted for itself | |
| Round 1 ends | No leader | S2 has 2, S6 has 1 | |
| Round 2 starts | | Every vote is unspent; candidates vote for themselves | S3 1, S7 1 |
| S3 → S6 | Yes | (2, 11) is ahead of (1, 5) | S3 2 |
| S7 → S1 | Yes | Both are (3, 8): a tie is enough | S7 2 |
| S3 → S4 | No | S4's last term, 3, beats S3's 2, though S3's index is higher | |
| S7 → S4 | Yes | A tie again; refusing S3 didn't spend S4's vote | S7 3 |
| S7 → S2 | Yes | Same last term, and S7's index 8 beats 6 | S7 4, a majority |
| S3 → S2 | Not processed | The election ended at S7's majority | |

S7 leads, in round 2, the moment S2's vote arrives.
:::

## Exercise from the class: e-commerce products

How would you shard product data for an e-commerce site? Its frequent requests are search products, add to cart, buy (the stock count goes down) and a seller adding stock (the count goes up). Which of these must be strictly correct? Does search have to use the same store as buying? Can every request avoid fan-out? The class left it as homework, and so does this page: run the method from [Should chat messages be sharded by user or by conversation?](/sessions/replication-cap-quorums/02-chat-shard-key).
