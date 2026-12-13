---
title: "How much traffic does one IPL match generate?"

actors: [{id: users, label: "Users", icon: user}, {id: e1, label: "Edge 1", icon: cdn}, {id: e2, label: "Edge 2", icon: cdn}, {id: shield, label: "Origin shield", icon: cdn}, {id: packager, label: "Packager", icon: app}, {id: warm, label: "Warm-up job", icon: worker}]
focus: packager
---

:::: beat
Last overs of a big IPL match. Dhoni walks out to bat, and viewers pour into the stream. The lecturer said Hotstar (now JioHotstar) has spoken more than once about planning its scaling around him. When he gets out, viewers press Back and the spike moves from the stream to the homepage within moments, a surge covered in [What does Hotstar do when a CDN or a server struggles?](/sessions/video-streaming/10-steer-between-cdns).

Each of those viewers is a **player**, the app that plays the match, asking every few seconds for the newest **playlist** (the list of available pieces) and then for the next **segment** (a few seconds of video). Every segment is written by the **packager**, the live origin from [How do you stream a match that hasn't happened yet?](/sessions/video-streaming/08-live-streaming).

::: fig
```seq
users -> packager: GET playlist, every 6 s
users -> packager: GET next segment
note users, packager: 30 million viewers
bad packager: one origin enough?
```
:::

::: predict
Roughly how many bytes does one match deliver, and how many requests a second? Could your own servers send them?
:::
::::

## The inputs, and what 3 Mbps means

The class used round numbers:

- **30 million viewers on average** through the match, **60 million at the peak**. JioStar's own [report on IPL 2025](https://cdn.jiostar.com/jiostar/wp-content/uploads/2025/08/From-Stadiums-to-Screens_-JioStars-%E2%80%98TATA-IPL-2025_-A-Year-of-Firsts-Report-Highlights-how-a-Billion-Viewers-Came.pdf#page=2) gives a peak of 55.2 million at once, so 60 million is the right size.
- **3 Mbps per viewer**, the **average bitrate actually delivered**: the bits per second of the rung each player is watching (a **rung** is one quality level). Someone on a 100 Mbps line watching a 3 Mbps rung downloads 3 Mbps, not 100. The lecturer called the 3 Mbps download speed, but the speed of the line does not enter the sum. The size is realistic: on JioHotstar's 24-hour channel (not an IPL match), the class saw 4-second 1080p segments of about 1.3 to 1.7 MB, roughly 2.6 to 3.5 Mbps.
- **A 4-hour match**: 14,400 seconds.
- **A 6-second segment**, so each player reloads its playlist every 6 seconds.

## The estimate

:::: beat
Multiply out. Mb is megabits, divide by 8 for bytes; a Tbps is a million Mbps, a petabyte (PB) a million gigabytes.

::: fig 30 million viewers, 3 Mbps, 4 hours
| Quantity | Working | Result |
|---|---|---|
| One viewer, whole match | 3 Mbps × 14,400 s ÷ 8 | 5.4 GB |
| Everyone, every second | 30 M × 3 Mbps | 90 Tbps |
| Everyone, whole match | 90 Tbps × 14,400 s ÷ 8 | 162 PB |
| Playlist requests | 30 M ÷ 6 s | 5 M a second |
| Segment requests | one 6 s segment per viewer per 6 s | 5 M a second |
:::
::::

:::: beat
The board rounded the match to 14,000 seconds and wrote about 150 PB (exactly 157.5); with 14,400 s it is 162 PB. The lecturer's point was the magnitude. JioHotstar's engineers [write](https://blog.hotstar.com/orchestrating-jiohotstar-traffic-the-difference-between-a-loading-spinner-and-a-winning-six-8a385b01380e) that a live event needs upwards of 60 to 80 Tbps, the same size as this estimate.

::: fig
<Board src="/boards/L07/capacity-estimate.jpg" at="3:13:40" caption="30M average watchers × 3 Mbps = 90 Tbps; 90 × 14,000 ÷ 8 ≈ 150 PB per match; 30M ÷ 6 s = 5M requests a second for the playlist alone. The 60M peak, written above, is hidden by the drawing toolbar." />
:::

**162 PB is what gets delivered, not what gets stored.** Say a feed's **ladder**, its full set of rungs, adds up to about 9 Mbps, like the seven-rung Hotstar ladder in [What does your browser download when you press Play?](/sessions/video-streaming/06-inspect-a-stream). Four hours of it is about 16 GB. Even the 55 or so live streams JioHotstar has [run at once](https://blog.hotstar.com/beyond-manual-checks-how-we-built-a-24-7-watchdog-for-live-sports-streaming-026fdcaebc5e) (languages, camera angles) come to under a terabyte at that ladder size. Viewers download those same bytes hundreds of thousands of times over.
::::

::: fold Where 10 million requests a second comes from | assumptions
The 5 M + 5 M assumes each player fetches one media playlist and one segment holding both sound and picture every 6 seconds. Real counts move both ways:

- **Shorter segments mean more requests.** With the 4-second segments seen in class, it is 7.5 M playlists and 7.5 M segments a second.
- **Separate audio doubles it.** If sound is its own stream, the player keeps a second playlist and fetches a second segment per interval.
- **Unchanged reloads.** A player that reloads and finds nothing new tries again after half a target duration (the rounded upper bound on segment length the playlist declares), per [RFC 8216 §6.3.4](https://datatracker.ietf.org/doc/html/rfc8216#section-6.3.4).
- **Everything else.** Retries after errors, ad requests, heartbeats and the app's own API calls all add up.

Viewers do not fire in lockstep either; 5 M a second is an average rate spread across the interval.
:::

## Is HLS the answer?

When the lecturer asked how Hotstar serves this, a student answered "HLS". It is worth asking yourself why that is not an answer.

HLS (HTTP Live Streaming, the protocol behind these playlists and segments) is a set of rules: what the playlist looks like, when to reload it, how to list and number segments. In the lecturer's words, it structures a list of things you would otherwise build yourself; "it doesn't optimize anything." A perfectly implemented protocol still has to move 90 Tbps from somewhere. Protocol, capacity and routing are three separate questions, and HLS only answers the first.

> A protocol only coordinates; the capacity comes from caching each finished segment close to the viewers.

Can the bucket the class drew send it? Not from one place. Object storage itself scales well, as [Where should a streaming platform store its data?](/sessions/video-streaming/04-where-video-lives) explains; the trouble is distance, sustained bandwidth to every city and the cost of every byte sent out. The lecturer's answer was a flat "absolutely no".

So the segments go through **CDNs**, networks of servers called **edges** spread across cities, which keep copies near viewers and fetch from your **origin** only on a miss. The lecturer said Hotstar does not just use CDNs, it "abuses" them, and claimed that at peak 65 to 70% of the country's CDN capacity serves IPL; treat that figure as his. JioHotstar's own engineers [say](https://blog.hotstar.com/beyond-manual-checks-how-we-built-a-24-7-watchdog-for-live-sports-streaming-026fdcaebc5e) that in the final overs they are "often using the last ounce of CDN bandwidth available in the country".

## What a CDN can cache mid-match

:::: beat
Early in the live discussion a student said live video "can't be cached fully", and the lecturer agreed: the future of the match exists nowhere yet. Later he warned that anyone who believes live video cannot be cached is "absolutely wrong". Both were right, about different files.

- **A finished segment never changes.** Segment 1402 of the Hindi feed at 720p is the same file for every viewer of that feed and rung, and millions ask for it within seconds. Few files are easier to cache.
- **The live media playlist**, one rung's list of segments, **gains a segment every few seconds.** An edge that kept it for a minute would keep handing out an old list; players would run out of listed segments and stall.

::: fig Cache lifetimes for live HLS
| File | Changes? | AWS MediaPackage tells CDNs to keep it |
|---|---|---|
| Media playlist | Every new segment | Half a segment duration: 2 s for 4 s segments |
| Master playlist (the list of rungs) | Rarely | Also half a segment duration |
| Segments | Never | 14 days |
:::

Those lifetimes, the TTLs (time to live) of [What could go wrong if cached copies just expire?](/sessions/caching-sharding/06-expiry), are [MediaPackage's CDN recommendations](https://docs.aws.amazon.com/mediapackage/latest/userguide/cdn-recommendations.html); the segment the class inspected was marked cacheable for about a year. Either way, days or longer. Even 2 seconds matters for the playlist: an edge answers thousands of players from one copy and refetches it once per 2 seconds.
::::

## What each tier sees

:::: beat
A cached segment still has to arrive the first time. When segment 1402 appears, thousands of players behind one edge ask for it at once. The edge sends one request upstream and makes the rest wait for that answer, which CloudFront calls [request collapsing](https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/RequestAndResponseBehaviorCustomOrigin.html#request-custom-traffic-spikes); it is the coalescing from [What happens when a thousand requests miss at once?](/sessions/caching-sharding/07-stampede).

That is one fetch per edge, per rung, per CDN. Big CDNs add a middle tier: CloudFront's regional caches, and optionally an **origin shield**, one last cache in front of the origin that the other caches' misses go through, so the origin sees ["as few as one request"](https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/origin-shield.html) per object. AWS names live packaging origins and multi-CDN setups among its uses.

::: fig
```seq
users -> e1: segment 1402
note e1: 1 miss, rest wait
e1 -> shield: GET segment 1402
users -> e2: segment 1402
e2 -> shield: GET segment 1402
shield -> packager: one fetch
packager --> shield: segment 1402
shield --> e1: copy
shield --> e2: copy
```
:::
::::

In a hypothetical with 100 edges, 8 rungs and 3 CDNs, the origin goes from 400 segment fetches a second, if every edge went straight to it, to 4 behind one shield per CDN. Viewers still send 5 million. It also explains a puzzling dashboard: the app servers can answer every request perfectly while millions stall, because after handing out the playlist address they are no longer on the video's path.

All of this depends on one thing: requests for the same segment must look the same to the cache. A CDN files each copy under a **cache key**, usually the URL, and CloudFront collapses only requests that share one. Put a per-viewer token into the key and every request is unique: no hits, no collapsing, and all 10 million requests a second reach the origin. Check tokens at the edge and keep them out of the key.

::: fold The 400 versus 4 arithmetic | assumptions
New segments appear every 6 seconds on each of 8 rungs, served by 3 independent CDNs.

| Setup | Working | Origin segment fetches |
|---|---|---|
| Every edge goes straight to the origin | 100 edges × 8 rungs × 3 CDNs ÷ 6 s | 400 a second |
| One shield per CDN | 8 rungs × 3 CDNs ÷ 6 s | 4 a second |

Playlists, kept for 3 seconds with 6-second segments, add 800 fetches a second in the first setup and 8 in the second. The numbers assume every edge has viewers on every rung, perfect collapsing, identical cache keys and no retries. The lesson survives the assumptions: viewer bandwidth, edge requests, origin requests and stored bytes are four different numbers, and each tier is sized for its own.
:::

## Warming the CDN

:::: beat
**Warming** means getting each new segment into the caches before viewers ask for it. How many requests an edge needs before it stores a file is a setting, its admission policy. The open-source proxy nginx, for one, has [`proxy_cache_min_uses`](https://nginx.org/en/docs/http/ngx_http_proxy_module.html#proxy_cache_min_uses) for it, and its default is 1.

The lecturer described stricter CDNs. A CDN is a business with its own costs, and by the Pareto principle about 20% of websites bring 80% of traffic, so most customers' files are rarely asked for again. He said a CDN therefore stores a file only after a threshold, in most cases two requests, and the first viewers at each edge would wait for a fetch from storage. So, he said, Hotstar sends artificial requests for every rung of each new segment, and the edges hold it before real viewers ask.

::: fig
```seq
warm -> e1: GET 1403, every rung
e1 -> shield: fetch
note e1: stored on 2nd GET
warm -> e1: GET 1403 again
e1 -> shield: fetch, now stored
users -> e1: segment 1403
e1 --> users: hit
```
:::
::::

:::: beat
::: fig
<Board src="/boards/L07/warming.jpg" at="3:29:50" caption="Pink, top left: the CDN, already holding segments. Yellow, right: Hotstar's backend, which hands the viewer (bottom left) the playlist. Below, the lecturer's Pareto note: 20% of sites bring 80% of traffic." />
:::

JioHotstar's engineers describe a different way to stay warm. Their routing system never lets a working CDN drop below a floor of typically 5% of traffic, which "keeps CDN caches warm and DNS paths active" so it can take load back instantly. [What does Hotstar do when a CDN or a server struggles?](/sessions/video-streaming/10-steer-between-cdns) covers that system. The two ideas can coexist. A warm-up request fills only the caches it passes through, one edge and the shield behind it, so warming a whole CDN means reaching every edge that will have viewers. With a shield the origin sees few fetches either way; warming still spares the first viewers at each edge the wait for a fetch from the shield.
::::

::: check Redo the estimate for the peak: 60 million viewers at 3 Mbps, with the 4-second segments seen in class. What are the bandwidth and the playlist request rate?
60 M × 3 Mbps = 180 Tbps. Playlist reloads: 60 M ÷ 4 s = 15 M a second, and about as many segment requests, so roughly 30 M requests a second before audio, retries or ads. Shorter segments raise the request rate; the bandwidth only depends on bitrate and viewers.
:::

::: check To cut origin load, an engineer tells the CDN to keep live media playlists for 60 seconds. What do viewers see?
Players keep reloading and keep getting the same old list from the edge. They play the few segments it names, then stall until the edge fetches a fresh copy, up to a minute later. Segments can be cached for days because they never change; a live media playlist gains a segment every few seconds, so it gets half a segment duration.
:::

::: check Each viewer's segment URLs carry their own token, and the CDN includes the full query string in its cache key. Collapsing and an origin shield are both on. What does the origin see when segment 1402 appears?
One request per viewer. Every URL is a different cache key, so the edge cannot answer one viewer from another's copy, collapsing has nothing to merge and the shield passes each one through. Millions of fetches a second land on the packager. Validate the token at the edge and leave it out of the key.
:::
