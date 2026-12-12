---
title: Caching and sharding
description: Where caches live, how they go stale and how to keep them useful, then how to pick a sharding key that actually spreads your data.
outline: [2, 2]
---

# Session 5: Caching and sharding

**3 Dec 2026 · Kshitij · about 70 minutes of reading**

**You'll be able to**

- Point to every place a copy of data can be cached between a phone and a database, and say what each one is good for.
- Explain why a cache serves stale data, why "just write to both places" is hard, and pick between TTL (an expiry timer on each entry), write-through, write-around and write-back for a given feature.
- Spot a TTL stampede before it takes down your database, and name two ways to prevent it.
- Build an LRU or LFU (least recently or least frequently used) cache with expiry, and know which removals count as evictions and which do not.
- Judge a sharding key against four properties and defend your choice with the queries the system runs.

**The story so far**

[Session 4](./04-hld-fundamentals-2) scaled Bitebuddy, our running food delivery app, horizontally: many app servers behind a load balancer, and consistent hashing to decide which server owns which key. That fixed the "one machine is too small" problem but left two new ones. Every request still pays for a trip to the database, and the database itself will soon outgrow one machine. This session answers both: **caching** keeps hot data close so reads are cheap, and **sharding** splits the database so it can grow. It leans on DNS from [Session 2](./02-application-layer) and on consistent hashing from Session 4.

## Where can a copy of Bitebuddy's data live?

A customer opens Bitebuddy at 8 PM, taps "Paradise Biryani", closes the app, and opens the same restaurant again a minute later. The second time the menu appears instantly. Nothing about the restaurant changed. Something, somewhere, kept a copy.

::: tip Predict first
Between the customer's phone and Bitebuddy's database, how many different places could have kept that copy? Count them before reading on.
:::

A **cache** is a second, redundant copy of data kept somewhere faster or closer than the original, so that reads take less time. The lecture's point is that caching is not one box in the diagram. **A cache can sit at every layer between the user and the database, and most real systems use several at once.**

### On the client

The browser (or app) is the closest cache of all: no network at all. Browsers give you four storage options, each for a different job.

| Storage | Rough size | Lives until | Good for |
|---|---|---|---|
| Cookies | About 4 KB each | Their expiry date | Small tokens sent with every HTTP request to the site that set them, like a session token |
| Session storage | About 5 MB per site | The tab closes | Data for one tab, like a half-filled form |
| Local storage | About 5 MB per site | You clear it | Preferences shared by all tabs, like dark mode |
| IndexedDB | Large, often many GB | You clear it | Big structured data for offline-capable apps |

The lecture's examples:

- **Session storage** is per tab. Fill in part of a long form, reload, and the answers come back. Open the same link in a new window and they are gone, because that window has its own session storage. This "session" has nothing to do with logging in.
- **Local storage** is shared across tabs. Hotstar let viewers watch five free minutes of a match without logging in and remembered that in local storage. Clear local storage and you get five more minutes.
- **IndexedDB** holds large amounts of data for apps that need it.

::: warning The lecturer simplified this
The board listed session storage as under 10 MB and local storage as 10 to 20 MB. Current browsers allow about 5 MB each for local and session storage per site, and cap Web Storage at 10 MB in total. IndexedDB is limited by disk size rather than a fixed number: Chrome allows an origin up to 60% of the disk. Under disk pressure a browser may also clear stored data on its own, so "until you clear it" is a best case. The Hotstar example also shows the catch with client storage: **the user controls it**. Never store anything there that decides what they are allowed to do.
:::

For Bitebuddy: dark mode goes in local storage. A cart that should survive a reload of the same tab can go in session storage. The login token goes in a cookie.

### On the way out: DNS

Before the first request leaves the phone, the app must turn `bitebuddy.com` into an IP address. You met DNS in [Session 2](./02-application-layer). Every stop on the way to the resolver caches answers too:

```mermaid
flowchart LR
  B["Browser DNS cache"] -->|miss| O["OS DNS cache"]
  O -->|miss| R["Home router"]
  R -->|miss| Res["ISP resolver, with its own cache"]
  Res -->|"1: who runs .com?"| Root["Root server"]
  Res -->|"2: who runs bitebuddy.com?"| TLD["TLD server for .com"]
  Res -->|"3: IP of bitebuddy.com?"| Auth["Authoritative server"]
```

A hit at any cache stops the walk. On a full miss, the resolver itself asks the root, then the TLD server, then the authoritative server, one after another, exactly as the board drew it. A `curl` from a terminal skips the browser's cache but still uses the operating system's. Your router often acts as a small resolver with its own cache; the lecture suggested running `dig` and checking which resolver answered. It is frequently the router.

### On the backend

Inside Bitebuddy's data center, every layer can cache:

```mermaid
flowchart LR
  C["Client"] --> LB["Load balancer acting as reverse proxy"]
  LB --> AS["App server: RAM cache"]
  AS --> RC["Dedicated cache: Redis or Memcached"]
  AS --> DB["Database: its own buffer cache"]
```

- **Load balancer.** If some request is very frequent and its answer is the same for everyone, the load balancer can answer it directly. It now stands in for the app servers, which is exactly what a **reverse proxy** is: a server that answers on behalf of the servers behind it. Strictly, a load balancer that terminates the client's HTTP connection (a layer 7 one) already is a reverse proxy; caching just means it answers some requests itself. A layer 4 load balancer that only forwards packets cannot cache responses. Many proxy and load balancer products, NGINX for example, offer this caching.
- **App server.** It is just a machine with RAM and a disk. It can keep recent answers in memory so it does not ask the database again.
- **Database.** MySQL and PostgreSQL keep hot pages in RAM on their own. That is why a database server with 500 GB of disk and very little RAM performs badly. The lecture said RAM should grow in proportion to the data; more precisely, it should hold the part of the data that is read often (the working set).
- **A dedicated cache tier.** Redis, Memcached and Aerospike are common choices for a separate caching layer (Redis is also used as a database and message broker). They look data up by key like a hash map, so a lookup is O(1) on average: about the same small amount of work however big the cache grows.

<Board src="/boards/L05/cache-layers.jpg" at="0:19:20" caption="Client storage sizes on the left; inside the backend box, the load balancer (orange) is labelled reverse proxy when it starts answering requests itself." />

::: details Check yourself: A user clears local storage on Hotstar and gets another five free minutes. What design mistake does that expose?
The free-trial state was stored somewhere the user controls. Anything that grants access should be checked on the server, keyed to an account or a device fingerprint, not trusted from the client.
:::

::: details Check yourself: Why does a database server need lots of RAM even though the data lives on disk?
The database caches hot pages in memory. With too little RAM, almost every query goes to disk, which is orders of magnitude slower.
:::

::: details Check yourself: You run `curl https://bitebuddy.com` twice. Which DNS cache can answer the second lookup, and which one can't?
The OS cache (and router, resolver) can answer it. The browser's DNS cache cannot, because curl is not a browser. This is the same lookup chain you saw in Session 2.
:::

<Done id="L05-u1" />

## When is a CDN worth paying for?

Bitebuddy's servers run in a US data center. A customer in Bangalore scrolls the home screen: 40 dish photos, a promo video, the app's JavaScript and CSS. Every byte crosses an ocean. The home screen takes four seconds to fill.

::: tip Predict first
Of the HTML, the CSS and JavaScript, the dish photos and the promo video, which can be served by someone other than Bitebuddy's own servers?
:::

A **content delivery network (CDN)** is a company with servers spread across the world (Akamai, Cloudflare, AWS CloudFront and others) that keeps copies of your files close to your users. A Bangalore user then downloads the photo from a server in Bangalore instead of one in the US.

