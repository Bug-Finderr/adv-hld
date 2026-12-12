---
title: Replication, CAP and quorums
description: What breaks once you shard, how to pick a shard key from the queries, why replicas go stale, CAP and PACELC, quorums, and how a leader is replaced with Raft.
outline: [2, 2]
---

# Session 6: Replication, CAP and quorums

**10 Dec 2026 · about 60 minutes of reading**

**You'll be able to**

- Name the four problems sharding creates (hot shards, resharding, fan-out, cross-shard transactions) and spot them in a design.
- Pick a sharding key by listing the queries first, and spot the key that breaks seat booking.
- Decide, feature by feature, whether a system should stay consistent or stay available during a network partition, and what it trades when there is no partition.
- Check whether a read quorum and a write quorum must overlap (R + W > N) and tune them for a read-heavy or write-heavy system.
- Explain how followers elect a new leader when the old one dies, and why Raft only acknowledges a write after a majority has it.

**The story so far**

[Session 5](./05-caching-sharding) split Bitebuddy's database into shards and judged sharding keys with the banking example (user ID beat account ID, because one customer can own several accounts and listing them should not touch several shards). That solved "the data does not fit on one machine". This session asks what sharding breaks, then adds the second tool every large database uses: **replication**, keeping several copies of the same data. Copies bring the hardest question in distributed systems: when copies disagree, which one do you trust, and what do you give up to keep them in agreement? It builds on consistent hashing from [Session 4](./04-hld-fundamentals-2) and on "the network will fail" from [Session 1](./01-network-fundamentals).

## What breaks once you shard?

Bitebuddy shards its orders database by restaurant. Load is even across four shards for months. Then, during a cricket final, one biryani place runs a half-price deal, it trends on social media, and one shard starts timing out while the other three sit idle.

::: tip Predict first
You picked a good key: high cardinality, even spread, present in almost every query. Can a shard still get overloaded? What changed?
:::

The lecture opened with a rule from earlier sessions: **every solution brings its own problems.** Sharding solves scale. It brings four new problems, even when you chose the key carefully.

### 1. Hot shards

A **hot shard** is a shard that suddenly gets far more traffic than the others. The key was fine; the world changed. A new iPhone launches and one product gets most of the e-commerce traffic. A celebrity with millions of followers posts, and the shard holding their data gets a stampede of reads. This is often called the **celebrity problem**. Reads usually spike, and sometimes writes too.

```mermaid
flowchart LR
  subgraph Before["Normal evening"]
    R1["Router"] --> A1["Shard 1: 25%"]
    R1 --> B1["Shard 2: 25%"]
    R1 --> C1["Shard 3: 25%"]
    R1 --> D1["Shard 4: 25%"]
  end
  subgraph After["Deal goes viral"]
    R2["Router"] --> A2["Shard 1: 8%"]
    R2 ==> B2["Shard 2: 76% HOT"]
    R2 --> C2["Shard 3: 8%"]
    R2 --> D2["Shard 4: 8%"]
  end
```

<Board src="/boards/L06/hot-shard.jpg" at="0:07:40" caption="Top: requests spread evenly across four shards. Bottom: the same shards after one key goes viral; the bundle of arrows into the second shard is the hot shard." />

The lecture's main fix comes later in this session: give the hot shard **replicas** (copies) so its reads spread over several machines. Two other common fixes, not covered in class: cache the hot item in front of the database ([Session 5](./05-caching-sharding)), or split a known hot key into several sub-keys.

### 2. Resharding

**Resharding** means moving data between shards. You need it in two cases:

- **You picked a bad key** (low cardinality, missing from many queries, or a value that changes). You pick a better key and must redistribute everything.
- **You add servers.** This is the normal case. Even with consistent hashing and virtual nodes ([Session 4](./04-hld-fundamentals-2)), a new server takes over slices of the ring, and those slices must be copied from their old owners.

The hard part is that migration happens while live reads and writes keep arriving. A row might be half-copied when a write for it lands on the old owner. You either pause some requests, mark parts of the system read-only for a while, or build careful copy-then-switch logic. Which one depends on what the product can tolerate.

### 3. Fan-out queries

A **fan-out** (or scatter-gather) query needs data from several shards, sometimes all of them. Session 5 showed it with "My orders" when orders are sharded by `order_id`. Even with the best key, some queries will fan out. A fan-out query is as slow as its slowest shard, needs more network calls and acknowledgements, and fails if any shard fails, so retries add more time.

### 4. Cross-shard transactions

A **transaction** is a group of queries that must all happen or none happen; if one fails, the others are rolled back. One database machine gives you this for free. When the rows live on two shards (Bitebuddy: create the order on the orders shard, debit the wallet on the wallet shard), you need a way to commit across shards, most commonly **two-phase commit (2PC)**, and that means high latency.

The lecture showed why the naive approach is dangerous: run the query on each shard, and if one fails, retry it and roll back the other. The rollback is another network call whose acknowledgement can get lost, and meanwhile the retry might succeed. The two shards can end up disagreeing. **2PC prevents that by asking every shard to prepare first and only committing once all of them have promised they can.** If any shard refuses, the coordinator tells all of them to abort. The price is waiting: two rounds of messages, each as slow as the slowest shard, and a prepared shard holds its locks until it hears the decision.

```mermaid
sequenceDiagram
  participant C as Coordinator
  participant O as Orders shard
  participant W as Wallet shard
  C->>O: Prepare order 981
  C->>W: Prepare debit 450 rupees
  O-->>C: Ready
  W-->>C: Ready
  Note over C: Waits for the slower of the two
  C->>O: Commit
  C->>W: Commit
  O-->>C: Done
  W-->>C: Done
```

**Worked example.** Say one round trip to a shard takes roughly 5 ms. A single-shard transaction costs about one round trip, 5 ms. 2PC needs two rounds (prepare, then commit), each waiting for the slowest participant: at least 10 ms. If one shard takes 40 ms per round trip, both rounds wait for it: 80 ms or more. One retry adds another round.

::: warning The lecturer simplified this
The lecture described 2PC as "run on both, retry and roll back on failure", which is the naive approach above. Real 2PC first asks every shard to *prepare* (lock and promise it can commit) and only then sends *commit*. Its weak spot is different: if the coordinator dies between the phases, prepared shards are stuck holding locks until it recovers. [Session 9](./09-sharding-distributed-transactions) covers it properly.
:::

