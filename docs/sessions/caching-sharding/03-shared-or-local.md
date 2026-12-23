---
title: "Can another server see what this server cached?"

actors: [lb, {id: a1, label: "App 1", icon: app}, {id: a2, label: "App 2", icon: app}, cache, db]
focus: cache
---

:::: beat
A cricket app serves the live score from three app servers behind a load balancer. To spare the database, each server keeps the scorecard in its own memory for a few seconds. You pull to refresh three times and see 142/3, then 141/3, then 142/3. The score went backwards. Nothing crashed: each refresh landed on a different server, and each server copied the scorecard at a different moment.

::: fig
```seq
lb -> a1: score?
a1 -> a1: own copy
a1 --> lb: 142/3
lb -> a2: score?
a2 -> a2: own copy
a2 --> lb: 141/3
bad a2: one ball behind
```
:::

::: predict
Server 1 has the newer scorecard in its memory. Your next request lands on server 2. Should server 2 look inside server 1's memory?
:::
::::

> Every cached copy has an owner. Before you cache anything, know who can read the copy, who fills it and what clears it.

## Could it, and should it?

:::: beat
The lecturer split the question in two. *Could* server 2 read server 1's memory? Yes, if you write the code for it. *Should* it? No. App servers are meant to know nothing about each other, not even that the others exist. That independence is part of what lets you add, remove or restart any of them freely, the stateless-server idea from [Why is adding app servers easy but splitting a database hard?](/sessions/scaling-consistent-hashing/06-stateless-or-stateful) A server that reads another server's memory ties the two together: server 2 now has to know where server 1 is, and when server 1 restarts or is removed, those lookups fail or need a fallback.

So a cache inside one app server is a **local cache**: only that server can read it. "Local" here means one owner, nothing more.

::: fig
<Board src="/boards/L05/local-cache-cross-server.jpg" at="0:36:30" caption="Each app server holds its own cache (green). The orange request cached a:10 on the middle server. The pink request lands on the top server, and the pink curve is that server reaching into the middle server's cache: the lookup the lecturer drew and then rejected." />
:::
::::

## One shared copy

:::: beat
Put a cache tier between the app servers and the database, a separate service such as Redis or Memcached, and every app server asks the same place. That is a **shared cache**, which the lecturer calls a **global cache**: a value one server stored is visible to every server, including one you add tomorrow.

The price is a network hop on every lookup and one more system to run. You can also run both: a server checks its own memory first, then the shared cache, then the database. Then every change has more copies to reach.

::: fig
```seq
lb -> a1: score?
a1 -> cache: get score
cache --> a1: miss
a1 -> db: read score
db --> a1: 142/3
a1 -> cache: set score
lb -> a2: score?
a2 -> cache: get score
cache --> a2: 142/3
ok a2: server 1's copy
```
:::
::::

## The read path, and the write the class left out

:::: beat
The pattern above is called **cache-aside**, or lazy loading. The cache never talks to the database; your application does all the work:

1. **Read.** Ask the cache. On a hit, return the value.
2. **Miss.** Read the database, store the answer in the cache, return it.
3. **Write.** Update the database, then **delete** the cached key. The next read misses and fetches the new value.

The class's version stops at writes that skip the cache and go straight to the database, with no step 3. Treat that as the starting design, not the finished one: [Why did the app show the old price?](/sessions/caching-sharding/05-stale-price) shows the stale reads it produces.

