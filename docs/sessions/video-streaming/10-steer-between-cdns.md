---
title: "What does Hotstar do when a CDN or a server struggles?"

actors: [{id: p1, label: "Phone 1", icon: phone}, {id: p2, label: "Phone 2", icon: phone}, {id: c1, label: "CDN 1", icon: cdn}, {id: c2, label: "CDN 2", icon: cdn}, {id: qos, label: "QoS routing manager", icon: app}, app]
focus: qos
---

:::: beat
Final over of a match on Hotstar (now JioHotstar). Through the wall you hear your neighbour cheer a wicket. On your screen the bowler is still running in; you see the wicket two seconds later. Same street, same match, same app.

::: fig
```seq
p1 -> c1: GET segment 2201
c1 --> p1: the wicket falls
p2 -> c2: GET segment 2200
note p2: wicket 2 s away
```
:::

::: predict
Name at least two reasons two phones next door could be at different points in the same live stream.
:::
::::

## Why one match needs many CDNs

The lecturer's explanation was that the two phones may be on different **CDNs**, the networks of nearby cache servers (edges) that deliver the **segments**, the few-second pieces of video. Your segments might come from an edge in Bangalore and your neighbour's from one in Chennai, and the difference can be a fraction of a second or two to three seconds.

It is not the only cause. On one CDN, a phone that stalled for two seconds keeps playing two seconds further behind unless its player skips ahead or briefly plays faster to catch up, and players start at different distances from the newest segment and keep different amounts buffered. Any of these alone can explain the cheer.

