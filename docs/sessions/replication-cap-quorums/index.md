---
title: "Replication, CAP and quorums"
date: "2026-12-10"
part: "shards"
summary: "What a good shard key still can't fix, keys for chat and seat booking, why copies go stale, CAP and PACELC feature by feature, quorums, and how replicas elect a leader without losing a confirmed write."
---

## You'll be able to

- Name what a good shard key still leaves broken (hot shards, moving data while it is in use, fan-out, transactions across shards) and pick a fix for each.
- Choose a shard key for a workload you haven't seen by listing its requests first, and keep the rows one rule guards, such as one train seat, on one shard.
- Say what a write-ahead log protects, what only a copy on another machine protects, and who keeps the copies in step.
- Decide per API whether a cut-off replica should answer or refuse during a partition (CP or AP), what happens when both sides keep taking writes, and what fresh reads cost in latency when there is no partition.
- Say what "saved" promises when the leader waits for no follower, one, a majority or all of them, and what each choice costs.
- Check that reads and writes overlap with R + W > N, tune R and W for a workload, and say what the rule does not promise.
- Explain how replicas elect a new leader, why Raft confirms a write only after a majority holds it, and how the new leader repairs the other logs.

## The story so far

The class opened with a recap of [Caching and sharding](/sessions/caching-sharding/). Each idea comes back here at a larger scale, because a cache is just another copy of the database:

- **Write-through with two-phase commit** updates a cache and its database together, both or neither, but every write waits for both, so the class kept it for rare cases: [Why did the app show the old price?](/sessions/caching-sharding/05-stale-price) Keeping replicas identical costs latency in the same way.
- **TTL** gives each cached entry an expiry time. An entry still in memory after it expires counts as a miss: [What could go wrong if cached copies just expire?](/sessions/caching-sharding/06-expiry)
- **Write-around**, in the lecturer's version, has no TTL: a scheduled job keeps rebuilding the cached copy. In most industry writing the word only means writes skip the cache: [What happens when a thousand requests miss at once?](/sessions/caching-sharding/07-stampede)
- **Write-back** reads and writes in the cache and saves to the database later, so it fits data where losing the last few writes is acceptable: [How do you count views without drowning the database?](/sessions/caching-sharding/08-write-back) A database replica can't protect a write that never reached the database.
- **Sharding** splits the data across database machines, and a good shard key spreads data and load evenly, has many distinct values, is in almost every request and never changes: [How do you split a database that outgrew one machine?](/sessions/caching-sharding/09-split-by-what)

This session starts with what sharding breaks even with a good key, then practises picking keys on the class's own workloads: a viral iPhone launch, WhatsApp and Slack, and IRCTC selling the same seat twice. Then it adds **replication**, the same data on several machines, so losing one server need not lose the data. Copies bring the question the cache recap ended on: when copies disagree, which one do you trust, and what do you pay to keep them in step? The answers run from per-feature consistency choices to quorums, and end with a bank's ₹1,300 balance surviving a leader's crash under Raft.

## The assignment

The class's assignment is 24 multiple-correct questions, half on CAP and PACELC, half on replication. The Raft leader election coding problem posted with [Case study: video streaming](/sessions/video-streaming/) is taught here too, in the last two units. [Exam and assignment prep](/sessions/replication-cap-quorums/exam-prep) maps both to the units, translates the problems' words and has practice in the same format.

The lecturer also closed by asking everyone to solve the coding exercises from the two previous classes:

- **An LRU cache whose entries expire**: [What do you throw out when the cache is full?](/sessions/caching-sharding/04-the-cache-is-full-what-do) and [What could go wrong if cached copies just expire?](/sessions/caching-sharding/06-expiry)
- **An LFU cache on each of several servers, entries expiring**: [Can another server see what this server cached?](/sessions/caching-sharding/03-shared-or-local). Its aim, in the lecturer's words, is that the same query can return different values depending on which server answers, the problem this session's replicas face.
- **A shard router on a hash ring with virtual nodes**, which the exercise calls a load balancer: [WebRTC, scaling and consistent hashing](/sessions/scaling-consistent-hashing/). When a server joins or leaves, only the slices next to its points change owner, as [What still breaks after you pick a good shard key?](/sessions/replication-cap-quorums/01-what-sharding-breaks) recalls.

The prep page lists what to revise for each.

[Case study: video streaming](/sessions/video-streaming/) comes next: one full design, for recorded video and a live cricket match.
