---
title: "Where can a copy of the data live?"

actors: [browser, dns, lb, app, cache, db]
focus: cache
---

:::: beat
Match night. Millions of people open the same live scorecard page within a few minutes. If every request had to reach one database, wait for a query and travel back, the database could fall over before the first ball. In a well-built system most of them never get that far: something along the way answers with a copy.

::: fig
```seq
browser -> browser: saved on this device?
browser -> dns: IP for the site?
dns --> browser: cached answer
browser -> lb: GET /scorecard
lb -> app: no copy here
app -> app: in this server's RAM?
app -> cache: get scorecard
cache --> app: miss
app -> db: run the query
db -> db: pages already in RAM?
db --> app: rows
```
:::

::: predict
Between a viewer's phone and the database, how many places could keep a copy that saves part of that trip? Count them before reading on.
:::
::::

> A cache can sit at every layer between the user and the database, and most real systems use several at once.

A **cache** is a second copy of data kept somewhere faster or closer than the original, so reads take less time. Every place in the sequence that keeps a copy is one: the device, the DNS caches, the load balancer, the app server's memory, a cache server and the database's own memory. Add a CDN, which sits outside your backend and so isn't drawn. Seven.

What a hit saves depends on where it happens. The lecturer listed four savings: fewer network round trips, fewer expensive database queries, less work on the app servers, and less load on the whole backend. A hit on the device saves all four. The DNS caches save only the name lookup, and the database's memory only a read from disk.

## On the device

:::: beat
The closest copy needs no network at all. The browser keeps its own **HTTP cache**: files your server marks as reusable (with the `Cache-Control` header from the next unit) load from the device instead of being fetched again. It also gives each **origin** (scheme, host and port together, like `https://www.hotstar.com`) places your code can keep data; the class covered four. Mobile apps have their own equivalents.

::: fig
<Board src="/boards/L05/client-backend-layers.jpg" at="0:19:30" caption="The storage sizes as the board wrote them. In the backend box: the load balancer (orange), app servers, a dedicated cache (green) and databases. The balancer is labelled reverse proxy once it answers requests itself." />
:::

| Storage and size | Who shares it, and for how long | Good for |
|---|---|---|
| **Cookies**, about 4 KB each | Sent to the server with each matching request, until the cookie expires | Small tokens the server must see, like a login token |
| **Session storage**, 5 MiB per origin | One tab, until it closes; survives reloads | One tab's working state, like a half-filled form |
| **Local storage**, 5 MiB per origin | Every tab of that origin, until the site, the user or the browser clears it | Preferences, like dark mode |
| **IndexedDB**, up to 60% of the disk per origin in Chrome | Every tab of that origin, until cleared | Large structured data, like offline content |

The lecturer's example for local storage: Hotstar let you watch five minutes of a match without logging in, and remembered in local storage that you had. Clear it and you got five more. That is his account; we could not confirm how Hotstar built it. The lesson holds either way: **the user controls everything on the device**, so the server must never trust it to decide what they're allowed to do. A login token can live there only because the server checks it on every request.

