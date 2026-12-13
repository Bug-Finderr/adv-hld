---
title: "Why did the app show the old price?"

actors: [phone, app, cache, db]
focus: cache
---

:::: beat
A restaurant on a food delivery app raises its chicken biryani from ₹250 to ₹280. The owner saves the change, and the database now says 280. Hours later, customers browsing the menu still see ₹250, and some of them find ₹280 on the bill.

::: fig
```seq
app -> db: price = 280
db --> app: ok
note cache: still 250
phone -> app: open menu
app -> cache: get price
cache --> app: 250, a hit
bad phone: shows ₹250
```
:::

::: predict
The save reached the database. Where is ₹250 coming from, and what would you change so the next read sees ₹280?
:::
::::

:::: beat
The cache was filled before the change, and in the class's starting design writes go straight to the database and skip the cache. The cache still holds 250, every read is a hit, and nobody asks the database again. This is **stale data**: a cached copy that no longer matches the database. The lecturer called eviction the solved half of caching ("we will simply implement LRU") and staleness the actual problem.

The fix is **invalidation**: detect that a cached copy is out of date, then remove or replace it.

::: fig
<Board src="/boards/L05/stale-read.jpg" at="0:59:10" caption="The write w(a:20) skips the cache (yellow arc) and changes the database from 10 to 20. The read r(a?) asks the cache first and gets 10." />
:::
::::

> Updating two machines is two writes, not one. Either can fail on its own, and so can the reply that would tell you which.

## "Why not just write to both?"

:::: beat
The lecturer said he had taught this to a junior batch and kept their questions. The first: why invalidate at all? On every write, update the database *and* the cache. If one fails, roll both back and try again, as you would with a database **transaction**: a group of statements that takes effect completely or not at all.

Then he declared cache invalidation "a useless concept" and asked the class to prove him wrong.

::: predict
Before reading on, find one way "write to both" goes wrong.
:::
::::

The class found three, each a different kind of problem.

:::: beat
**1. The write brings back a key nobody was reading.** Eviction happens independently of your writes: other inserts may already have pushed the price out as least recently used. The write puts it back, and to make room the cache evicts something else, possibly an entry people *were* reading. The lecturer agreed this happens but called it rare: a key that is being written is probably about to be read.

::: fig A write re-inserts an evicted key, room for 3
```strip
[cache, most recent first] menu:9 <-> menu:7 <-> ~price
[LRU makes room for menu:3] *menu:3 <-> menu:9 <-> menu:7 | !price
[write price = 280] *price <-> menu:3 <-> menu:9 | !menu:7
> the write brought price back and pushed out menu:7, which people were reading
```
:::
::::

