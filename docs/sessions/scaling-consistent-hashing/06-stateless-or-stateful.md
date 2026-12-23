---
title: "Why is adding app servers easy but splitting a database hard?"

actors: [lb, {id: a1, label: "App 1", icon: app}, {id: a2, label: "App 2", icon: app}, {id: router, label: "Shard router", icon: lb}, {id: s0, label: "Shard 0", icon: db}, {id: s1, label: "Shard 1", icon: db}]
focus: router
---

:::: beat
Requests for user 100's profile, `getProfileData(uid: 100)`, keep arriving. The load balancer sends each one to App 1 or App 2, and either gives the same answer. Then the database outgrows one machine and is split in two: some users' rows on Shard 0, the rest on Shard 1. User 100 lives on Shard 1. A read for user 100 sent to Shard 0 finds nothing.

::: fig
```seq
lb -> a1: get profile 100
lb -> a2: get profile 100
ok a1,a2: same answer
note s0,s1: now split
a2 -> router: read user 100
note router: no rule yet
router -> s0: read user 100
bad s0: no such user
```
:::

::: predict
A request for user 100's profile goes to a machine picked at random. Among app servers that works every time; among shards it breaks. What do the app servers have that the shards don't, and could an app server lose it?
:::
::::

## Any copy can answer

:::: beat
In most apps, an app server only runs code: the functions and APIs you wrote. When it needs data it asks the database, which every app server shares. The lecturer's example was a `sqrt()` function deployed on every server. Whichever server gets `sqrt(16)`, the answer is 4. So spreading requests across app servers feels natural: even if a request lands on a different server than you meant, it gets the same answer.

