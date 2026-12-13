---
title: "What happens when a thousand requests miss at once?"

actors: [{id: users, label: "Users", icon: user}, {id: a1, label: "App 1", icon: app}, {id: a2, label: "App 2", icon: app}, cache, db, {id: job, label: "Refresh job", icon: worker}]
focus: db
---

:::: beat
A coding contest has 100,000 participants, the class's numbers. Each submits a solution every 10 to 20 minutes: 5,000 to 10,000 submissions a minute, roughly 80 to 170 a second, and any one of them can reorder the ranks. Everyone keeps the leaderboard open and refreshes it.

The team caches the finished leaderboard under one key with a one-minute TTL, in a cache every app server shares. At 8:01:00 PM that copy expires.

::: fig
```seq
users -> a1: leaderboard?
users -> a2: leaderboard?
a1 -> cache: get leaderboard
cache --> a1: expired: miss
a2 -> cache: get leaderboard
cache --> a2: expired: miss
a1 -> db: rebuild leaderboard
a2 -> db: rebuild leaderboard
bad db: overloaded
```
:::

::: predict
The cache is shared and was answering everyone a second ago. Why does one expiry put hundreds of copies of the same query on the database, and how would you stop it?
:::
::::

> A stampede is not about where the cache lives. It is about how many requests may rebuild the same missing value at once.

## Why this value is expensive

:::: beat
The lecturer asked whether a TTL can crash a whole system. Stale data does not count; with TTL that is already accepted. The danger is a **hot key**, one key that takes a large share of all reads, expiring. Every request that arrives before someone refills it sees a miss and asks the database the same question. That is a **cache stampede**, also called a thundering herd.

How much it hurts depends on what the value costs. No database table holds the finished leaderboard. Instead there are normalised tables, each fact stored once:

- `users`, `contests`, `problems`
- `contest_users` (who entered which contest) and `contest_problems` (which problems a contest has)
- `submissions`: every attempt, with its verdict (accepted, wrong answer, time limit exceeded), plus the scores

To build the leaderboard, take each participant's best score on each problem (several submissions can be accepted, with different scores), add those up per participant and sort 100,000 totals. In the lecturer's words, "not complicated in terms of writing it, but complicated in terms of execution."

::: fig One rebuild, in miniature
```strip
[submissions] u7 P1 wrong 0 | u7 P1 ok 60 | u7 P1 ok 100 | u7 P2 time limit 0 | u9 P1 ok 100 | u9 P2 ok 80
[best per problem] u7 P1 100 | u7 P2 0 | u9 P1 100 | u9 P2 80
[sum per person] u7 100 | u9 180
[sort] *1. u9 180 | 2. u7 100
> joins and a max over every submission, then a sum and a sort per person, each time the key is rebuilt
```
:::
::::

:::: beat
How many copies pile up? Roughly the request rate times the rebuild time: at 1,000 leaderboard reads a second and a 2-second rebuild, about 2,000 requests miss before the first rebuild lands. The class said all 100,000 users; really it is whoever arrives during the rebuild. And it feeds itself: the copies slow the database, so the rebuild takes longer and the window grows.

The lecturer added that a simple value, one or a few rows, is safe because the database's own cache answers the repeats. As [Where can a copy of the data live?](/sessions/caching-sharding/01-where-copies-live) showed, that cache only saves the disk read; each query still takes a connection, CPU time and a round trip, and enough identical cheap queries can still swamp a database. A derived value is far worse: every copy repeats the joins and the sort on the database and the post-processing on the app servers, so either tier can fall over.

::: fig
<Board src="/boards/L05/stampede-leaderboard.jpg" at="1:49:10" caption="One shared cache holds a:100, valid until 10:00 PM. After it expires, each app server sends its own a? to the database (pink arcs). Bottom right, the leaderboard's tables: user, contest, contest-user, problem, contest-problem, contest-problem-submission." />
:::
::::

## Where the cache lives does not fix it

:::: beat
Look at the board again: one shared cache, and still every server sends a query. Where copies live and how many requests may rebuild them are separate decisions. Say 200 requests for the leaderboard arrive during one rebuild, spread over 10 app servers:

::: fig 200 requests during one rebuild, 10 servers
| Design | Rebuilds that reach the database |
|---|---|
| Shared cache, no protection | Up to 200 |
| A local cache on each server, no protection | Up to 200 |
| Each server merges its own duplicate misses | Up to 10 |
| One lock or lease shared by all servers | 1, while the lock holds |
:::

