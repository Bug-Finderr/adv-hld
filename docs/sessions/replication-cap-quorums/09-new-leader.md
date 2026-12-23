---
title: "Who picks the new leader when the old one crashes?"

actors: [app, {id: leader, label: "Leader", icon: db}, {id: f1, label: "Follower 1", icon: db}, {id: f2, label: "Follower 2", icon: db}, {id: f3, label: "Follower 3", icon: db}, {id: f4, label: "Follower 4", icon: db}]
focus: leader
---

:::: beat
The class's example is a bank's account data. It is one **shard**, one slice of a database that was split across machines, and five servers each hold a copy of it, a **replica**. One replica is the **leader**, the only copy that takes writes. The other four are **followers**: they copy the leader's changes and serve reads. All five show a balance of ₹1,000.

One **transaction**, a group of changes that happen together or not at all, arrives with two requests: deposit ₹500, withdraw ₹200. The leader runs it, gets ₹1,300 and sends the change to all four followers. Follower 1 saves it and confirms. Under the leader-plus-one policy from [How many replicas should confirm a write?](/sessions/replication-cap-quorums/07-confirm-a-write), one confirmation is enough, so the leader tells the app "done". The copies to the other three haven't landed: those followers are slow or the messages failed, and the leader still owes them a retry. Then the leader crashes, and none of the three ever gets the change.

::: fig
```seq
app -> leader: +₹500, −₹200
leader -> leader: ₹1,000 becomes ₹1,300
leader -> f1: copy the change
leader -> f2: copy the change
leader -> f3: copy the change
leader -> f4: copy the change
f1 --> leader: saved
leader --> app: done
note f2,f4: not saved yet; retry owed
bad leader: crashes
```
:::

::: predict
The app has been told "done". Who should choose the next leader: the app server, an engineer on call, or the followers? And who finishes sending ₹1,300 to the three followers that lack it?
:::
::::

## What the crash leaves unfinished

:::: beat
Freeze the five servers at the moment the leader dies.

::: fig Right after the crash
| Server | Balance | Has the transaction? |
|---|---|---|
| Leader | ₹1,300 | Yes, but it is down |
| Follower 1 | ₹1,300 | Yes |
| Follower 2 | ₹1,000 | No |
| Follower 3 | ₹1,000 | No |
| Follower 4 | ₹1,000 | No |
:::
::::

:::: beat
Two jobs belonged to the leader alone. It accepted every write for this shard, and it kept re-sending each change to any follower that hadn't confirmed it, for as long as that took. The lecturer put the second one plainly: "the person who is supposed to do the retry is now dead."

Nobody else picks it up. The app heard "done", so it has nothing to retry. Follower 1 holds the change, but followers only receive; they don't copy to each other. Until a new leader exists, writes to this shard have nowhere to go and three copies stay missing. Both jobs pass to whoever leads next, which is why the choice matters.

::: fig
<Board src="/boards/L06/leader-crash-balances.jpg" at="2:22:40" caption="The leader, crossed out, computed 1,000 + 500 − 200 = 1,300 and answered after the first follower's reply (white arrow). That follower shows 1,300; the other three still show 1,000." />
:::
::::

## Who gets to choose?

Students suggested promoting the server with the latest data. The lecturer asked who "we" is: the app server, a DevOps engineer, a site reliability engineer?

:::: beat
**Not an app server.** This group of five is one shard of many, and in front of all of them sit many app servers. App servers are **stateless**: no request depends on something one particular server remembers, so any of them can serve any request ([WebRTC, scaling and consistent hashing](/sessions/scaling-consistent-hashing/)). They don't share a view of the shard: one may still reach Follower 1 while another can't. If each picked a leader on its own, two could pick different followers, and the shard would have two leaders. To prevent that, the app servers would need their own way to agree, which is the problem we started with.

**Not an engineer on call.** Paging a person takes minutes. Every second without a leader, writes to this shard fail and real users wait.

**The replicas themselves.** The app needs one answer: who leads this shard now? Whether the shard picks by democracy, aristocracy or bureaucracy, the lecturer said, the app doesn't care.