The order in step 3 matters. Delete first, and a read that slips in before the database update misses, fetches the old value and puts it straight back ([Microsoft's cache-aside notes](https://learn.microsoft.com/en-us/azure/architecture/patterns/cache-aside) spell out this trap). Facebook's memcache deletes on writes instead of overwriting, because a delete is safe to repeat ([Scaling Memcache at Facebook](https://www.usenix.org/system/files/conference/nsdi13/nsdi13-final170_update.pdf), section 2). Even database-then-delete leaves a small gap, which the same unit shows.

::: fig
```seq
a1 -> db: update score
db --> a1: ok
a1 -> cache: delete score
gap
a2 -> cache: get score
cache --> a2: miss
a2 -> db: read score
db --> a2: new score
a2 -> cache: set score
```
:::
::::

:::: beat
A hit can save more than one query, because cached values are often derived, as in [Where can a copy of the data live?](/sessions/caching-sharding/01-where-copies-live): a tournament's points table is not a column anywhere.

**Two different "gets".** Keep these apart, because APIs and coding problems use the same word for both:

- The **cache's own get** returns the value or reports a miss, and a miss fills nothing in. The cache does not go and fetch anything. Redis [`GET`](https://redis.io/docs/latest/commands/get/) on a missing key just returns nil.
- The **application's read** calls the cache's get and, on a miss, loads from the database and fills the cache. Only this one ever reaches the database.

::: fig
<Board src="/boards/L05/global-cache.jpg" at="0:45:20" caption="The shared cache (green box) sits between the app servers and the database load balancer. The write w(a:10) goes straight to the database; the read r(a?) checks the cache first; the new server at the bottom (teal) reads the same entry." />
:::

When you read a spec, check which one it describes. Whether a miss stops at "not found" or goes on to the database changes what every later request sees.
::::

## Who owns each copy

:::: beat
The table follows one value, the scorecard, along the whole request path, from the phone to the database. The first two rows come from [Where can a copy of the data live?](/sessions/caching-sharding/01-where-copies-live) and [When is a CDN worth paying for?](/sessions/caching-sharding/02-cdn-worth-it).

::: fig Five copies of the same value
| Copy | Who reads it | Who fills it | What clears it |
|---|---|---|---|
| HTTP cache on the phone | That device only | The device, from replies | Its expiry |
| CDN edge | Users of that edge | The edge, on a miss | Expiry, or a purge you send |
| Local cache in App 1 | App 1 only | App 1, on a miss | Expiry, eviction, a restart. Not a delete sent to the shared cache |
| Shared cache | Every app server | Any server that missed | Expiry, eviction, a delete after a write, a node failure |
| Database | Every app server | Writes | Nothing: it is the source of truth |
:::

Three caveats the cells leave out. Your servers can't reach into a phone's HTTP cache and delete an entry; it lasts until it expires, unless the app clears its own storage. A CDN edge reuses a stored reply only for requests that match its cache key, and only as your headers and the CDN's own settings allow. And a read replica of the database can lag behind it, as [Replication, CAP and quorums](/sessions/replication-cap-quorums/) explains.

Each local cache is a cache of its own: its own capacity, its own recency order, its own expiry times. The same key can be live on server 1, expired on server 2 and missing on server 3. A write on server 2 changes nothing on server 1. Capacity is a ceiling, not a reservation: with lazy loading, a server that has never been asked for anything holds nothing.

[Microsoft's guidance](https://learn.microsoft.com/en-us/aspnet/core/performance/caching/memory?view=aspnetcore-10.0) for in-memory caches on several servers says the same thing from the other side: either send each user to the same server every time (**sticky sessions**), or use a shared cache to avoid consistency problems.
::::

## One machine or several?

:::: beat
Caches like Redis and Memcached usually keep their data in RAM, and machines with huge RAM are expensive. When the shared cache outgrows one machine, you split it across several cache servers, the same way you split a database. That is a **distributed cache**. So two separate questions describe any cache: who can read it, and how many machines hold it.

::: fig Two questions, four kinds of cache
| | One machine | Split across machines |
|---|---|---|
| Only its own server reads it | In-process cache in a single app server: the everyday default | Local caches on many app servers, each independent |
| Every server reads it | One Redis instance | Redis Cluster, or Memcached with keys hashed to nodes |
:::
::::

The lecturer's quiz: are local caches on three app servers single-server or distributed? His answer was "inherently distributed": nobody designed a split, yet the cached data ends up spread across servers by however the load balancer spreads requests. More precisely, you get independent copies, and routing decides how much they overlap.

- **Route by key** (hash the key, as in consistent hashing): each key's requests reach one server, so each server caches its own slice. Close to a real split.
- **Round robin**: requests rotate across servers and the key plays no part, so over mixed traffic a popular key's requests reach most or all of them, and each caches its own copy of the same hot keys. Less a split than duplication. (Round robin itself is in [Which backend should get the next request?](/sessions/uneven-load-lab/06-next-turn).)

:::: beat
Trace it with round robin, three servers and six requests for the scorecard, one after another. Local caches pay one warm-up miss per server and store the scorecard three times; the shared cache pays one miss in total.

Scale that up. With 20 servers and 5 GB of local cache each, you pay for 100 GB of RAM but hold far less than 100 GB of distinct data, because every server keeps the same hot keys.

::: fig Six requests in a row, round robin
| Request | Local caches | Shared cache |
|---|---|---|
| 1, to App 1 | miss, database read | miss, database read |
| 2, to App 2 | miss, database read | hit |
| 3, to App 3 | miss, database read | hit |
| 4 to 6, to App 1, 2, 3 | hit | hit |
:::

These requests arrive one at a time. Many requests for the same key arriving at the same moment is a different problem: [What happens when a thousand requests miss at once?](/sessions/caching-sharding/07-stampede).
::::

::: check With local caches, what does round robin cost you compared with routing by key?
Round robin ignores the key, so over mixed traffic a popular key's requests land on most or all servers. Each of them misses once and then stores its own copy: one warm-up miss per server per hot key, and the same hot keys take space on every server, so the total distinct data you can cache shrinks. Routing by key sends repeat requests to the one server that already has the copy.
:::

::: check Each of 20 app servers keeps a 30-second local copy of the score in front of Redis. A scoring correction updates the database and deletes the key from Redis. What do users see?
For up to 30 seconds, any server still holding a local copy keeps serving the old score, so two users, or one user refreshing, can see different scores depending on which server answers. The delete reached only the shared copy, and in this design nothing tells the 20 local copies. The fixes: keep local copies very short-lived, send the invalidation to every server (Redis can push such messages to its clients, through [client-side caching](https://redis.io/docs/latest/develop/reference/client-side-caching/)), or skip the local layer for data that changes like this.
:::

::: check Your shared cache now holds 200 GB across several Redis nodes. What decides which node holds `score:match42`?
In Redis Cluster, every key maps to one of 16,384 **hash slots**: `CRC16(key) mod 16384`. Each primary node owns a set of slots. If the key contains a `{...}` part, only what is inside the first pair of braces is hashed, so `{match42}.score` and `{match42}.commentary` land in the same slot. A new node joins empty; moving slots to it (resharding) is a separate step that moves only those slots' keys ([cluster spec](https://redis.io/docs/latest/operate/oss_and_stack/reference/cluster-spec/), [scaling guide](https://redis.io/docs/latest/operate/oss_and_stack/management/scaling/)). Many Memcached clients use consistent hashing instead, from [WebRTC, scaling and consistent hashing](/sessions/scaling-consistent-hashing/).
:::