Local caches do add a steady cost: each server keeps and refills its own copy, so while every server keeps getting requests for the key, the database does at least one rebuild per server per TTL instead of one in total. AWS puts it as downstream load "proportional to the service's fleet size" ([caching challenges](https://builder.aws.com/content/3K9TeXp6strMiJ4vhakpRD7BQWO/caching-challenges-and-strategies)).
::::

## Fix 1: one rebuild per server

:::: beat
**Request coalescing**: the first request on a server that misses starts the rebuild, and any other request for the same key on that server waits for that result instead of starting its own. Go's [`singleflight`](https://pkg.go.dev/golang.org/x/sync/singleflight) package does exactly this: "only one execution is in-flight for a given key at a time. If a duplicate comes in, the duplicate caller waits for the original to complete and receives the same results."

Have the rebuild check the cache first, in case one finished just before it started. It needs no coordination between servers, which is also its limit: each server that sees a miss still runs its own rebuild, so ten busy servers can mean ten.

::: fig
```seq
users -> a1: 3 reads
a1 -> cache: get
cache --> a1: miss
a1 -> db: one rebuild
note a1: 2 reads wait
db --> a1: rows
a1 -> cache: set
a1 --> users: 3 replies
```
:::
::::

## Fix 2: one rebuild for everyone

:::: beat
To get down to one, servers must agree on who rebuilds, in a place they all see, usually the cache. The simplest form is a lock key. In Redis, `SET lock:leaderboard <token> NX PX 30000` succeeds only if the key does not exist yet, so exactly one server wins, and the lock disappears after 30 seconds in case the winner crashes ([Redis `SET`](https://redis.io/docs/latest/commands/set/)). The others wait briefly and read again, or serve the previous copy if you kept one. The winner should check the cache once more before rebuilding: another server may have finished a rebuild and released the lock a moment earlier.

Facebook's memcache builds this into the cache as a **lease**: on a miss, the cache hands one reader a token, and only that token holder refills the key; everyone else waits a moment and retries. (The same token stops stale refills in [Why did the app show the old price?](/sessions/caching-sharding/05-stale-price).) For a set of keys prone to herds, watched for a week, the peak database query rate fell from 17,000 a second to 1,300 ([Scaling Memcache at Facebook](https://www.usenix.org/system/files/conference/nsdi13/nsdi13-final170_update.pdf), section 3.2.1).

::: fig
```seq
a1 -> cache: SET lock NX
cache --> a1: OK, you rebuild
a2 -> cache: SET lock NX
cache --> a2: taken: wait
a1 -> db: one rebuild
a1 -> cache: set leaderboard
a2 -> cache: get leaderboard
cache --> a2: hit
```
:::
::::

::: fold More ways to soften expiry | leases, jitter
- **Route each key to one owner.** Instead of a lock, send every request for a key to the one server that owns it, picked by consistent hashing ([WebRTC, scaling and consistent hashing](/sessions/scaling-consistent-hashing/)); that owner coalesces for everyone. Go's [groupcache](https://github.com/golang/groupcache) works this way, so "only one load in one process of an entire replicated set of processes populates the cache".
- **How leases pace herds.** A memcached server hands out at most one lease per key every 10 seconds and tells other clients to wait briefly; the holder usually refills within a few milliseconds, so the retry usually hits.
- **Serve the old copy while one request rebuilds.** Facebook's caches can return a just-deleted value marked stale to clients that can live with it. AWS describes a soft TTL, after which a client tries to refresh, and a hard TTL, after which the old copy is no longer served.
- **Spread expiries.** Keys stored together with the same TTL expire together. Adding a small random amount to each TTL spreads the misses out.
- **Release only your own lock.** If the rebuild outlasts the lock, another server takes it, and a plain delete from the first server would remove the second server's lock. Redis's docs suggest storing a random token and deleting the lock only if it still holds your token.
:::

## The class's fix: no TTL at all

:::: beat
For the leaderboard the lecturer removed expiry entirely. The cached copy, a snapshot, is served to every reader, stale or not. A background job (a **cron job**, a task that runs on a timer) rebuilds it every 15, 20 or 30 minutes, depending on the contest and the experience you want, and overwrites the copy. The heavy query runs once per interval however many people refresh, and since nothing expires, readers do not miss unless the key is lost. The course calls this a **write-around cache**.

::: fig
```seq
job -> db: 8:10 rebuild
users -> a1: leaderboard?
a1 -> cache: get
cache --> a1: 8:00 snapshot
note db: rebuild still running
db --> job: rows
job -> cache: set, no TTL
users -> a1: leaderboard?
a1 -> cache: get
cache --> a1: 8:10 snapshot
```
:::

Reads during a rebuild still get the previous snapshot, so nobody waits. The board labels this "Write Around (Eventual Consistency)". How stale can it get? A submission judged just after a run read the data waits for the next run to finish: up to one interval plus the rebuild time, if every run starts on time and succeeds. And the job rebuilds even when nothing changed, because neither the readers nor the job can tell whether the copy is stale.
::::

:::: beat
Two holes to close.

- **The key can still vanish** in a cache restart or to eviction: Redis's `allkeys-*` policies may evict any key, the `volatile-*` ones only keys with a TTL ([Redis eviction](https://redis.io/docs/latest/develop/reference/eviction/)). Have the job fill the key at startup, and make a miss fall back to Fix 2, one locked rebuild, not a free-for-all.
- **Readers must never see half a ranking.** Build the whole leaderboard first, then write it in one `SET`.

::: fig
<Board src="/boards/L05/leaderboard-refresh.jpg" at="1:57:30" caption="Every request is served the cached leaderboard grid; a job (pink arcs) rebuilds it from the database every 15 minutes. Top right, the 10-minute interval and countdown from the real contest." />
:::

::: fold Two meanings of "write-around" | course, industry
The lecturer uses write-around for this no-TTL, scheduled-refresh cache. Most industry writing uses it for something narrower: writes go straight to the database and skip the cache, which is filled some other way, usually when a read misses. Use the course meaning in the course's exams. In an interview, describe the mechanism, "a scheduled job refreshes the cache, no TTL", so nobody trips on the label.
:::
::::

## When the refresh fails

With no TTL, nothing ever marks the old snapshot as too old to serve. If the 8:20 run crashes, times out or never starts, users see a frozen leaderboard and no error. Schedulers do skip runs: Kubernetes warns that a CronJob may create two jobs for one slot, or none, so jobs must be safe to run twice ([CronJob limitations](https://kubernetes.io/docs/concepts/workloads/controllers/cron-jobs/)). A run slower than the interval can also overlap the next unless you forbid it, and if the older run finishes last, its older ranks overwrite the newer ones.

So store inside the snapshot the time its data was read, and show it ("ranks as of 8:10 PM"); alert when the snapshot is older than two intervals, and keep serving the old copy rather than nothing. A frozen leaderboard beats a crashed database.

## Score now, rank later

The lecturer's team ran this design for a nationwide contest they hosted on InterviewBit for CodeNation, rebuilding the leaderboard every 10 minutes. A participant's score updated as soon as a submission was judged; their rank waited for the next run. In the example above, if u7 then solves P2 for 90 points, u7's own page shows 190 at once, but the leaderboard keeps u9 first until the next rebuild. To head off confusion, the leaderboard showed a timer counting down to the next update, so people would not refresh needlessly or ask why their rank had not moved. He said it worked. He believed the interval was later shortened, with the same design.

Telling users when data will change makes eventual consistency feel deliberate, and it cuts read load as well.

::: check Ten app servers each keep a local copy of the leaderboard with a 60-second TTL. With no protection, how many rebuilds can one expiry cause? With per-server coalescing? What would it take to get to one?
With no protection, one per request that misses during the rebuild, the same as a shared cache. Coalescing caps it at one per server whose copy has expired: ten at most, usually fewer, since copies stored at different times expire at different times. Getting to one needs the servers to agree on a single rebuilder, with a lock they all share or by routing every request for the key to one owner server, and a shared place to put the result, so the other nine read it instead of rebuilding: in practice, a shared cache.
:::

::: check The job runs every 10 minutes and a rebuild takes 90 seconds. A submission that lifts a participant above a rival is judged at 8:00:05, just too late for the 8:00 run. When does the leaderboard show the new order? What if the 8:10 run fails?
At about 8:11:30, when the 8:10 run finishes, if it started on time: roughly 11 and a half minutes. If the 8:10 run fails, it waits for the 8:20 run, about 8:21:30. If the job keeps failing, never: nothing expires the snapshot, which is why you alert on its age.
:::

::: check Your rebuild lock expires after 30 seconds, but under load a rebuild takes 45. What happens?
At 30 seconds the lock vanishes, another server's `SET ... NX` succeeds and it starts a second rebuild on an already struggling database. When the first server finishes and deletes "its" lock with a plain delete, it removes the second server's lock and lets a third in. Worse, the first server read older data, so if it publishes after the second, older ranks overwrite newer ones. Fix it with a lock that outlasts the slowest rebuild (or is renewed while working), a token check on release, and a publish step that refuses a snapshot older than the one already stored.
:::
