---
title: "How does the player know which piece to fetch next?"

actors: [{id: player, label: "Player", icon: phone}, app, cdn, store]
focus: player
---

:::: beat
Video 42 is playing on a phone. The film is stored as **segments**, 6-second files of video (the lecturer called them chunks), named `seg_0000.ts` onwards. The app server checked the viewer and handed over the film's address; since then every byte has come from a CDN edge, a cache server near the viewer, so the app server never saw the viewer reach almost 41 minutes in. The next file to fetch is `seg_0411.ts`, which starts at 41:06.

One way to get it: ask the app server for its URL, and again for `seg_0412.ts` six seconds later. With a million people watching, that is about 167,000 requests a second to your backend, only to ask what comes next.

::: fig
```seq
player -> app: play video 42
app --> player: OK, the film's address
player -> cdn: GET seg_0410.ts
cdn --> player: 6 s of video
player -> app: URL of seg_0411.ts?
bad app: 167,000 asks a second
```
:::

::: predict
How could the player fetch every next segment straight from the CDN, without asking the backend each time?
:::
::::

## The player already knows where it is

:::: beat
The lecturer asked who knows which frame should be downloaded next. Not the app server: the bytes flow from the CDN, so the server never sees them. Keeping it informed would mean extra calls and extra work for nothing. The player already knows, because it is the one decoding the frames. It holds the **playhead** (the current playback position), how much it has buffered and which **rung** it is on (which of the film's qualities, the ladder of resolutions and bitrates), all in memory.

The lecturer mentioned local storage or IndexedDB, the browser's storage that survives a reload. Those matter only for resuming later, and [Where can a copy of the data live?](/sessions/caching-sharding/01-where-copies-live) covers storage on the device. To resume on another device, the player sends its position to the server now and then, which saves it in the `user_video` table from [Where should a streaming platform store its data?](/sessions/video-streaming/04-where-video-lives).

So the only thing the player lacks is the list of URLs. Hand it over once and the backend drops out of playback.

::: fig What the player holds in memory
```strip
[playhead] 40:48
[buffered up to] 41:06 | 3 segments ahead
[rung] 1080p
[next] *seg_0411.ts
> the server needs none of this for playback to continue
```
:::
::::

> Hand the player every segment's address up front in a playlist, and after one call to your backend it fetches the whole film from the CDN.

## Use a protocol, not your own rules

:::: beat
You could build this yourself: cut segments with FFmpeg (a free command-line video tool), invent a file format for the list, write switching rules, and ship a player that understands them on every device. Or you use a **protocol**, a set of rules that client and server both follow.

The class used **HLS (HTTP Live Streaming)**. Apple created it and [RFC 8216](https://datatracker.ietf.org/doc/html/rfc8216) documents it. Despite "live" in the name, it works for recorded films too. It is an application-layer protocol: plain HTTP GETs for plain files, which is why any web server or CDN can serve it without knowing it is video.

A protocol fixes some things and leaves others to the player. RFC 8216 says it outright: "Algorithms used by the client to switch between Variant Streams are beyond the scope of this document." How a player picks its rung is in [Why cut every film into short pieces?](/sessions/video-streaming/03-cut-into-segments).

::: fig Who decides what
| HLS standardizes | The player decides |
|---|---|
| The playlist format and its tags | Which rung to start on, and when to switch |
| That every rung lines up in time | How many seconds to buffer before playing |
| How soon a live playlist may be reloaded | Whether to offer a manual quality menu |
:::
::::

The servers still do more than hand out files. The app server checks the login and the viewer's right to watch before it gives out the playlist's address. It may build or sign that playlist for each viewer, and it collects heartbeats from players as telemetry. Hotstar (now JioHotstar) uses those heartbeats to move viewers between CDNs, as [What does Hotstar do when a CDN or a server struggles?](/sessions/video-streaming/10-steer-between-cdns) shows.

## Two kinds of playlist

:::: beat
HLS splits the list in two. Both are text files whose names end in `.m3u8` by convention.

- The **master playlist** (the current spec calls it the multivariant playlist) lists the rungs. Each entry is an `EXT-X-STREAM-INF` line giving one rung's bitrate, resolution and codecs, followed by the address of that rung's media playlist.
- A **media playlist** covers one rung: every segment's address in order, each after an `EXTINF` line giving its duration in seconds.

Frames per second is the frame rate, its own attribute; bitrate is bits per second, the `BANDWIDTH` number. The class's board wrote "BR 30FPS" under 480p, calling a frame rate a bitrate.

::: fig
<Board src="/boards/L07/two-playlists.jpg" at="1:50:10" caption="The class's two playlists. Top: the master, listing variants v1 (480p) and v2 (720p); 'BR 30FPS' is a frame rate, not a bitrate. Bottom: the media playlist for one variant, listing chunk files GOW-P-1-C-1.ts, GOW-P-1-C-2.ts and on (Gangs of Wasseypur, Part 1)." />
:::
::::

:::: beat
Here are both files for video 42, trimmed to two rungs. First `master.m3u8`. Its entry lines are long, so the table reads the 1080p one attribute by attribute.

```text
#EXTM3U
#EXT-X-VERSION:3
#EXT-X-INDEPENDENT-SEGMENTS
#EXT-X-STREAM-INF:BANDWIDTH=2200000,AVERAGE-BANDWIDTH=2000000,CODECS="avc1.64001f,mp4a.40.2",RESOLUTION=960x540,FRAME-RATE=30.000
540p/media.m3u8
#EXT-X-STREAM-INF:BANDWIDTH=6600000,AVERAGE-BANDWIDTH=6000000,CODECS="avc1.640028,mp4a.40.2",RESOLUTION=1920x1080,FRAME-RATE=30.000
1080p/media.m3u8
```

RFC 8216 requires only `BANDWIDTH` and the address on the next line. Apple's [authoring spec](https://developer.apple.com/streaming/hls-authoring-specification-for-apple-devices.html) requires the other four attributes in the table as well, so masters built for Apple devices carry them all. A real master may also repeat each rung once per audio option, as the next unit shows.

::: fig The 1080p entry, attribute by attribute
| Attribute | What the 1080p entry says |
|---|---|
| `BANDWIDTH` | 6,600,000 bits per second at peak, audio included |
| `AVERAGE-BANDWIDTH` | 6,000,000 bits per second on average |
| `CODECS` | `avc1.640028` is H.264 video, `mp4a.40.2` is AAC audio |
| `RESOLUTION` | 1920 × 1080 pixels |
| `FRAME-RATE` | At most 30 frames per second |
| The next line | `1080p/media.m3u8`, this rung's media playlist |
:::
::::

Then `1080p/media.m3u8`:

```text
#EXTM3U
#EXT-X-VERSION:3
#EXT-X-TARGETDURATION:6
#EXT-X-MEDIA-SEQUENCE:0
#EXT-X-PLAYLIST-TYPE:VOD
#EXTINF:6.000,
seg_0000.ts
#EXTINF:6.000,
seg_0001.ts
# 1,197 more segments here
#EXTINF:3.200,
seg_1199.ts
#EXT-X-ENDLIST
```

Three tags carry most of the meaning. `EXT-X-TARGETDURATION:6` is the ceiling: every `EXTINF`, rounded to the nearest whole second, must be 6 or less. `EXT-X-PLAYLIST-TYPE:VOD` promises the file will never change. `EXT-X-ENDLIST` says no segment will ever be added; a live match gets it only when the broadcast ends, as [How do you stream a match that hasn't happened yet?](/sessions/video-streaming/08-live-streaming) shows.

::: fold Every tag in the example | RFC 8216, Apple
- `#EXTM3U` must be the first line of every playlist. Other lines starting with `#EXT` are tags; any other line starting with `#` is a comment, like the "1,197 more" line.
- `EXT-X-VERSION:3` is the lowest version that allows decimal durations such as 6.000 or 3.200 ([RFC 8216 §7](https://datatracker.ietf.org/doc/html/rfc8216#section-7)).
- `EXT-X-INDEPENDENT-SEGMENTS` promises that each segment can be decoded without the one before it.
- `CODECS`: [Why store every film in several qualities?](/sessions/video-streaming/02-quality-ladder) explains codecs, and why `.ts` is a container, not a codec.
- `EXT-X-MEDIA-SEQUENCE:0` numbers the first segment. It matters for live playlists, where old segments drop off the top.
- The name: [RFC 8216 §4](https://datatracker.ietf.org/doc/html/rfc8216#section-4) accepts a path ending in `.m3u8` or `.m3u`, or an HTTP `Content-Type` of `application/vnd.apple.mpegurl` or `audio/mpegurl`. So a playlist can be called anything if the server labels it.
- Apple's spec makes `PLAYLIST-TYPE:VOD` mandatory for on-demand content and recommends 6-second targets. The RFC alone requires neither.
:::

## One call to the backend, then only the CDN

:::: beat
Put it together for video 42. The app server answers once with the master playlist's address. Everything after that is a GET to the CDN, and the CDN reaches object storage only on a miss.

To switch rungs, say from 1080p to 540p when downloads slow, the player loads the 540p media playlist and adds up its `EXTINF` durations to find the segment that covers the point its buffer has reached, so it doesn't fetch seconds it already holds. Once that segment arrives, timestamps inside it line the two rungs up exactly. [RFC 8216 §6.3.2](https://datatracker.ietf.org/doc/html/rfc8216#section-6.3.2) tells players to work by time like this, not by segment number, because rungs may number their segments differently. The RFC requires the same content to carry the same timestamps in every rung, and Apple recommends cutting every rung at the same moments, which is the design this session uses; together they make a switch seamless.

::: fig
```seq
player -> app: play video 42
app --> player: master playlist address
player -> cdn: GET master.m3u8
cdn --> player: 2 rungs
player -> cdn: GET 1080p/media.m3u8
cdn -> store: miss: fetch once
store --> cdn: playlist
cdn --> player: 1,200 segment URLs
player -> cdn: GET seg_0000.ts, seg_0001.ts …
note player: speed drops
player -> cdn: GET 540p/media.m3u8
player -> cdn: GET the 540p segment at 41:06
```
:::
::::

## TCP or UDP underneath?

The lecturer asked which transport HLS should use, and the first answers said UDP, the usual guess for anything that feels real-time. He asked for answers in private chat, so nobody copied, and told the class they didn't need to guess.

Picture the best case: the fastest plan, a perfect location, the best hardware. With plain UDP, a lost packet stays lost, and a frame that arrives after its moment has passed is thrown away. You would miss a line of dialogue or the detail the plot turns on, and two viewers with perfect connections would see different films. A film has to reach every viewer complete and in order, which needs reliable delivery of its bytes.

So HLS runs on HTTP. HTTP/1.1 and HTTP/2 run on TCP. HTTP/3 runs on QUIC, which travels in UDP packets but adds its own retransmission and ordering, so the film still arrives whole. Reliable transport guarantees the bytes, not their timing: a resent piece that arrives too late makes the player stall rather than skip. The buffer is what prevents that: with 18 seconds already downloaded, a 200 ms resend never shows on screen.

A one-to-one video call is the opposite case. There an old frame arriving late is useless, and dropping it is right. How TCP and QUIC recover lost data is in [Application layer protocols](/sessions/application-layer/).

## DASH does the same job

**DASH (Dynamic Adaptive Streaming over HTTP)**, an ISO standard, works the same way: segments over plain HTTP, described by a manifest called an **MPD** (Media Presentation Description), an XML file instead of `.m3u8` text. The lecturer expanded it as "dynamic adaptive bitrate". Many big platforms serve both. When the class watched JioHotstar's website in Chrome, it got HLS; JioHotstar's engineers describe serving DASH to their Android app's player in [Monetisation: Multi-period DASH x ExoPlayer](https://blog.hotstar.com/monetisation-multi-period-dash-x-exoplayer-db8e8c00e521).

::: fold Which devices play which? | Apple, Android
Apple's players play HLS natively. On Android, Google's recommended player, Media3 ExoPlayer, plays both: an app adds one module for [HLS](https://developer.android.com/media/media3/exoplayer/hls) and one for [DASH](https://developer.android.com/media/media3/exoplayer/dash). The lecturer said Android has DASH built in and needs extra libraries for HLS; with ExoPlayer, both are add-ons of the same kind. Browsers play either through JavaScript players such as hls.js or dash.js.
:::

To see real playlists, and what a filename can hide, open your browser's developer tools with [What does your browser download when you press Play?](/sessions/video-streaming/06-inspect-a-stream).

::: check The player has the media playlist of a recorded film. What does it still need from the backend to keep playing?
Nothing for playback itself: every segment address is in the playlist and points at the CDN. It still sends its position now and then so "Continue watching" works elsewhere, and heartbeats for telemetry. If the platform signs its URLs with an expiry time, a very long session may need a fresh playlist.
:::

::: check A media playlist says `EXT-X-TARGETDURATION:6`. Is a segment with `EXTINF:6.4` allowed? One with `EXTINF:6.6`?
6.4 rounds to 6, so it is allowed. 6.6 rounds to 7, above the target, so that playlist breaks RFC 8216's rule; its target would have to be at least 7. Players can stall on segments longer than the target.
:::

::: check An interviewer asks why Netflix doesn't stream films over UDP when video calls do. What do you answer?
A film must reach every viewer complete and in order, so lost data has to be resent, which means reliable delivery: TCP, or QUIC under HTTP/3. A buffer of several seconds gives a resend time to arrive before its frame is due. A call is live conversation: a frame that arrives late is useless, so dropping it beats waiting for it.
:::