A server is **stateless** when it keeps nothing about a client from one request to the next, so any copy can take any request. In REST, the style most web APIs follow, as Roy Fielding [defined it](https://ics.uci.edu/~fielding/pubs/dissertation/rest_arch_style.htm#sec_5_1_3), each request carries everything needed to understand it, and the client keeps the session. Reading a shared database doesn't change that.

A server is **stateful** when it keeps data that later requests depend on, such as a database's rows or a user's session in its memory. Then it matters which copy a request reaches, and whether that copy is up to date. App servers are usually stateless. A database is always stateful, because keeping data is its job. Split across machines, each holding different rows, it is also partitioned: each request has to find the one machine with its data.

The lecturer started from the same place, every request independent of the ones before and after it, then gave the class a shorthand: stateless means every copy holds the same data or none holds any; stateful means copies hold different data, so if A lives only on server 1, a request for A must go to server 1. The example is right. But the shorthand sorts servers by where their data sits, not by whether they keep any, and that hides a cost.

::: fig
<Board src="/boards/L04/stateful-split.jpg" at="1:19:00" caption="Many requests to one server on the left, split across three on the right. Fine for code that runs anywhere; for data, each request now has to find the one server holding its slice." />
:::
::::

## Four things people mean by state

:::: beat
The shorthand folds four different ideas together. Keep them apart:

::: fig Four things people mean by state
| Idea | What it means | Example |
|---|---|---|
| Request independence | Each request carries what's needed to handle it; the server keeps no session | A REST call that carries the user ID and token |
| Session affinity | A client must come back to the same server | A cart kept in one app server's memory |
| Replicated state | Every copy holds the same data, copied between them | Read replicas; routers sharing one map |
| Partitioned state | Each machine holds different data | Shards |
:::

"Every copy holds the same data" is replicated state. Such servers may keep no client session, so in the REST sense they are stateless, but they do hold state, and someone has to keep the copies in sync. The lecturer called routers holding identical maps stateless; [How do you decide which shard holds each user?](/sessions/scaling-consistent-hashing/07-pick-a-shard) shows what keeping those maps in sync costs.
::::

:::: beat
A student asked when app server requests stop being stateless. The lecturer's answer: the requests stay stateless, since they are mostly REST calls, but the server can become stateful. Send `getProfileData(uid: 100)` to three app servers and you might get the current profile from one, an older version from another, and a 404, not found, from the third.

This happens when app servers keep data in their own memory, usually a local cache with different users on each server. A plain cache miss is harmless: the server reads the database instead. Stale answers come from a local copy that missed an update. A 404 comes when the data lives in one server's memory and nowhere else, or when a server cached "not found" before the row existed. Caches like these are compared in [Can another server see what this server cached?](/sessions/caching-sharding/03-shared-or-local). Servers holding open connections are stateful in the same way: a WebSocket stays open to one server, so anything pushed to that user must go through it.

::: fig
<Board src="/boards/L04/profile-100.jpg" at="1:25:40" caption="getProfileData(uid: 100) going to one server, then spread across three copies. If a copy answers from its own memory, its data can be stale or missing, so the three can give different answers." />
:::
::::

## Splitting a database

:::: beat
One database holds data A, B, C and D and is running out of room. Scaling out means A on one machine, B on another, and so on. Each machine holds a **shard**, a subset of the rows, and each row belongs to exactly one shard. Requests for A must now reach the machine holding A.

Real data is not a string of characters you can cut anywhere. It is tables. The lecturer listed Scaler's: users, sessions, modules, contests, problems, problem submissions, user contest performance, user company and user company status. Put a few tables on each machine and one page can need several machines, which adds latency. Instead you choose a **shard key** (the lecturer calls it the partition key): a column, or a few columns, whose values decide each row's machine, picked so most requests need only one. Choosing it is the subject of [How do you split a database that outgrew one machine?](/sessions/caching-sharding/09-split-by-what); this session assumes `user_id`.

::: fig
<Board src="/boards/L04/scaler-tables.jpg" at="1:24:20" caption="One database holding ABCD split into A, B, C and D, beside the start of Scaler's table list." />
:::

Once the data is split, three things must always hold:

1. **Existing data is placed correctly**, each row on the shard its key says.
2. **New data is created on its shard.** A new user's rows must go where later reads will look for them.
3. **Every read is routed to the shard holding the data.** Ask the wrong one and the answer is "data does not exist".
::::

And one goal on top: **even spread**. With machines of the same size, each shard should get about the same data and the same work, and each app server about the same work.

## Something has to route

:::: beat
The lecturer gave two reasons to route requests. One is **correctness**: the servers are stateful, so user 100's request must reach the shard holding user 100. The other is **fairness**: spread the load so no server melts while another sits idle. Stateless app servers need only fairness. Shards need both.

> A wrong app server still answers; a wrong shard cannot.

This site gives the two jobs two names. A **load balancer** spreads requests across interchangeable app servers. A **shard router** maps a key to the shard that owns it. The lecturer used one name, load balancer, for both, but they are different jobs, often done by different software. Deciding which machines belong to the cluster at all is a third job again, which the database usually handles itself.

::: fig
```seq
lb -> a2: getProfileData(100)
note a2: any app server works
a2 -> router: read user 100
router -> router: user 100 is on Shard 1
router -> s1: read user 100
s1 --> router: profile
```
:::
::::

::: fold Where the shard router runs | MongoDB, Redis Cluster, Cassandra
A shard router doesn't have to be a separate machine. MongoDB runs it as a separate program: apps talk only to [`mongos` routers](https://www.mongodb.com/docs/manual/core/sharded-cluster-query-router/), which cache which data lives on which shard. Redis Cluster clients usually keep that map themselves and send each command straight to the right node. In Cassandra, whichever node receives a request coordinates it.
:::

What rule should the router follow? [How do you decide which shard holds each user?](/sessions/scaling-consistent-hashing/07-pick-a-shard) starts from the simplest one.

## How does the load balancer know who is alive?

:::: beat
Sending a request to a dead server fails, so the load balancer keeps a list of the servers that are up. It learns this through **health checks**, where it pings each server on a schedule, or **heartbeats**, where each server reports in.

::: fig
```seq
lb -> a1: health check
a1 --> lb: 200 OK
lb -> a2: health check
bad a2: no reply in 5 s
lb -> a2: 30 s later, again
bad a2: no reply
note a2: off the list
lb -> a1: every request
```
:::

The lecturer separated two kinds of trouble:

- **A blip.** A server stops answering for a moment. After enough failed checks it drops off the list, and it goes back on after a few good checks in a row.
- **A dead machine.** It ran out of memory, hit a bug in the code or a bad query, or the hardware failed. The team deploys a replacement, often at a new address, and the load balancer has to be told about it.

Noticing takes time. A check fails on a timeout or a wrong response, and a load balancer usually waits for a few failures in a row before acting, so with common default settings a dead server can keep receiving requests for about a minute. Shorter intervals and lower thresholds find failures sooner, but are more likely to take a briefly slow server for a dead one.

::: fold Where "about a minute" comes from | AWS defaults
AWS's Application Load Balancer, by [default](https://docs.aws.amazon.com/elasticloadbalancing/latest/application/target-group-health-checks.html), checks each server every 30 seconds, waits 5 seconds for a reply, takes a server out after 2 failures in a row and puts it back after 5 successes in a row. A server that dies fails the next check, then the one 30 seconds later, so it leaves the list 35 to 65 seconds after it died, depending on when in the cycle it went down. The diagram shows those two failed checks.
:::
::::

For stateless app servers, taking a dead one off the list is the whole fix, as long as the others have room for its share. A check can still pass while real requests fail, the subject of [How can a server pass its health check and still fail searches?](/sessions/uneven-load-lab/09-ready-but-failing). For a shard, the router can stop sending to it, but with no replicas, as in this example, its data is still only there. What a router should do then is the subject of [What stops one dead shard from taking down the next?](/sessions/scaling-consistent-hashing/09-virtual-nodes).

::: check A shopping site keeps each user's cart in the memory of whichever app server they reached first. What changes, and what are the two ways out?
The app servers now need session affinity: a user's next request must reach the server holding their cart, or the cart looks empty. One way out is to pin each user to the same server every time, often called sticky sessions, and accept that carts vanish when that server dies. The other is to move carts to a shared store, such as the database or a shared cache, so the app servers are stateless again and any of them can answer.
:::

::: check Why not split Scaler's database by table, with users on one machine and problem submissions on another?
Showing a student their submissions needs the user's row and their submissions, so one request now touches two machines. That is more network work, even if the two queries run in parallel, and a failure on either machine breaks the page. Splitting by `user_id` keeps one user's rows together, so most requests need one shard; [Which key avoids asking every shard?](/sessions/caching-sharding/10-avoid-fan-out) covers requests that would otherwise ask them all.
:::

::: check A chat app keeps each user's WebSocket open to one app server. The app servers keep no other data. Are they stateless?
Not for routing. Each open connection is state on one server, and a message pushed to that user must go through that server. If it dies, its connections drop and each app has to reconnect, possibly to another server. In the table's terms, each server holds partitioned state, the connections of its own users, even if every message carries everything needed to handle it. WebSockets are covered in [Application layer protocols](/sessions/application-layer/).
:::
