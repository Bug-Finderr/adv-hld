---
title: "Interview angle"
order: 1
---

# Interview angle

When a design has a read-heavy path (a feed, a menu, a live score), say these out loud without being asked:

1. **Where you cache, and why.** The device for the user's own settings, a CDN for public files, a shared cache like Redis in front of the database.
2. **How each copy stays fresh, and what that promises.** "Menus get a 10-minute TTL, so a price change normally shows within 10 minutes. Checkout reads the price from the primary database inside the order transaction."
3. **Which hot, expensive keys could stampede,** and how you stop it.
4. **When the data outgrows one machine,** list the main requests first, then pick the shard key and test it against the four properties.

::: details "Do we need a CDN?"
**Only if many far-away users fetch the same public files. Ask before you answer.**

- **Ask:** where are the users and the servers, what does the app serve, and how much traffic is there?
- **What it should cache:** scripts, styles, images, video. Never logins, carts or anything built for one user; those still travel to your servers, where the code and data live.
- **What decides reuse:** each response's `Cache-Control` header (`public` with a lifetime, or `private` or `no-store`), the CDN's cache key, and the CDN's own settings, which can override the header. So turn caching off for personal routes in the CDN too.
- **What it costs:** weigh the bill against the latency and origin load it saves. If the CDN goes down, your site goes with it, or your origin suddenly takes every request.
:::

::: details "Why not write every change to both the cache and the database?"
**Two machines means two writes that can fail separately, and nothing makes them all or nothing.**

- Either write can fail, and so can the reply that would tell you which. A lost acknowledgement looks exactly like a write that never arrived, so a rollback can create the mismatch it was meant to fix, and a retried "add ₹100" can credit twice.
- The cache and the database share no transaction manager, the part of one database that makes changes to its own tables all or nothing.
- Two-phase commit makes the commit atomic, both or neither. But it is slow, stalls if the coordinator dies, still lets a reader see one side change before the other, and a plain cache like Redis cannot take part.
- **The usual answer:** update the database, delete the cached key and keep a TTL as a backstop. Read data that must never be stale from the primary database.
:::

::: details "Your hot key's TTL expires and the database falls over. How do you prevent that?"
**Limit how many requests may rebuild the key at once.**

- **Why it happens:** every request that arrives during the rebuild misses and runs the same expensive query. A shared cache does not prevent that.
- **One rebuild per server:** coalesce duplicate misses on each server, so ten servers mean at most ten rebuilds.
- **One rebuild in total, while the lock holds:** take a short lock in the shared cache (`SET ... NX` with an expiry and a token), or use leases as Facebook's memcache does. For herd-prone keys, leases cut the peak database query rate from 17,000 to 1,300 a second.
- **Soften expiry:** serve the old copy while one request rebuilds, and add random jitter to TTLs.
- **For a few very expensive keys:** drop the TTL and refresh on a schedule (the course's write-around), with an alert when the copy gets too old.
:::

::: details "Cache-aside, write-through or write-back for a shopping cart?"
**Cache-aside. A cart matters to the user, but it is not money yet.**

- **Cache-aside:** read the cache first. On a change, update the database and delete the cached cart, with a TTL as a backstop.
- **Write-through:** in the course's sense, with two-phase commit, it is overkill for a cart and impossible with Redis. In the industry's sense, updating the cache right after the database, it works, with a TTL to clean up after a cache update that fails or lands out of order.
- **Write-back is risky:** if the cache keeps writes only in RAM, a crash silently empties carts the user was told were saved.
- **At checkout:** re-read prices and stock from the primary database inside the order transaction, and take stock with a row lock or a conditional update so two checkouts can't both buy the last item.
:::

::: details "You use local in-process caches on 20 app servers. What problems should you expect?"
**Twenty separate copies: they disagree, they are hard to clear, and they waste memory.**

- **Different answers:** each server holds its own copy, so a user can see different values on consecutive requests.
- **Clearing them:** a delete sent to Redis does not reach these copies by itself. The invalidation has to reach all 20 servers, or the copies must be very short-lived.
- **Duplication:** with round robin, a hot key ends up cached on every server, which costs a warm-up miss on each and shrinks how much distinct data fits. Routing by key reduces that. Sticky sessions don't, since every server still serves someone who wants the same hot key.
- **More rebuilds:** each copy expires on its own, so while all 20 servers keep getting requests, the database rebuilds a key at least 20 times per TTL instead of once, more if requests pile up during a rebuild.
- **The fix:** a shared cache removes the duplication and needs one delete, at the cost of a network hop. On its own it does not stop a stampede.
:::

::: details "View counts on a viral reel are swamping the database. What do you do?"
**Stop sending every play to the database, and say what the shortcut can lose.**

- **Why it hurts:** every play updates the same row, and updates to one row go one at a time.
- **Options:** batch increments on each app server; split the counter into several rows and add them up on read; or count in the cache and write back: `INCR` in Redis, and a job that moves each count into the database every minute with `GETDEL`.
- **What write-back costs:** a cache crash loses up to one flush interval of views, unless you turn on persistence (Redis's append-only file, synced every second, loses about a second). A flush job that dies mid-batch loses that batch either way. Fine for views, never for money.
- **Ask first** what counts as one view. That is a product decision, made before any storage one.
:::

::: details "Why did you pick user_id as the shard key?"
**Because the main requests all carry it, and it passes the four tests.**

- **In almost every request:** start here. List the frequent requests and show that each carries the user ID.
- **Even data and load:** hashed user IDs usually spread both, unless a few very busy users dominate traffic and make their shards hot. Check against real traffic.
- **High cardinality:** there are millions of distinct values.
- **Never changes:** a user keeps the same ID.
- **Name what still touches several shards,** such as a global leaderboard or an admin report, and keep it off the path every user hits: a scheduled job or a separate analytics store.
:::

::: details Twist: "Now the product team wants menu prices updated the instant a restaurant changes them, even on the browse screen."
**Delete the cached price on every write, name the race that leaves, then check what the requirement really needs.**

- **The usual answer:** TTL alone no longer meets the requirement. On every price write, update the database, then delete the cached entry so the next read refetches.
- **Its race:** a reader misses and fetches ₹250, the owner commits ₹280 and deletes the entry, and the slow reader then stores ₹250, where it stays until the next delete or expiry.
- **What fixes it:** leases. On a miss the cache hands out a token, a delete cancels it, and a write carrying a cancelled token is refused. A version number stored with the value is not enough, because the entry holding the newer version can be deleted or evicted before the late write arrives. Keep a TTL as a backstop in case a delete is lost.
- **What is left:** readers can still see the old price in the moment between the commit and the delete. If the browse screen truly must show the latest price, read it from the primary database there, and accept that it can still change a moment after the page loads.
- **The real requirement:** "never charge a price the customer didn't see" is met by checkout reading the price from the primary database inside the order transaction and showing any change before charging.
:::
