---
title: "Why store every film in several qualities?"

actors: [phone, {id: tv, label: "TV", icon: laptop}, app, transcoder, store]
focus: transcoder
---

:::: beat
A platform keeps one copy of a film, in 4K. Two viewers press Play: one on a phone, one on a 4K TV whose Wi-Fi has just turned weak. Both need the same thing, a 480p version. The simplest design makes that 480p from the 4K file each time a request arrives.

::: fig
```seq
phone -> app: play film
app -> store: read 4K original
app -> app: shrink to 480p
app --> phone: 480p
tv -> app: play film, weak Wi-Fi
app -> store: read 4K original
app -> app: shrink again
app --> tv: the same 480p
bad app: same work for every viewer
```
:::

::: predict
Shrink the 4K file for each viewer, or make the 480p once and keep it? What does each cost when a million people press Play?
:::
::::

## Make each version once

:::: beat
Making a lower version is easy: drop pixels and compress harder. Doing it at request time is the problem. The phone and the TV need the same 480p file of the same film, and so do thousands of other viewers on small screens or weak connections. Converting per request repeats the same heavy work every time.

So the platform converts each film once, ahead of time, into every version it will serve, and stores them all. Making a new encoded version of a video is **transcoding**; the lecturer called it downsampling. The set of versions is the **ladder**, and each version is a **rung**: a resolution (frame size in pixels), a bitrate (bits of video per second) and a codec, such as 1080p at 6 Mbps in H.264.

::: fig
```seq
transcoder -> store: read 4K, once
transcoder -> transcoder: make 1080p to 360p
transcoder -> store: write every rung
gap
phone -> app: play film
app --> phone: 480p, already made
tv -> app: play film, weak Wi-Fi
app --> tv: the same 480p
```
:::
::::

> Make each rung once and keep it, because thousands of viewers need the same version of the same film.

## What a codec and a container are

:::: beat
Raw video is enormous: a single 1080p frame stored plainly is about 6 MB. A **codec** compresses video for storing and sending, and the lecturer explained it through JPEG. JPEG is not just a file extension; it is a method that throws away detail the eye won't miss, so a photo shrinks. A video codec has the same parts:

- The **encoder** compresses. It drops detail you won't notice and describes most frames as changes from nearby frames.
- The **decoder**, on the viewer's device, rebuilds frames from that description.
- The **format** is the set of rules both follow, such as H.264 (also called AVC), HEVC or AV1. "Codec" is coder plus decoder.

A **container** is the file that holds the encoded video, the audio and the timing that keeps them together: MP4, or the TS (MPEG transport stream) files many streams use. The same MP4 can hold H.264 or AV1 video. MP4 is a container, not a codec; the lecturer called it a codec.

::: fig
```strip
[encoder] raw frames -> drop unseen detail -> H.264 video
[container] {film.mp4} H.264 video | AAC audio | timestamps
[decoder] H.264 video -> frames on screen
> a device needs a decoder for the format inside, whatever the file's extension
```
:::

This is why a rung names its codec. A TV whose decoder handles only H.264 cannot play an AV1 rung, however good its connection. Newer codecs reach the same quality at lower bitrates, so a platform may keep one ladder per codec and let each device take the best one it can decode. The lecturer's recap counted the codec among the things adaptive streaming can switch, alongside resolution and bitrate.
::::

## The source sets the ceiling

You can always make a lower resolution from a higher one. Going up is different: stretching 480p onto a 4K grid makes each original pixel cover many screen pixels, and no processing recovers detail the camera never recorded. So in this design the uploaded file sets the top of the ladder: a 1080p upload gets 1080p, 720p, 480p and 360p, and no 2K or 4K.

