---
title: "When is a CDN worth paying for?"

actors: [browser, cdn, {id: app, label: "Origin"}, db]
focus: cdn
---

:::: beat
Your shop's servers run on the US east coast. A customer in Bengaluru opens the home page: the HTML, a dozen script and style files, 40 product photos and a short promo video. One round trip between south Indian and US east coast data centres takes about 220 ms ([Azure's measured median](https://learn.microsoft.com/en-us/azure/networking/azure-network-latency)), before the customer's mobile link adds its share. The page takes seconds to settle, and the video buffers.

::: fig
```seq
browser -> app: GET /
app --> browser: HTML
browser -> app: GET scripts, styles
app --> browser: 12 files
browser -> app: GET 40 photos, promo.mp4
app --> browser: megabytes
bad browser,app: each trip about 220 ms
```
:::

::: predict
Of the HTML, the scripts and styles, the photos and the video, which could be served by someone other than your own servers?
:::
::::

> A CDN can only cache a response that many users may safely reuse; everything personal is still built by your servers, far away.

## What a CDN is

:::: beat
A **content delivery network (CDN)** is a network of servers spread across many cities that keeps copies of your content near your users. The server a user actually talks to is an **edge**. Your own servers, where the original lives, are the **origin** (a different sense from the browser origin in the last unit).

On a hit the edge answers alone. On a miss it fetches the file from the origin, keeps a copy, and serves later requests for it from nearby while that copy is still fresh ([how CloudFront does it](https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/HowCloudFrontWorks.html)).

Most companies rent one from Akamai, Cloudflare, Amazon CloudFront, Fastly or others, since building one means servers in many cities. A few build their own: Netflix's [Open Connect](https://openconnect.netflix.com/en/) puts its cache servers inside internet providers' networks. What makes it a CDN is being spread out near users, not who runs it.

::: fig
```seq
browser -> cdn: GET /img/981.jpg
cdn --> browser: hit, from nearby
browser -> cdn: GET /img/982.jpg
cdn -> app: miss: fetch it once
app --> cdn: the photo
cdn --> browser: photo, copy kept
```
:::
::::

::: fold How does the phone reach a nearby edge? | DNS, anycast
Through DNS, from [Application layer protocols](/sessions/application-layer/): the CDN's name server answers with the address of a nearby edge. Or through **anycast**: the CDN announces one address from many places, and internet routing delivers each packet to one of those places, usually a nearby one ([RFC 4786](https://www.rfc-editor.org/rfc/rfc4786.html)). [How can one IP address answer from a hundred cities?](/sessions/dns-load-balancing/05-anycast-routing) covers anycast in full.
:::

## What a CDN can serve

:::: beat
In class, students named videos, images, libraries and HTML, and the lecturer agreed: all of them. His rule: **the only condition is that the data is static**, the same for every user and unchanged until your team changes it. Scripts and styles change only when you deploy; images and videos are the textbook case. A user's order history is not static: it differs per user and changes all the time.

::: fig
<Board src="/boards/L05/cdn-static-parts.jpg" at="0:28:20" caption="A web page sketched as blocks, and its parts on the right: HTML, CSS and JS, images and video, all ticked because they are static. Bottom left: a user beside a nearby server, far from the origin. The '>80%' is the lecturer's estimate." />
:::

That rule is the safe simplification. The precise question is: **may the same stored response be handed to everyone who asks for it, and for how long?** Your server answers that in the `Cache-Control` header of each response ([RFC 9111](https://www.rfc-editor.org/rfc/rfc9111.html)).

| Response | Header | What the CDN does |
|---|---|---|
| `app.3f9a.js`, a file whose name changes whenever its content does | `public, max-age=31536000, immutable` | May reuse it for up to a year, if it isn't evicted first |
| A live scorecard: the same for everyone, but changing every ball | `public, s-maxage=5` | May reuse a copy for 5 seconds, then asks again |
| `/api/me`, the logged-in user's details | `private` or `no-store` | Must not store it; passes it through |

`s-maxage` sets a lifetime for shared caches like a CDN only. `private` forbids shared caches from storing the response at all.

The CDN files each copy under a **cache key**: usually the full URL, plus whatever headers or cookies you add to it. If a response depends on something that isn't in the key, such as the login cookie, the CDN can hand one user's copy to the next.

That happened to Steam on 25 December 2015. During an attack, a caching configuration went live that cached pages for logged-in users. For 90 minutes, store pages generated for about 34,000 users [may have been shown to other users](https://store.steampowered.com/oldnews/19852).

::: fold When the CDN's settings overrule your headers | CloudFront
- **Lifetimes.** CloudFront's CachingOptimized policy keeps cacheable responses for at least a second even when they say `private`, so personal routes need a no-caching rule such as [CachingDisabled](https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/using-managed-cache-policies.html).
- **Cache keys.** [Cloudflare's default key](https://developers.cloudflare.com/cache/how-to/cache-keys/) is the full URL, query string included. CloudFront's default key holds only the domain and the path ([cache keys](https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/understanding-the-cache-key.html)), so even `?page=2` has to be added.
:::
::::

## Why some requests still cross the ocean

:::: beat
Even with a CDN, the Bengaluru customer's API calls go to the US. Logging in, checking what this user may see, running the API's logic and querying the database all need your code and your data, which live at the origin. The edge holds only copies of finished responses, and a response built for one user is wrong for the next.

A student asked whether you have to write routing code for this. Mostly no. The app returns a small response with **links** to the heavy files; the page puts those links into image and video tags, and the browser fetches them from the edge. Two common setups:

- **A separate hostname for assets.** You tell the framework once, and it writes CDN links into every page; Rails calls this [`config.asset_host`](https://guides.rubyonrails.org/asset_pipeline.html). The lecturer also described marking fields in your data models so the framework builds CDN links for them; how much of that is automatic depends on the framework.
- **The whole domain behind the CDN.** Your domain's DNS points at the CDN, which answers what its rules allow and forwards everything else to the origin. No links change.

::: fig
```seq
browser -> app: GET /api/home
app -> db: this user's orders
db --> app: rows
app --> browser: small JSON, photo links
browser -> cdn: GET the photos
cdn --> browser: from nearby
```
:::
::::

## How much faster?

:::: beat
A rough model. Say a page load needs 12 round trips one after another: 3 for the HTML and the API call, 9 to fetch scripts, styles and photos in batches. Serve those 9 from an edge in the same city, say 15 ms away (Azure measures 20 ms even between Pune and Chennai), and the wait drops from about 2.6 seconds to about 0.8. Big files gain more, since a long path also slows how fast one connection delivers data: one cause of the buffering the lecturer described.

::: fig Twelve round trips, before download time
| Setup | Sum | Total |
|---|---|---|
| Everything from the US | 12 × 220 ms | about 2.6 s |
| Files from a nearby edge | 3 × 220 + 9 × 15 ms | about 0.8 s |
:::
::::

## What if the CDN goes down?

:::: beat
The board says `>80%`: the lecturer estimated that 80 to 90% of internet traffic flows through CDNs, calling them the backbone of the internet. He gave no source and we found no dated measurement, so treat it as his estimate. His warning that the internet goes down with a CDN overstates it: when one edge location fails, a CDN normally sends its users to another. But when a whole CDN fails, or a bad configuration spreads across it, the damage comes two ways:

::: fig
```seq
browser -x cdn: edge down
bad browser: site errors
browser -> app: or fall back to origin
bad app: 20 times the usual load
```
:::

- **Your site goes down with it.** If users reach you through the CDN, its outage is yours. On 8 June 2021, one customer's valid settings change triggered a bug at Fastly, and [85% of its network returned errors](https://www.fastly.com/blog/summary-of-june-8-outage). Within 49 minutes, 95% of the network was working normally again.
- **Your origin drowns.** If traffic can fall back to the origin, the origin suddenly gets everything. With 95% of requests answered at the edge, the origin normally handles only the other 5%. Losing the edge multiplies its requests by 20, and the long-distance links feel it too.
::::

How Hotstar spreads one match across several CDNs, and warms them before viewers arrive, is in [Case study: video streaming](/sessions/video-streaming/).

## Don't reach for a CDN by reflex

The lecturer's interview warning: candidates hear "videos" and immediately say "CDN". A CDN costs real money, so justify it:

- **Where are your users and your servers?** Both in India, with no video streaming: your own servers can serve HTML and CSS.
- **Streaming or storing?** Many people watching the same videos, live or on demand like YouTube and trending reels, is a CDN's best case. A rarely watched archive gains little.
- **What can your servers carry?** Every edge hit is a request your origin skips.
- **What does it cost?** Compare the bill with the latency and origin load it saves.

::: fold Why not rent servers in many cities and build your own? | cost
A student asked this in class, and other students answered it: you would pay for whole servers in every city even where traffic is small, set them up and maintain them yourself, and the load would differ wildly between locations. A CDN spreads that cost over thousands of customers. Building your own pays off at Netflix's scale, not a startup's.
:::

## Your turn: an app in Europe, users in India

A student asked in class whether a project hosted in Europe on a platform like Railway gets a CDN automatically. Say most of its users are in India, and the app serves a JavaScript bundle, product photos, public product pages, and logged-in API calls for carts and orders. Work through these before opening the answer:

1. Which requests can the browser's cache or an edge answer?
2. Which must still reach Europe, and why?
3. What in each response decides whether reuse is safe?
4. Does the platform already provide a CDN?
5. What happens on an edge miss, or if the edge goes down?
6. Is a paid CDN worth it?

::: fold Worked answer | Railway, cost
1. The bundle, styles, fonts and photos, with long lifetimes and file names that change on each deploy: repeat visits load them from the device with no network trip, and the edge serves first visits. Public product pages too, for a short time, if they are the same for everyone.
2. Login, carts and orders: anything that needs the user's identity or the database. Each of those round trips costs about 140 to 155 ms between data centres, whatever the CDN does.
3. `Cache-Control` (`public` or `private`, `max-age`, `s-maxage`) and the cache key. Anything that depends on the login cookie must be `private` or `no-store`.
4. Check the platform's docs. Railway's describe a free [CDN](https://docs.railway.com/networking/cdn), still in beta: automatic for its *Website* services, a per-service switch for ordinary ones. By default it caches static files, caches HTML and JSON only when your `Cache-Control` headers allow, and skips requests with an `Authorization` header and responses marked `private` or setting a cookie. A cookie on the request does not stop it caching. Its [list of edge locations](https://status.railway.com/locations), checked in December 2026, has none in India; the nearest is Singapore.
5. A miss means the edge fetches from Europe first, so only later requests are fast. If an edge location fails, users are usually sent to another. If the whole CDN fails, they get errors, or reach Europe directly if you allow it, and the origin carries the full load.
6. Put numbers on it. Say 3,000 visits a day, each loading about 2 MB of bundle and photos: up to 6 GB a day your server no longer sends, and on a first visit each of the 9 file round trips gets roughly 100 ms shorter (from Azure's Pune and Chennai regions, the median round trip is 140 to 155 ms to Amsterdam and 37 to 53 ms to Singapore). Railway's CDN is free, so once personal routes are marked `private`, switching it on is an easy yes; a paid one earns its bill only at much larger traffic. The bigger win is the API: moving the app and database to Railway's Singapore region cuts each API round trip from about 150 ms to about 50 ms, which no CDN can do.
:::

::: check A live scorecard is the same for every viewer but changes every ball. Can a CDN serve it?
Yes, a few seconds at a time. With `Cache-Control: public, s-maxage=5`, each edge may reuse one copy for 5 seconds, so thousands of nearby viewers cost your servers roughly one request per edge every 5 seconds, more when several miss at once. Viewers see a score a few seconds old. A personal panel on the same screen, like your fantasy team, still comes from your servers.
:::

::: check Your users and servers are both in Mumbai and your app serves only text. An interviewer asks whether you'd add a CDN. What do you say?
Probably not yet. The round trip is already short, the bytes are small, and the CDN costs money. Revisit when you add images or video at scale, expand to users far away, or your servers start struggling with static files.
:::

::: check Your API sends `Cache-Control: public, max-age=60` on `/api/me`, which returns the logged-in user's profile. What goes wrong?
The CDN may now store it and hand it out for 60 seconds. The cache key is the URL, the same for every user, so the next user to ask can get the first user's profile: the same kind of leak Steam had. `public` even lifts the HTTP rule that a shared cache must not reuse a response to a request carrying an `Authorization` header. Send `private` or `no-store`.
:::