::: details Check yourself: Your key has high cardinality and even spread, yet one shard is at 90% CPU. What is happening, and what is the lecture's fix?
A hot shard: one key's traffic spiked (a viral restaurant, a celebrity). Give that shard read replicas so its reads spread across several copies. Caching the hot item also helps.
:::

::: details Check yourself: You add a fifth server to a consistent-hash ring with virtual nodes. Does any data move?
Yes. Virtual nodes spread the new server's share across many small slices taken from all existing servers, so each loses a little, but those slices still have to be copied while traffic keeps flowing. Consistent hashing reduces how much moves; it does not make it zero (Session 4).
:::

::: details Check yourself: Why does a fan-out query get worse as you add shards?
More shards means more parallel calls, and the query waits for the slowest one. The chance that at least one is slow or fails grows with every shard you add.
:::

<Done id="L06-u1" />

## How do you pick a shard key from the queries?

Bitebuddy adds in-app chat between a customer and their delivery partner. Chat history is growing fast and needs sharding. Should it be sharded by user or by conversation?

::: tip Predict first
A chat app has two screens: your list of conversations, and one open conversation. Which key, user or conversation, keeps each screen on one shard?
:::

**Pick the key by listing the queries first, then choosing the key that keeps the common ones on one shard.** The lecture worked through four apps.

### One-to-one chat (WhatsApp-style): shard by user

A one-to-one chat app has two screens:

1. **The conversation list**: everyone you chat with, plus the latest message from each.
2. **One open chat**: all messages in that conversation.

If you shard by `conversation_id`, opening one chat hits one shard, but the conversation list must gather from every shard your conversations live on: a fan-out on the app's home screen. If you shard by `user_id`, both screens for a user live on one shard.

The cost: A and B may live on different shards. Every message is stored twice, once on A's shard and once on B's. Writing to two shards is manageable for a pair of users.

### Group chat (Slack-style): shard by conversation

Now the main use case is large groups with hundreds of members. Sharded by user, a 300-person group leaves two bad options. Copy every message to each member's shard (up to 300 writes per message, though opening the group then reads only your own shard), or store each message once under its sender (one write, but opening the group gathers from every member's shard). Either way one of the two common actions fans out. So **shard by `conversation_id`** (the group): each group's messages live once, on one shard, and both sending and opening touch only that shard.

But the sidebar (all my groups plus their latest activity) now fans out. The lecture's answer: serve it from a second store optimised just for that view. The lecturer read this design off Slack's behaviour: the sidebar and the open channel load separately, and sometimes the sidebar shows a new message that the channel view only shows after a refresh, which suggests two data sources updated at different times. That is an inference from the UI, not Slack's published architecture.

```mermaid
flowchart LR
  subgraph WA["One-to-one chat: key = user_id"]
    UA["Shard of user A"] --- M1["copy of each A-B message"]
    UB["Shard of user B"] --- M2["copy of each A-B message"]
  end
  subgraph SL["Group chat: key = conversation_id"]
    G1["Shard of group 1"] --- M3["all group 1 messages, once"]
    SB["Sidebar store"] --- M4["latest activity per user"]
  end
```

### Restaurant data: shard by city or zone

For Bitebuddy's restaurant catalogue across the world, the lecture's answer was **city or zone ID**, because customers search and filter within their city and never browse another city's restaurants. (Customer accounts are a different database with a different key.) Restaurants alone are not many, but restaurants times dishes times options is large.

::: details Check yourself: A Bitebuddy restaurant chain wants a dashboard of all its outlets across 40 cities. Restaurants are sharded by city. What kind of query is that, and is it a problem?
A fan-out across up to 40 shards. It is acceptable if it is a rare, internal dashboard; you would not shard the whole catalogue around it. If it became common, you would build a separate store for it, like Slack's sidebar.
:::

::: details Check yourself: In WhatsApp-style sharding by user, A sends B a message. How many shards are written, and what does that remind you of?
Up to two: A's shard and B's. Writing the same fact in two places is the dual-write problem from the caching units in Session 5; if one write fails, the copies disagree.
:::

<Done id="L06-u2" />

## Why would IRCTC sell the same seat twice?

