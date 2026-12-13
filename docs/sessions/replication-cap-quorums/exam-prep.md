---
title: "Exam and assignment prep"
order: 2
---

# Exam and assignment prep

## What the assignment tests

This class posted no assignment. The lecturer closed by sending everyone back to the coding exercises from the two previous classes, and the exam on assignments multiplies your assignment score, so revise what each one needs:

- **An LRU cache whose entries expire.** LRU lookups, moves and evictions in O(1) each, with a hash map and a doubly linked list: [What do you throw out when the cache is full?](/sessions/caching-sharding/04-the-cache-is-full-what-do). The lecturer's rule for expiry: an entry found in the cache after its expiry counts as a miss, even though it still sits in memory. Removing it is not an eviction: [What could go wrong if cached copies just expire?](/sessions/caching-sharding/06-expiry)
- **An LFU cache on each of several servers, entries expiring.** LFU eviction, with ties going to the least recently used, and every server keeping its own cache: [Can another server see what this server cached?](/sessions/caching-sharding/03-shared-or-local). The lecturer's stated aim is the idea this session builds on: copies that nothing keeps in step drift apart, so the same read can return different values depending on which server answers. The last check in [Why can't replicas be fresh, fast and always answering?](/sessions/replication-cap-quorums/05-fresh-fast-available) makes the same point about replicas.
- **A load balancer on a hash ring with virtual nodes.** Routing a key to a machine, and machines joining and leaving: [WebRTC, scaling and consistent hashing](/sessions/scaling-consistent-hashing/). The fact this session reuses: when a server joins or leaves, only the slices next to its points change owner, and every other key stays put ([What still breaks after you pick a good shard key?](/sessions/replication-cap-quorums/01-what-sharding-breaks)).

The detailed traps for both cache exercises, from the order of expiry and eviction to which boundary counts as expired, are on the [Exam and assignment prep](/sessions/caching-sharding/exam-prep) page of [Caching and sharding](/sessions/caching-sharding/). Follow each problem's own spec for its conventions.

## Common traps

### Quorums

- **R + W must be strictly greater than N.** Equal is not enough: 2 + 3 with N = 5 can miss.
- **N counts every copy, leader included.** A leader with 3 followers is N = 4.
- **Majority is floor(N/2) + 1:** 3 of 5, 4 of 6, 4 of 7.
- **W counts confirmations, not deliveries.** The write still goes to all N; W is how many replies to wait for.
- **The reader keeps the newest version,** not the most common value. One new reply among three old ones still wins.
- **R + W > N gives overlap, not a fresh read every time.** It promises that a read's replies include a replica that confirmed the last *completed* write. A write that failed partway, two writes racing, or replicas being replaced can still give stale or disagreeing reads.
- **Clock timestamps can pick the wrong winner** when clocks drift.

### Replication and failover

- **No reply means unknown, not failed.** The write may have landed. Retry with the same request ID.
- **Losing an acknowledged write is a durability failure.** The lecturer called it "no consistency". Reads do return the old value after a confirmed write, but the defining failure is that the write is gone for good.
- **An ack can mean received, on disk or applied.** Only an applied write shows up in that replica's reads.
- **Waiting for every follower** still lets one reader see 20, then 10, while the write is in progress.
- **A Raft majority counts every server, the dead leader included:** 3 of 5, the candidate's own vote among them.
- **Six servers survive two failures, the same as five,** which is why groups usually have an odd size.
- **Random timeouts make split votes rare, not impossible.** Raft draws a new timeout at every election.

### CAP and PACELC

- **A crashed server is not a partition.** A partition is working servers that can't reach each other. From the outside both look like silence.
- **The C in CAP is not the C in ACID.** CAP's C means every read behaves as if there were one copy.
- **CAP's availability sets no deadline.** It means every working server that gets a request answers it, eventually.
- **"Is system X consistent or available?"** usually has the answer "it depends on the API".
- **With no partition, freshness costs latency,** not durability. How much depends on where the waiting sits.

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

## Exercise from the class: e-commerce products

How would you shard product data for an e-commerce site? Its frequent requests are search products, add to cart, buy (the stock count goes down) and a seller adding stock (the count goes up). Which of these must be strictly correct? Does search have to use the same store as buying? Can every request avoid fan-out? The class left it as homework, and so does this page: run the method from [Should chat messages be sharded by user or by conversation?](/sessions/replication-cap-quorums/02-chat-shard-key).
