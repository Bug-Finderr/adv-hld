---
title: "Go deeper"
order: 4
---

# Go deeper

## Durability

- [Write-ahead logging (PostgreSQL)](https://www.postgresql.org/docs/current/wal-intro.html): one page on why a database logs a change before writing the data it changes, and how it recovers from that log after a crash.

## CAP and PACELC

- [CAP Twelve Years Later, Eric Brewer (2012)](https://www.infoq.com/articles/cap-twelve-years-later-how-the-rules-have-changed/): the person who first stated CAP explains why "pick two of three" was always misleading, and how to decide what each operation does during a partition.
- [Please stop calling databases CP or AP, Martin Kleppmann](https://martin.kleppmann.com/2015/05/11/please-stop-calling-databases-cp-or-ap.html): why "this database is AP" is too blunt, and what the C in CAP really means. Short and clear.
- [Consistency Tradeoffs in Modern Distributed Database System Design, Daniel Abadi (2012)](https://www.cs.umd.edu/~abadi/papers/abadi-pacelc.pdf): the original PACELC article, with real databases classified. The section that states PACELC is the part to read.

## Replication and quorums

- [Synchronous replication (PostgreSQL)](https://www.postgresql.org/docs/current/warm-standby.html#SYNCHRONOUS-REPLICATION): how a real leader waits for a chosen number of standbys, and what each `synchronous_commit` level actually waits for.
- [Cassandra: Dynamo architecture](https://cassandra.apache.org/doc/latest/cassandra/architecture/dynamo.html): how a database with no leader implements the replication factor, tunable consistency levels and R + W > N.
- [Cassandra: read repair](https://cassandra.apache.org/doc/latest/cassandra/managing/operating/read_repair.html): what happens when a quorum read finds replicas that disagree, with the example of two quorum reads returning different values after a write that failed partway.

## Raft

- [Raft consensus algorithm site](https://raft.github.io/): an in-browser Raft cluster where you can kill the leader and watch an election, plus the original paper. The best way to make the last two units click.
- [In Search of an Understandable Consensus Algorithm, the Raft paper](https://raft.github.io/raft.pdf): read section 5.3 for log replication, how a new leader repairs every follower's log, and section 5.4 for safety: the vote check, why a leader counts copies only for its own term's entries (Figure 8) and the proof that committed entries survive. Figure 2 fits the core rules on one page.