Why use several CDNs at all? From [How much traffic does one IPL match generate?](/sessions/video-streaming/09-ipl-traffic): a match needs 60 to 80 Tbps by JioHotstar's own count, and the lecturer's point was that no single provider can carry the whole country. And a CDN that is fine nationally can perform badly on one internet provider's network, or not reach some regions at all. The lecturer said Hotstar has contracts with every major CDN, including those run by internet providers; JioHotstar's engineers [check](https://blog.hotstar.com/beyond-manual-checks-how-we-built-a-24-7-watchdog-for-live-sports-streaming-026fdcaebc5e) that Akamai, CloudFront and Jio edges all serve identical chunks.

> When a CDN struggles, Hotstar moves small groups of viewers to another one, a little at a time; when servers struggle, it switches off what viewers won't miss.

## How the QoS routing manager decides

:::: beat
JioHotstar's engineers describe the system that decides, the [QoS Routing Manager](https://blog.hotstar.com/orchestrating-jiohotstar-traffic-the-difference-between-a-loading-spinner-and-a-winning-six-8a385b01380e) (QoS is quality of service). It splits viewers into **cohorts**, groups finer than states or cities, and weighs each CDN for each cohort during the match.

It keeps two things apart. **Who you are** defines the cohort: network, country, state, city and user type. The network is your **ASN** (autonomous system number, the ID of a network on the internet, roughly your internet provider). **How a CDN is doing for that cohort** is a separate score, built from players' own reports. The lecturer called it a QoS manager, "not a person" but a system, and grouped viewers by internet provider, bandwidth, location, retries, packet drops and buffering all at once.

::: fig
<Board src="/boards/L07/qos-map.jpg" at="3:35:10" caption="The lecturer's QoS manager view: India split into small cohorts (coloured dots), each served by some CDN. The ringed phone is one viewer whose cohort can be moved to a nearby provider (pink) when its current CDN struggles." />
:::
::::

:::: beat
Every player sends **heartbeats**, small periodic reports. [Why cut every film into short pieces?](/sessions/video-streaming/03-cut-into-segments) showed the player, not a server, should choose its quality; the heartbeats the lecturer proposed for that job earn their keep here instead. JioHotstar's analytics system collects them and hands the routing manager three numbers per cohort and CDN: playback failure rate, rebuffering and round-trip time. Each becomes a score, and failures weigh most, because a stream that never starts is worse than one that stutters.

::: fig
```seq
p1 -> qos: rebuffering, via analytics
p2 -> qos: failed to start, via analytics
note c1, c2: score each CDN per cohort
qos -> qos: smooth, cap the change
note c1, c2: cohort A: CDN 1 80%, CDN 2 20%
```
:::

Then come the brakes:

- **Smoothing.** A brief hand-off between mobile towers can make one 10-second window of reports look like an outage. Scores pass through an exponentially weighted moving average, so one bad window moves them only part of the way.
- **Capacity.** It tracks bandwidth used on each CDN, holds back one heading for its limit too early, and in a surge spreads load so every CDN runs out at the same time.
- **Hard limits.** Some CDNs are not present on some networks; those cohorts are never sent there.
- **A cap per step.** A CDN cannot gain or lose more than a set share of traffic per iteration, such as per minute.
- **A floor.** A working CDN never drops below about 5% of traffic, which "keeps CDN caches warm and DNS paths active", ready for instant failback.

In an A/B test during a T20 match, using cohorts of only network and state, the playback failure rate improved 11%, and rebuffering and round-trip time 2% each.
::::

::: fold Smoothing, worked | EWMA, α = 0.6
The average is updated each window: new score = α × raw score + (1 − α) × previous score. JioHotstar uses α of about 0.6, so the last five or so windows still count. Say a CDN scores 90 for a cohort, has one terrible window at 30, then recovers:

| Window | Raw | Smoothed |
|---|---|---|
| Before | 90 | 90 |
| Blip | 30 | 0.6 × 30 + 0.4 × 90 = 54 |
| Next | 90 | 0.6 × 90 + 0.4 × 54 = 75.6 |
| Next | 90 | 0.6 × 90 + 0.4 × 75.6 = 84.2 |

The blip shows up at about half its depth and fades within a few windows. Together with the cap per step, a single bad reading shifts a little traffic, not a whole cohort.
:::

## How does a player actually switch?

:::: beat
The decision is a set of weights. Something still has to make a phone fetch its next segment from CDN 2. There are three common ways, and JioHotstar's post does not say which one it uses.

**The lecturer's model: change the next playlist.** A live player reloads its **media playlist**, the list of segments for its rung, every few seconds; the next copy can list new segments on Akamai instead of CloudFront. Two limits apply. [RFC 8216 §6.2.1](https://datatracker.ietf.org/doc/html/rfc8216#section-6.2.1) lets a server only add segments to a live playlist, drop old ones from the front, or end it, so segments already listed keep their old addresses. And an edge answers every request with the same cache key from one cached copy, so moving one cohort needs a cache key of its own for its playlist, most simply its own playlist URL; [How much traffic does one IPL match generate?](/sessions/video-streaming/09-ipl-traffic) explains cache keys.

::: fig
```seq
p1 -> c1: reload, cohort A
c1 --> p1: from 2205: CDN 2
p1 -> c1: GET 2202 to 2204
p1 -> c2: GET 2205
```
:::
::::

:::: beat
**Content Steering** is a mechanism built for exactly this, from [Apple's specification](https://developer.apple.com/streaming/HLSContentSteeringSpecification.pdf) and now in the [draft second edition of HLS](https://datatracker.ietf.org/doc/html/draft-pantos-hls-rfc8216bis). The master playlist, the list of **rungs** (quality levels), can offer each rung once per **pathway**, say one pathway per CDN, and names a **steering server**. The player fetches a small steering manifest from it that ranks the pathways, uses the top one, and fetches the ranking again after a time the server sets (300 seconds recommended). If every rung on its pathway fails with network errors, the player moves to the next-best pathway on its own, without waiting for the next ranking. In this sketch the app server plays the steering server.

::: fig
```seq
p2 -> app: GET steering manifest
app --> p2: CDN 2 first, reload in 300 s
p2 -> c2: GET next segment
p2 -x c2: every rung fails
p2 -> c1: next pathway, on its own
```
:::
::::

:::: beat
**DNS.** The segment addresses never change; the DNS answer for their host name points different resolvers (the DNS servers phones ask) at different CDNs by weight, as in [Why doesn't a 90/10 weight split requests 90/10?](/sessions/failover-and-layers/04-weighted-split). Resolvers keep each answer until it expires, players keep using connections they already have open, and a resolver's location is not always the viewer's.

::: fig Three ways to move a player
| Way | Who chooses | Takes effect | Moves |
|---|---|---|---|
| Next playlist | Packager | Next reload, new segments only | Everyone sharing that cached playlist |
| Content Steering | Steering server, then player | Next ranking reload, sooner on failure | One player |
| DNS weights | DNS provider | As cached answers expire | New connections behind a resolver |
:::
::::

## When the homepage is the hot spot

The lecturer's Dhoni story ends here: when he is out, viewers press Back and the load leaves the video and lands on the homepage. JioHotstar's engineers [document](https://blog.hotstar.com/scaling-tales-discovering-onboarding-rate-a862afe85345) the same pattern at the end of a match or an innings: viewer count drops, but homepage traffic jumps 200 to 300% within seconds. At the first ball the opposite happens: 6 to 8 million people join in two minutes, homepage calls jump 300 to 400% and the watch page 400 to 500%, while the viewer count is still climbing gently.

The number of people watching was the wrong input for those services. JioHotstar now scales each service on the signals that match its stress, alongside request throughput: the **onboarding rate** (new sessions per minute) for login and the watch page, the number watching for playback and ads, and for the homepage, the onboarding rate plus the number watching times a post-match factor.

## Decide in advance what to switch off

The lecturer closed with a story from Hotstar. During an IPL match some backend servers crashed. To replace them, the team took servers that were busy building **personalized homepages**, each user's posters and rows from their watch history, and switched to a fallback prepared in advance: one static homepage, the same for everyone, served from the CDN. During a match people know what they want, so they went straight to it or searched. The lecturer said their reports showed no complaints, and that some features are removed outright during IPL. Treat the details as his account.

The lesson holds without them: **rank your features and decide ahead of time which ones to degrade or switch off.** JioHotstar's engineers state the top priority as ["The video must play!"](https://blog.hotstar.com/scaling-infrastructure-for-millions-from-challenges-to-triumphs-part-1-6099141a99ef); to save bandwidth at the peak they slowed refreshes of the scorecard and similar features, and they list graceful degradation among the techniques that got them through.

The lecturer said preparation for an IPL season starts three to four months before the first ball, with heavy load testing and failure drills. During the season, software watches every stream: it checks playlists for missing segments and mismatched segment numbers, checks the ad markers, confirms each CDN serves the same chunks, and plays the match on real phones, TVs and browsers. It has caught a regional feed that had not reached the CDN before any viewer pressed Play.

::: check Why keep 5% of traffic on a CDN that is scoring worse than the others?
So it can take load back the moment another CDN fails. Its edges stay warm, holding the current segments, and its DNS paths stay in use. A CDN at 0% would meet a sudden failover with cold caches and a burst of misses toward the origin, the problem from [How much traffic does one IPL match generate?](/sessions/video-streaming/09-ipl-traffic). Its 5% also keeps sending heartbeats, so you see when it recovers.
:::

::: check Under the lecturer's model, a cohort is moved from CDN 1 to CDN 2. A player's current playlist lists segments 2200 to 2204 on CDN 1, and it has played up to 2201. Where do 2202 to 2204 come from, and what must be true of the playlist URL?
From CDN 1: a live playlist may only grow at the end and lose segments from the front, so listed addresses cannot change. Segments appended from 2205 on can point at CDN 2. The cohort's playlist also needs a cache key of its own, most simply its own URL; otherwise every player sharing that cached playlist moves with it, or none does.
:::

::: check Why can a static homepage served from the CDN survive a load that the personalized one could not?
It is identical for every user, so the CDN answers from cache with no per-user work at the origin. A personalized page is built per user on backend servers, and those servers had just been handed over to replace the crashed ones.
:::
