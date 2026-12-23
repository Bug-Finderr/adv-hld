---
title: "Cheat sheet"
order: 3
---

# Cheat sheet

## What sharding still breaks

| Topic | Remember |
|---|---|
| Hot shard | Even data, uneven traffic: one key goes viral (an iPhone launch, a celebrity post). Hot reads: cache, read replicas. Hot writes: split the key into sub-keys and sum on read |
| Resharding | After a bad key, almost everything moves. Adding a server on a ring moves only the slices next to its points. Move data while it's in use: pause, read-only window, or copy then switch |
| Fan-out | A request that needs several shards waits for the slowest. It fails on one shard's outage only if it needs every answer |
| Cross-shard transaction | Naive run, retry and roll back leaves ambiguous states. 2PC prepares, then commits: waits on the slowest shard, holds locks while prepared, stuck if the coordinator dies |

## Picking a key

| Topic | Remember |
|---|---|
| Method | List the frequent requests, note the keys each carries, count the shards each candidate touches, name the rules that must hold under concurrency, price the copies, pick the simplest design. Choose the key first, then what to copy |
| Chat | One-to-one: user ID, with each user's shard keeping its own copy of every message. Large groups: conversation ID, plus a sidebar store keyed by user |
| Restaurants | City or zone ID, assuming customers only search their own city |
| Train booking | Train run: train ID plus the date it leaves its first station. One shard decides each seat with a conditional update. History fans out or uses a second store |
| Seat rule | Two confirmed bookings for the same run, seat and overlapping stretches can't both commit. A local transaction protects only its own shard's rows |

## Durability and replication

| Topic | Remember |
|---|---|
| Write-ahead log | Log records reach disk before the data pages they change. Under default settings a commit waits for that flush; after a crash the log is replayed. Its job is crash recovery |
| What survives | The log survives a power cut, not a lost disk or machine. Only a copy on another machine does. Sharding doesn't help: each row lives on one shard |
| Replication | Better odds, never a guarantee, plus more read capacity. Replicas spread reads, not writes. Real systems shard and replicate |
| Disk | N copies of everything: usable space is raw ÷ N, and every write is applied N times. Copies never add room |
| A cache | A partial copy, usually in RAM: more read capacity, no survival. Not a backup; write-through makes every write wait for both |
| Organising copies | Equal replicas behind a coordinator; leader-follower (once master-slave; the "primary" in [Caching and sharding](/sessions/caching-sharding/) is the leader); multi-leader. The database, not the app server, keeps copies in step |

## Stale reads, CAP and PACELC

| Topic | Remember |
|---|---|
| Stale read | Returns a value a newer write already replaced. Needs no failure, only copying in progress |
| Eventual | Once writes stop and copies can talk, all agree. No deadline |
| Immediate | Once a write is confirmed, every later read returns it or something newer, wherever it lands |
| Partition | Running servers that can't reach each other. Not a crash, though both look like silence |
| CAP | When messages can be lost, no system guarantees both C (every read acts as if there were one copy: linearizable, also called atomic or strong; about what clients see; not ACID's C) and A (every working server answers, no deadline, but waiting for the heal doesn't count). "Pick two of three" is shorthand; "CA" reverts to C or A when a partition comes. With no partition, C and A can both hold |
| CP / AP | What one operation or setup does during a partition: refuse or wait (CP), answer or accept locally (AP). Not a label for a whole company |
| Choosing C | The side that can't meet the write rule refuses: with majority confirmation, the side without the leader and a majority. Under leader plus all, one cut-off follower blocks every write. Reads elsewhere stay as fresh as the copying policy makes them |
| Writes on both sides | Needs multi-leader or no leader. A record changed on both sides conflicts after the heal: merge (counters, carts, sets), last write wins (drops one silently), or the business settles it. A seat or a last item can't merge: C |
| PACELC | If Partition: A or C. Else: Latency or C. With no partition freshness costs latency, not durability, and how much depends on where the waiting sits: all, a majority, reads, or across regions. Nearest-copy reads are the everyday L choice |
| PACELC labels | PA/EL: Dynamo, Cassandra, Riak by default. PC/EC: VoltDB/H-Store, Megastore, BigTable, HBase. PA/EC: MongoDB in 2012. PC/EL: PNUTS. A label fits one configuration |
| Per feature | Ask first whether the stale value is a problem. Likes, views, search: A and L. Money moves, seat or stock claims: C, as a conditional update on the leader. A stale balance screen misleads but can't overspend |
| Four situations | Copying in progress (pay latency?), partition (answer or refuse?), both sides taking writes (merge, or refuse on one side?), the world changing while you look (did looking reserve anything?) |