IRCTC (Indian Railways' booking site) has three main queries: search trains, book a ticket, and see your booking history. A student suggested sharding by `user_id` so booking history never fans out.

::: tip Predict first
With bookings sharded by user, where does the train and seat data go? What happens when two users on different shards book at the same moment?
:::

First, keys that do not work: a **trip ID or booking ID** only exists after you book, so "search trains" and "book ticket" have no key to route by. That is the same trap as the transaction ID in the banking example from Session 5.

The `user_id` plan looks good at first. Train data is small and rarely changes: the lecture put it at roughly 25,000 to 30,000 trains, updated mostly by the railway budget or emergencies. So copy the whole train table into every user shard. Search hits one shard, booking history hits one shard, and booking writes to the user's own shard.

```mermaid
flowchart LR
  B["User B books seat 42"] --> S1["Shard 1: users A, B + train copy"]
  T["User T books seat 42"] --> S2["Shard 2: users T, P + train copy"]
  S1 --> X["Seat 42 sold"]
  S2 --> Y["Seat 42 sold again"]
```

The bug: **the same seat on the same train, route and date now exists on every shard.** User B books seat 42 through shard 1, user T books seat 42 through shard 2, and neither shard knows about the other. With 3 shards, a seat can be sold up to 3 times. Preventing it needs a cross-shard transaction on every booking: slow and hard.

<Board src="/boards/L06/irctc-double-booking.jpg" at="0:38:10" caption="Users B and T land on different shards, each holding a copy of the train data. The same seat is circled in two shards' seat maps, joined by the red arrow: a double booking." />

The fix: shard by `train_id` (or train plus route plus date). All bookings for one train run live on one shard, so a normal single-machine transaction can lock the seat row, or use a conditional update ("mark seat 42 booked only if it is still free"), and the second booking fails. This is the same concurrency problem as BookMyShow seat booking. Booking history now fans out across trains, but it is a rarer query than search and book, and you can serve it from a separate store.

```mermaid
flowchart LR
  B2["User B books seat 42"] --> TS["Shard for train 12951 on 12 Dec"]
  T2["User T books seat 42"] --> TS
  TS --> OK["One transaction: B gets it, T is told sold out"]
```

**For Bitebuddy:** a "100 meals at 1 rupee" flash deal has the same shape. The deal's stock counter must live on exactly one shard.

::: warning Homework from the lecture
How would you shard **product data in e-commerce**? Queries: search, add to cart, buy (stock goes down), and sellers adding stock (stock goes up). Can every one avoid fan-out, or is fan-out unavoidable for some? Hint: think about which of those queries must be strictly correct, and whether search needs to hit the same store as buying.
:::

::: details Check yourself: Why is booking ID a bad shard key for IRCTC, and which Session 5 example failed the same way?
It does not exist until after the booking, so "search trains" and "book ticket" have nothing to route by. The banking example's transaction ID failed for the same reason: "make a transaction" has no transaction ID yet.
:::

::: details Check yourself: The train table is copied to every shard. Which part of it is safe to copy and which is not?
The static parts (train number, route, timings) are safe: they rarely change, so stale copies are harmless. Seat availability is not: it changes every second and must have a single owner, or the same seat is sold more than once.
:::

<Done id="L06-u3" />

## What happens when the whole server is destroyed?

Bitebuddy's orders shard 3 runs on one machine. Its disk dies at 9 PM on a Saturday.

::: tip Predict first
The database flushes every committed write to disk before saying "done". Is the data safe now?
:::

**ACID** names the four guarantees a database transaction gives: atomicity, consistency, isolation and durability. The **D** is **durability**: once a transaction is committed, it survives a power cut. Databases do reads and writes in RAM for speed, then **flush** them (copy them from RAM to disk) later. Before acknowledging a commit, they make sure the change can be recovered after a restart.

The tool for this is the **write-ahead log (WAL)**: a file where every change is recorded before it is applied. The lecture described it as the log used to roll back failed transactions. Its main job is crash recovery: only the log has to be flushed to disk at commit; the table files themselves (the **data pages**) can be written later, because any missing change can be replayed from the log ([PostgreSQL docs](https://www.postgresql.org/docs/current/wal-intro.html)).

**Worked example**, from the board: a = 10, and an update sets it to 50.

| Moment | RAM | Data page on disk | WAL on disk |
|---|---|---|---|
| Before the update | a = 10 | a = 10 | nothing new |
| Committed, "done" sent | a = 50 | a = 10 (not flushed yet) | "a = 50" |
| Power cut, restart | empty, then a = 50 | a = 10, then 50 after replay | "a = 50" |

But the WAL lives on the same machine. If the machine is destroyed, the data and the log go with it. Machines do get destroyed: the lecture mentioned a data centre lost to an attack during a war, and earthquakes, floods, fires and plain disk failure do the same. Sharding does nothing here; each row still lives in one place.

### Replication: keep copies

**Replication** means keeping the same data on several machines. It buys two things:

1. **More durability.** Not a guarantee (all 100 copies could burn), but far better odds.
2. **More read capacity.** Reads can go to any copy, which is exactly the fix for a hot shard.

Sharding vs replication is not a choice. **They solve different problems, and real systems do both: shard the data, then replicate each shard.**

```mermaid
flowchart TB
  ALL["Orders: A, B, C"] --> SA["Shard A"]
  ALL --> SB["Shard B"]
  ALL --> SC["Shard C"]
  SA --> SA1["Copy 1 of A"]
  SA --> SA2["Copy 2 of A"]
  SB --> SB1["Copy 1 of B"]
  SB --> SB2["Copy 2 of B"]
  SC --> SC1["Copy 1 of C"]
  SC --> SC2["Copy 2 of C"]
```

<Board src="/boards/L06/shard-plus-replicate.jpg" at="0:48:10" caption="Top row: sharding splits ABC into A, B and C. Middle row: replication copies ABC whole. Bottom row: both together, each shard with its own replica." />

| | Sharding | Replication |
|---|---|---|
| What it does | Splits data across machines | Copies the same data to several machines |
| Solves | Data too big for one machine; spreads reads and writes for *different* keys | Losing a machine; spreads reads of the *same* data, even one hot key |
| Each row lives on | One shard | Every replica of its shard |
| New problem | Hot shards, fan-out, cross-shard transactions | Keeping copies in sync |

### Who keeps the copies in sync?

Not the application server: it already runs all the business logic and talks to many shards. **The database servers own it.** Three ways to organise them:

- **Leader-follower** (formerly called master-slave): one server takes all writes and passes them on; reads go to any copy. Most common and easiest; the rest of this session uses it.
- **Leaderless**: all servers are equal and a coordinator node forwards reads and writes to several of them.
- **Multi-leader**: several servers accept writes. Both of these come in later sessions.

::: details Check yourself: Why does sharding alone not make data durable?
Each row still lives on exactly one machine. If that machine is destroyed, its data and its write-ahead log are gone together.
:::

::: details Check yourself: A hot shard's CPU is maxed by reads. Does adding more shards or adding replicas help more?
Replicas. The hot key stays on one shard no matter how many shards you add; replicas let you spread that key's reads across several copies.
:::

::: details Check yourself: Session 5's write-back cache holds recent writes only in RAM and flushes them later. What does it risk, and does replicating the database fix that?
A crash loses the writes not yet flushed, which is why write-back is only for data you can afford to lose. Replicating the database does not help: those writes never reached the database. Replication protects what the database already has.
:::

<Done id="L06-u4" />

## Does a stale read matter, and what if the network splits?

Bitebuddy's wallet shard has three replicas. A customer tops up, so the balance changes from 10 to 20 on one replica. A read lands on another replica a moment later and returns 10.

::: tip Predict first
Is that a bug? Would your answer change if the number were "people who ordered this dish today"?
:::

Writing to one replica and copying later means **stale reads** until the copies catch up. Writing to every replica and waiting for all of them to confirm is slow: 3 replicas is slow, 10 is much slower. (The lecture called this 2PC across the replicas. Replicas of one shard are usually kept in step by a leader or a quorum instead, which the rest of this session covers.)

### First ask whether it is a problem

**Before solving stale data, decide whether stale data actually matters for this feature.** The lecture called this probably the most important idea of the session.

- Instagram likes, reel views, live viewers on a cricket stream: nobody can tell 17.5K from 17,512. **Eventual consistency** is fine: once updates stop and the replicas can talk, the copies end up agreeing. It promises no deadline; usually it is milliseconds, but during a long partition it can be hours.
- Bank balance, stock trading: showing an old balance after a transfer is unacceptable. You need **immediate (strong) consistency**: every read sees the latest write.
- Trend analytics: you may not need consistency at all. You can sample, batch, even lose some events.

Strong consistency costs latency (wait for other copies to confirm). Eventual consistency is cheap (write one, sync in the background).

### Now cut a cable

In leader-follower, the leader takes the write a = 20 and sends it to two followers. The network link to follower 2 breaks. Follower 2 is running fine; it just cannot hear the leader. This is a **network partition**: servers are up but cannot reach each other.

```mermaid
flowchart LR
  W["Write a = 20"] --> L["Leader: a = 20"]
  L --> F1["Follower 1: a = 20"]
  L -. "link broken" .-> F2["Follower 2: a = 10"]
  R1["Read a"] --> F1
  R2["Read a"] --> F2
```

<Board src="/boards/L06/partition.jpg" at="1:06:00" caption="w:20 reaches the leader and the left follower (now 20); the red cross cuts the right follower, which still holds 10. The orange read is the question: should it be answered?" />

Three options for a read arriving at follower 2:

1. **Shut the whole system down** until the network heals. Never: networks fail all the time (Session 1), and nobody shuts down a global service for one broken link. A system that keeps running during a partition is **partition tolerant**.
2. **Refuse reads on follower 2** until it catches up. You keep **consistency** and give up **availability** for that server.
3. **Answer with 10.** You keep **availability** and give up consistency: the same user can see 20 on one server and 10 on another.

### CAP theorem

The **CAP theorem** says a distributed data system can guarantee at most two of **C**onsistency, **A**vailability and **P**artition tolerance. In practice partitions will happen, so P is not optional. During a partition you choose between consistency and availability. Here **availability** means every request that reaches a working server gets a real answer, not an error.

Choosing consistency does not mean switching the feature off everywhere. In the drawing above, the leader and follower 1 can still talk, so they keep serving fresh reads (and, with majority writes, keep accepting writes). Only the cut-off follower refuses.

::: tip Two precise points
The C in CAP means every read sees the latest write (linearizability). It is not the C in ACID, which means "the data obeys its rules". Also, CAP only constrains behaviour *during* a partition; it says nothing about normal operation ([Kleppmann](https://martin.kleppmann.com/2015/05/11/please-stop-calling-databases-cp-or-ap.html), [Abadi](https://www.cs.umd.edu/~abadi/papers/abadi-pacelc.pdf)).
:::

A student asked: if a server crashes, isn't that a partition? No. A partition is a broken network between working servers. A crashed server is simply unavailable; there is no choice to make. From the leader's side, though, the two look identical: silence. That is why later in this session failure detection is a guess based on timeouts.

### Choose per feature, not per company

The first step of any design is splitting requirements: **functional** (which features and APIs exist, which read and which write) and **non-functional** (how fast, how available, how consistent). The consistency choice belongs to the second list, and you make it per API.

The lecture asked the class: is e-commerce consistent or available? It was 88 to 12 for "available". Both answers were wrong: the question is per feature, not per company.

| Feature | During a partition | Why |
|---|---|---|
| Bank transfer | Consistency | You had 100,000 rupees and transferred 50,000. A replica cut off from the update still says 100,000, and trusting it lets you spend money you no longer have, so the balance goes negative. The lecture's explanation for why bank apps sometimes refuse transactions while Google stays up. |
| BookMyShow: book ticket | Consistency | No double booking, no seats in cancelled shows |
| E-commerce: search, browse | Availability | Search runs on a separate search store that is often slightly out of date anyway |
| E-commerce: buy a limited item | Consistency | A student pointed out that sale-day orders can be restocked later. True for ordinary goods, but a one-off designer piece cannot go to two buyers |
| IRCTC: search trains | Availability | New trains are known weeks ahead; stale is harmless |
| IRCTC: seats available count | Availability | It is already wrong by the time you finish the long booking form |
| IRCTC: confirm a seat | Consistency | Once acknowledged, that seat is yours on every replica |
| Bitebuddy: wallet payment | Consistency | Money |
| Bitebuddy: "ordered 240 times today" | Availability | Nobody checks |

This is also why booking sites show "filling fast" or "few left" during Tatkal (IRCTC's last-minute quota) instead of an exact number: an exact count would be wrong within seconds, so a vague nudge is more honest.

::: details Check yourself: During a partition, a follower holding a bank balance stops answering reads. Which CAP property was given up?
Availability, to keep consistency. The server is running but refuses to serve possibly stale data.
:::

::: details Check yourself: Your Bitebuddy menu service serves prices from replicas. A partition hits. Which side do you choose, and what protects checkout?
Availability for browsing the menu. Checkout goes to the leader (or another consistent store): it reserves the item with one conditional update ("reduce stock by 1 only if stock is above 0"), so two customers racing for the last biryani cannot both get it, and it charges the leader's current price, asking the customer to confirm if it changed. Reading "1 left" alone is not enough, because both customers could read it before either buys. Same idea as reading the wallet from the database instead of the cache in Session 5.
:::

::: details Check yourself: Why can't you pick "CA" and skip partition tolerance?
Because you cannot stop the network from failing. Giving up P would mean the system breaks or behaves arbitrarily when a partition happens, which on a real network is a matter of when, not if.
:::

<Done id="L06-u5" />

## The network is fine. Why is it still a trade-off?

Partitions are rare. Say a few times a day, against millions of requests. A student argued that outside those moments Bitebuddy gets consistency and availability for free.

::: tip Predict first
With every server reachable, what does a strongly consistent write still cost?
:::

If any single replica may answer a read, then for every read to see the latest write, the write must reach every replica before you say "done". The leader writes, sends to the followers, and waits for their acknowledgements before acknowledging the application. That waiting is **latency**. The alternative is to acknowledge right away and copy in the background, which is fast but allows stale reads until the copies catch up. (Other designs move the waiting rather than remove it: wait for a majority on writes and check with a majority on reads, as the quorum unit shows.)

**Even with no partition, you are always choosing between consistency and latency.** This extension of CAP is **PACELC**: if there is a **P**artition, choose **A**vailability or **C**onsistency; **E**lse, choose **L**atency or **C**onsistency. Daniel Abadi described it in a [2010 blog post](https://dbmsmusings.blogspot.com/2010/04/problems-with-cap-and-yahoos-little.html) and published it as a paper in 2012.

**Worked example.** Bitebuddy's wallet shard has a leader and two followers. Follower 1 confirms in 3 ms; follower 2 sits in another data centre and confirms in 40 ms. The network is healthy.

| Leader waits for | Customer waits | Can a read from a follower be stale? |
|---|---|---|
| Nobody, copies in the background | about 1 ms (the leader's own write) | Yes: for a few ms on follower 1, about 40 ms on follower 2 |
| Both followers | about 41 ms on every write | No |

Neither row involves a partition. You pay 40 ms on every wallet write to buy freshness, or you skip it and accept stale reads.

```mermaid
flowchart TD
  Q{"Is the network partitioned?"}
  Q -->|"Yes, rare"| PA["Choose availability or consistency"]
  Q -->|"No, almost always"| EL["Choose latency or consistency"]
```

The trade-off that matters most of the time is the second one. Interviewers notice when you only talk about CAP: partitions are rare, but you pay the latency cost on every single write.

| Feature | Partition (P): A or C? | Else (E): L or C? |
|---|---|---|
| Bitebuddy live order tracking | A | L: a 2-second-old map dot is fine |
| Bitebuddy wallet payment | C | C: wait for replicas |
| Restaurant ratings | A | L |

::: details Check yourself: State PACELC in one sentence.
If there is a partition, trade availability against consistency; else, trade latency against consistency.
:::

::: details Check yourself: Which part of PACELC applies to 99% of Bitebuddy's requests?
The "else" part: latency versus consistency, because the network is up almost all of the time.
:::

::: details Check yourself: Session 5's write-through cache with 2PC keeps cache and database identical. Which PACELC choice is that?
The "else" side, choosing consistency over latency: every write waits for both the cache and the database to confirm, even when the network is perfectly healthy.
:::

<Done id="L06-u6" />

## How many replicas should confirm a write?

Bitebuddy's orders shard uses leader-follower: one leader and three followers. The leader must decide when to tell the app "your order is saved".

::: tip Predict first
The leader acknowledges as soon as its own write succeeds. Then it crashes before passing the write on. What does the customer see after a new leader takes over?
:::

All writes go to the leader. Reads go to any follower. Sharding already spread the writes, and replication spreads the reads. The only open question is **how many acknowledgements the leader waits for before saying "done".** The lecture rated three choices.

### Option 1: acknowledge after the leader alone (asynchronous)

```mermaid
sequenceDiagram
  participant App
  participant L as Leader
  participant F as Followers
  App->>L: Write order 981
  L-->>App: Saved
  L-xF: Copy order 981
  Note over L: Leader crashes before the copy lands
  Note over F: New leader never saw order 981
```

Reads and writes are very fast and highly available. But if the leader dies after acknowledging and before copying, an acknowledged write is lost. The lecture rated this "no consistency" because of the data loss; strictly it is a durability failure. Not acceptable for orders.

### Option 2: wait for the leader plus one follower (semi-synchronous)

The leader sends the write to all followers but acknowledges once **any one** of them confirms. If the leader dies, every acknowledged write now exists on a second machine. Whether it survives depends on which follower becomes the new leader: the final unit of this session shows a follower without it winning the election.

If the leader dies before any follower confirms, the app never gets "saved". The lecture said the user then knows the write failed. Not quite: **a missing reply means "unknown", not "failed"**, because the write may have landed and only the reply was lost. A blind retry could place the order twice. The app retries with the same request ID, so the server can spot the duplicate and return the first result.

```mermaid
sequenceDiagram
  participant App
  participant L as Leader
  participant F1 as Follower 1
  participant F2 as Follower 2
  App->>L: Write order 981
  L->>F1: Copy
  L->>F2: Copy
  F1-->>L: Got it
  L-->>App: Saved
  F2-->>L: Got it, later
```

Reads still go to one follower, so they are still **eventually consistent**: follower 2 may answer before the copy lands.

A student asked: what if the leader and that one follower both die? Then the write can be lost. Waiting for more followers makes it less likely; nothing makes it impossible.

Write availability is decent: any one of three followers will do. If the leader is cut off from all three, the leader cannot get a single confirmation, so writes stop, while the followers keep answering reads.

### Option 3: wait for every follower (synchronous)

Every follower has applied the write (made it visible to queries, not just received it) before the app hears "saved", so any read from any follower is fresh: **immediate consistency.** The difference matters: PostgreSQL, for example, can acknowledge once a standby has the change on disk but before queries there can see it, unless you set `synchronous_commit = remote_apply`. And one slow or unreachable follower blocks every write.

<Board src="/boards/L06/sync-all-followers.jpg" at="2:05:00" caption="Write to the leader plus all followers, with the hourglass and arrow for waiting. Bottom: write availability very low and latency very high, while reads stay very high and very low." />

### The scorecard

| | Async: leader only | Semi-sync: leader + 1 | Sync: leader + all |
|---|---|---|---|
| Can a read be stale? | Yes | Yes (eventual) | No (immediate) |
| Can a confirmed write vanish if the leader dies? | Yes | Yes, unless the election only picks a follower that has it | Only if every copy dies |
| Write availability | Very high | Decent: any 1 of 3 followers will do | Very low: any 1 down blocks writes |
| Write latency | Very low | Decent | Very high |
| Read availability | Very high | Very high | Very high |
| Read latency | Very low | Very low | Very low |

**Worked example.** Followers acknowledge in 3 ms, 4 ms and 40 ms (the third is in a busy rack). Async: the app waits only for the leader's own write, say 1 ms. Semi-sync: 1 + 3 = about 4 ms. Sync: about 41 ms, and if the third follower is unreachable, forever. Waiting for all means waiting for the slowest.

Option 3 also shows a new trade-off: you can make reads perfect and writes terrible, or the reverse. The next unit finds the middle.

::: details Check yourself: In semi-sync, the leader crashes after sending the write but before any follower confirms. Was data lost, and what should the app do?
No confirmed write was lost, because none was confirmed. But the app cannot tell whether the write landed: a follower may have it. It retries with the same request ID so a duplicate is recognised instead of placing the order twice.
:::

::: details Check yourself: Why does synchronous replication hurt write availability more as you add followers?
Every write needs every follower. With more followers, the chance that at least one is slow or unreachable at any moment goes up, and that one blocks all writes.
:::

::: details Check yourself: Session 1 showed that a lost segment has to be resent. In sync replication, what does one follower's lost acknowledgement do to the customer?
The leader cannot say "saved" until it gets that acknowledgement, so the customer waits through the retransmission or a timeout. In semi-sync, any other follower's acknowledgement would have been enough.
:::

<Done id="L06-u7" />

## Can reads and writes both be decent? Quorums

Bitebuddy's order history has 7 replicas. Waiting for all 7 on every write is too slow. Waiting for 1 gives stale reads.

::: tip Predict first
You write to 4 of the 7 and then read from 4 of the 7. Can the read miss the new value?
:::

Define the **replication factor N** (the lecture wrote x): the total number of servers holding the data, **leader included**. With a leader and 3 followers, N = 4.

A **quorum** is the number of servers that must respond. The write goes to all N, but the app is acknowledged after **W** of them confirm. A read goes to all N, and the answer is taken from the first **R** replies. **If R + W > N, every read set overlaps every completed write's set in at least one server, so the read can see that write.** This is the pigeonhole principle.

The argument assumes one write that finished (W servers confirmed it), no other write racing it, a fixed set of N servers, and versions that can be put in order. Real databases add rules for the cases outside that, such as a write that reached only one server before failing: one majority read might include that server and the next might not. Exam questions on R + W > N assume the simple case.

With N = 7, W = 4, R = 4: 4 + 4 = 8 > 7. The 4 servers you read from and the 4 you wrote to must share at least one.

```mermaid
flowchart LR
  subgraph Wset["Write a = 20, W = 4"]
    S1["S1: 20"]
    S4["S4: 20"]
    S6["S6: 20"]
    S7["S7: 20"]
  end
  subgraph Rset["Read a, R = 4"]
    S1b["S1: 20"]
    S2["S2: 10"]
    S3["S3: 10"]
    S5["S5: 10"]
  end
  S1 -. "same server" .- S1b
  S1b --> ANS["Newest version wins: 20"]
```

<Board src="/boards/L06/quorum-overlap.jpg" at="2:11:50" caption="Seven replicas. The shaded ones took w(a to 20); the pink lines are the four answering the read. The circled server is in both sets, so the read returns 20. Below: R + W > x." />

How does the reader know 20 is newer than 10? The lecture said "from the logs". In practice every value carries a version or timestamp, and the reader keeps the newest. Cassandra, for example, compares write timestamps.

### Tuning R and W

Keep R + W > N and slide the two numbers against each other. For N = 5:

| W | R | R + W | Writes | Reads | Good for |
|---|---|---|---|---|---|
| 1 | 5 | 6 | Very fast | Very slow, need all 5 | Write-heavy, rarely read (logs) |
| 2 | 4 | 6 | Fast | Slow | Mostly writes |
| 3 | 3 | 6 | Medium | Medium | Balanced: majority both ways |
| 4 | 2 | 6 | Slow | Fast | Mostly reads |
| 5 | 1 | 6 | Very slow, need all 5 | Very fast | Read-heavy (menus, catalogues) |
| 3 | 2 | 5 | | | **Not safe**: 5 is not greater than 5 |

The balanced choice is the **majority**: floor(N/2) + 1 for both. It also tolerates failures: with N = 5 and W = R = 3, two servers can be down and both reads and writes still work.

Remember that W counts acknowledgements, not deliveries. The write still goes to all N; the other servers catch up in the background.

Databases that let you choose per query offer **tunable consistency**. Cassandra has levels such as `ONE`, `QUORUM` and `ALL` ([Cassandra docs](https://cassandra.apache.org/doc/latest/cassandra/architecture/dynamo.html)). MongoDB has write and read concerns such as `w: "majority"`.

::: details Check yourself: N = 7, W = 4, R = 3. Is every read guaranteed to overlap the latest completed write?
No. 4 + 3 = 7, which is not greater than 7. The 3 servers you read could be exactly the 3 the write had not reached yet.
:::

::: details Check yourself: Bitebuddy's menu is read millions of times and changed a few times a day, with N = 3. Pick W and R.
W = 3, R = 1: writes wait for all 3 (rare, so fine), reads hit any one copy (fast). 3 + 1 = 4 > 3. Compare with a write-through cache from Session 5: same idea of paying on the write to make reads cheap.
:::

::: details Check yourself: With N = 5, how many servers can fail before majority writes stop?
Two. A majority of 5 is 3, so 3 survivors can still acknowledge.
:::

<Done id="L06-u8" />

## The leader died mid-transfer. Who takes over?

A Bitebuddy wallet shard has a leader and four followers, all showing a balance of 1,000 rupees. A customer deposits 500 and spends 200 in one transaction. The leader computes 1,300, follower 1 confirms, the app gets "done". Then the leader crashes before the other followers have the update.

::: tip Predict first
Who should pick the new leader: the app server, an engineer on call, or the followers themselves? And how do you make sure the new leader knows the balance is 1,300?
:::

Not the app server. It is stateless, it talks to many shards, and it only wants to know "who is the leader of this shard now". Not a human: every second without a leader, real users wait. The followers elect a leader themselves. That is why "leader-follower" is a better name than "master-slave": the leader is chosen, and a returning old leader rejoins as a follower.

### How followers notice the leader is gone

The leader sends a **heartbeat** (a small "I'm alive" message) to every follower at regular intervals. Followers do not send heartbeats back. If a follower hears nothing for its **election timeout**, it assumes the leader is dead, becomes a **candidate**, votes for itself, and asks the others for votes.

Servers ask for votes with **RPC (remote procedure call)**: calling a function on another machine as if it were local, without hand-writing HTTP requests. Google's open-source version, **gRPC**, sends messages in Protocol Buffers, Google's compact binary format, instead of text. All you need here: it is how the servers talk.

### Avoiding a crowd of candidates

If every follower timed out at the same moment, all would become candidates, each would vote for itself, and nobody would win. So each follower waits a random time, for example somewhere between 150 and 300 ms. The one with the shortest wait asks first and usually wins before the others time out.

::: warning The lecturer simplified this
The lecture said each server picks its timeout once and keeps it for life. In Raft, a candidate picks a new random timeout at the start of each election, which also breaks repeated ties ([Raft paper](https://raft.github.io/raft.pdf), section 5.2).
:::

A candidate needs a majority of all N servers, counting the dead leader: with N = 5, 3 votes. Elections are numbered: each new one starts a new **term** (term 1, term 2, ...), and each server votes at most once per term. Two candidates cannot both get a majority in the same term, so there is at most one leader per term.

```mermaid
stateDiagram-v2
  [*] --> Follower
  Follower --> Candidate: no heartbeat before timeout
  Candidate --> Leader: votes from a majority
  Candidate --> Follower: hears from a valid leader
  Candidate --> Candidate: split vote, new random timeout
  Leader --> Follower: sees a newer term
```

### The trap: a stale candidate wins

Voters check logs. A voter refuses if its own log is more up to date than the candidate's. Raft compares the term of each log's last entry, and if those match, the log length (number of entries). Now replay the semi-sync setup from the last unit, where only follower 1 has the 1,300 entry:

- Follower 2 happens to have the shortest timeout and becomes candidate. Its log ends before the transfer.
- Follower 1 refuses: its log is newer.
- Followers 3 and 4 compare logs: same as theirs. They vote yes.
- Follower 2 has 3 votes out of 5 (its own plus two): it wins, and **the 1,300 balance is gone**.

```mermaid
sequenceDiagram
  participant F2 as Follower 2, old log
  participant F1 as Follower 1, has 1300
  participant F3 as Follower 3, old log
  participant F4 as Follower 4, old log
  F2->>F1: Vote for me
  F1-->>F2: No, my log is newer
  F2->>F3: Vote for me
  F3-->>F2: Yes
  F2->>F4: Vote for me
  F4-->>F2: Yes
  Note over F2: 3 of 5 votes, wins without the 1300 entry
```

A student suggested the voters simply pick the server with the newest data. They can't: each voter sees only its own log and the candidate's, never the whole cluster. Gathering everyone's logs first would take extra network round trips, and every millisecond without a leader is a millisecond users wait.

### The fix: commit only after a majority has it

**Raft acknowledges a write only after a majority of servers have it in their log.** Then any majority of voters must include at least one server with the entry, and that server's log is more up to date than any candidate missing it, so it refuses that candidate. It is the same overlap argument as R + W > N.

One detail makes the proof work: a leader counts replicas this way only for entries from its own current term; older entries become committed along with them. Without that rule, an old entry stored on a majority could still be overwritten (the Raft paper's Figure 8 shows how). [Session 10](./10-distributed-consensus) covers it.

With the fix, the leader would not have told the app "done" until 3 of 5 servers (itself plus two followers) had 1,300. Follower 2's stale bid then gets at most two yes votes (its own and one other), never 3.

<Board src="/boards/L06/raft-three-parts.jpg" at="2:41:40" caption="Top: the left follower holds the 1,300 update and refuses the candidate marked C (red cross), while the other two tick yes. Below: the three jobs of a consensus algorithm like Raft." />

### Consensus: three jobs

Getting servers to agree on one leader and one history is called **consensus**. **Raft** is one algorithm for it; **Paxos** is an older one. A consensus algorithm does three things:

1. **Leader election**: elect at most one leader per term.
2. **Log replication**: the leader sends its log to every follower, and each applies the entries in the same order, reaching the same state.
3. **Safety**: an acknowledged (committed) entry is never lost or overwritten, even while logs are being merged after a failure.

The lecture flagged that a later session ([Session 10](./10-distributed-consensus)) goes deep on this, possibly with a different instructor, and that you may implement Raft yourself.

::: details Check yourself: Why do followers wait a random time before becoming candidates?
So they do not all time out together, vote for themselves, and split the vote. The follower with the shortest wait usually wins before anyone else starts.
:::

::: details Check yourself: Raft waits for a majority before acknowledging. Which earlier idea in this session is the same argument?
The quorum rule R + W > N. A write majority and a vote majority must overlap in at least one server, and that server carries the latest entry.
:::

::: details Check yourself: Session 4 made app servers stateless so any of them can serve any request. Why does that make them the wrong place to elect a shard's leader?
They hold no durable view of the shard, and there are many of them. Different app servers could pick different leaders, and they would need their own consensus to agree. The database servers already hold the logs that decide who is safe to elect.
:::

<Done id="L06-u9" />

## Interview angle

When you design any data store in an interview, say it in this order: **shard for size, replicate for durability and reads, then pick a consistency level per feature**, and name the cost. "Orders sharded by restaurant, 3 replicas per shard with majority writes, wallet strongly consistent, ratings eventually consistent" is a complete answer that invites good follow-ups.

::: details "Your key is fine but one shard is melting. What do you do?"
It is a hot key, not a bad key. Short term: cache the hot item and add read replicas to that shard. If writes are hot too, split the key (for example, append a suffix 0 to 9 and spread one restaurant's counters over 10 rows, summing on read).
:::

::: details "Which parts of Bitebuddy need strong consistency?"
Wallet balance, payments, and the stock counter for a limited deal: one owner, a single-shard transaction, majority or synchronous replication. During a partition, the side holding the majority keeps working and a cut-off replica refuses rather than answer stale. Menus, search, ratings, order counts and live tracking can be eventually consistent and stay available.
:::

::: details "You use leader-follower with async replication. What can go wrong?"
A write acknowledged by the leader can be lost if the leader dies before followers copy it, and reads from followers can be stale. Semi-sync puts the write on a second machine, but it survives a failover only if the new leader is one that has it. Majority acknowledgement plus Raft-style elections closes that gap. Handle stale reads by reading your own recent writes from the leader.
:::

::: details "N = 3. What R and W would you choose for order history?"
W = 2, R = 2: majority both ways, 4 > 3, so every read overlaps the last completed write, and one server can be down for either. Mention that versions must be ordered (timestamps or version numbers) for the reader to pick the newest. For a read-heavy feature, W = 3, R = 1.
:::

::: details Twist: "Bitebuddy launches in Singapore. Replicas are now 70 ms apart across regions. What changes?"
PACELC's "else" side bites on every write: a synchronous or majority write across regions now adds roughly 70 ms or more. Keep each region's data led from its own region with cross-region copies made asynchronously, and keep strongly consistent data like wallets in a home region, accepting the latency only for those writes.
:::

## Exam and assignment prep

No assignment for this session was in the course material available for these notes, so the practice below follows what the lecture stressed: quorum arithmetic, choosing consistency or availability per feature, and picking a shard key from the queries. The lecture also reminded you about coding exercises posted with the two previous sessions: an LRU cache with TTL, a distributed LFU cache where each server holds its own copy, and a load balancing question. See [Session 5](./05-caching-sharding) and [Session 4](./04-hld-fundamentals-2).

**Common traps**

- R + W must be **strictly greater** than N. Equal is not enough.
- N counts **every** copy, leader included. A leader with 3 followers is N = 4.
- Majority is floor(N/2) + 1: 3 of 5, 4 of 6, 4 of 7.
- A crashed server is not a partition. A partition is working servers that cannot talk.
- The C in CAP is not the C in ACID.
- "Is system X consistent or available?" usually has the answer "it depends on the feature".

::: details Q1. N = 5, W = 3. What is the smallest R that guarantees every read overlaps the latest completed write?
R = 3, because 3 + 3 = 6 > 5. R = 2 gives 5, which is not enough.
:::

::: details Q2. A Raft cluster has 6 servers. How many votes does a candidate need? How many failures can it survive?
4 votes (floor(6/2) + 1). It survives 2 failures, the same as a 5-server cluster, which is why clusters usually have an odd size.
:::

::: details Q3. MCQ. Best shard key for a Slack-style app where most traffic is in large channels: (a) user_id (b) message_id (c) conversation_id (d) timestamp
(c) conversation_id. Each channel's messages live once on one shard. The sidebar is served from a separate store.
:::

::: details Q4. Leader-follower, leader acknowledges alone, then crashes before copying. Which property was violated?
Durability of an acknowledged write (the lecture calls it a loss of consistency). Fix: acknowledge only after a majority has it and elect only a leader whose log is up to date. Waiting for one follower helps, but the write can still be lost if a different follower wins the election.
:::

::: details Q5. A network partition isolates one replica of a train-booking shard. On that isolated replica, seat confirmation: refuse or answer? Train search: refuse or answer?
Seat confirmation: refuse (choose consistency, no double booking). The side with the leader and a majority can still confirm seats. Train search: answer (choose availability; stale train lists are harmless).
:::

::: details Q6. A leader has four followers, which acknowledge a write in 2 ms, 5 ms, 9 ms and 60 ms. Ignoring the leader's own time, how long does the app wait under semi-sync, majority and full sync?
Semi-sync: 2 ms (fastest one). Majority: N = 5, so 3 servers must have it: the leader plus the 2 fastest followers, 5 ms. Full sync: 60 ms (the slowest).
:::

## Go deeper

- [Raft consensus algorithm site](https://raft.github.io/): an in-browser visualisation of a Raft cluster where you can kill the leader and watch an election, plus the original paper. Best way to make the last unit click.
- [Please stop calling databases CP or AP, Martin Kleppmann](https://martin.kleppmann.com/2015/05/11/please-stop-calling-databases-cp-or-ap.html): why "this database is AP" is too blunt, and what the C in CAP really means. Short and clear.
- [Consistency Tradeoffs in Modern Distributed Database System Design, Daniel Abadi (2012)](https://www.cs.umd.edu/~abadi/papers/abadi-pacelc.pdf): the original PACELC article, with real databases classified. Read the first three pages.
- [Cassandra: Dynamo architecture](https://cassandra.apache.org/doc/latest/cassandra/architecture/dynamo.html): how a real database implements replication factor, tunable consistency levels and R + W > N.

## Cheat sheet

| Idea | One line |
|---|---|
| Hot shard | One key's traffic spikes (celebrity problem). Fix: read replicas, cache, split the key. |
| Resharding | Needed after a bad key or when adding servers; data moves while traffic flows. |
| Fan-out | Query touches many shards; as slow as the slowest. |
| Cross-shard transaction | Needs a cross-shard commit, usually 2PC: prepare then commit, waits for the slowest, blocks on coordinator failure. |
| Choosing a key | List the queries, keep the common ones on one shard. 1:1 chat: user_id. Group chat: conversation_id. Restaurants: city. Train booking: train_id (+ date). |
| Durability | WAL flushed at commit protects against crashes, not a destroyed machine. |
| Replication | Copies for durability and read load. Real systems shard and replicate. |
| Eventual vs immediate | Ask if stale data matters for this feature before paying for consistency. Eventual has no deadline. |
| Partition | Working servers that cannot reach each other. Not a crash. |
| CAP | During a partition, pick consistency or availability. P is mandatory. |
| PACELC | If Partition: A or C. Else: Latency or C. The "else" applies almost always. |
| Async replication | Fastest; acknowledged writes can be lost. |
| Semi-sync | Leader + 1 follower ack: write on two machines, but lost if the wrong follower is elected. Reads eventual. |
| Sync | Leader + all followers applied: immediate consistency, writes slow and fragile. |
| Quorum | R + W > N: every read overlaps the last completed write (newest version wins). Majority = floor(N/2) + 1. N includes the leader. |
| Leader election | Heartbeats, random timeout (Raft: re-randomised each election, e.g. 150 to 300 ms), majority vote, refuse candidates with older logs. |
| Raft safety | Acknowledge only after a majority has the entry, so any electable leader has it. At most one leader per term. |
| Consensus jobs | Leader election, log replication, safety. Raft and Paxos. |