**2. The cache fills with writes instead of reads.** This one needs no unlucky timing, so it can be common. If every write lands in the cache, keys that are written often but seldom read take up space the hot reads need. The lecturer accepted this objection. AWS lists the same cost, "cache churn", as a downside of writing through ([ElastiCache caching strategies](https://docs.aws.amazon.com/AmazonElastiCache/latest/dg/Strategies.html)).

**3. The cache is down. Do you retry forever?** No. A health check tells the app server the cache is unreachable, and in this strict design the server refuses the write. Retries use **exponential backoff**: the wait before each retry roughly doubles. In the lecturer's example the attempts come at 0, 2, 4, 8 and 16 seconds, so a struggling server is not hammered. Real clients also add **jitter**, a small random delay, so thousands of them do not retry in the same instant. Backoff only spaces retries out; a retry limit is what stops them ([AWS on retries and backoff](https://builder.aws.com/content/3EumjoZascWd1oZiEgL8ORlv3qE/timeouts-retries-and-backoff-with-jitter)). Notice the price of being strict: a cache outage now blocks every write, even though the database is fine.

## Why one database can roll back and a database plus a cache can't

The lecturer credited the operating system, RAM and locks that one database machine shares. What actually makes a transaction all-or-nothing is narrower: one **transaction manager**, the part of the database that tracks every change a transaction makes and decides whether the whole group commits. With default settings, PostgreSQL writes the commit to a log on disk before reporting success. After a crash it replays committed work from that log, and work that never committed never becomes visible ([PostgreSQL on transactions](https://www.postgresql.org/docs/current/tutorial-transactions.html), [write-ahead log](https://www.postgresql.org/docs/current/wal-intro.html)). Two separate databases, even on the same machine, cannot commit or roll back together unless something coordinates both, which is what two-phase commit, below, does.

:::: beat
The cache and the database have no shared transaction manager. The only thing that knows both writes exist is your app server, and it learns what happened only from replies over the network, called **acknowledgements** or acks.

An ack can be lost *after* the write committed. Then the app sees exactly what it would see if the write had never arrived: silence. Retry? Undo the cache write? The cache already said ok, so undoing means a second write that puts 250 back: one more network request, with its own reply that can be lost, and it can overwrite a newer price someone saved in the meantime. Every answer opens another branch.

::: fig
```seq
app -> db: price = 280
db -x app: ack
app -> cache: price = 280
cache --> app: ok
note app: did it commit?
```
:::
::::

:::: beat
The table shows the cases the app has to tell apart. Read the middle column: different realities look identical from where the app stands.

::: fig What the app can and can't tell apart
| What happened | What the app sees | Why the obvious move hurts |
|---|---|---|
| The write never reached the database | No reply | Nothing yet: a retry is exactly right here |
| The database committed, then the ack was lost | No reply, as above | Undoing the cache write leaves cache 250 and database 280: your undo made the mismatch. A retry is safe only if the write is idempotent (below) |
| The undo write's ack is lost too | Silence again | You no longer know the state of either machine |
| Both writes succeeded, a few milliseconds apart | Two oks | A reader in between saw 280 on one and 250 on the other |
| "Add ₹100 to wallet" committed, ack lost, app retries | No reply, so it retries | The customer is credited twice |
| A participant voted yes in two-phase commit, then the coordinator crashed | Nothing; the participant waits | It keeps its locks and cannot decide alone (next section) |
:::

The second row is not special to caches. Even with one database, the reply to your own commit can be lost on the way back. What the single database guarantees is that it never ends up half-done.

::: fold The lecturer's two-body analogy | Sun, Jupiter
The Sun and Jupiter both orbit a shared centre of mass that sits just outside the Sun's surface ([NASA](https://spaceplace.nasa.gov/barycenter/en/)), and adding a third body makes the orbits far harder to predict. Likewise, keeping one value identical on two machines is hard, and every machine you add makes it harder.
:::
::::

## Two-phase commit, as far as you need it here

:::: beat
The lecturer corrected himself as he introduced it: "not a solution, but a protocol". **Two-phase commit (2PC)** has a **coordinator**, here the app server, run two rounds.

1. **Prepare.** Ask every participant to do the write without making it final, save it durably, and vote. A yes is a promise: "I will commit if you tell me to, even after a crash."
2. **Commit or abort.** If every vote is yes, write the decision "commit" to the coordinator's own durable log, then tell all of them to commit. If any says no or stays silent, tell all of them to abort. A coordinator that crashes and restarts reads its log and sends the decision again.

The lecturer calls a cache kept in step this way a **write-through cache**: the same write goes through to both. Industry usage is looser. AWS calls any design that updates the cache whenever it writes the database "write-through", one write after the other, with no 2PC.

::: fig
```seq
app -> db: prepare price = 280
db --> app: yes
app -> cache: prepare price = 280
cache --> app: yes
app -> app: log commit
app -> db: commit
app -> cache: commit
ok cache,db: both commit, or neither
```
:::
::::

:::: beat
What 2PC buys, and what it doesn't:

- **It gives an atomic commit.** No participant commits while another aborts.
- **It does not make the change appear everywhere at once.** The two commit messages land at slightly different moments, and a reader in between can see the new value on one participant and the old one on the other. MongoDB's docs describe exactly this for its own transactions across shards ([read isolation](https://www.mongodb.com/docs/manual/core/read-isolation-consistency-recency/)).
- **It is slow, and it can stall.** Every write waits for two rounds of messages, prepare then commit, plus a log write on disk. A participant that voted yes must wait for the decision while holding its locks, and if the coordinator crashes it can neither commit nor abort on its own. PostgreSQL's [`PREPARE TRANSACTION`](https://www.postgresql.org/docs/current/sql-prepare-transaction.html) page warns that a prepared transaction keeps its locks until something finishes it; more in [Replication, CAP and quorums](/sessions/replication-cap-quorums/).
- **A plain cache can't vote.** Redis has no prepare step and no rollback ([Redis transactions](https://redis.io/docs/latest/develop/using-commands/transactions/)), so 2PC across PostgreSQL and Redis needs machinery you would have to build yourself.

::: fig
<Board src="/boards/L05/write-through-2pc.jpg" at="1:17:20" caption="The write w(a:20) reaches the cache, but the database's ack is crossed out, so the server can't tell what happened. 2PC is circled as the protocol for this case. The box on the right is a transaction: one statement failed (red cross), so all of them roll back. Bottom right, the two-body sketch." />
:::
::::

## Do you even need it?

**Immediate consistency**, in the class's terms, means that once a change is confirmed, every later read returns the new value, whichever copy answers. **Eventual consistency** means copies may lag, but once writes stop they all catch up, with no promised deadline; the lecturer's examples were five minutes, twenty minutes, a day. The lecturer's point: most systems choose low latency and accept eventual consistency, and strict write-through is for data where consistency is "of paramount importance".

For the biryani, the browse screen can be eventually consistent, but checkout cannot charge a price the customer never saw. So checkout skips the cache: inside the transaction that creates the order, it reads the price from the **primary** database (the copy that takes writes, not a replica that may lag, see [Replication, CAP and quorums](/sessions/replication-cap-quorums/)), records it on the order and charges exactly that, showing the customer first if it changed.

## Which guarantee does each technique give?

:::: beat
Each technique answers one question. Mixing them up is how designs end up with a guarantee nobody actually built.

::: fig One question per technique
| Technique | The question it answers | What it does not promise |
|---|---|---|
| Retry with backoff | When should I try again? | That repeating is safe, or that it ever succeeds |
| Idempotent operation | Is doing this twice the same as doing it once? | That it happened at all |
| Atomic commit (2PC) | Can one side commit while the other aborts? | That readers see both changes at once, or progress if the coordinator dies |
| Read isolation | What can a reader see while a write is in progress? | Anything outside the system enforcing it, such as a separate cache |
| Durability and replication | What survives a crash, and when can other copies read it? | That the copy you read is up to date |
:::

An operation is **idempotent** if doing it twice has the same effect as doing it once. "Set price to 280" is; "add ₹100" is not, so it needs a unique **idempotency key** the server checks before applying a repeat, as [Why can one tap on Pay charge you twice?](/sessions/network-fundamentals/02-pay-twice) shows. Idempotency only makes *your own* repeat harmless. A late retry of "set price to 280" still overwrites a newer 300 that someone saved in between.
::::

::: fold Delete on write, and the race it leaves | cache-aside, leases
The usual alternative to 2PC is cache-aside: update the database, then delete the cached key, with an expiry time as a backstop. That leaves one rare race, which Facebook's memcache paper calls a **stale set**:

```seq
actors: Reader Writer cache db
Reader -> cache: get x
cache --> Reader: miss
Reader -> db: read x
db --> Reader: 42
Writer -> db: x = 43
Writer -> cache: delete x
Reader -> cache: set x = 42, late
bad cache: 42, DB has 43
```

The slow reader's set lands after the delete, and the cache keeps 42 until the entry expires or is deleted again. Meta's [Cache made consistent](https://engineering.fb.com/2022/06/08/core-infra/cache-made-consistent/) shows the same race with an update in place of the delete.

A version number stored with each cached value does not fully fix it. A delete removes the entry and its version together, and even a cache that keeps the newer entry can evict it before the late set arrives, which Meta points out. Either way the cache has nothing left to compare against. Facebook's memcache uses **leases** instead. On a miss, the cache hands the reader a token for that key; a delete invalidates the token; a set carrying an invalid token is refused ([Scaling Memcache at Facebook](https://www.usenix.org/system/files/conference/nsdi13/nsdi13-final170_update.pdf), section 3.2.1).
:::

::: check A price update writes the database, then the cache. The database write succeeds, and the app server crashes before it reaches the cache. What do customers see, and for how long?
The old price, until something replaces the cached copy: its expiry time runs out, it is evicted, or a later write overwrites it. With no expiry set, the old price can stay for as long as the key stays in memory. That is why cache-aside designs keep an expiry time as a backstop, and why checkout reads the price from the primary database rather than the cache.
:::

::: check Why can PostgreSQL roll back a transaction that touched two tables, but not one that touched PostgreSQL and Redis?
Inside PostgreSQL, one transaction manager tracks every change the transaction makes and decides commit or abort for all of them together. PostgreSQL and Redis each manage only their own work, Redis has no rollback at all, and nothing sits above both. The app in the middle sees only network replies, which can be lost, so it cannot always tell what either side did.
:::

::: check A wallet app sends "add ₹100", times out and retries with backoff. What can go wrong, and what fixes it?
If the first request committed and only the reply was lost, the retry credits the wallet twice. Backoff decides when to retry, not whether retrying is safe. Send an idempotency key with the request. The server stores that key in the same database transaction as the credit, so a retry finds the key and gets the first result back instead of a second credit.
:::
