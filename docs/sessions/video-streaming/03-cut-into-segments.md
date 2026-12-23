---
title: "Why cut every film into short pieces?"

actors: [{id: player, label: "Player", icon: phone}, app, store]
focus: player
---

:::: beat
A 4K TV starts a film at 480p, because its Wi-Fi is weak. Five minutes in, the Wi-Fi recovers. The screen could show 4K now, and the connection could carry it. Yet the **player**, the software on the TV that downloads and plays the video, is still showing 480p.

::: fig
```seq
player -> app: play film
app --> player: 480p, your Wi-Fi is weak
player -> store: download the 480p film
note player: Wi-Fi recovers
bad player: still 480p
```
:::

::: predict
What would let the player switch to a sharper version now, without restarting the film? And should a weak connection have pushed it down to 480p in the first place?
:::
::::

## Should bandwidth count at all?

The lecturer put the second question to a vote. The TV has a 4K screen; only its connection is weak. Should the platform ignore the connection and send what the screen deserves?

Nobody voted to ignore it, and the reason is what happens otherwise. Send 4K over the weak Wi-Fi and the viewer sees a loader, a few seconds of film, then the loader again. Send 480p and they watch now. Watching now wins, because the connection can improve later, and when it does, it is the system's job to move the viewer up. That only works if the choice can change in the middle of the film.

## Not the whole film, not one big file

Downloading the whole film at the start fails three ways. The device may not have room for it. The viewer may only be browsing and leave after two minutes. And a 10 GB download can use up a mobile data pack for a film nobody finished. It also locks in the starting quality: a downloaded 480p copy can never gain detail, so switching means fetching another version, finding the same moment in it, and throwing the first download away.

A student proposed something better: download the first 2 to 3 minutes, and while the viewer watches, fetch the next two. That is the right shape, a rolling download that stays ahead of the viewer, and it fixes the waste: a viewer who leaves early has downloaded only a few minutes.

It leaves two choices open. First, in what unit does the player fetch? If each 2-minute block is one download at one quality, the player can change quality only between blocks. Second, how far ahead should it stay? That is the buffer, a separate choice, covered at the end of this unit. Cutting the video into pieces of a few seconds settles the first.

:::: beat
The lecturer's move: networks already cut data into packets, so cut the video too. Packets are a transport detail, covered in [Network fundamentals](/sessions/network-fundamentals/). They carry whatever bytes the connection is sending, and the player can't ask for the next packet from a different version. It needs pieces of the video itself.

So each rung, one stored version of the film at one resolution and bitrate, is kept as a sequence of short **segments**, a few seconds each; the lecturer called them chunks. The player keeps a **buffer**, the segments downloaded but not yet shown, and fetches each next segment from whichever rung fits the connection right now.

::: fig
```strip
[1080p] seg 1 | seg 2 | *seg 3 | *seg 4
[480p] *seg 1 | *seg 2 | seg 3 | seg 4
> Wi-Fi recovers during seg 2, so the next fetch comes from 1080p
```

<Board src="/boards/L07/chunks.jpg" at="1:12:20" caption="The board's version: three rungs, bigger chunks for higher quality, over a timeline marked 5, 10 and 15 (minutes, in the lecturer's example). The green arrows show playback taking its next chunk from another rung." />
:::

