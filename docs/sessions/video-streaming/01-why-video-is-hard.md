---
title: "Why is video harder to serve than JSON?"

actors: [phone, {id: tv, label: "TV", icon: laptop}, app]
---

:::: beat
Open a shopping app on your phone and tap your profile. The app server returns a user object as JSON, a few kilobytes, and the screen fills before you notice any wait. Now press Play on a two-hour film on the TV in the same room, on the same Wi-Fi. It plays for a while, then spins for 5 seconds, 10, 15. It plays again, and spins again. Most people give up, or go and download the film somewhere else.

::: fig
```seq
phone -> app: GET /me
app --> phone: JSON, 3 KB
ok phone: done in a blink
tv -> app: play film
app --> tv: video, MBs every few s
bad tv: plays, spins 5, 10, 15 s
```
:::

::: predict
Same Wi-Fi, same backend. What is it about video that makes the second request stall when the first one never does?
:::
::::

## Four forces you don't control

The lecturer asked why YouTube or Netflix is harder to build than any other web app. One student's first answer was a solution, and he sent it back: name the problems first, because a solution is only as good as the constraints it survives.

He also set aside keeping audio and video in sync. With correct timestamps from the source, the player lines the two streams up, so that is an application detail, not a system design challenge.

:::: beat
That left four forces. The first three come from outside your system: you can only design around them.

- **Size.** An API response is a JSON object: a user, a list of products. A video runs from a few megabytes to tens or hundreds of gigabytes. A live stream has no known end while it runs, so you also decide how much of it to keep and when to announce what you have.
- **Devices.** A phone, a laptop and a TV differ in screen resolution, processor (CPU and GPU), memory, and the decoders and software they ship with. For JSON, CSS and JavaScript the device barely matters. For video it decides whether playback is smooth, stutters or fails: a TV without a decoder for a video's format cannot play it at all.
- **Bandwidth.** Two things vary. The plan each user bought sets a ceiling, and within any plan the speed swings while they watch: tall buildings, a lift, Bangalore traffic.
- **Concurrency.** Netflix and YouTube see ordinary spikes when a video goes viral or a new season drops. Live cricket brings exceptional ones: India against Pakistan, World Cup knockouts, a final, or one star walking out to bat. The lecturer put the peak for an IPL match on Hotstar (now JioHotstar) at 55 to 60 million viewers at once. JioStar's own report gives [55.2 million peak concurrency for IPL 2025](https://cdn.jiostar.com/jiostar/wp-content/uploads/2025/08/From-Stadiums-to-Screens_-JioStars-%E2%80%98TATA-IPL-2025_-A-Year-of-Firsts-Report-Highlights-how-a-Billion-Viewers-Came.pdf#page=2).

::: fig
<Board src="/boards/L07/challenges.jpg" at="0:26:10" caption="Static content first, then live streaming at scale (55 to 60M). Below, the four challenges, and at the bottom the player that plays, spins, and plays again: the experience to avoid." />
:::
::::

## Throughput is the bottleneck

:::: beat
Many users at once is not what makes video special. During IRCTC's Tatkal window, when last-minute train tickets open, load jumps many times over. Yet each request is light: a select, or a booking that joins a few tables and inserts a row. The data per request is tiny.

Video is the opposite. Every extra viewer means more data leaving your servers, every second, for as long as they watch. The data actually delivered per second is called **throughput**. One viewer at 3 Mbps (megabits per second) through a two-hour film pulls 3 × 7,200 ÷ 8 = 2,700 MB, about 2.7 GB. A server with a 1 Gbps (1,000 Mbps) network link can feed at most 1,000 ÷ 3 ≈ 333 such viewers, before it does any other work. A million viewers would need about 3,000 of those servers for bandwidth alone.

::: fig What runs out first
| | Data moved | What runs out |
|---|---|---|
| Tatkal booking | a few KB per request | database queries per second |
| Film at 3 Mbps | 2.25 MB every 6 s, for hours | network throughput |
:::
::::

> With video, every extra viewer adds megabits per second for as long as they watch, so throughput, not the number of requests, is what runs out.

The lecturer's definition of a good experience follows from this: the video never stops to load. Loading still happens, but in the background, ahead of what is on screen, while the viewer keeps watching.

## One problem instead of three

:::: beat
The lecturer simplified twice. First, solve a library of recorded films before live streaming. A small live stream can reuse that same design. At Hotstar's scale, with tens of millions of people on the same match, "every single millisecond in latency matters", and that needs extra machinery later.

Second, set concurrency aside and take a bird's-eye view: one backend, and a phone, a TV and a laptop asking it for the same film. Size, devices and bandwidth then collapse into one question: **what data should this viewer get right now?**

::: fig
```seq
phone -> app: play film, small screen, 4G
app --> phone: a small version
tv -> app: play film, 4K, good Wi-Fi
app --> tv: a 4K version
note tv: Wi-Fi drops
tv -> app: next part
app --> tv: a smaller version
```
:::

In the lecturer's words, "having the best quality video is not the most optimal thing. You need to have the right fit." The right fit depends on two things: what the device can show and decode, and what the connection can carry at that moment.
::::

## Resolution and bitrate are two different dials

:::: beat
A video is a sequence of images called **frames**, and each frame is a grid of pixels. **Resolution** is the size of that grid: 1080p is 1920 × 1080 pixels, and 4K is 3840 × 2160, four times as many. The board showed why it matters: stretch a coarse grid onto a big screen and you see its pixels, while a dense grid stays sharp.