Some platforms do generate higher rungs. In October 2025, [YouTube announced](https://blog.youtube/news-and-events/new-features-to-help-creators/) that it automatically upscales videos uploaded below 1080p with AI, starting with standard definition to HD, and that creators can opt out. That predicts plausible detail; it doesn't restore what was lost. The lecturer ruled upscaling out entirely, which holds for the design here, not for every platform.

## Does the ladder blow up storage?

The lecturer started with one film. If its 4K version takes x GB, the 2K version takes about x/2 and the 1080p version about x/4: each step down roughly halves the size. Then he scaled up. YouTube's and Netflix's libraries run to enormous totals, and keeping several versions of every video sounds like it multiplies them. He floated "five times, 10 times or even 100 times" the original storage before working it out.

::: predict
Your whole catalogue at the top rung takes y GB. Add every lower rung. Is the total closer to 2y, 5y or 20y? Pick a number before reading on.
:::

:::: beat
Students in class guessed 3 to 4 times. The lecturer then did the sum. If each rung is about half the size of the one above, the 2K versions of the whole catalogue take y/2, the 1080p versions y/4, then y/8 and y/16, down to a hypothetical 1-pixel version that adds almost nothing:

y + y/2 + y/4 + y/8 + … = y × (1 + 1/2 + 1/4 + …) = 2y

That is a geometric series: each term is half the one before, and the sum never passes 2. However many smaller rungs you add, a halving ladder costs at most twice the top rung alone. If each rung were a third of the one above, the bound would be y × 1 ÷ (1 − 1/3) = 1.5y.

::: fig
<Board src="/boards/L07/catalogue-sum.jpg" at="0:52:20" caption="The catalogue at each rung, y/2 to y/16 GB (the 4K stack is cut off at the top). Right: the correct halving series y(1 + 1/2 + 1/4 + …), then the line where it slips to Σ 1/n, then ≈ 2y." />
:::

The board writes the halving series correctly, then rewrites it as y × Σ 1/n, marked as converging to 2. But Σ 1/n means 1 + 1/2 + 1/3 + 1/4 + …, which has no limit; it grows forever, just slowly. The 2y belongs to the halving series on the line above.
::::

:::: beat
Real ladders don't follow the halving rule exactly. The multiple depends on how many rungs there are and how close their bitrates sit to the top one: a few widely spaced rungs cost less than 2×, many rungs close together cost more. Apple's [HLS authoring spec](https://developer.apple.com/documentation/http-live-streaming/hls-authoring-specification-for-apple-devices) gives one possible H.264 ladder for widescreen video: nine rungs, from 416 × 234 at 145 kbps to 1920 × 1080 at 7,800 kbps. The nine bitrates add up to 25,640 kbps, about 3.3 times the top rung.

::: fig Apple's example ladder, a 2-hour film
| | Bitrate | 2-hour film |
|---|---|---|
| Top rung only, 1080p | 7.8 Mbps | 7.8 × 7,200 ÷ 8 ≈ 7 GB |
| All nine rungs | 25.6 Mbps | 25.6 × 7,200 ÷ 8 ≈ 23 GB |
:::

The rule: the whole ladder costs (sum of rung bitrates ÷ top bitrate) times the top rung's size. Extra audio tracks, a second codec and the kept original add more. For this ladder the students' 3 to 4× was closer than the halving model. Either way the conclusion stands: a small multiple, not 10 or 100, and far cheaper than converting for every viewer.
::::

::: fold Not every upload gets every rung at once | per-title, watch time, live
Making every rung ahead of time is the right default for a library where most films are watched many times. Large platforms tune it:

- **Per-title ladders.** A simple cartoon looks fine at bitrates where grainy action falls apart, so each title can get its own ladder instead of one fixed list. Netflix described this as [per-title encoding](https://netflixtechblog.com/per-title-encode-optimization-7e99442b62a2) in 2015.
- **Encoding by expected demand.** Meta's Reels pipeline runs its slower, more efficient encodings, including AV1, only once a video's [projected watch time passes a threshold](https://engineering.fb.com/2023/02/21/video-engineering/av1-codec-facebook-instagram-reels/). Hours of compute on a clip nobody watches is waste.
- **Live.** A match can't be transcoded ahead of time. Every rung is made while it happens, as [How do you stream a match that hasn't happened yet?](/sessions/video-streaming/08-live-streaming) shows.
:::

## Choosing a rung per viewer

:::: beat
With the ladder stored, the platform can watch each viewer's device and connection and send the rung that fits right now: 480p to the phone and to the TV while its Wi-Fi is weak, 4K to the TV once it recovers. The name for this is **adaptive bitrate streaming (ABR)**. The lecturer warned that knowing the name is not understanding it: how does a TV move from 480p to 4K mid-film without restarting? That needs the film cut into pieces, the subject of [Why cut every film into short pieces?](/sessions/video-streaming/03-cut-into-segments)

::: fig
<Board src="/boards/L07/adaptive-bitrate.jpg" at="0:53:20" caption="Adaptive bitrate: one 4K original in the backend; the phone and the TV on bad Wi-Fi both get 480p. Bottom right: the ladder 4K to 360p, at x, x/2 and x/4 GB." />
:::
::::

::: check A 4K version of the catalogue takes y GB, and each lower rung is a third the size of the one above. What is the most the whole ladder can take?
y × (1 + 1/3 + 1/9 + …) = y × 1 ÷ (1 − 1/3) = 1.5y. Any geometric ladder with ratio r below 1 is bounded by y ÷ (1 − r).
:::

::: check A creator uploads a 480p video. Can the platform serve it to 4K TVs at 4K quality?
Not in this design: the source is the ceiling, so the ladder tops out at 480p. Stretching it to 4K adds pixels, not detail. AI upscaling such as YouTube's can make it look sharper by predicting detail, but it can't recover what the camera never captured.
:::

::: check A file is called match.mp4 and a TV says it plays MP4. Can you be sure the TV will play it?
No. MP4 is the container; the video inside could be H.264, HEVC or AV1. The TV plays it only if it has a decoder for that codec. That is why a rung names its codec, and why some platforms keep more than one ladder.
:::