::: fig
<Board src="/boards/L06/one-shard-many-apps.jpg" at="2:24:10" caption="Top: the whole database ABC copied. Below: ABC split into shards A, B and C, each copied. The green circle marks one shard's group of replicas; the green boxes above are the many app servers that query it." />
:::
::::

So the replicas hold an election, with a catch the lecturer stressed: there is no election commission. Nobody outside runs the vote, counts ballots or announces the winner. Each server is independent, may crash at any moment, and knows only the messages it receives.

This is why the class preferred **leader-follower** to the older name master-slave. The leader is elected and can lose the job. When the old leader comes back, it rejoins as a follower.

Many systems hand the vote to a **coordination service** such as ZooKeeper or etcd, a small replicated store whose job is to agree on facts like "who leads this shard". Servers that want to lead race to claim one record there, and the winner leads for as long as it keeps renewing its claim. That moves the election without removing it: the service is itself a group of servers that elect their own leader and agree on every update by majority, using Raft in etcd and a protocol called Zab in ZooKeeper.

::: fold Who runs the vote in real databases? | MongoDB, PostgreSQL, HBase
A MongoDB replica set holds the election among its own members after 10 seconds, by default, without hearing from the primary, its name for the leader ([replica set elections](https://www.mongodb.com/docs/manual/core/replica-set-elections/)). PostgreSQL holds none: its docs say it "does not provide the system software required to identify a failure on the primary and notify the standby database server" ([failover](https://www.postgresql.org/docs/current/warm-standby-failover.html)). Tools such as [Patroni](https://github.com/patroni/patroni) add failover by keeping a leader lock in etcd, ZooKeeper or Consul. HBase runs backup masters beside the active one, and if the active master loses its lease in ZooKeeper, the others "jostle to take over the Master role" ([HBase book](https://hbase.apache.org/book.html)).

ZooKeeper's own recipe: each candidate creates a numbered entry that disappears if its session dies, and the lowest number leads ([leader election recipe](https://zookeeper.apache.org/doc/r3.9.3/recipes.html#sc_leaderElection)). An outside store looks like an election commission, but [etcd](https://github.com/etcd-io/etcd) agrees using Raft, the algorithm this unit builds up to. The outside judge moves the same problem one layer down.
:::

## How followers notice the silence

:::: beat
The lecturer named the class's scheme **Raft**. While it is alive, the leader sends every follower a **heartbeat** at a regular interval: a small message that says "I'm still the leader". Each follower replies. Followers send no heartbeats of their own ("slaves are not sending their heartbeat", in the lecturer's words); their replies tell the leader who is reachable. In Raft the heartbeat is simply the leader's usual "copy these changes" message, sent empty.

Each follower runs a timer, its **election timeout**. The follower restarts it whenever a message from the current leader arrives, a heartbeat or a batch of changes, and whenever it gives its vote to a candidate. If the timer runs out with no word from the leader, the follower assumes the leader is gone and becomes a **candidate**: a server asking the others to make it leader.

Silence doesn't prove a crash. A leader that is slow, or cut off by the network, looks the same from a follower's side, as in [Why can't replicas be fresh, fast and always answering?](/sessions/replication-cap-quorums/05-fresh-fast-available) So an election has to stay safe even if the old leader is still alive somewhere.

::: fig
```seq
leader -> f1: heartbeat
f1 --> leader: ok
leader -> f2: heartbeat
f2 --> leader: ok
bad leader: crashes
note f1,f4: no heartbeat; timers run
f2 -> f2: timer out, candidate
```
:::
::::

The candidate asks for votes with a **remote procedure call (RPC)**: code on one machine calls a function that runs on another, as if it were local, such as `requestVote(candidate)`. Raft's core needs only two such calls: one to ask for a vote, and one for the leader to copy changes, which doubles as the heartbeat.

::: fold RPC against REST, where RPC leaks, and gRPC | REST, timeouts, Protocol Buffers, HTTP/2
A student asked what RPC means, and the lecturer compared it with a hand-written call to a REST API, the usual style of web API: the caller builds each request itself (URL, method, headers, a body) and parses the reply. With RPC you call a function and get a result back, and code generated from a definition of the functions does the packing and sending.

The function call is an illusion, and it leaks. The arguments are still **serialized**, turned into bytes, and still cross the network, and the call can time out with no answer. A timeout doesn't say whether the request or only the reply was lost. Raft re-sends any RPC that gets no reply, and its RPCs are safe to receive twice.

**gRPC** is the RPC framework the lecturer named, Google's open-source one. It encodes messages with Protocol Buffers by default, a compact binary format, can carry others such as JSON, and normally runs over HTTP/2 ([gRPC introduction](https://grpc.io/docs/what-is-grpc/introduction/), [FAQ](https://grpc.io/docs/what-is-grpc/faq/)). So gRPC hides HTTP rather than replacing it: the saving over a hand-written REST call is the generated code and the compact encoding, not escaping the network.
:::

## Winning a vote

:::: beat
Raft numbers its elections: each one starts a new **term**, and a term has at most one leader. The crashed leader led term 1. A candidate:

1. Moves to the next term, here term 2.
2. Votes for itself.
3. Asks every other server for its vote in term 2.

Each server casts **at most one vote per term** and records it on disk, so a restart can't make it vote twice. It gives that vote to the first candidate that asks, unless a check from [Can a follower that missed a confirmed write become leader?](/sessions/replication-cap-quorums/10-missed-write) makes it refuse; a refusal doesn't use up the vote. A candidate has already spent its vote on itself, so it refuses every rival in its term.

A candidate wins with votes from a **majority of every server in the group, the dead leader included**: 3 of 5, its own vote plus two. The lecturer said it as x/2 + 1 for x servers, with the division rounded down; [How many replicas must a read ask to see the latest write?](/sessions/replication-cap-quorums/08-read-quorums) works through majorities. Two candidates can't both collect 3 of the same 5 votes in one term, because that takes 6 votes and each server has one. Counting only the servers a candidate can reach would break this: a network split leaving Followers 1 and 2 on one side and 3 and 4 on the other would let each side elect its own leader.

The candidate counts servers that said yes, not replies. Raft re-sends a request that got no answer, and a voter that already said yes in this term says yes again, so a repeat adds no vote. Once a majority has said yes, the candidate leads, and more votes for that term add nothing. It sends heartbeats at once, restarting the followers' timers to head off new elections.

**Why groups have an odd size.** A group of 2k + 1 servers survives k failures: 3 survive 1, 5 survive 2. Adding one to make the count even raises the majority, so the group survives no more failures: 4 servers need 3 votes and still survive only 1 ([ZooKeeper admin guide](https://zookeeper.apache.org/doc/r3.9.3/zookeeperAdmin.html)). An even group can also split exactly in half, leaving neither side a majority, so nobody can lead; an odd group split in two always leaves one side with more than half ([etcd FAQ](https://etcd.io/docs/v3.5/faq/#why-an-odd-number-of-cluster-members)). The odd size is about votes, not speed: on its own it doesn't make reads or writes faster.

::: fig
```mermaid
stateDiagram-v2
  [*] --> Follower
  Follower --> Candidate: timer runs out
  Candidate --> Leader: majority votes yes
  Candidate --> Follower: hears a leader
  Candidate --> Candidate: split vote
  Leader --> Follower: sees later term
```
:::
::::

> In Raft the replicas elect their own leader, and a winner needs votes from a majority of all of them, so one term can never have two leaders.

**The old leader comes back.** Every message carries its sender's term, and two rules use it:

- A server that sees a later term takes it, and if it was leading or campaigning, it becomes a follower.
- A server refuses messages from an earlier term.

A crashed leader restarts as a follower, and the new leader's first message moves it to term 2. A leader that was only cut off by the network never stopped, so it still believes it leads term 1. Once a majority is in term 2, it can't get a majority to accept anything, and the first term-2 message it hears demotes it.

## Why the timeouts are random

:::: beat
What if several followers' timers run out at the same moment? Each becomes a candidate in term 2 and votes for itself, and the remaining votes can divide between them. That is a **split vote**: nobody reaches 3, the term ends without a leader, and they try again in term 3, where every vote is unspent again. The lecturer called it "a legit problem". In the slice, Followers 1 and 4 stand together and split the four live votes 2 to 2.

::: fig
```seq
note f1,f4: both time out together
f1 -> f1: term 2, vote for self
f4 -> f4: term 2, vote for self
f1 -> f2: vote for me?
f2 --> f1: yes
f4 -> f3: vote for me?
f3 --> f4: yes
f1 -> f3: vote for me?
f3 --> f1: no, already voted
bad f1,f4: 2 votes each, no leader
```
:::
::::

:::: beat
The fix is to make the timers differ. Each follower picks its election timeout at random from a range. The class's board gives 100 to 200 milliseconds, and the lecturer's examples were 100, 170 and 200 ms. The Raft paper's example range is 150 to 300 ms. Usually one timer fires well before the rest, and that follower collects its votes and sends heartbeats before anyone else's timer runs out.

Two corrections. In Raft, a candidate picks a new random timeout at the start of every election, so two servers that tied once are unlikely to tie again ([Raft paper](https://raft.github.io/raft.pdf), section 5.2); the lecturer said each server keeps its value for life. And randomness makes split votes rare, not impossible: the lecturer's "at a time only one of them stands" is the usual case, not a guarantee.

::: fig
<Board src="/boards/L06/election-timeouts.jpg" at="2:32:50" caption="The board's range, 100 to 200 ms, top left; two followers marked 170 and 200. The orange arcs are one follower asking the others for votes. Top right: RPC, remote procedure call, likened to a function call." />
:::
::::

::: fold How long should the timeout be? | etcd, MongoDB, Raft paper
Too short, and a leader that is slow for a moment triggers a needless election. Too long, and after a real crash the shard waits that long for a leader: writes stall for roughly one election timeout. The Raft paper asks for a timeout far longer than the time to message every server and hear back, and far shorter than the usual time between server failures, and expects 10 to 500 ms (section 5.6). Production defaults are slower: etcd, a store built on Raft, uses a 100 ms heartbeat and a 1,000 ms election timeout ([etcd tuning](https://etcd.io/docs/v3.5/tuning/)), and MongoDB waits 10 seconds.
:::

## Back to the ₹1,300

Say Follower 2 drew 100 ms, Follower 1 150 ms, Follower 3 170 ms and Follower 4 200 ms. Follower 2's timer fires first: it starts term 2, votes for itself and asks the others. Under the rules so far, the first candidate to ask usually wins. But Follower 2 lacks the transaction the app was told is done. Can it still win? That is [Can a follower that missed a confirmed write become leader?](/sessions/replication-cap-quorums/10-missed-write)

::: check Every follower uses the same fixed 150 ms timeout, and all four heard the leader's last heartbeat at the same moment. The leader crashes. What happens, and what does Raft do differently?
All four timers run out together. Each follower becomes a candidate in term 2 and votes for itself, so every vote is spent and nobody reaches 3 of 5. The term ends with no leader, and with identical timers the next try can tie the same way. Raft draws each timeout at random from a range and draws again at every election, so one follower almost always asks first and wins.
:::

::: check The old leader wasn't dead: its network was cut for two seconds, and meanwhile Follower 3 won term 2. The old leader reconnects and sends a heartbeat for term 1. What happens?
The followers see term 1, earlier than their own term 2, and refuse it. Their replies carry term 2. The old leader sees a later term, takes term 2 and becomes a follower of Follower 3. This is the leader-follower point: leadership is held for a term and can be lost.
:::

::: check The leader and two followers crash together, leaving two followers running. Can they elect a leader?
No. A winner needs 3 of the 5 configured servers, and only 2 are up. The shard takes no writes until one more server returns. A group of five survives any two failures, not three; that is the price of never electing two leaders in one term.
:::
