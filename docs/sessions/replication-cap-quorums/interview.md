---
title: "Interview angle"
order: 1
---

# Interview angle

When a design stores data that matters, say these out loud without being asked:

1. **Shard for size, replicate for survival and reads.** Name the shard key from the main requests, and how many copies each shard keeps.
2. **What "saved" means.** How many copies hold a write before the user hears "done", and what happens to it if the leader dies.
3. **One consistency answer per API, not per company.** Which reads may be stale, and which actions must be decided on one authoritative copy.
4. **The cost on a normal day.** Fresh reads cost latency even with no partition, on writes, reads or both. Say where the waiting sits.

::: details "Your shard key is fine, but one shard is melting. What do you do?"
**It's a hot key, not a bad key. Fix the heat, not the key.**

- **Ask first:** is it reads or writes? A new iPhone's product page is mostly reads. A celebrity post's like counter is writes.
- **Hot reads:** cache the hot item, and add read replicas to that shard so its reads spread over several machines.
- **Hot writes:** replicas don't help, since every copy applies every write. Split the key into sub-keys (`post42#0` to `post42#9`) that land on different shards, and sum them on read.
- **Not resharding:** every request for one key still lands on one shard, whatever key scheme you move to.
:::

::: details "Shard a chat app's messages. User ID or conversation ID?"
**List the requests first, then decide what you have to copy.**

- **The requests:** load my conversation list, open one chat, send a message.
- **One-to-one chat:** user ID keeps both screens on one shard, but only because each user's shard keeps its own copy of every message they sent or received. Each message is two writes, so save a note that the second copy is owed and retry it with the message ID.
- **Groups of hundreds:** user ID means copying each message to every member's shard or gathering from all of them on read. Shard by conversation ID instead: each message is stored once, and opening a group reads one shard.
- **Name the leftover fan-out:** the sidebar of every group you belong to still spans shards. Serve it from a second store keyed by user, updated after each message.
:::

::: details "How would you stop IRCTC selling one seat twice?"
**Keep every booking for one train run on one shard, and let one conditional update decide.**

- **Why user ID fails:** with the train table copied to every shard, each shard checks its own copy of the seat map, says "free", and commits. Every local transaction succeeds; the seat sells once per shard.
- **The fix:** shard by train run, a train ID plus the date it leaves its first station. Claim the seat with `UPDATE ... WHERE seat is free`: one row changed means it's yours, zero means someone got there first.
- **The precise rule:** two confirmed bookings for the same run, seat and overlapping stretches of the route must never both commit. The class booked whole runs, a simplification.
- **The cost:** booking history now spans many runs' shards. Fan out for it, since it's rarer, or keep a second store keyed by user.
- **Search** reads a copied timetable and can lag. The booking always checks the live record on the run's shard.
:::

::: details "Which parts of an e-commerce site need strong consistency?"
**Ask per API, not per company. "Is it CP or AP?" has no answer for a whole site.**

- **Can show a stale answer:** search, browse, reviews, a "5 left" label. During a partition, a cut-off replica answers; with no partition, confirm writes fast and let copies catch up.
- **Must be decided in one place:** buying a limited item and taking payment. Run each as one conditional update on the leader, so two buyers can't both take the last piece.
- **A product call:** the price. Browse can show a slightly old one, but checkout charges a price the customer saw and the leader confirms.
- **During a partition:** the side with the leader and a majority keeps taking orders; a cut-off replica refuses those APIs and keeps answering the rest.
- **With no partition:** every API that needs fresh reads pays for it in latency, on its writes, its reads or both. That is PACELC: with no partition, latency or consistency.
:::

::: details "You use leader-follower replication and the leader acknowledges alone. What can go wrong?"
**Stale follower reads, and an acknowledged write that can vanish in a failover.**

- **When the write is lost:** only if the leader's disk is gone, or a follower that never got the write becomes leader. A leader that restarts with its disk intact still has it. Reads then return the old value, but the defining failure is durability: the write is gone for good.
- **Writes need the leader:** while it is being replaced, no write finishes.
- **Waiting for one follower** puts the write on two machines, but it survives only if the new leader is one that has it.
- **What closes the gap:** confirm after a majority holds the write, and let voters refuse a candidate whose log is behind theirs, as Raft does.
- **Reading your own write:** send it to the leader, but only the current one. During a failover an old leader can still believe it leads, so Raft's leader first checks with a majority that it still leads before answering a read.
:::

::: details "N = 3. What R and W would you choose for order history?"
**W = 2, R = 2: a majority both ways. 2 + 2 > 3, and one server can be down for either.**

- **Name the conditions:** the overlap holds for writes that completed, on a fixed set of replicas, and the reader needs versions to keep the newest reply rather than the most common one.
- **What it doesn't promise:** a write that reached one replica and then timed out can make two majority reads disagree, one returning the new value and the next the old. Systems such as Cassandra repair the stale replicas during the read. Racing writes and replicas being replaced need more than the arithmetic.
- **Clock timestamps** as versions can pick the wrong winner if clocks drift. A leader numbering writes in order avoids that.
- **For a read-heavy catalogue:** W = 3, R = 1, at the price of edits stalling while any one replica is down.
:::

::: details "The leader dies. Walk me through what happens."
**The replicas elect a new leader among themselves; the app only needs to learn who leads now.**

- **Noticing:** the leader sends heartbeats. A follower that hears nothing for its election timeout, drawn at random, stands as candidate in a new term and votes for itself.
- **Winning:** it needs votes from a majority of all servers, the dead leader included: 3 of 5. Each server votes once per term, so one term can't have two leaders.
- **Not losing confirmed writes:** a voter refuses a candidate whose log is behind its own. Since a write was confirmed only once a majority held it, at least one voter has it.
- **Repair:** the new leader brings each follower's log in line with its own. Only entries that were never committed get overwritten.
- **The cost:** writes to that shard stall for about one election timeout, and a five-server group survives two failures, not three.
:::

::: details Twist: "The site, run from India, launches in Singapore. Replicas are now about 70 ms apart. What changes?"
**It depends on where the majority sits. Say that before quoting any latency.**

- **Majority stays home:** two voters in India and one in Singapore. A write commits in India without waiting for Singapore, which catches up later, so a read served there can be stale.
- **Majority crosses regions:** one voter in each of three regions, or a failover that moves the leader. Then every write pays a cross-region round trip, about 70 ms in this made-up setup, on top of the local work.
- **The usual design:** keep each user's data led from their home region and copy it to other regions asynchronously. Keep the few APIs that need one global answer, such as payments, on a home region, and accept the latency only for those writes.
- **During a partition between regions,** the side without the majority can't confirm writes for data that needs consistency. Decide per API what it does instead.
:::