## Acknowledging writes

| Topic | Remember |
|---|---|
| The choice | Every policy sends the write to every follower; it only picks how many confirmations to wait for before "saved" |
| Leader only (asynchronous) | Fast writes, stale follower reads. An acked write is lost only if the leader's disk is gone or a follower without it takes over: a durability failure. Writes need a reachable leader and pause during failover |
| Leader plus one (semi-synchronous) | "Saved" means two copies, safe only if failover picks one that has it. Waits for the fastest follower. No reply means unknown: retry with the same request ID |
| Majority | Leader plus enough followers to make more than half: with three followers, the two fastest. Writes go on with a minority down |
| Leader plus all | Waits for the slowest follower; one down blocks every write. Fresh follower reads after "saved" only if acks mean applied, and a reader can still see 20, then 10, during the write. Real synchronous replication can wait for a subset or quorum |
| Acks | Received, on disk or applied: only applied changes that replica's reads |
| Other names | Master, slave: leader, follower. Write-all: leader plus all. Followers copying in batches on a timer: leader only, asynchronous. "No consistency": confirmed writes can be lost |

## Quorums

| Topic | Remember |
|---|---|
| Numbers | N: copies of one shard's data, leader included; "a leader and k replicas" is k + 1. With one shard's copy per server, servers = shards × N. Majority: floor(N/2) + 1. W: confirmations a write waits for (it still goes to all N). R: replies a read waits for |
| R + W > N | Every read shares at least R + W − N servers with every completed write. The reader keeps the newest version, not the majority value |
| Not promised | Overlap is not freshness. A write that failed partway can make two quorum reads disagree (read repair fixes it); racing writes and membership changes need more |
| Versions | Version numbers in write order, or timestamps. Drifting clocks can make an older write win |
| Tuning | Writes survive N − W down, reads N − R. Read-heavy: raise W. Write-heavy: raise R. Mixed: majority both ways |

## Leader election and Raft

| Topic | Remember |
|---|---|
| Who elects | The replicas themselves, not an app server or an engineer. The app only needs "who leads this shard?" |
| Coordination services | ZooKeeper or etcd often run the vote (HBase, Patroni for PostgreSQL). They are majority-voting groups themselves: etcd runs Raft, ZooKeeper a protocol called Zab |
| Odd sizes | 2k + 1 servers survive k failures. One more server raises the majority and survives no more; an even group split in half has no majority. About votes, not speed |
| Heartbeats | The leader sends them, followers reply. Silence past the election timeout makes a follower a candidate |
| Timeouts | Random so one follower usually moves first: the board says 100 to 200 ms, the Raft paper 150 to 300 ms, drawn again every election. Split votes become rare, not impossible |
| Winning | New term, vote for self, ask the rest. One vote per term, so a candidate refuses rivals; a refusal doesn't spend it; a new term frees every vote. Count each voter once; a majority of all N, dead leader included: 3 of 5. Done at a majority. A returning leader sees the later term and becomes a follower |
| Vote check | Refuse a candidate whose log is behind: later last term wins at any length, then the higher last index; a tie gets a yes. No clocks |
| Commit | Answer "done" only after a majority of servers store the entry. The commit and vote majorities overlap, so a voter holding the entry refuses a candidate without it. A leader counts copies only for its own term's entries (the paper's Figure 8) |
| Log repair | New leader sends entries with the previous index and term; followers drop conflicting uncommitted entries and append. Repair never overwrites a committed entry |
| Consensus | A group agreeing with no outside judge while some fail. Election, log replication and safety is Raft's split; Paxos agrees on a single value |