Segments already in the buffer usually still play at the old quality, so the picture sharpens a few seconds after the connection does. You have seen this on YouTube, Netflix and Hotstar (now JioHotstar): the picture softens when your network dips and sharpens again without you touching anything. A manual choice can still override it, such as [YouTube's quality menu](https://support.google.com/youtube/answer/91449).
::::

> A segment is a few seconds of one rung that the player can fetch and decode without the segment before it, and it starts at the same moment in every rung.

## Cut by time, not by size

:::: beat
Why not cut every rung into equal 2 MB pieces? A student said: cut by time, or switching will skip frames. Work it through. 2 MB is 16 megabits. On an 8 Mbps rung, 16 Mb is 2 seconds of film; on a 2 Mbps rung, it is 8 seconds. After one piece, the two rungs disagree by 6 seconds about where piece 2 starts. Switch there and the viewer jumps 6 seconds back or forward in the story, and the gap grows with every piece.

::: fig
```strip
[8 Mbps rung] 0 to 2 s | 2 to 4 s | 4 to 6 s | 6 to 8 s
[2 Mbps rung] 0 to 8 s | 8 to 16 s
> equal 2 MB pieces: piece 2 starts at 2 s in one rung and at 8 s in the other
```
:::

The lecturer's own extreme: 2 KB of 4K video might not hold even one frame. At 15 Mbps and 30 frames a second, an average 4K frame is about 60 KB. Cut by time instead, and segment 7 covers the same seconds in every rung. A 4K segment is simply bigger than a 360p one.
::::

:::: beat
Equal durations are not the requirement either. What must match is where the boundaries fall. The last segment of a film is usually shorter, and a real playlist on the course's own lecture-recording platform lists 16.67-second segments with one of 8.33 seconds in the middle; the lecturer remembered them as 18 to 20 seconds. You can check this kind of thing yourself in [What does your browser download when you press Play?](/sessions/video-streaming/06-inspect-a-stream)

::: fig
<Board src="/boards/L07/chunk-alignment.jpg" at="1:07:50" caption="Three rungs cut into chunks of different byte sizes. The green strokes at the 5, 10 and 15 marks (minutes, in the lecturer's example) show the boundaries lining up across rungs." />
:::
::::

::: fold What the spec actually requires | keyframes, alignment, byte ranges
- **Decodable without the segment before it.** Codecs describe most frames as changes from earlier ones. A **keyframe** can be decoded with no earlier frame, so a segment that starts anywhere else can't be played without the one before it. Apple's [HLS authoring spec](https://developer.apple.com/documentation/http-live-streaming/hls-authoring-specification-for-apple-devices) requires every video segment to start with a keyframe of the strict kind, an IDR frame, after which no frame refers back to anything earlier, and recommends one every 2 seconds. The HLS standard itself doesn't require it. Streams stored as fragmented MP4 (MP4 split into pieces) also need a small initialization section per rung, fetched once before its first segment ([RFC 8216 §4.3.2.5](https://www.rfc-editor.org/rfc/rfc8216.html#section-4.3.2.5)).
- **Aligned.** The same spec asks for segment boundaries at the same points in time across all variants, and requires it for TVs that play through AirPlay 2. The player finds the matching segment by its position on the film's timeline, not by its number ([RFC 8216 §6.3.2](https://www.rfc-editor.org/rfc/rfc8216.html#section-6.3.2)).
- **Fetchable on its own.** Each segment needs its own address, not its own file. HLS can point at a byte range inside one large file per rung ([RFC 8216 §4.3.2.2](https://www.rfc-editor.org/rfc/rfc8216.html#section-4.3.2.2)).
:::

## Adaptive bitrate in numbers

:::: beat
Choosing each segment's rung from the measured connection is **adaptive bitrate streaming (ABR)**. Follow one player through five downloads. Segments are 6 seconds, and the rungs are 6, 3 and 1.5 Mbps. The player is mid-film on the 6 Mbps rung with 12 seconds buffered. Its rule: use the throughput measured on the last download (its size ÷ download time), and pick the highest rung at or below 75% of it, dropping as far as needed but climbing one rung at a time.

While a segment downloads, playback drains the buffer; when it arrives, the buffer gains 6 seconds. So buffer after = (buffer before − download time) + 6 s. If the download outlasts the buffer, the bracket counts as 0 and the difference is a stall.

::: fig Five downloads, 6 s segments
| # | Rung (segment) | Throughput → download | Buffer after |
|---|---|---|---|
| 1 | 6 Mbps (4.5 MB) | 8 Mbps → 4.5 s | 13.5 s |
| 2 | 6 Mbps (4.5 MB) | 2 Mbps → 18 s | 6 s, after a 4.5 s stall |
| 3 | 1.5 Mbps (1.125 MB) | 2 Mbps → 4.5 s | 7.5 s |
| 4 | 1.5 Mbps (1.125 MB) | 10 Mbps → 0.9 s | 12.6 s |
| 5 | 3 Mbps (2.25 MB) | 10 Mbps → 1.8 s | 16.8 s |
:::

- **Download 2 stalls although 13.5 s was buffered.** The player chose 6 Mbps from the last measurement, 8 Mbps, then the connection fell to 2. A 4.5 MB segment at 2 Mbps takes 18 s, the buffer covers 13.5, and the screen freezes for 4.5.
- **Download 3 drops two rungs on the same screen.** Quality fell because the connection did; the TV's resolution never changed.
- **Download 5 climbs only one rung.** One good measurement is weak evidence. Jumping straight to 6 Mbps would be fine at 10 Mbps, and would repeat download 2's stall if the connection fell again. Real players also weigh how full the buffer is and smooth their measurements over several downloads.
- **With 2-minute blocks instead of 6-second segments,** download 2 would be a 90 MB block at 6 Mbps. At 2 Mbps it takes 6 minutes to arrive. Under this rule the player can't drop a rung until it does; a real player can abandon the download midway, but then throws away what already arrived.

The rule has edges every player must settle:

- **The first segment has no measurement.** Players start on a low or configured rung, or from a default guess, such as [hls.js](https://github.com/video-dev/hls.js/blob/master/docs/API.md#abrewmadefaultestimate)'s default of 500 kbps.
- **A sample needs a download.** In this unit's rule, and in most exercises, only a completed download counts. A live player that fetches its playlist again and finds nothing new to fetch measures nothing, so the last sample stands.
- **"At or below" includes a tie.** At 8 Mbps, 75% is exactly 6, so the 6 Mbps rung qualifies.
- **If no rung fits, the lowest still plays.** At 1.6 Mbps, 75% is 1.2, under every rung; there is nothing below 1.5 Mbps to drop to.
- **Players differ.** By default, hls.js stays or drops to rungs within 95% of its smoothed estimate but climbs only to rungs within 70% of it; both factors are settings. A problem states its own rule: follow it exactly.
::::

:::: beat
**Who picks the rung? The player.** It measures every download itself and knows its own buffer, so asking a server would add a round trip and backend load for facts the player already has. The server only offers the list of rungs; how the player gets that list is the subject of [How does the player know which piece to fetch next?](/sessions/video-streaming/05-hls-playlists) The lecturer first proposed the opposite for switching mid-film: a steady heartbeat from the client reporting its bandwidth, so the server could decide. Later, once the player held the list of versions, he had it pick the starting version itself.

::: fig
```seq
player -> store: GET next segment, 1.5 Mbps rung
store --> player: 1.125 MB in 0.9 s
player -> player: 10 Mbps: up one rung
player -> store: GET next segment, 3 Mbps rung
player -> app: heartbeat: stalls, failures
note app: telemetry, not the rung choice
```
:::

Heartbeats still earn their place, as telemetry. Hotstar's players report playback failures, rebuffering and round-trip times, and the platform uses them to steer viewers between CDNs (content delivery networks: rented servers near viewers that deliver the video), as [What does Hotstar do when a CDN or a server struggles?](/sessions/video-streaming/10-steer-between-cdns) explains.
::::

## How long a segment, and how many ahead?

Segment length trades reaction time against overhead. Short segments let the player start sooner and react faster, but mean more requests. Long ones mean fewer requests and slower reactions. Apple's spec says target durations should be 6 seconds; 4 to 8 is common, and the lecturer treated the length as a configurable choice.

For how much to buffer, the class answered "four, five, six" segments, and the lecturer settled on configurable: more on a fast connection, fewer on a slow one. Count seconds rather than segments, since four 6-second segments are 24 seconds. Two separate settings hide in that answer:

- **Startup threshold:** how much the player buffers before it starts playing. Lower means a faster start.
- **Steady-state target:** how far ahead it tries to stay once playing. Higher survives longer dips.

A slow, unstable connection may want more seconds buffered, at a lower rung, because dips are more likely there; AWS's [streaming guidance](https://docs.aws.amazon.com/wellarchitected/latest/streaming-media-lens/smperf06-bp01.html) notes that shallow buffers cost resilience on marginal networks. The class's rule ran the other way. A deep buffer has costs too: a quality change takes longer to reach the screen, and in live streaming it means sitting further behind the match.

::: check Pieces are a fixed 2 MB. One rung is 4 Mbps and another is 1 Mbps. How far apart are their timelines after one piece?
2 MB is 16 Mb: 4 seconds at 4 Mbps, 16 seconds at 1 Mbps. After one piece they are 12 seconds apart, so a switch there would jump 12 seconds in the story. Cutting by time avoids this.
:::

::: check Mid-film, with 12 s buffered and 6 s segments, throughput falls to 3 Mbps and stays there. What happens on the 6, 3 and 1.5 Mbps rungs?
A 6 Mbps segment is 36 Mb and takes 12 s. The first download leaves 12 − 12 + 6 = 6 s; the second outlasts that by 6 s, so the screen freezes for 6 s, and so does every one after. At 3 Mbps a segment takes exactly 6 s: the buffer holds still with no margin for any dip. At 1.5 Mbps it takes 3 s and the buffer grows. The 75% rule picks 1.5 Mbps (75% of 3 is 2.25).
:::

::: check Early in the class, the lecturer proposed a heartbeat so the server could pick each viewer's quality mid-film. Why does the player decide instead, and what are heartbeats still good for?
The player measures every download and sees its own buffer directly, so it can react at once; a server deciding would act on older numbers and add a request and backend load per viewer. Heartbeats are still useful as telemetry: failure and rebuffering rates by network and region tell the platform which CDN or server is struggling.
:::