::: fig
<Board src="/boards/L07/pixel-grids.jpg" at="0:32:30" caption="Bottom left: a frame becoming a dense pixel grid, and below it a coarse grid whose pixels show when stretched. Right: the versions a platform might offer, 4K down to 360p." />
:::

Pixels set the size of a raw frame, but nobody sends raw frames. What travels is compressed, and its size is set by the **bitrate**: how many bits per second the compressed video uses. The same resolution can come at several bitrates, and with the same codec and settings, a higher one keeps more detail. A real ladder Hotstar served during the class's demo lists 1920 × 1080 twice, at peak bitrates of about 2.4 and 3.9 Mbps.

Size also depends on the codec, the compression method, and on the content: a cartoon compresses far better than rain falling on a crowd. The lecturer said size is directly proportional to resolution; that holds only roughly, for one codec and similar content.
::::

:::: beat
Bitrate is what the connection has to keep up with. The lecturer compared one film saved as 10 GB, 5 GB and 2.5 GB files, and asked how long the same 5 seconds of each takes to download. Put numbers on it: say the film runs two hours at an even bitrate, and the connection carries 5 Mbps. Only the smallest arrives in less than the 5 seconds it takes to watch; with the others, the player falls further behind every second.

::: fig The same 5 seconds, over 5 Mbps
| File | Average bitrate | 5 s of it | Download time |
|---|---|---|---|
| 10 GB | about 11 Mbps | about 7 MB | about 11 s |
| 5 GB | about 5.6 Mbps | about 3.5 MB | about 5.6 s |
| 2.5 GB | about 2.8 Mbps | about 1.7 MB | about 2.8 s |
:::

So sending 4K to a phone mostly wastes data: a small screen can't show the extra pixels, and the phone spends work shrinking every frame. Whether a given phone should get 480p or 1080p depends on its screen, its decoder and its connection, not on its being a phone.
::::

::: fold How big is a raw frame? | pixels, raw size, compression
A 1080p frame has 1920 × 1080 = about 2.07 million pixels. Stored plainly at 3 bytes per pixel (one each for red, green and blue), that is about 6.2 MB per frame. At 30 frames a second, raw 1080p is about 187 MB every second, roughly 1.5 Gbps. A good 1080p stream runs at a few Mbps, hundreds of times less. That gap is the codec's work, covered in [Why store every film in several qualities?](/sessions/video-streaming/02-quality-ladder)
:::

## How the app learns your bandwidth

:::: beat
A student had the answer: send a request and time it. That is how every speed test works. Download something of known size and divide: bandwidth = size ÷ time. The lecturer's analogy: speed is distance over time, and here the file size plays the distance. A 2 MB piece that arrives in 2 seconds is 16 megabits in 2 seconds, so 8 Mbps. This measures the throughput this download actually got, which is exactly what a player needs to know. Sizes come in bytes and speeds in bits; [Basics](/basics) covers the factor of 8.

::: fig
```seq
phone -> app: GET a 2 MB test piece
app --> phone: 2 MB, arrived in 2 s
phone -> phone: 16 Mb ÷ 2 s = 8 Mbps
```
:::

For watching, the download direction is what counts, because the video flows to you. A fast upload doesn't make up for slow downloads. And a player needs no separate test: every piece of video it downloads is a measurement, which is what the next units build on.
::::

:::: beat
Netflix launched [Fast.com](https://about.netflix.com/en/news/now-available-globally-fast-com-a-new-tool-to-check-your-internet-speed) in May 2016 as a test of the download speed your provider delivers, run from Netflix's own servers. The lecturer told a story behind it: viewers blamed Netflix for buffering that their internet provider caused, so Netflix gave them a way to check, reusing the measurement it already made to pick a quality. Netflix's announcement presents it simply as a speed test, so treat the complaint story as the lecturer's account.

::: fig
<Board src="/boards/L07/speed-test.jpg" at="0:39:00" caption="A laptop opens a connection to a test server; the server sends back a file of known size, and size ÷ time is the bandwidth." />
:::
::::

::: check One server has a 10 Gbps link. How many viewers can it feed at 3 Mbps, and roughly how many such servers would 30 million viewers need?
10,000 Mbps ÷ 3 Mbps ≈ 3,333 viewers, at best. 30,000,000 ÷ 3,333 ≈ 9,000 servers, for bandwidth alone and before any other work. That is the first hint that your own servers won't carry the video.
:::

::: check Two files of the same two-hour film are both 1080p: one is 3 GB, the other 6 GB. What differs, and which would you send to a TV whose connection sustains 5 Mbps?
The bitrate: 3,000 MB × 8 ÷ 7,200 s ≈ 3.3 Mbps, against about 6.7 Mbps for the 6 GB file, which keeps more detail per second if both use the same codec and settings. The 6 GB version needs more than the connection carries, so the player falls behind and stalls. Send the 3 GB one.
:::

::: check A player downloads a 1 MB piece in 0.4 seconds. What bandwidth is that, and would a slow upload speed change what you send?
1 MB is 8 megabits, and 8 Mb ÷ 0.4 s = 20 Mbps. Upload speed isn't what limits watching: the video flows down, and the player picks by the download throughput it measured. Forgetting the factor of 8 gives 2.5 Mbps and a needlessly blurry picture.
:::
