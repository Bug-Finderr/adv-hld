---
title: "How do you stream a match that hasn't happened yet?"

actors: [{id: player, label: "Player", icon: phone}, cdn, {id: packager, label: "Packager", icon: app}, transcoder]
focus: player
---

:::: beat
The lecturer asked what makes live streaming different, and ruled out scale first: if a long-awaited Avengers film premiered on Netflix instead of in theatres, Netflix could draw as much traffic as Hotstar (now JioHotstar) does for an IPL match, maybe more. A student got closer: live content "can't be cached fully".

Start from the design the class built for films. Every film is stored in several **rungs**, versions at different resolutions and bitrates, and each rung is cut into **segments**, short files of a few seconds each, which the lecturer called chunks. The player fetches a **media playlist**, one rung's list of every segment from `c1.ts` to `cN.ts`, then fetches those segments from the CDN (content delivery network: rented servers near viewers that keep copies), as in [How does the player know which piece to fetch next?](/sessions/video-streaming/05-hls-playlists)

::: fig
<Board src="/boards/L07/live-playlist.jpg" at="2:54:00" caption="The film design questioned for live: one playlist listing every segment, c1.ts to cN.ts, handed to the circled laptop up front. During a match, most of the timeline below it doesn't exist yet." />
:::

::: predict
At the first ball, what can't that playlist contain, and what must the player do differently?
:::
::::

## A playlist that is never finished

:::: beat
At the first ball only the first few frames exist. The segments for the 15th over don't, so no file can list them. HLS (HTTP Live Streaming, the protocol these playlists come from) answers with a playlist that keeps changing:

- The **packager**, the server that cuts the transcoded stream into segments and writes the playlists, appends each segment as soon as it is complete.
- The playlist has no `#EXT-X-ENDLIST` tag until the match ends. A film's playlist ends with one; its absence tells the player more is coming.
- The player **polls**: it downloads the playlist again and again. The playlist declares a **target duration**, the longest a segment in it may last, in whole seconds (4 s here). After a reload that brought something new, the player waits at least one target duration before asking again; after one that brought nothing, half that ([RFC 8216 §6.3.4](https://datatracker.ietf.org/doc/html/rfc8216#section-6.3.4)).

::: fig
```seq
transcoder -> packager: next 4 s, all rungs
packager -> packager: append segment 106
player -> cdn: GET 1080p playlist
cdn -> packager: copy expired, fetch
packager --> cdn: 101 to 106
cdn --> player: 101 to 106
player -> cdn: GET segment 106
note player, cdn: poll again in 4 s
```
:::
::::

:::: beat
Old segments drop off the top, so the playlist is a **sliding window** over the last few segments. `#EXT-X-MEDIA-SEQUENCE` gives the number of the first segment listed, so the player still knows where it is when the top moves.

```
#EXTM3U
#EXT-X-VERSION:3
#EXT-X-TARGETDURATION:4
#EXT-X-MEDIA-SEQUENCE:101
#EXTINF:4.0,
seg-101.ts
...
#EXTINF:4.0,
seg-106.ts
```

::: fig Two reloads, 4 s apart
```strip
[reload 1, sequence 100] 100 | 101 | 102 | 103 | 104 | 105
[reload 2, sequence 101] !100 | 101 | 102 | 103 | 104 | 105 | *106
> 106 is new at the bottom; 100 left the top, and the sequence number moved with it
```
:::
::::

The player reloads the media playlist of the rung it is playing. The master playlist, the list of rungs, is fetched once at the start. The lecturer kept calling the reloaded file the "master file"; it is the media playlist.

To switch rungs, the player stops reloading the old rung's playlist, reloads the new one's instead and carries on from the same moment ([§6.3.4](https://datatracker.ietf.org/doc/html/rfc8216#section-6.3.4)). Many packagers number every rung's segments alike, and exercises often say so, but the RFC tells players to match by time, not by number ([§6.3.2](https://datatracker.ietf.org/doc/html/rfc8216#section-6.3.2)).

> A live media playlist is a film's playlist that is never finished: the packager keeps appending segments and the player keeps reloading it.

Polling is the central change from films, not the only one: the player must also follow a moving window (next section) and choose where to start in it, and the packager has rules of its own. The lecturer called polling the only change.

::: fold What the packager must also get right | RFC 8216, EVENT playlists, Low-Latency HLS
- **List a segment only once it can be downloaded.** Every segment in a playlist a client loads must be available for immediate download ([§6.2.1](https://datatracker.ietf.org/doc/html/rfc8216#section-6.2.1)).
- **Update the playlist atomically**, so a player never reads a half-written file.
- **Keep the window long enough.** Never remove a segment if that would leave less than three target durations listed, and raise `MEDIA-SEQUENCE` by one for each segment removed ([§6.2.2](https://datatracker.ietf.org/doc/html/rfc8216#section-6.2.2)).
- **Keep removed segments fetchable for a while**: the segment's duration plus the duration of the longest playlist that listed it, so a player holding an older copy can still fetch them.
- **Keep enough listed.** Apple's authoring rules for its devices require at least six segments in a live playlist and recommend at least 15 minutes of content ([HLS authoring specification](https://developer.apple.com/streaming/hls-authoring-specification-for-apple-devices.html), 8.11 and 8.12).
- **Pick the playlist type.** An `EVENT` playlist only grows and never drops the top, so a viewer can rewind to the first ball; a sliding window keeps the file from growing without limit. A `VOD` playlist never changes ([§4.3.3.5](https://datatracker.ietf.org/doc/html/rfc8216#section-4.3.3.5)).
- **Low-Latency HLS** publishes **partial segments**: a 6 s segment also goes out as, for example, thirty 200 ms parts, so the newest picture appears long before its segment is finished. With **blocking playlist reload**, the player asks for a playlist that includes a part that doesn't exist yet, and the server holds the request until it does, so nobody polls blindly. Apple says this brings latency "into the range of standard television broadcasts" ([Enabling Low-Latency HLS](https://developer.apple.com/documentation/http-live-streaming/enabling-low-latency-http-live-streaming-hls)).
:::

## When the player falls off the window

:::: beat
A phone plays a match in 4 s segments. Its playlist lists 2,412 to 2,417, and the player has just downloaded 2,417. Then the viewer steps into a lift with no signal for 40 s.

The player's place in a live stream is a number: the **media sequence number** of the next segment it needs, here 2,418 ([§6.3.5](https://datatracker.ietf.org/doc/html/rfc8216#section-6.3.5)). Each segment's number is the one before it plus one ([§3](https://datatracker.ietf.org/doc/html/rfc8216#section-3)), so a playlist with `MEDIA-SEQUENCE:2412` and six segments ends at 2,412 + 6 − 1 = 2,417. After every reload, the needed number is in one of three places:

- **Inside the window:** fetch it.
- **Past the end:** nothing new yet; reload after half a target duration if the playlist is unchanged. No download, no new throughput (download speed) measurement: the last one stands.
- **Before the start:** everything from it up to the first listed segment has left the window.

::: fig A phone in a lift, 40 s without signal
```strip
[before the lift] 2,412 | 2,413 | 2,414 | 2,415 | 2,416 | *2,417
[after, sequence 2,422] !2,418 | !2,419 | !2,420 | !2,421 | 2,422 | 2,423 | … | 2,427
> the player needs 2,418, but the window now starts at 2,422
```
:::
::::

Back in signal, the player reloads and finds `MEDIA-SEQUENCE:2422`. Segments 2,418 to 2,421 are no longer listed, and a player learns a segment's address only from a playlist, so they are lost to it. How many left the window is a subtraction, 2,422 − 2,418 = 4 segments, 16 s of the match the viewer never sees.

Where it resumes is policy, like where it starts: the oldest listed segment keeps the most of the match but leaves the viewer a whole window behind live; one nearer the end skips more and catches up.

::: fold How real players resume, and how a platform allows rewinding | hls.js, 64-bit numbers, EVENT playlists
- **hls.js heads back toward the live edge**, the newest listed video. When playback stalls outside the window, it can seek to its live sync point, not to the oldest listed segment. That point starts three target durations from the end by default and moves about a second further back after each stall ([`liveSyncDurationCount`](https://github.com/video-dev/hls.js/blob/master/docs/API.md#livesyncdurationcount)). It also has `liveMaxLatencyDurationCount`, a limit on how far behind the end it may play before it jumps forward; the default is no limit.
- **The numbers.** The server raises `MEDIA-SEQUENCE` by one for each segment it removes, and it must never decrease or wrap ([§6.2.2](https://datatracker.ietf.org/doc/html/rfc8216#section-6.2.2)). The value is a decimal integer from 0 to 2<sup>64</sup> − 1 ([§4.2](https://datatracker.ietf.org/doc/html/rfc8216#section-4.2)). So code needs 64-bit integers, unsigned for the full range; a signed 32-bit integer stops near 2.1 billion. The JioHotstar channel later in this unit already had segment files numbered past 532,000.
- **Removed is not deleted.** The server keeps a removed segment fetchable for a while, for players still holding an older copy of the list ([§6.2.2](https://datatracker.ietf.org/doc/html/rfc8216#section-6.2.2)). A player that never saw it listed doesn't know its address.
- **Keeping the past fetchable.** A viewer can only go back as far as the window reaches. To let viewers rewind to the first ball, a platform keeps a long window or an `EVENT` playlist, which never drops the top (the fold above).
:::

## From the first ball to the first picture

:::: beat
Walk through the start of a match with 4-second segments, assuming encoding, transcoding and packaging take about 1 second per segment. One more rule matters: a player starting a live stream should not pick a segment that starts less than three target durations from the end of the playlist ([§6.3.3](https://datatracker.ietf.org/doc/html/rfc8216#section-6.3.3)). With a 4 s target, that is 12 s. Take a player that waits until such a segment exists.

That player fetches segment 0 at about 13 s and shows the first ball a second or so later, about 14 s after it was bowled. The margin protects the viewer: a late segment or a slow download eats into 12 s of listed video instead of stalling the picture at once.

How long to wait at the very start is the player's policy. [hls.js](https://github.com/video-dev/hls.js/blob/master/docs/API.md#initiallivemanifestsize), for example, starts by default once one segment is listed, aiming three target durations back from the newest segment when the playlist is that long; set it to wait for three segments and it behaves like the table.

::: fig Startup with 4 s segments, keeping the RFC's margin
| After the first ball | Playlist lists | Segment 0 starts this far from the end | Start? |
|---|---|---|---|
| 0 s | nothing | | no |
| 5 s | 0 | 4 s | no |
| 9 s | 0, 1 | 8 s | no |
| 13 s | 0, 1, 2 | 12 s | yes, at segment 0 |
:::
::::

## Why you are 10 to 20 seconds behind the stadium

Once the stream is running, the delay between the pitch and your screen adds up from these parts:

- **Production:** any deliberate hold before the encoder, which the lecturer described as time to decide what goes out. The numbers below assume none.
- **The start margin:** three target durations, 12 s with 4 s segments, 18 s with 6 s.
- **Filling the newest segment:** a segment can't be listed until its last frame has happened, so the end of the playlist trails the pitch by up to one segment.
- **Encoding, transcoding and packaging:** about a second in this example.
- **Delivery:** the CDN fetch and the download.

With 4 s segments that comes to roughly 14 to 18 s; with 6 s segments, 20 s or more; with 2 s segments, about 8 to 10 s. The lecturer's "10, 15 or 20 seconds" is the right size for ordinary HLS, but treat it as a classroom example: nobody in class measured an IPL stream. Shorter segments cut the delay and multiply playlist reloads and segment requests, which [How much traffic does one IPL match generate?](/sessions/video-streaming/09-ipl-traffic) counts. Getting down to a few seconds takes a low-latency mode such as Low-Latency HLS, or leaving segments behind altogether, as video calls do with WebRTC ([WebRTC, scaling and consistent hashing](/sessions/scaling-consistent-hashing/)).

## From camera to playlist

:::: beat
Before any of this, the footage passes through a chain the class drew near the end:

1. **Cameras and production.** Many cameras cover the ground, and a production team chooses what goes out; the lecturer said that team is now heavily assisted by AI. Some angles go out as separate feeds viewers can pick. JioHotstar's engineers describe live events in 12 languages and 5 camera angles, with close to 55 concurrent live streams at peak ([JioHotstar, a 24/7 watchdog for live sports](https://blog.hotstar.com/beyond-manual-checks-how-we-built-a-24-7-watchdog-for-live-sports-streaming-026fdcaebc5e)).
2. **Encoder.** Compresses the raw feed with a codec, as in [Why store every film in several qualities?](/sessions/video-streaming/02-quality-ladder)
3. **Transcoder.** Makes every rung from that one feed, so the player can switch quality live just as it does for films.
4. **Packager.** Cuts each rung into segments, updates the playlists and serves them to the CDN.
5. **App server, CDN and player.** The player asks an app server for the stream and gets the master playlist, whose addresses point at the CDN. It picks a rung, then polls that rung's media playlist and fetches each new segment from the CDN, as above.

::: fig
<Board src="/boards/L07/live-pipeline.jpg" at="3:26:10" caption="Two cameras feed Production, then the Encoder, then the Transcoder, which makes smaller copies, then the file store (S3). 'Codec' is written at left beside the encoder step." />
:::
::::

**The transcoder has a deadline.** For a film, the lecturer said, nobody minds if processing takes 5 or 10 minutes. Live has no slack: if one transcoder needs 8 s of work for every 6 s segment, it falls 2 s further behind with each one, 20 s behind after ten. The fix is enough machines working in parallel that the pipeline finishes footage at least as fast as it arrives. Each segment still takes 8 s, which adds to the delay, but the delay stops growing.

::: fold Two details of the class's version, checked | object storage, the 2008 slap
**Where the CDN fills from.** The class drew the transcoder writing into object storage, spread over many servers and buckets, and the CDN filling from there. On the real channel below, the response headers name AWS Elemental MediaPackage, a packaging service, as the server behind the CDN; whether it also keeps the files in a bucket isn't visible from outside.

**What production keeps off the air.** Production can hold moments back, but the lecturer's example doesn't show it. When Harbhajan Singh slapped S. Sreesanth after a 2008 IPL match, the broadcast cameras were already off; the clip released in 2025 came from a security camera ([Wisden](https://www.wisden.com/cricket-news/slapgate-revisited-ipl-founder-lalit-modi-releases-never-before-seen-footage-infamous-ipl-controversy)). The lecturer told it as footage the production team chose not to stream.
:::

## Watching a real channel

:::: beat
The lecturer opened a live JioHotstar channel titled "BBS20: 24 HRS Channel [Deferred]", a Bigg Boss feed he likened to CCTV, with the browser's Network panel open. How to record one yourself is in [What does your browser download when you press Play?](/sessions/video-streaming/06-inspect-a-stream). The list showed `master-ap-1080-4.m3u8` fetched again and again, with a new numbered segment between fetches (`master-ap-1080-4-532157.ts`, `-532158.ts` and on) and a request named `heartbeat`.

::: fig
<Board src="/boards/L07/live-media-playlist.jpg" at="3:01:40" caption="Left: master-ap-1080-4.m3u8 repeating between numbered .ts segments, and a heartbeat request. Right: the selected playlist's response, #EXTINF:4.0 lines, then 1.36 and 2.64 around #EXT-X-CUE-OUT:27.24." />
:::

::: predict
The file is named `master-ap-1080-4.m3u8`. Is it the master playlist?
:::
::::

No. Read the contents, not the name. A master playlist lists rungs: `#EXT-X-STREAM-INF` lines, each followed by the address of another playlist. This file lists `#EXTINF` durations, each followed by a segment's address. That makes it a media playlist (the 1080p rung's, going by its name), which is why it is polled.

What else the evidence shows, and what it doesn't:

- **Most segments here are 4.0 s**, with shorter ones around an ad break. That is this channel's setting; it proves nothing about IPL streams.
- **"Deferred" most likely means the channel runs behind real time on purpose.** The demo shows JioHotstar polling a live playlist; it measures nothing about live delay.
- **The heartbeat** is most likely the player reporting on playback. JioHotstar's engineers steer traffic between CDNs using heartbeats from devices, as [What does Hotstar do when a CDN or a server struggles?](/sessions/video-streaming/10-steer-between-cdns) explains.

::: fold Ad breaks in the playlist | CUE-OUT, SCTE-35, ad insertion
Look at the odd durations: 4.0, 1.36, 2.64, 4.0. After the 1.36 s segment come `#EXT-OATCLS-SCTE35`, `#EXT-X-ASSET` and `#EXT-X-CUE-OUT:27.24`: an ad break of 27.24 s starts here. Each later segment carries `#EXT-X-CUE-OUT-CONT:ElapsedTime=2.64,Duration=27.24`, then 6.64, then 10.64, counting through the break.

Broadcasters signal ad breaks inside the feed with SCTE-35 messages, and AWS Elemental MediaPackage can turn them into exactly these tags ([MediaPackage CUE ad markers](https://docs.aws.amazon.com/mediapackage/latest/userguide/ext-x-cue-ad-marker.html)). Since 1.36 + 2.64 = 4.0, one 4 s segment was most likely split so the break starts on a segment boundary. The CUE tags are an industry convention, not part of RFC 8216, which carries SCTE-35 in `#EXT-X-DATERANGE` instead ([§4.3.2.7.1](https://datatracker.ietf.org/doc/html/rfc8216#section-4.3.2.7.1)).

The markers say where a break is, not who fills it. In **server-side ad insertion**, a server stitches ad segments into the playlist in place of the break; in client-side insertion, the player cuts away to an ad at the marker. JioHotstar's ad engineers say their server-side insertion often works per cohort, a group of similar viewers, rather than per person ([Journey of an Ad Request](https://blog.hotstar.com/journey-of-an-ad-request-the-hidden-engineering-e7b7f9921e46)), and their watchdog checks that CUE-OUT and CUE-IN timings are sound.
:::

::: fold Reading the headers and the protocol | CloudFront, POP code, h2
Click a segment row and open **Headers**. The demo's response headers:

| Header | Value | What it tells you |
|---|---|---|
| `Server` | CloudFront | Amazon's CDN delivered the bytes |
| `X-Amz-Cf-Pop` | MAA51-P2 | the edge location; MAA is Chennai's airport code |
| `X-Amzn-Mediapackage-…` | several | the server behind CloudFront is AWS Elemental MediaPackage |
| `Content-Type` | video/MP2T | an MPEG transport stream segment |
| `Content-Length` | 1286296 | about 1.3 MB, roughly 2.6 Mbps if it holds 4 s |
| `Cache-Control` | max-age=31535997 | caches may keep it for about a year (a CDN can still evict it sooner) |

So the bytes came from a CloudFront edge that was probably in or near Chennai: AWS says the three letters typically match a nearby airport's code ([AWS on edge location codes](https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/real-time-logs.html)). The headers, not the URL, are what establish this. Why segments may be cached for a year while playlists get seconds is in [How much traffic does one IPL match generate?](/sessions/video-streaming/09-ipl-traffic)

<Board src="/boards/L07/cloudfront-headers.jpg" at="3:02:50" caption="A segment's response headers: Cache-Control, Content-Length, Content-Type video/MP2T, Server CloudFront, X-Amz-Cf-Pop MAA51-P2 and the MediaPackage headers." />

Right-click the request table's header and add the **Protocol** column ([Chrome DevTools](https://developer.chrome.com/docs/devtools/network/reference)). Every playlist and segment row showed `h2`, HTTP/2 over TCP; one `events` request showed `http/1.1`. The lecturer also mentioned a request over HTTP/3, which the recorded frames don't show. HTTP/3 runs over QUIC, which also resends lost data ([Application layer protocols](/sessions/application-layer/)), so either keeps the property the lecturer cared about: losing a whole 4 s segment would lose the context of what just happened.

<Board src="/boards/L07/protocol-column.jpg" at="3:05:00" caption="Status 200 and Protocol h2 on every playlist (about 1.5 kB) and segment (about 1.4 to 1.7 MB) row; the events request uses http/1.1." />
:::

::: check Every segment lasts 4 s, the target duration is 4 s, and the player needs segment 870 next. Its next three reloads list 864 to 869 (unchanged), 865 to 870, then, after a tunnel, 881 to 886. What does it do after each?
- **864 to 869:** 870 isn't listed yet and the playlist hasn't changed. It fetches nothing and asks again after half a target duration, 2 s (RFC 8216 §6.3.4), not at once: asking at once mostly returns the same file, and millions of players in a tight loop would load the CDN for nothing. With no download, its last throughput measurement still stands.
- **865 to 870:** it fetches 870 and now needs 871.
- **881 to 886:** 871 to 880 have left the window. 881 − 871 = 10 segments, 40 s of the match this viewer never sees. It resumes at a listed segment, 881 or one nearer the end, by its own policy; resuming nearer the end skips more.
:::

::: check To cut the delay, a platform moves from 6 s to 2 s segments. What improves, and what gets worse?
The start margin drops from 18 s to 6 s and the newest segment is listed sooner, so the delay falls from over 20 s to about 8 to 10 s. But every viewer, reloading once per segment, fetches the playlist and segments three times as often. Apple's rules want each segment to start with a keyframe (a complete picture), so if the encoder had been placing them further apart than 2 s, it now needs more of them and compresses a little less well. And 6 s of listed video leaves less room for a slow download.
:::

::: check The transcoder needs 5 s of work for every 4 s segment. What do viewers see after ten minutes?
It falls 1 s further behind with each segment. After ten minutes it has finished only eight minutes of footage, so new segments reach the playlist 2 minutes late and the gap keeps growing. Players reach the end of the playlist and stall, rebuffer, then stall again, drifting further behind live. The fix is throughput, not speed: two transcoders working on alternate segments finish 8 s of footage every 5 s, so the backlog stops growing even though each segment still takes 5 s.
:::