The answer to the prediction is: all of them. The lecture's rule: **the only condition for serving something from a CDN is that it is static: the same for every user and unchanged until your team decides to change it.** An HTML template, CSS, JavaScript, images and videos all qualify. A user's order history does not, because it differs per user and changes all the time.

::: warning The lecturer simplified this
That rule is about what a CDN should *cache*. CDNs can also carry dynamic responses: personalised ones pass through the edge to your servers uncached (AWS CloudFront has a ready-made "caching disabled" policy for exactly this), and public data that changes, like a menu, can be cached for a few seconds or minutes.
:::

A rough worked example. One round trip between Bangalore and a US data center takes roughly 200 to 250 ms; to an edge server in the same city, roughly 10 to 20 ms. Suppose loading the home screen needs about 15 round trips one after another (connection setup, the API call, the HTML, then batches of photos and scripts). From the US that is 15 × 230 ms, about 3.5 seconds before counting download time. With a CDN, say 3 of those round trips are still the API call to the US and the other 12 go to the Bangalore edge: 3 × 230 + 12 × 15 ms, about 0.9 seconds.

```mermaid
flowchart LR
  U["User in Bangalore"] -->|"API call: order status"| US["Bitebuddy servers, USA"]
  US -->|"small JSON plus image links"| U
  U -->|"download photos, video, JS"| CDN["CDN edge server, Bangalore"]
```

The app server still answers the API call, but for heavy files it returns a **link** to the CDN copy instead of the bytes. The phone then downloads from the nearby edge. Say the link is `https://img.bitebuddy-cdn.com/dish/981.jpg`. If the Bangalore edge already has that photo, it answers at once. If not, it fetches the photo once from Bitebuddy's own servers (the **origin**), keeps a copy, and serves every later request for it locally. A student asked whether you must write code for this. Usually not: you configure the framework to mark certain fields (say, `dish.photo`) as CDN-hosted, and it generates CDN URLs when it builds responses.

The lecture called CDNs the backbone of the internet, saying roughly 80 to 90% of traffic flows through them. Treat that number as rough, but the point stands: most heavy traffic online today is served from CDN edges.

### Don't reach for a CDN by reflex

The lecturer's interview warning: candidates hear "videos" and immediately say "CDN". A CDN costs real money, so justify it:

- **Where are your users, and where are your servers?** Users in India and servers in India, with no video streaming, means your own servers can serve HTML and CSS just fine.
- **Are you streaming or storing?** A video archive that is rarely watched gains little. A platform where many users watch the same videos, like YouTube or trending reels, gains a lot.
- **What can your servers handle?** A CDN also takes load off your origin servers.

Two student questions worth keeping:

- *Why not rent servers in many cities and build our own CDN?* You would pay for whole servers in every city even for small traffic, plus setup and maintenance, and load would differ wildly between locations. CDN companies spread that cost across thousands of customers.
- *Should large non-live videos go through a CDN?* Yes. "Streaming" here includes on-demand playback, not only live streams.

A CDN is neither a client cache nor a backend cache. Think of it as a third-party cache sitting between the two.

<Board src="/boards/L05/cdn-static.jpg" at="0:28:40" caption="The page's parts on the right (HTML, CSS and JS, images and video) are all ticked as CDN-servable because they are static; the user far from the server is bottom left." />

::: details Check yourself: Bitebuddy's restaurant menu changes a few times a day. Can the menu JSON go on a CDN?
Not as a plain static file with a long lifetime, because it changes and stale prices hurt. The dish photos can. You could put the menu on a CDN with a short expiry, but the safe default is to serve menu data from your own servers and cache it there.
:::

::: details Check yourself: Your users and servers are both in Mumbai and you serve only text. An interviewer asks if you'd add a CDN. What do you say?
Probably not yet. The latency gain is small and the cost is real. Revisit if you add images or video at scale, or expand to users far from Mumbai.
:::

::: details Check yourself: The phone asks for `img.bitebuddy-cdn.com`. How does it end up at a server in Bangalore and not one in the US?
DNS, from Session 2. The CDN runs the authoritative name server for that domain, and it answers with the IP of an edge server near the resolver asking. Some CDNs instead announce one IP from many places and let internet routing pick the nearest (anycast).
:::

<Done id="L05-u2" />

## Can another server see what this server cached?

Bitebuddy runs three app servers behind a load balancer. Each keeps recent menus in its own RAM. A restaurant owner refreshes her dashboard three times and sees three slightly different menus: each refresh landed on a different server, and each server cached a different moment.

::: tip Predict first
Server 1 has cached `menu:42`. A request for `menu:42` lands on server 2. Should server 2 check server 1's memory?
:::