Nor does the device keep data forever. When storage runs low, browsers delete the least recently used site's data, and Safari deletes script-written data for sites you haven't interacted with in seven days of using Safari ([MDN](https://developer.mozilla.org/en-US/docs/Web/API/Storage_API/Storage_quotas_and_eviction_criteria)).

::: fold The fine print | cookies, session storage, the board's sizes
- **Cookies** go only with requests that match the cookie's domain and path, and a `Secure` cookie only over HTTPS ([RFC 6265](https://www.rfc-editor.org/rfc/rfc6265.html)). They stay small because they ride along in request headers. A cookie set with no `Expires` or `Max-Age` is a session cookie, deleted when the browser decides its session is over.
- **Session storage** belongs to one tab and survives reloads. A tab you open yourself starts empty; a window the page opens with a script can start with a copy ([MDN](https://developer.mozilla.org/en-US/docs/Web/API/Window/sessionStorage)). This "session" has nothing to do with logging in. The lecturer's example: a half-filled form that comes back after you close and reopen it. Session storage survives a reload, and usually a closed tab the browser restores, but a new tab opened on the same link starts empty. He named Google Forms, which in fact [saves drafts to your Google account](https://workspaceupdates.googleblog.com/2021/08/your-progress-is-automatically-saved-as.html) when you're signed in.
- **Who can read what.** One origin can't read another's session storage, local storage or IndexedDB. Cookies follow their own domain rules, and can be shared across a site's subdomains.
- **The board's sizes.** The board wrote cookies ≈ KBs, session storage < 10 MB, local storage ≈ MBs and IndexedDB ≈ GBs. Aloud, the lecturer estimated 10 to 20 MB for local storage and 5 to 10 GB for IndexedDB. Current browsers allow 5 MiB each for local and session storage per origin. IndexedDB gets up to 60% of the disk per origin in Chrome, and in Firefox the smaller of 10% of the disk or 10 GiB, shared by all of one site's origins. Those are limits for ordinary, "best-effort" storage.
:::
::::

## Finding the server

:::: beat
Before the request can leave, the browser needs the server's IP address, the lookup you met in [Application layer protocols](/sessions/application-layer/). Each stop on the way may keep recent answers for a while, usually as long as the record's expiry time (its TTL) allows: the browser, often the operating system, the home router (many home networks use it as their DNS server), and the recursive resolver at your ISP or a public one like 8.8.8.8.

Only on a completely cold lookup does the resolver go on to ask the root servers, the `.com` servers and the site's authoritative server; usually it has some of those answers cached too. The lecturer's tip: run `dig` and see which server answered. On a home network it is often the router.

::: fig
```seq
browser -> browser: own DNS cache?
browser -> dns: IP for the site?
note dns: OS, router, resolver
dns --> browser: cached IP
```
:::
::::

## Inside your backend

In the design from [WebRTC, scaling and consistent hashing](/sessions/scaling-consistent-hashing/), requests reach a load balancer, which spreads them over several app servers, which talk to one or more databases. Every one of these can keep a copy.

:::: beat
**The load balancer.** Its job is to spread requests. But if a request is very frequent and its answer is the same for everyone, the balancer can keep the answer and return it itself, and the app servers never see the request. A server that answers on behalf of the servers behind it is a **reverse proxy**.

The lecturer said cloud load balancers usually include caching. Some do, like Google Cloud's once you switch on [Cloud CDN](https://docs.cloud.google.com/cdn/docs/overview); others only route.

::: fig
```seq
browser -> lb: GET /schedule
lb --> browser: stored response
ok lb: app never sees it
```
:::

::: fold Which balancers can cache, and a trap | layer 7, NGINX
A balancer that reads HTTP (layer 7) is already a reverse proxy, and caching means it sometimes answers from a copy. A layer 4 balancer forwards connections without reading the HTTP inside, so it can't cache responses. [What can a balancer see at each layer?](/sessions/failover-and-layers/06-balancer-layers) compares the two.

One warning: by default NGINX's [`proxy_cache`](https://nginx.org/en/docs/http/ngx_http_proxy_module.html#proxy_cache) won't store a response that sets a cookie, but its cache key ignores the cookies a request carries, so a personal page can still reach the next user. Keeping personal responses out of a shared cache is your job.
:::
::::

:::: beat
**The app server.** It has its own RAM, so it can keep recent answers in memory and skip the database next time. Reading its own memory needs no network trip at all, but only requests that land on this server can use it, a limit this session comes back to.

**A dedicated cache server.** When the data worth keeping outgrows the app servers' spare memory, you run machines whose only job is caching. The class named Redis, Memcached and Aerospike, all built for fast lookup by key. Redis documents `GET` as [O(1)](https://redis.io/docs/latest/commands/get/): the work doesn't grow with the number of keys it holds. Not all of them are in-memory hash tables, though: Aerospike searches a [tree](https://aerospike.com/docs/database/learn/architecture/data-storage/primary-index/) inside each partition and often keeps the data itself on SSD.

Some of the biggest wins are **derived values**, results that take several joins (queries that combine rows from different tables), sub-queries and some app code to build, like a contest leaderboard. A hit skips all of that work.

::: fig
```seq
lb -> app: GET /leaderboard
app -> app: in local memory?
app -> cache: get leaderboard
cache --> app: hit, finished result
ok app,cache: no joins, no recomputing
```
:::
::::

:::: beat
**The database itself.** MySQL and PostgreSQL keep recently used pages of tables and indexes in RAM. On a dedicated server, InnoDB's [buffer pool](https://dev.mysql.com/doc/refman/8.4/en/innodb-buffer-pool.html) often gets up to 80% of memory; PostgreSQL's docs suggest starting its [shared buffers](https://www.postgresql.org/docs/current/runtime-config-resource.html) at 25%, leaving room for the operating system's file cache.

So the lecturer's example, a database server with 500 GB of disk and little RAM, reads from disk far more often than it should. He said RAM should grow in proportion to the disk. A sharper rule: enough RAM for the **working set**, the part of the data read often. If only 30 GB of the 500 GB is touched in a day, memory for about that much does the job.

A buffer hit saves only the disk read. The query still needs a connection, CPU and a network trip, so a database with everything in memory can still be overloaded by too many queries. What this copy never needs is you keeping it fresh: the database applies every write to it itself.

::: fig
```seq
app -> db: SELECT ...
db -> db: page in buffer pool
db --> app: rows, no disk read
```
:::
::::

## One more place: servers near your users

Apart from the DNS caches, every copy so far lives on the user's device or in your own backend. The lecturer's third option sits between the two: a **content delivery network (CDN)**, servers spread across many cities that keep copies of your files near your users. It is neither a client cache nor a backend cache. When it is worth paying for is the next unit's question.

## Who can see each copy

| Copy | Who can read it | A hit saves |
|---|---|---|
| Device storage | One user, on that browser or phone | Every network trip |
| DNS caches | Everyone behind that device, router or resolver | The name lookup |
| CDN edge | Every user near that edge | The long trip, and work at your servers |
| Load balancer | Every user of your site | App and database work |
| App server memory | Requests that land on that one server | The database trip and recomputing |
| Cache server | Every app server | The database trip and recomputing |
| Database memory | Every query on that database | The disk read only |

Two problems come with these copies. Every one of them takes space that runs out, and every one except the database's own can go out of date. The rest of this session is about those two.

::: check Clearing local storage gave a viewer another five free minutes of the match. What design mistake does that expose?
The record of what they had used lived somewhere the user controls. Anything that limits access must be checked on the server, tied to an account or a device the server tracks. Keep device storage for conveniences like a theme or a draft, never as the only record of a limit the user would like to reset.
:::

::: check A 500 GB database has 16 GB of RAM, and the same 40 GB of rows is read all day. Why is it slow, and what fixes it?
The working set doesn't fit in memory, so hot pages keep getting pushed out and read back from disk. Give it enough RAM to hold those 40 GB with some headroom, or cache the most expensive results in front of it. It does not need 500 GB of RAM.
:::

::: check You run `curl https://example.com` twice from a terminal. Which caches can answer the second name lookup?
Not the browser's: curl isn't a browser. Not curl's own either: it keeps answers for 60 seconds, but only inside one running process, and each run is a new process ([everything curl](https://everything.curl.dev/transfers/conn/names.html)). By default curl asks the operating system's resolver (builds with the c-ares library query DNS servers themselves, and the `--doh-url` option asks a DNS-over-HTTPS server instead). So the OS cache can answer if your OS keeps one; failing that, the router or the resolver on the path, which saw the first lookup.
:::