No. App servers should not even know the others exist; that is what lets you add and remove them freely (Session 4's stateless servers). So a cache inside one app server is a **local cache**: only that server can use it.

Put a shared cache tier, say Redis, between the app servers and the database, and every app server reads the same copy. That is a **global cache**: any server, including one you add tomorrow, sees what any other server cached.

You can also run both. The app server checks its own RAM first; on a miss it asks Redis; only if Redis also misses does the query reach the database.

```mermaid
flowchart TB
  subgraph Local["Local caches"]
    A1["App 1 with cache"]
    A2["App 2 with cache"]
    A3["App 3 with cache"]
  end
  subgraph Global["Global cache"]
    G1["App 1"] --> R["Redis"]
    G2["App 2"] --> R
    G3["App 3"] --> R
  end
```

### The read path

This is how a typical cache is used, and the lecture's default throughout. Industry calls it **cache-aside** or lazy loading.

```mermaid
sequenceDiagram
  participant App as App server
  participant C as Cache
  participant DB as Database
  App->>C: get menu:42
  alt hit
    C-->>App: menu
  else miss
    C-->>App: nothing
    App->>DB: query menu 42
    DB-->>App: menu
    App->>C: set menu:42
  end
```

- **Reads** check the cache first. A hit returns immediately. A miss goes to the database, and the answer is stored in the cache for next time.
- **Writes** skip the cache and go straight to the database. The cache exists to make reads fast.

The value of a hit is bigger than one query. Cached data is often *derived*: built from several joins (queries that combine rows from different tables), sub-queries and some code. "Average delivery time for this restaurant this week" is not a column anywhere. A hit skips all of that work.

### Single server or distributed?

A cache stores data in RAM, and machines with huge RAM are expensive. When the cached data outgrows one machine, you split it across several cache servers, exactly the way you shard a database. That is a **distributed cache**.

So two separate questions describe any cache:

| | One machine holds it all | Split across machines |
|---|---|---|
| Only one app server can read it | (rare) | Local caches on many app servers |
| Every app server can read it | Single Redis instance | Redis cluster |

A quiz from the lecture: are local caches on three app servers single-server or distributed? **Distributed, by accident.** Nobody designed a split, but each server caches whatever requests reach it, so the cached data is divided exactly the way the load balancer divides requests. With consistent hashing on the load balancer, each server's cache holds the keys that hash to it. With round robin, it is less a split than a copy: every server ends up caching the same popular keys.

A worked trace: three app servers, round robin, and six requests for `menu:42`.

| Request | Server | Local caches | Global cache (Redis) |
|---|---|---|---|
| 1 | App 1 | miss, DB query | miss, DB query |
| 2 | App 2 | miss, DB query | hit |
| 3 | App 3 | miss, DB query | hit |
| 4 to 6 | App 1, 2, 3 | hit | hit |

Local caches pay three misses instead of one and store `menu:42` three times. With 20 servers, a cache of 5 GB per server holds far less than 100 GB of distinct data, because the hot keys are duplicated on every server.

<Board src="/boards/L05/global-cache.jpg" at="0:45:20" caption="The global cache (green box) sits between the app servers and the database load balancer. Writes w(a:10) go straight to the database; reads r(a?) check the cache first, and the new server at the bottom (teal) can read it too." />

::: details Check yourself: With local caches and a round-robin load balancer, what do you pay compared with routing by key?
Round robin sends the same key to every server in turn, so each server misses once and then stores its own copy. You get one warm-up miss per server per key, and every hot key takes space on every server, so the total distinct data you can cache shrinks. Routing by key (hashing) sends repeat requests to the one server that already cached them.
:::

::: details Check yourself: Why don't writes go through the cache in the lecture's default design?
The cache's job is to speed up reads. Writing every update into it would fill it with data nobody may read and add a second place a write can fail. The next units show what this costs: stale reads.
:::

::: details Check yourself: Your cache cluster holds 200 GB across several nodes. Which earlier idea can decide which node holds `menu:42`?
Consistent hashing from Session 4: hash the key onto the ring and walk to the next node, so adding a cache node moves only a small slice of keys. Many Memcached clients work this way. Redis Cluster uses a different scheme with the same goal: it hashes every key into one of 16,384 fixed slots (CRC16 of the key, mod 16384), each node owns a range of slots, and adding a node moves whole slots to it.
:::

<Done id="L05-u3" />

## The cache is full. What do you throw out?

Bitebuddy's cache has 5 GB of RAM. The menus, restaurant pages and computed stats it would like to cache add up to 12 GB. A new request misses, the app fetches the answer, and goes to store it. There is no room.

::: tip Predict first
Which entry would you delete to make room, and how would you know it's the right one?
:::

**A cache always has limited capacity, because RAM costs far more than disk.** Keeping your whole database in RAM means paying for the data twice, once on disk and once in expensive memory. Faster storage costs more; you are always trading speed against money.

Limited space is only a problem when the **frequently read** data is bigger than the cache. If 5 GB of the 12 GB is what customers actually look at and the other 7 GB is rarely touched, a 5 GB cache serves almost everyone. Trouble starts when the hot set outgrows the cache.

Deciding what to remove to make space, and removing it, is called **eviction**. The rule you use is the **eviction policy**. The goal: delete the entry least likely to be asked for again. Delete something that will be asked for in a minute and you sabotage your own cache.

### Which policy?

| Policy | Removes | Fails when |
|---|---|---|
| LRU, least recently used | The entry read longest ago | A big one-time scan pushes out the hot set |
| LFU, least frequently used | The entry read the fewest times | A new item is going viral but has few reads so far |
| MRU, most recently used | The entry read most recently | Rarely the right choice; fits cyclic scans |
| FIFO | The oldest inserted entry | Old but popular items get removed |

The lecture also named MFU (most frequently used) and LIFO. They exist, but you will rarely pick them.

The lecture's LFU example: you cache 10 videos. Nine have millions of views, one has 100. LFU throws out the one with 100. But that video is in the cache because someone asked for it recently. Maybe it was uploaded five minutes ago and is about to go viral. Counting views does not tell you *when* they happened.

**LRU is the lecture's default and the usual starting point.** It keeps what was used recently, which works for most access patterns. (Out of the box Redis evicts nothing: its default policy, `noeviction`, rejects new writes when memory is full. Its docs recommend `allkeys-lru` as a good default, and that LRU is a close approximation that samples a few keys rather than keeping an exact list.) The lecture's advice: if you think LRU is wrong for you, first fix slow queries, schema design, client and CDN caching and your own algorithms. Swapping the eviction policy rarely moves the needle.

### How LRU works in O(1)

This is a classic coding round question and it is what the assignment builds on.

```mermaid
flowchart TB
  subgraph Map["Hash map"]
    k2["key menu:42"]
    k1["key menu:7"]
    k3["key menu:9"]
  end
  subgraph List["Doubly linked list, most recent on the left"]
    direction LR
    n1["node menu:42"] <--> n2["node menu:7"] <--> n3["node menu:9"]
  end
  k2 --> n1
  k1 --> n2
  k3 --> n3
```

- A **hash map** stores, for each key, a pointer to that key's node in the list, so finding the node is O(1).
- A **doubly linked list** keeps nodes in recency order. On every hit, unlink the node and move it to the front, which is O(1) because each node knows its neighbours.
- To evict, remove the node at the back and delete its key from the map.

A hit on `menu:9` changes only the list:

| | List, most recent first |
|---|---|
| Before | menu:42, menu:7, menu:9 |
| After get menu:9 | menu:9, menu:42, menu:7 |

A worked trace, capacity 3:

| Step | Request | Result | Cache after, most recent first |
|---|---|---|---|
| 1 | menu:1 | miss, insert | 1 |
| 2 | menu:2 | miss, insert | 2, 1 |
| 3 | menu:3 | miss, insert | 3, 2, 1 |
| 4 | menu:1 | hit, move to front | 1, 3, 2 |
| 5 | menu:2 | hit, move to front | 2, 1, 3 |
| 6 | menu:4 | miss, full: evict 3 | 4, 2, 1 |
| 7 | menu:3 | miss, full: evict 1 | 3, 4, 2 |

menu:3 was inserted last of the first three, yet it was the first to go: both others were read again after it. LRU cares about the last read, not the insert order.

**LFU** is the same idea with one more dimension: group keys into buckets by how many times they have been read, keep each bucket in recency order, and remember the smallest non-empty frequency. Evict from the back of that bucket. Ties between equally frequent keys are broken by recency.

A small example, capacity 3, with keys P, Q and R:

| Step | Buckets, most recent first in each | Smallest frequency |
|---|---|---|
| put P, put Q, put R | 1: R, Q, P | 1 |
| get Q | 1: R, P · 2: Q | 1 |
| get Q, get R | 1: P · 2: R · 3: Q | 1 |
| put S, cache full | evict P, the only key in bucket 1. Then 1: S · 2: R · 3: Q | 1 |

Each hit moves a key up one bucket, to the front. A new key always starts in bucket 1, so the smallest frequency resets to 1. Add expiry and one more case appears: if the entries in the lowest bucket expire and are removed, that bucket empties, and the "smallest frequency" you remembered is wrong until you move it up to the next non-empty bucket.

<Board src="/boards/L05/eviction-lru.jpg" at="0:55:00" caption="Limited capacity (5 GB cache against 12 GB of data) forces eviction; LRU is underlined as the default. On the right, the video with 100 views among ones with millions." />

::: details Check yourself: Your cache is 5 GB, your data is 12 GB, and 4 GB of it gets 99% of reads. Will eviction hurt?
Barely. The hot set fits, so LRU keeps it and only cold entries get evicted. Eviction hurts when the hot set is larger than the cache.
:::

::: details Check yourself: Why does LRU need a doubly linked list and not a singly linked one?
On a hit you must unlink a node from the middle of the list. With a singly linked list you would need to walk to its predecessor, which is O(n). The back pointer makes it O(1).
:::

::: details Check yourself: In a consistent-hashing ring of cache nodes (Session 4), one node dies. What happens to the hit rate, and does eviction policy matter?
The keys on that node now map to the next node, which does not have them: those reads miss until refilled. The new node's LRU will evict some of its own entries to make room. The policy matters less than the burst of misses hitting the database.
:::

<Done id="L05-u4" />

## Why did the app show the old price, and why not just update both?

Paradise Biryani raises its chicken biryani from ₹250 to ₹280. The owner saves the change; the database now says 280. For the next hour customers still see ₹250, then get charged ₹280 at checkout.

::: tip Predict first
The owner's save reached the database. Where is the ₹250 coming from? Then: why not have every write update the cache and the database together?
:::

```mermaid
sequenceDiagram
  participant App as App server
  participant C as Cache
  participant DB as Database
  Note over C,DB: both hold price 250
  App->>DB: write price 280
  Note over C: still 250
  App->>C: read price
  C-->>App: 250, stale
```

The write went to the database only. The cache still holds 250, and every read hits it. This is **stale data**, and it is the real problem with caches. Eviction is solved (use LRU); staleness is not.

The fix is **invalidation**: detect that a cached entry is out of date and remove or replace it.

### "Just write to both places"

The obvious idea, which the lecturer said students raise every year: on every write, update the database *and* the cache. If one fails, roll back and retry, like a database transaction. (A **transaction** is a group of queries that runs all-or-nothing. Move ₹100 from account X to Y: if the credit to Y fails after the debit from X succeeded, the database undoes the debit, as if nothing happened, and you can retry the whole thing.)

Two objections are worth knowing, and the lecture answered both:

- *The key may have been evicted just before the write, so the write re-inserts something nobody reads.* True, but rare. If something is being written, it is likely to be read soon anyway.
- *If the cache is down, we retry forever.* No: a health check tells the server the cache is down, and the server refuses the write instead of looping. Note the cost: in this strict design, a cache outage stops all writes. Retries also use **exponential backoff**, waiting longer each time, for example retry at 2 s, then 4 s, then 8 s, then 16 s, so a dead server is not hammered. Backoff only spaces retries out; a retry limit is what makes them stop.

The real reason is deeper. **A transaction is easy inside one database because everything shares one machine; across two machines you cannot know for sure whether a write happened.**

Inside one database, all queries share the same operating system, the same memory and the same locks, so the database knows exactly what succeeded and can roll back. The cache and the database are separate machines talking over a network. To know a write succeeded, you wait for an acknowledgement. Acknowledgements get lost.

```mermaid
sequenceDiagram
  participant App as App server
  participant DB as Database
  participant C as Cache
  App->>DB: write price 280
  DB--xApp: ack lost
  App->>C: write price 280
  C-->>App: ok
  Note over App: Did the DB write happen?
```

The app cannot tell a failed write from a lost acknowledgement. Retry? Roll back the cache? A rollback is just another network request that can also fail or lose its acknowledgement. Every answer opens another branch.

The lecturer's analogy: the "two-body problem". We say the Earth orbits the Sun, but both actually orbit their shared centre of mass. For the Sun and Earth that point is deep inside the Sun; for the Sun and Jupiter it lies just outside the Sun's surface. Add a third body and predicting the orbits becomes extremely hard. Keeping data identical across two machines is hard; across three or more, harder still.

### Write-through and two-phase commit

There is a protocol that makes both writes succeed or both fail: **two-phase commit (2PC)**. A coordinator first asks every participant "can you commit?", and only if all say yes does it tell them all to commit. It works, but it adds round trips and waiting, so writes get slower. You will build it later in the course ([Session 9](./09-sharding-distributed-transactions)).

The lecture calls a cache kept in sync this way a **write-through cache**: every write goes through to both the cache and the database.

<Board src="/boards/L05/write-through-2pc.jpg" at="1:17:20" caption="The write w(a:20) reaches the cache but the database ack is crossed out, so the server cannot tell what happened. 2PC is circled as the only safe fix; the orbit sketch bottom right is the two-body aside." />

::: warning The lecturer simplified this
In industry, "write-through" usually just means every write updates the cache as well as the database, one after the other (this is how AWS describes it). Most implementations do not run 2PC and accept a tiny window where the two disagree. The lecture's version is the strict one, and it is the answer the course expects. Two limits worth knowing: 2PC makes the *commit* all-or-nothing, but a reader can still catch one side updated a moment before the other; and caches like Redis do not take part in 2PC at all. In practice, data that must never be stale (a wallet balance) is read from the database, not the cache.
:::

### Do you even need that?

**Immediate consistency** means that the moment the database changes, every copy everywhere shows the new value. **Eventual consistency** means copies may lag but will catch up: after a minute, ten minutes, a day.

Most systems choose speed and accept eventual consistency. Only use write-through with 2PC where a stale value is unacceptable. The rest of the session is about faster options that give up immediate consistency.

For Bitebuddy, the menu price can be eventually consistent *on the browse screen* as long as checkout reads the real price from the database before charging.

::: details Check yourself: The DB write succeeded but its acknowledgement was lost, so the app rolls back the cache. What state are you in now?
Database says 280, cache says 250: the exact inconsistency you tried to avoid, now caused by your own rollback.
:::

::: details Check yourself: Why is a transaction across tables in one PostgreSQL server easy, but one across PostgreSQL and Redis hard?
In one server everything shares memory, locks and the operating system, so the database knows exactly what committed. Across two machines, the only evidence is network messages, which can be lost.
:::

::: details Check yourself: TCP (Session 1) already retransmits lost packets. Why doesn't that solve the lost acknowledgement problem?
TCP only guarantees delivery while the connection stays up. If the connection drops or the database crashes after committing but before replying, TCP cannot tell the app whether the commit happened. The uncertainty lives above TCP, in the application.
:::

<Done id="L05-u5" />

## TTL: let it expire. What could go wrong?

Bitebuddy decides menus can be up to ten minutes stale. Every cached menu gets a timer. When the timer runs out, the next read refetches from the database. Simple, cheap, done. Then at 8:00 PM on a Friday the database falls over.

::: tip Predict first
Expiry is cheap and needs no coordination. What kind of key, expiring at what moment, could take down the database?
:::

### How TTL works

**Time to live (TTL)** attaches an expiry to every cache entry. The lecture says this is how most systems, roughly 80 to 90%, handle invalidation. The expiry can be stored as an exact timestamp ("valid until 3 Dec 2026, 10:00 PM") or as an insertion time plus a duration ("valid for 1 hour").

On a read:

- Entry present and not expired: **cache hit**.
- Entry present but expired: **treat it as a miss**. It may still physically sit in memory, but you must not use it. Fetch from the database and store a fresh copy.

How long should the TTL be? Minutes, hours, days? **There is no universal answer; it is a business decision about how stale this particular data may be.** A restaurant's open or closed flag might get 1 minute. Its photo gallery might get a day.

### Lazy, not eager

When should an expired entry be removed? The board had four entries with four different expiry times. Students offered three reasons not to run a job that refreshes each entry the instant it expires:

- The next read is the moment the entry becomes the most recently used item again, which under LRU is exactly when it is worth having a fresh copy.
- Refreshing entries nobody reads again is wasted work.
- Every entry is inserted at a different time, so every entry expires at a different time. A job on a fixed schedule would be too early for some and too late for others; to be exact it would have to run every second, which is a brutal waste.

So TTL invalidation is **lazy**: nothing happens at expiry. The next read notices the entry is expired, deletes it, and fetches a fresh copy.

```mermaid
stateDiagram-v2
  [*] --> Fresh: inserted with TTL
  Fresh --> Fresh: read is a hit
  Fresh --> Expired: TTL passes
  Expired --> Fresh: next read misses and refetches
  Fresh --> [*]: evicted by LRU to make room
  Expired --> [*]: purged, which is not an eviction
```

A student worried that expired entries waste space until someone reads them. They do, but the lecture's answer was that **TTL is not responsible for space; eviction is.** If nobody reads an expired entry, LRU will eventually push it out when room is needed.

One catch the lecture skipped: LRU ranks entries by last read, not by expiry. An entry read a second before it expired sits near the front of the list, so a full cache would evict an older but still valid entry first. That is why careful caches (and the assignment) purge expired entries before choosing an eviction victim.

::: tip Real caches do both
Redis expires keys both ways: lazily when a client touches an expired key, and with a periodic background pass that samples random keys with a TTL and deletes the expired ones. The background pass exists precisely for keys nobody will ever read again.
:::

### Why doesn't the cache sync itself with the database?

Students asked: why make the app server do all this? Write to the cache and let it update the database (the lecturer noted the catch: the cache keeps data in RAM, so a crash loses the write; this returns later as write-back). Or let the database push changes to the cache, or let the cache keep a priority queue of upcoming expiry times and refresh each entry from the database when its turn comes.

One student objected that a background sync breaks reading right after writing. The lecturer's reply: with TTL you can already read an old value after a write, and that is accepted, because the goal is eventual consistency, not immediate.

The real reason is that cached values are rarely a single row. The lecture's example is a team's win percentage in a test match, computed from historical results, current players and the coach's record, spread across normalised tables (each fact stored once, in its own table). No table stores the answer; code computes it. It is not that the database can't: PostgreSQL can run almost any logic. It is a maintainability choice. **Keep one layer of intelligence: the application.** The database answers queries. The cache returns a value for a key. Put logic in three places and when something breaks you will not know which logic broke it.

### The stampede

Now the Friday crash. `top-restaurants:hyderabad` is a **hot key**: thousands of reads per second at dinner time. Its TTL runs out at exactly 8:00 PM.

```mermaid
sequenceDiagram
  participant U as Thousands of requests
  participant App as App servers
  participant C as Cache
  participant DB as Database
  U->>App: top restaurants?
  App->>C: get key
  C-->>App: expired
  Note over App: every request sees a miss at once
  App->>DB: heavy query, times thousands
  Note over DB: overloaded
```

Every request that arrives before someone has refilled the key sees it expired, counts it as a miss, and runs the same query. This is a **cache stampede** (also called thundering herd). The size of the pile-up is the request rate times the refill time: at 1,000 requests per second and a query that takes 200 ms, roughly 200 copies of the query start before the first one finishes.

If the value is a simple row lookup, the database's own buffer cache absorbs most of it: the first query loads the row and the rest are served from the database's memory. **The stampede is dangerous when the value is expensive to compute.** Then thousands of copies of a heavy query, plus the code that post-processes it, run at once, and the database or the app servers fall over.

The lecture's real example is a **coding contest leaderboard** with 100,000 participants. The leaderboard is not stored anywhere. Building it joins users, contests, problems and every submission, takes each user's best score per problem, sums them and sorts everyone. With a TTL on the cached leaderboard, every user who refreshes while the first rebuild is still running triggers another copy of that query. The lecture put it as "all 100,000 users"; the real number is whoever arrives during the rebuild, and with a slow query and a live contest full of refreshing users, that is still a crowd.

<Board src="/boards/L05/ttl-stampede.jpg" at="1:44:10" caption="Many a? requests fan out through three app servers; the cached a:100 expired at 10:00 PM, so every server sends its own a? to the database (the pink arcs)." />

::: details Check yourself: A cached value expired at 10:00:00. A read arrives at exactly 10:00:00. Hit or miss?
Under the usual convention, a miss: "expires at T" means no longer valid at T. Some systems treat it the other way, so pin the boundary down in your spec and code; off-by-one here is a common bug.
:::

::: details Check yourself: Expired entries nobody reads stay in memory. Why doesn't the cache fill up with them, and what can still go wrong?
Space is managed by eviction, not by TTL: when room is needed, LRU removes entries nobody has read for a while, expired or not. The catch: an expired entry that was read recently ranks as "recent", so LRU may evict a valid entry before it. Purging expired entries first avoids that.
:::

::: details Check yourself: Ten app servers each have a local cache with a 60-second TTL for the same hot key. At the worst moment, how many database queries can the expiry trigger?
At least ten (one per server), and with a naive implementation one per in-flight request on each server. Stateless app servers (Session 4) share nothing, so each keeps its own copy and each discovers the expiry on its own: local caches multiply the stampede by the number of servers.
:::

<Done id="L05-u6" />

## Expensive data and firehose writes: write-around and write-back

Two Bitebuddy features break the patterns so far. "Top restaurants this week" is expensive to compute and read by everyone: TTL invites a stampede. And restaurant page views arrive by the thousand per second: writing each one to the database would crush it.

::: tip Predict first
For each feature, would you rather the cache be refreshed on a schedule, or have writes land in the cache first? Which one can lose data?
:::

### Write-around (the course's meaning): refresh on a schedule

For the expensive leaderboard, drop the TTL entirely.

- Every read is served from the cache, whether or not the data is a few minutes old.
- A background job (a **cron job**, a task that runs on a timer) recomputes the leaderboard every 10, 15 or 30 minutes and overwrites the cached copy.

The heavy query now runs once per period, not once per user. There is no expiry, so there is no expiry-driven stampede. An empty cache can still cause one (after a cache restart, or if the key is evicted), so have the job fill the key at startup too.

```mermaid
flowchart LR
  Users["100,000 users"] --> App["App servers"]
  App -->|"every read"| C["Cache: leaderboard"]
  Job["Cron job, every 10 min"] -->|"heavy query"| DB["Database"]
  Job -->|"overwrite"| C
```

This gives **eventual consistency**: data can be stale until the next run, and that is accepted.

The lecturer's war story: when his team ran a large national coding contest, they recomputed the leaderboard every 10 minutes. A participant's score updated right away but their *rank* waited for the next run. So the page showed a countdown: "Leaderboard updates in 4:12". Users stopped refreshing and stopped filing "why didn't my rank change?" questions. **Good UX can make eventual consistency feel deliberate.** The interval has since been shortened, but the design is the same.

::: warning Two meanings of "write-around"
The lecture and the course notes use "write-around" for this no-TTL, scheduled-refresh cache. In most industry writing and interviews, **write-around** means something narrower: writes go straight to the database and skip the cache, and the cache is only filled on a read miss (the read path from the local-versus-global unit). Use the course meaning in the exam. In an interview, describe the mechanism ("a scheduled job refreshes the cache, no TTL") so nobody is confused by the label.
:::

### Write-back: write to RAM, flush later

A reel or video goes viral. Every view is a write. Do views need to be exactly right?

The lecture's answer: no, and it drew the line clearly. Likes and comments must be consistent: each one is a specific person's action, and losing an acknowledged comment is a visible bug. Views are different. A reel with **10,76,321** views (Indian digit grouping: 1,076,321, about 1.08 million) is shown as "10.7L": the extra digits are cut off, not rounded (rounding 10.76 lakh would give 10.8L). Different devices show slightly different counts. The number exists to show a **trend**, not an exact fact; in the lecturer's view, nobody, not even the creator, sees the one true count.

So:

```mermaid
flowchart LR
  V["View events, thousands per second"] --> App["App servers"]
  App -->|"increment in RAM"| C["Cache counter"]
  C -->|"cron: flush every minute"| DB["Database"]
```

Views increment a counter in the cache's RAM, which is an O(1) hash map update. Writing to a database on disk is expensive: it may reorder data on disk and takes locks that slow other queries. A cron job copies the counters to the database every minute or so. Instead of thousands of writes per second, the database sees one per minute per counter. This is **write-back**: the write lands in the cache first and is written back to the database later. Batching and sampling are related tricks for cutting write volume.

**The risk: the cache keeps the counter in RAM, so if it crashes, every view since the last flush is lost.** That is acceptable for view counts because crashes are rare and a viral reel stays viral even if some views are dropped. It is not acceptable for payments.

<Board src="/boards/L05/write-back-views.jpg" at="2:05:50" caption="Write-back: app servers increment the counter c in RAM, which is flushed to the database periodically. Top right, 10,76,321 views is displayed as 10.7L; the rising line is the trend that actually matters." />

### Which one when?

| Need | Use | Consistency you get |
|---|---|---|
| Stale data is never acceptable | Write-through with 2PC (course answer), or skip the cache and read the database | Immediate, at the cost of slower writes or uncached reads |
| Some staleness is fine and different data needs different freshness | TTL with lazy invalidation | Eventual, per key |
| The value is expensive to compute and read by many | Scheduled refresh, the course's write-around | Eventual, up to one refresh period |
| Huge write volume, and losing a little data is fine | Write-back | None guaranteed; recent writes can be lost |

For Bitebuddy: wallet balance needs strong consistency, so read it from the database, not the cache. Menus get a TTL. "Top restaurants this week" gets a scheduled refresh. Restaurant page views use write-back.

::: details Check yourself: Write-back for wallet top-ups: what breaks?
A cache crash loses top-ups that were acknowledged to customers but never reached the database. Money disappears. Never use write-back for data you cannot afford to lose.
:::

::: details Check yourself: The leaderboard refreshes every 10 minutes. What is the worst-case staleness a user sees?
Just under 10 minutes, plus however long the refresh query itself takes.
:::

::: details Check yourself: Write-back counters move from one cache node to a cluster that places keys with consistent hashing (Session 4). What does the flush job now have to do?
Each counter now lives on whichever node the ring maps its key to. The job must visit every node (or work out each key's node from the ring) and gather the counts before writing them to the database. If a node dies between flushes, its unflushed counts are lost.
:::

<Done id="L05-u7" />

## The database outgrew one machine. What do you split it by?

Bitebuddy's orders database no longer fits on one server. You will spread it across many: that is **sharding** (horizontal scaling of data). Each server holds a **shard**, a subset of the rows.

::: tip Predict first
You have to pick one column to decide which shard each row goes to. Would "city" work for Bitebuddy's orders? Why or why not?
:::

Real data is not a single string you can cut in thirds. It is many normalised tables, each storing one kind of thing and pointing to others by ID. Two tiny Bitebuddy tables:

| users: user_id | name |
|---|---|
| 77 | Asha |
| 78 | Ravi |

| orders: order_id | user_id | total |
|---|---|---|
| 5001 | 77 | ₹420 |
| 5002 | 77 | ₹180 |
| 5003 | 78 | ₹650 |

`user_id` in `orders` is a **foreign key**: a column holding another table's ID, which links each order to its customer. A real app has dozens or hundreds of such tables; the lecture's example was an education platform with users, problems, submissions, contests, modules and assignments.

The rule is: **pick one column (or a set of columns), the sharding key, and every row with the same key value lands on the same shard.** Rows with key `100` all go to one shard; rows with key `200` may go to another. Shard by `user_id` above and Asha's row in `users` plus orders 5001 and 5002 all land on the same shard.

So, in the lecture's design, the key must exist in most of your tables, usually as a foreign key (like `user_id` in orders, payments and reviews). It does not have to be anyone's primary key. (Real sharded databases also let different tables use different keys, or keep a lookup table from one ID to its shard; the single shared key is the simplest design and the one the course uses.) A student guessed "it's usually `user_id`". Statistically often true, but not a rule; the next session has examples where it is not.

Before comparing candidates, know what makes a key good. The lecture gave four properties. Here are the first two.

### 1. Even data and even load

With three shards you want roughly 33% of the data on each. You also want roughly 33% of the **requests** on each, and that is a separate thing.

```mermaid
flowchart LR
  Q["Requests"] --> S1["Shard 1: users 1 to 1000, 33% of data, few requests"]
  Q --> S2["Shard 2: users 1001 to 2000, 33% of data, some requests"]
  Q ==> S3["Shard 3: users 2001 to 3000, 33% of data, most requests"]
```

**Even data does not guarantee even load.** Shard by ID ranges and the newest users, who are the most active, all land on the last shard. Any pattern in how keys map to shards can concentrate hot rows. Spreading keys randomly, for example by hashing them, also spreads the hot ones. It cannot split a single key, though: if one restaurant chain or one celebrity user generates most of the traffic, every one of those requests still lands on that key's one shard.

### 2. High cardinality

**Cardinality** is the number of distinct values a key has in your data. It caps how many shards you can use, because every row with the same value lands on the same shard.

- Day of week: 7 values, so at most 7 shards.
- Month: 12 values, so at most 12.
- Gender: about 3 values, so at most 3.

At terabytes of data you may need hundreds or thousands of shards. A key with 3 values cannot give you more than 3, however powerful each server is.

There is no magic target number. Use cardinality as a **negative filter** against your scale estimate. If you expect to need 100 shards and the key has 75 distinct values, reject it.

### "Can't hashing fix low cardinality?"

The lecturer's trap question. With consistent hashing, you hash the key before placing it. A hash function can output a billion different values. So hash gender into the range 0 to 4, use five servers, and all five get data. Right?

```mermaid
flowchart LR
  F["gender F"] --> H["hash h"]
  M["gender M"] --> H
  T["gender T"] --> H
  H --> S0["Server 0"]
  H --> S2["Server 2"]
  H --> S4["Server 4"]
  S1["Server 1: empty"]
  S3["Server 3: empty"]
```

No. **A hash function is a function: the same input always gives the same output.** Every `F` maps to one value, every `M` to one value, every `T` to one value. Three distinct inputs produce at most three distinct outputs, whatever the output range. Hashing can only shrink the number of distinct values, never grow it. At least two of the five servers stay empty (more, if two genders happen to hash to the same server), and each server that gets data holds whole genders.

Virtual nodes from Session 4 don't help either: they add more points per server on the ring, not more distinct keys. A student asked about sending gender *and* ID together. That is a different key: the pair (gender, ID) has as many distinct values as there are users, so its cardinality is high. Adding a column to the key can raise cardinality; hashing the same column cannot.

<Board src="/boards/L05/cardinality-gender.jpg" at="2:53:00" caption="Gender has only 3 values, so h(gender) can only ever produce 3 shards: all F rows (1, 7, 8) together, all M together, all T together, however wide the hash range." />

::: details Check yourself: Even data, uneven load. Give a Bitebuddy example.
Shard restaurants by ID range. Old restaurants and new ones split evenly by count, but one shard happens to hold the five most popular chains in Hyderabad, so it gets most of the dinner-time reads.
:::

::: details Check yourself: You shard by city. Bitebuddy operates in 40 cities and expects to need 200 shards. Good key?
No. Cardinality caps you at 40 shards, below the 200 you estimated. Load is also badly uneven: Bangalore will dwarf a small town.
:::

::: details Check yourself: Consistent hashing (Session 4) spreads keys evenly around a ring. Why doesn't it rescue a key with 3 values?
It spreads *distinct keys* evenly. With only 3 distinct keys there are only 3 points on the ring, so only the servers owning those 3 points get any data.
:::

<Done id="L05-u8" />

## Which key avoids asking every shard? The banking test

You shard Bitebuddy's orders by `order_id`. Data and load are even, cardinality is huge. Then the "My orders" screen, which asks for one customer's orders, gets slower with every shard you add.

::: tip Predict first
`order_id` passed the first two tests. What does the "My orders" query know that would let it hit one shard, and why can't it?
:::

### 3. Present in (almost) every read and write

If a request carries the sharding key, the router hashes it and goes to exactly one shard. If it doesn't, the router has no idea which shard holds the data and must ask all of them (unless you maintain a separate lookup table from, say, `customer_id` to shard, which is extra data to keep in sync).

```mermaid
flowchart LR
  subgraph Targeted["Key in request"]
    R1["get orders, customer_id 77"] --> One["Shard 2 only"]
  end
  subgraph Fanout["Key missing"]
    R2["get orders for customer 77, sharded by order_id"] --> A["Shard 1"]
    R2 --> B["Shard 2"]
    R2 --> C2["Shard 3"]
  end
```

Asking every shard is a **fan-out**. More shards means more network hops and more waiting for the slowest reply. **The sharding key should appear in almost every request so that almost every request touches one shard.**

"Almost", because some queries genuinely need data from many shards: "top 10 restaurants across India". These are **scatter-gather** queries: send the query to every shard, collect the partial results on one server, merge and sort them. Such a query is only as fast as its slowest shard: if 49 shards reply in 10 ms and one in 400 ms, it takes 400 ms. You will write some later in the course. Accept them for rare queries; never for the common path.

### 4. Immutable

If a row's key value changes, the row may now belong on a different shard, so you have to **migrate** it: copy it over, delete the old copy, and keep both consistent while it moves. Pick a key whose value never changes. Some databases, MongoDB for one, do let you update a shard key value, but they warn that moving documents between shards hurts performance. "Immutable" really means "never pay that migration cost on a normal request".

### The age test

The lecture ran one bad key through all four properties: shard users by age range (0 to 12, 13 to 17, 18 to 22 and so on, up to 40+).

| Property | Age | Why |
|---|---|---|
| Even data and load | Fails | Most users and most activity sit in a few ranges; you would need analytics just to draw the ranges |
| High cardinality | Fails | The board's ranges give 7 shards. Even one shard per year of age caps you near 120 |
| In every request | Fails | Requests carry `user_id`, not age. The first lookup for a user fans out to every shard; once you have found the user and know their age, later requests can go straight to the right shard |
| Immutable | Fails | A birthday that crosses a range boundary (17 to 18, say) moves the user to another shard |

### The banking test

The lecture's main exercise: shard a bank's data. Candidates: `account_id`, `user_id`, `transaction_id`, sender ID, receiver ID.

A student named a field right away. The lecturer: factually plausible, zero points. **You cannot pick a sharding key without first listing the queries,** because property 3 is about the queries. So list them:

- Transfer money: sender user, receiver user, amount.
- Check balance: user ID, account ID.
- List all my accounts: user ID.
- Transaction history: user ID, date range, account ID.

**`account_id`?** It appears in most queries. But one user can have several accounts. Shard by account and user 1's three accounts may sit on three shards. "List all my accounts" carries only the user ID, so it fans out to every shard. Rejected.

**`user_id`** appears in every query, including transfers, where sender and receiver are both users. Choose it.

One wrinkle: a transfer involves two users. If you store it only on the sender's shard, then "transaction history for B" must find every transfer *to* B, scattered across the shards of everyone who ever paid B. Fan-out again.

The fix: **store the transfer on both the sender's shard and the receiver's shard.** Each user's history is then local to their shard. You duplicate a little data to save every history query from fanning out. The lecture noted this is the same move used in the messaging case study, where a message is stored for both participants.

```mermaid
flowchart LR
  T["Transfer t1: A pays B 100"] --> SA["Shard of A: owner A, t1, A to B, 100"]
  T --> SB["Shard of B: owner B, t1, A to B, 100"]
  H["history for B"] --> SB
```

Each copy carries an owner field, which is the sharding key that routes it, plus the shared transfer ID `t1`, which marks both rows as one transfer. The history is duplicated; the money moves once.

<Board src="/boards/L05/banking-dual-write.jpg" at="3:18:30" caption="Transfers from A, C and D to B are stored on each sender's shard and also copied to B's shard, so get transaction history for B reads only shard B." />

::: warning Writing to two shards is the same hard problem
Storing a transfer on two shards means two writes on two machines: the dual-write problem from the write-through unit, now between shards. Banks need both rows or neither, which again means a distributed transaction such as 2PC. That is exactly where [Session 9](./09-sharding-distributed-transactions) picks up.
:::

The [next class](./06-hld-fundamentals-3) continues with more sharding key examples (including ones where `user_id` is the wrong choice), then replication, the CAP and PACELC theorems and quorums. The lecturer also promised a full case study if time allowed, weighing IRCTC against Netflix; it became [Session 7](./07-case-study), on video streaming.

::: tip Asides from the lecture
- **AI tools in interviews.** Ask the interviewer whether you may use an AI assistant. If yes, use it like a developer, not a layman: interviewers judge how you use it.
- **RPC and gRPC** come later in the course, in the second microservices class on inter-process communication.
- **Revise one full case study** from your earlier HLD course before the advanced material: it rehearses scale estimation, trade-offs and schema design together.
- **Scaling AI systems** (GPU estimates, key-value cache sizing for inference) was covered in the ML system design course, not this one.
:::

::: details Check yourself: For Bitebuddy orders, `customer_id` or `restaurant_id`?
List the queries first. Customers read "my orders" constantly; restaurants read "incoming orders" constantly. Shard by `customer_id` and the restaurant dashboard fans out; shard by `restaurant_id` and "my orders" does. A common answer: shard by one and also write each order to the other's shard (the banking trick), or keep a separate index keyed by the other ID.
:::

::: details Check yourself: Why is `email` a risky sharding key for users even though it is unique and in login requests?
Users can change their email. The new email almost always hashes to a different shard, so a change usually means migrating all of the user's rows.
:::

::: details Check yourself: Users are placed on shards by hashing `user_id` onto a consistent-hashing ring (Session 4). You add a ninth shard. Which users must migrate?
Only those whose hashes fall in the arc the new shard takes over, roughly 1 in 9. With plain `hash mod N`, changing N from 8 to 9 would move almost everyone. Migration is the cost that property 4 tries to avoid, so you want it rare and small.
:::

<Done id="L05-u9" />

## Interview angle

When the design has a read-heavy path (feeds, menus, product pages), say where you will cache and why at each layer: client, CDN for static media, a global cache like Redis in front of the database. Then, without being asked, state your invalidation choice and the consistency it gives: "menus get a 10-minute TTL, which is eventual consistency; checkout always reads the price from the database." When the data outgrows one machine, list the main queries first, then pick the sharding key and check it against the four properties out loud.

::: details "Your hot key's TTL expires and the database falls over. How do you prevent that?"
Several options, usually combined. Refresh hot keys on a schedule so they never expire (the course's write-around). Let only one request recompute a missing key while others wait or get the stale value (request coalescing, or a short lock). Add random jitter to TTLs so many keys don't expire together. Refresh shortly before expiry. Facebook's memcache paper uses "leases" so only one client refills a missing key.
:::

::: details "Cache-aside, write-through or write-back for a shopping cart?"
Cart contents matter to the user but are not money yet. Cache-aside with a TTL, or write-through without 2PC, is fine; the source of truth is the database. Write-back is risky because a cache crash would silently empty carts. At checkout, re-read prices and stock from the database.
:::

::: details "You use local in-process caches on 20 app servers. What problems should you expect?"
Each server holds its own copy, so a user can see different values on consecutive requests. Invalidation must reach all 20. Every expiry can cause 20 database queries. Unless requests for a key are routed to the same server, every hot key is cached 20 times, which multiplies warm-up misses and shrinks how much distinct data fits. A shared global cache fixes most of this at the cost of a network hop.
:::

::: details "Why did you pick user_id as the sharding key?"
Walk the four properties against the actual queries: hashed user IDs spread data and load evenly (unless a few users dominate traffic, which you would check), cardinality is in the millions, almost every request carries the user ID, and it never changes. Name the queries that still fan out (admin reports, global leaderboards) and say they are rare and handled by scatter-gather or a separate analytics store.
:::

::: details Twist: "Now the product team wants menu prices updated the instant a restaurant changes them, even on the browse screen."
TTL no longer meets the requirement. The usual first answer: on every price write, delete the cache entry so the next read refetches (invalidate-on-write). Then name its race: a reader misses and fetches ₹250, the owner commits ₹280 and deletes the entry, and then the slow reader writes ₹250 back into the cache, where it stays. Fixes: only let a refill land if nothing was invalidated since the miss (Facebook's memcache "leases" do this), store a version number with the value and reject older versions, or read prices from the database on this path. Also check whether the real requirement is "never charge the wrong price", which checkout already guarantees by reading the database.
:::

## Exam and assignment prep

**What the assignment tests.** The concepts, not the lecture's architecture diagrams:

- LRU eviction, done in O(1): hash map plus doubly linked list.
- LFU eviction with ties broken by recency: frequency buckets, each in recency order, and the smallest frequency tracked.
- TTL expiry, kept separate from eviction.
- Local caches: each server's cache is independent of the others.

**Common traps**

- **Expiry is not eviction.** Removing an expired entry is invalidation. Only removing a live entry to make room counts as an eviction.
- **Purge before you evict.** The lecture teaches lazy invalidation, but if expired entries still sit in a full cache when you need room, you will evict a live entry instead of dropping a dead one, and miscount.
- **A hit doesn't have to extend the TTL.** "Fixed expiry" is set once at insert; "sliding expiry" resets on every access. Read which one the problem uses.
- **The boundary.** Whether an entry that "expires at T" is still valid at exactly T is a convention. Most specs treat it as gone at T; check which one you are given.
- **Updating an existing entry** may keep its frequency in LFU; inserting a new one starts fresh. Read the rules closely.
- **Finding expired entries fast.** Scanning the whole cache on every request is O(n). Keep entries ordered by expiry time as well as by recency: a min-heap keyed on expiry works in general, and whenever expiry order matches insertion order, a plain queue is enough.
- **Stale expiry records.** If rewriting a key gives it a new expiry, the old record for that key is still sitting in your heap or queue. When you pop a record, check that it still matches the live entry's current expiry before deleting anything.
- **Separate servers, separate caches.** A key cached on server 1 is a miss on server 2. Each server has its own capacity, its own recency order and its own expiries.

**Practice questions**

::: details 1. An LRU cache holds 3 entries, each valid for 4 seconds from insertion (an entry expiring at T is gone at T). Reads: t=0 A, t=1 B, t=2 C, t=4 D, t=5 A, t=6 B. Which keys are cached after t=6, and how many LRU evictions happened?
- t=0, 1, 2: A, B, C inserted, expiring at 4, 5 and 6.
- t=4 D: A expires first, freeing a slot. Insert D (expires 8).
- t=5 A: B expires. Insert A again (expires 9).
- t=6 B: C expires. Insert B again (expires 10).

Cached: D, A, B. LRU evictions: zero. Every removal was an expiry.
:::

::: details 2. Same reads, but the code checks "is the cache full?" before removing expired entries. What goes wrong?
At t=4, 5 and 6 the cache looks full, so it evicts the least recently used entry each time. Those happen to be the expired ones, so the contents end up identical, but it reports 3 evictions instead of 0.
:::

::: details 3. LFU, capacity 3: put A, put B, put C, get A, get A, get B, put D. Which key is evicted? Then put E: which now? Separately, with capacity 2: put X, put Y, put Z. Which goes?
- Before put D, the frequencies are A 3, B 2, C 1, so C is evicted. D starts at 1.
- Put E: A 3, B 2, D 1, so D is evicted.
- X and Y tie at frequency 1, so recency breaks the tie and X, the least recent, is evicted.
:::

::: details 4. MCQ: Which invalidation approach can lose acknowledged writes? (a) TTL (b) write-through with 2PC (c) scheduled refresh (d) write-back
(d) Write-back. Writes sit in cache RAM until the flush; a crash loses them.
:::

::: details 5. A sharding key has 64 distinct values. You hash it into a range of 0 to 1,000,000 and use 128 servers. At most how many servers hold data?
64. Hashing cannot create new distinct values.
:::

::: details 6. MCQ: Which is NOT a property of a good sharding key? (a) high cardinality (b) present in most requests (c) is the primary key of the users table (d) immutable
(c). Being a primary key is common but not required.
:::

## Go deeper

- [Storage quotas and eviction criteria (MDN)](https://developer.mozilla.org/en-US/docs/Web/API/Storage_API/Storage_quotas_and_eviction_criteria): the actual limits for local storage, session storage and IndexedDB in each browser.
- [Caching strategies (AWS ElastiCache docs)](https://docs.aws.amazon.com/AmazonElastiCache/latest/dg/Strategies.html): lazy loading, write-through and TTL with short pseudocode, using the industry meanings of the terms.
- [Scaling Memcache at Facebook (NSDI 2013)](https://www.usenix.org/conference/nsdi13/technical-sessions/presentation/nishtala): how a global cache works at huge scale, including leases that stop stampedes and stale sets.
- [Choose a shard key (MongoDB docs)](https://www.mongodb.com/docs/manual/core/sharding-choose-a-shard-key/): cardinality, frequency and monotonically increasing keys, from a real sharded database.

## Cheat sheet

| Topic | Remember |
|---|---|
| Where caches live | Client storage, DNS chain (browser, OS, router, resolver), CDN, load balancer as reverse proxy, app server RAM, Redis or Memcached, the database's own buffer cache |
| Client storage | Cookies about 4 KB, sent with requests. Session storage about 5 MB, per tab. Local storage about 5 MB, all tabs. IndexedDB large |
| CDN | Caches static content (lecture: static only); can also pass dynamic requests through uncached. Justify by user location, streaming need and cost |
| Local vs global | Local: one server sees it. Global: all servers see it. Distributed: split across machines |
| Read path | Check cache, on miss read DB and fill cache. Writes skip the cache |
| Eviction | Needed because RAM is limited. LRU is the lecture's default: hash map plus doubly linked list, O(1). Purge expired entries before evicting |
| Stale data | Writes bypass the cache, so it serves old values. Fix: invalidation |
| Write to both? | Hard across machines: lost acks, rollbacks can fail. Course answer: 2PC, which is slow. Must-be-fresh data: read the DB |
| Consistency | Immediate: all copies update now. Eventual: copies catch up later |
| TTL | Expiry per entry, set by business need. Invalidation is lazy, on next read |
| Stampede | Hot key expires, all requests hit DB at once. Deadly for expensive values |
| Write-through (course) | Write cache and DB together with 2PC. Immediate consistency, slow writes |
| Write-around (course) | No TTL, cron refreshes cache. Eventual. Industry meaning: writes skip cache |
| Write-back | Write to cache RAM, flush to DB later. Fast, can lose data on crash |
| Sharding key | 1. Even data and load. 2. High cardinality. 3. In almost every request. 4. Immutable |
| Hashing | Cannot raise cardinality: 3 inputs give at most 3 outputs |
| Fan-out | Request without the key hits every shard (or needs a lookup table). Scatter-gather for rare global queries |
| Banking | List queries first. Shard by user_id. Store each transfer on both users' shards |
