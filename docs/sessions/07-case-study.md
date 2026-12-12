---
title: "Case study: video streaming"
description: How Netflix-style platforms serve recorded video and how Hotstar streams a live cricket match to tens of millions of phones at once.
outline: [2, 2]
---

# Session 7: Case study, video streaming

11 Dec 2026 · about 55 minutes of reading

**You'll be able to**

- Explain why a video platform stores every film in several qualities, cut into 6-second pieces, and estimate what that costs in storage.
- Walk through exactly what a player downloads when you press Play: the two playlist files, then the segments, and where each one comes from.
- Draw the upload pipeline of a YouTube- or Netflix-style system, with queues, transcoding workers, metadata database, file storage and CDN in the right places.
- Say what changes when the video is a live match, and why the stream on your phone runs 10 to 20 seconds behind the stadium.
- Do the back-of-the-envelope maths for a Hotstar-sized live event and use it to argue that CDNs, not your servers, carry the video.

**The story so far.** You know how packets move over TCP and UDP from [Session 1](./01-network-fundamentals), how HTTP/2 and HTTP/3 (over QUIC) work from [Session 2](./02-application-layer), how load balancers and object storage like S3 fit together from [Session 4](./04-hld-fundamentals-2), and what a CDN (content delivery network) is from [Session 5](./05-caching-sharding). This session is a full case study that uses all of them: design a video streaming platform, first for recorded video (Netflix, YouTube), then for live streaming at the scale of an IPL match on Hotstar. Bitebuddy shows up only lightly here: picture it adding short dish videos to menus and a live "kitchen cam" during a big launch. Next session starts load balancing in depth.

## Why is video harder than a JSON API?

Open any normal app, say Bitebuddy's menu screen. Each API call returns a few kilobytes of JSON: dish names, prices, a rating. Even on a weak connection, it arrives in a fraction of a second.

Now press Play on a two-hour film. The spinner appears. It plays for ten seconds, stops, spins for five, plays again. Most people give up or go download the file somewhere else.

**Predict first:** what is different about video that makes this happen, when the same phone loads menus fine?

The lecture listed four forces, and the first three are things your system does not control.

1. **Size.** A JSON response is kilobytes. A video file is megabytes to tens of gigabytes. A live stream has no end at all, so you also have to decide how much of it to keep and when to announce what you have.
2. **Client devices.** A phone, a laptop and a 4K TV differ in screen resolution, CPU, GPU and memory. With JSON, the device barely matters. With video, the device decides whether playback is smooth, stutters, or fails.
3. **Internet speed.** Users have different plans, and even one user's speed swings up and down while they watch: a lift, a tunnel, Bangalore traffic. You cannot design for one speed.
4. **Concurrent users.** Netflix and YouTube get spikes when a big series drops. A live cricket match is a permanent spike: the lecture quoted roughly 55 to 60 million people watching the same IPL match at the same moment.

A student suggested keeping audio and video in sync. The lecturer ruled it out as a system design challenge: audio and video are two streams stamped with timestamps at the source, and the player lines them up.

The lecture contrasted this with IRCTC during the Tatkal booking window. Load jumps many times over, but each request is a light query: a select, or a small insert across a few tables. **With video, every extra viewer means more gigabytes leaving your network, so total throughput, not query count, becomes the bottleneck.**

```mermaid
flowchart LR
  A["Huge files"] --> X["Spinner mid-video"]
  B["Many device types"] --> X
  C["Speed varies per user and per minute"] --> X
  D["Millions watching at once"] --> X
```

What does "good experience" mean, then? The lecture's definition: the video should never stop to load. Loading should happen in the background while the viewer stays engaged. Everything in the rest of this page exists to make that true for every device, every connection and every audience size.

<Board src="/boards/L07/challenges.jpg" at="0:26:10" caption="The problem statement: static content and live streaming at scale (55 to 60M), and the four challenges. The two boxes at the bottom are the buffering spinner the design must avoid." />

::: details Check yourself: why does a slow connection hurt a video app far more than a food delivery app?
Each API call in a food app moves a few kilobytes, which arrives quickly even at low bandwidth. Video moves megabytes every few seconds, so if the connection can't keep up, playback stops and waits. The bottleneck is throughput, not the number of requests.
:::

::: details Check yourself: which of the four challenges are outside your system's control?
Size of the source video, the viewer's device, and the viewer's internet speed. You can only design around them. Concurrency is also external, but it is the one you can plan capacity for.
:::

::: details Check yourself: using the bandwidth maths from the Basics page, how many 3 Mbps viewers can one server with a 1 Gbps link feed?
1,000 Mbps ÷ 3 Mbps ≈ 333 viewers, at best. A million viewers would need about 3,000 such servers just for bandwidth, which is the first hint that your own servers won't carry the video.
:::

<Done id="L07-u1" />

## How do you serve one film to a phone and a 4K TV?

The same film is requested by three viewers: a phone on 4G, a laptop on home Wi-Fi, and a 4K TV whose Wi-Fi just got weak.

**Predict first:** should all three get the best quality you have?

No. **The right quality is the one that fits both the screen and the current connection, not the highest one available.**

### Resolution and bitrate, from first principles

A video is a sequence of images (frames). An image is a 2D grid of pixels. **Resolution** is the size of that grid: 1080p means 1920 × 1080 pixels per frame; 4K means 3840 × 2160, four times as many pixels. More pixels look sharper on a big screen and take more bytes.

**Bitrate** is how many bits per second the encoded video uses. The same resolution can come at different bitrates: a higher bitrate keeps more detail. Bitrate is what your connection has to sustain on average. A 6 Mbps stream needs a connection that delivers about 6 Mbps over time. Short dips are fine because the player keeps a **buffer**, a stock of downloaded video it hasn't shown yet: with 12 seconds buffered, a 5-second outage leaves 7 seconds still to play. If the connection stays below 6 Mbps, the buffer drains and the spinner appears.

On a phone, a 4K stream is pure waste. The screen can't show those pixels, the phone burns CPU shrinking every frame, and the download eats the user's data plan. On a 4K TV with a weak connection, a 4K stream means a spinner. So the platform needs to know two things about each viewer: the device, and the bandwidth right now.

### How does anyone know your bandwidth?

The same way a speed test does. Download a file of known size, time it, divide: bandwidth = size ÷ time. A 2 MB piece that arrives in 2 seconds means roughly 8 Mbps.

The lecture told the story of **fast.com**, a speed test built by Netflix. Early on, users blamed Netflix for buffering when the real cause was an ISP not delivering the promised speed. Netflix already measured each viewer's speed to choose video quality, so it exposed that measurement as a public speed test, and buffering complaints could be redirected to the ISP.

### Two ways to produce the right file

```mermaid
flowchart LR
  subgraph OnDemand["Option A: convert at request time"]
    A1["4K master file"] --> A2["Server shrinks it now"] --> A3["480p to this viewer"]
  end
  subgraph Ahead["Option B: convert once, store all"]
    B1["4K master file"] --> B2["Transcode once"]
    B2 --> B3["2K"]
    B2 --> B4["1080p"]
    B2 --> B5["480p"]
    B2 --> B6["360p"]
  end
```

Making a new encoded version of a video is called **transcoding**. You can always make a lower resolution from a higher one (throw away pixels, compress harder). You can stretch a lower one onto a bigger grid (upscaling), but that can't bring back detail that was never recorded, so platforms don't bother.

Option A converts on the fly. It fails because thousands of viewers need the *same* 480p version of the *same* film, and you would repeat the same heavy work for each. Option B does the conversion once per film, ahead of time, and stores every version. That is what real platforms do. The set of versions is called the **ladder**, and each version is a **rung**.

**Adaptive bitrate streaming (ABR)** is the name for the whole idea: keep the video in several resolution and bitrate combinations, watch each viewer's device and connection, and send the version that fits right now.

<Board src="/boards/L07/adaptive-bitrate.jpg" at="0:53:20" caption="Adaptive bitrate: one 4K master in the backend, a 480p stream to the phone and to the TV on bad Wi-Fi, and the ladder of versions with their sizes (x, x/2, x/4 GB) on the right." />

### Doesn't storing every version blow up storage?

Intuition says six versions means six times the storage. The lecture's answer: no, because each version is much smaller than the one above.

If the top version costs y GB and each step down is about half the size, the total is:

y + y/2 + y/4 + y/8 + ... = y × (1 + 1/2 + 1/4 + ...) = 2y

That series is geometric and sums to 2, so no matter how many smaller rungs you add, you never pass twice the original.

::: warning The lecturer simplified this
The board wrote the sum as 1 + 1/2 + 1/3 + 1/4 + ..., which grows without limit. The series that sums to 2 is 1 + 1/2 + 1/4 + 1/8 + ..., where each term halves. Also, the 2y bound only holds if every rung is at most half the one above it, and real ladders have closer rungs.
:::

**Worked example with a real ladder.** Apple's HLS authoring spec lists one possible H.264 ladder for 16:9 video: 145, 365, 730, 1100, 2000, 3000, 4500, 6000 and 7800 kbps (234p up to 1080p). Those add up to 25,640 kbps, about 3.3 times the 7,800 kbps top rung.

| | Bitrate | 2-hour film |
|---|---|---|
| Top rung only (1080p) | 7.8 Mbps | 7.8 × 7,200 ÷ 8 ≈ 7 GB |
| All nine rungs | 25.6 Mbps | 25.6 × 7,200 ÷ 8 ≈ 23 GB |

The general rule: total storage = sum of the rung bitrates ÷ top bitrate, times the top rung's size. For this ladder that is about 3.3×, for video only; extra audio tracks, a second codec and the kept original all add more. It is a small multiple, not 10 or 100. The lecture's conclusion stands: storing the whole ladder is cheap compared with converting on demand.

::: details Check yourself: why can't you store only a 480p master and upscale for 4K TVs?
Upscaling can't invent detail that was never captured. A 4K TV would show a blurry stretched 480p picture. Always transcode down from the highest-quality source.
:::

::: details Check yourself: a 4K version is y GB and each lower rung is a third of the one above. What is the upper bound on total storage?
y × (1 + 1/3 + 1/9 + ...) = y × 1/(1 − 1/3) = 1.5y.
:::

::: details Check yourself: using the bits-versus-bytes rule from [Basics](../basics), a player downloads a 1 MB test piece in 0.4 seconds. Roughly what bandwidth is that, and does the 7.8 Mbps top rung fit?
1 MB = 8 Mb, and 8 Mb ÷ 0.4 s = 20 Mbps. The 7.8 Mbps rung fits with plenty of headroom. Forgetting the × 8 for bytes to bits would give 2.5 and the wrong answer.
:::

<Done id="L07-u2" />

## Why cut every film into 6-second pieces?

Your TV starts a film at 480p because the Wi-Fi is weak. Five minutes later the Wi-Fi recovers. The TV can show 4K.

**Predict first:** if the player had already downloaded the whole 480p file at the start, could it switch to 4K now?

No. It would be stuck with the quality it chose at second zero. And downloading the whole film up front is bad anyway: the phone might not have the space, the viewer might only be browsing, and a 10 GB download can wipe out someone's data pack for a film they abandon after two minutes.

### Chunks make switching possible

Everything sent over a network is already split into packets (Session 1). The lecture's move: split the video itself, too. Each version on the ladder is stored as a sequence of short files called **segments** (or chunks). In the setup used here, segment 7 at 480p and segment 7 at 1080p cover exactly the same seconds of the film. (The player actually matches segments by playback time, not by number, since HLS allows each version to number its segments differently.)

```mermaid
flowchart LR
  subgraph Before["One big file"]
    F["Whole film at 480p"]
  end
  subgraph After["Segments, quality chosen per segment"]
    S1["0 to 6 s at 480p"] --> S2["6 to 12 s at 480p"] --> S3["12 to 18 s at 1080p"] --> S4["18 to 24 s at 4K"]
  end
```

When the connection improves, the player fetches its next segment from a higher rung. Segments already in the buffer still play at the old quality, so the picture sharpens a few seconds later, once playback reaches the new ones. You have seen this on every streaming app: the picture goes soft when your network dips and sharp again when it recovers, without you touching the quality menu. You can still override it manually.

### Cut by time, not by size

Why not cut every version into 2 MB pieces? Because 2 MB of 4K might be a fraction of a second, while 2 MB of 360p might be several seconds. Segment 7 would cover different moments in each version, and switching would skip or repeat footage. **Cutting by time keeps segment N at every quality aligned to the same moment, which is what makes switching seamless.** The 4K segment is simply bigger than the 360p one.

::: tip The other half of seamless switching
Equal durations are not enough on their own. Each segment must also start with a keyframe (a frame that can be decoded without any earlier frame), aligned across all versions. Apple's spec requires video segments to start with one, and recommends a keyframe every 2 seconds.
:::

### How long, and how many ahead?

Short segments let the player react quickly but mean more requests and more per-file overhead. Long segments mean fewer requests but slower reactions. Apple's HLS authoring spec says target durations **should be 6 seconds**. The lecture gave 4 to 8 seconds as the usual range, and showed one lecture-recording site that uses 18 to 20 second segments.

The player also keeps a few segments in its buffer ahead of the playhead (the point you're currently watching), so a short network dip doesn't stop playback. The class settled on "a few, and make it configurable": more on a fast connection, fewer on a slow one.

<Board src="/boards/L07/chunks.jpg" at="1:12:20" caption="Three quality rows cut into time-aligned chunks along the 5, 10, 15 timeline. The green arrows show playback hopping between rows at chunk boundaries." />

::: details Check yourself: what goes wrong if segments are cut every 2 MB instead of every 6 seconds?
Segment N at different qualities covers different moments of the film. Switching quality would jump forward or backward in the story.
:::

::: details Check yourself: at 3 Mbps, how big is one 6-second segment?
3 Mb/s × 6 s = 18 Mb = 2.25 MB.
:::

::: details Check yourself: TCP already splits every file into packets (Session 1). Why isn't that enough to let the player switch quality mid-film?
Packets are a transport detail inside one file transfer: the player still receives one continuous file at one quality. Switching needs the video itself cut into separately addressable, time-aligned files, so the player can ask for the next piece from a different version.
:::

<Done id="L07-u3" />

## Where should a streaming platform store its data?

Design time. You already know the tables any streaming app needs; the class named them in seconds: user, video, user_video (who watched what, how far), video_subtitles, video_audio (one film can have several audio tracks and subtitle languages). The lecture added that account and user are separate entities: one family account has several viewers, and each needs their own watch progress.

**Predict first:** you have thousands of 2 MB segment files per film. Which table do they go in?

None. **The relational database stores metadata; the video files go in a file storage system (object storage, like S3), and the database stores only the paths to them.**

- **Relational database (MySQL, Postgres):** users, accounts, titles, cast, director, watch progress, and the location of each film's files. Small, structured, constantly queried.
- **File storage (S3-style object storage):** the actual video segments. Large, unstructured, written once. It works like Google Drive: every file has a path, and you fetch it by path.

::: warning Interview red flag
A student answered "CDN" for where to store the video files. The lecturer called this a red flag. A CDN is a cache, whether you rent it or run it yourself. Its copies expire with a TTL, get evicted when space is short, and may never be stored at all if nobody requests them. Your source of truth must be storage you own.
:::

### Find the step that actually costs time

With metadata in the database and files in object storage, here is the naive playback path. The app server checks login and permissions, reads the video's metadata, returns the file paths as JSON, and the client downloads segments straight from object storage.

The lecture said this would be painfully slow and asked: what is the **rate-limiting step**? A student suggested caching the metadata. That helps a little: it is a simple select query by video ID, so a cache saves microseconds to milliseconds. The step that costs seconds is downloading gigabytes from a storage bucket that may sit in one region on the other side of the world.

::: tip A sharper way to say it
The lecture called S3 "not optimized for retrieval". More precisely, object storage serves files fine, but it lives in one region far from most viewers. A long round trip slows every TCP download (TCP sends only a limited window of data before it needs acknowledgements back, so throughput falls as the round trip grows), and you pay for egress, the data leaving the cloud provider's network, on every byte. Distance and volume are the problem.
:::

So you remove that step from the hot path with a **CDN**: a network of cache servers spread across countries and cities, usually rented from a provider (Akamai, Cloudflare, Amazon CloudFront). The first viewer in a region causes the CDN to fetch a segment from your storage (a cache miss). Later viewers nearby get it from a nearby server. A CDN is many servers holding copies, so when one of them dies, its viewers move to another CDN server, not back to your storage.

```mermaid
flowchart LR
  subgraph Before["Before: every viewer goes to the origin"]
    U1["Viewer in Bangalore"] -- "segments, long trip" --> O1["Object storage, one region"]
  end
  subgraph After["After: CDN edge near the viewer"]
    U2["Viewer in Bangalore"] -- "segments, short trip" --> E["CDN edge in Bangalore"]
    E -- "only on a miss" --> O2["Object storage"]
  end
```

Real systems also put a load balancer in front of many stateless app servers (Session 4), and shard the metadata database as it grows. The lecture added that most internet traffic is now served by CDNs, and that for Netflix nearly all video bytes come from them. Netflix in fact runs its own CDN, Open Connect, with appliances placed inside ISPs' networks.

<Board src="/boards/L07/storage-cdn.jpg" at="1:39:00" caption="Inside the purple box: app server, metadata database with its tables, and the S3 file store. The green line is the slow path the lecture wanted to remove: the laptop pulling video straight from S3." />

::: details Check yourself: why is "cache the metadata query" the wrong first optimization here?
It is a fast primary-key lookup already, so caching saves milliseconds. Video download takes seconds. Fix the slowest step first.
:::

::: details Check yourself: from Session 5, which property makes video segments ideal CDN content?
They are static: once segment 7 at 1080p is written, it never changes, so any edge can cache it and serve it to everyone.
:::

::: details Check yourself: what happens to a viewer if the CDN has evicted an old, rarely watched film?
The first request is a miss. The CDN fetches the segment from object storage, so that viewer waits longer, and later viewers in the region get the cached copy.
:::

<Done id="L07-u4" />

## How does the player know which piece to fetch next?

Segments live on the CDN. But the app server doesn't know which point of the film your player has reached, and asking it "what's the URL of segment 412?" every 6 seconds would put millions of tiny requests back on your backend.

**Predict first:** how can the player fetch every segment directly from the CDN without asking the backend for each one?

Give it the full list up front. **HLS hands the player text files called playlists, which list every version and every segment URL, so after the first request the player talks only to the CDN.**

### HLS in one paragraph

You could build all of this yourself: encode with a tool like FFmpeg, cut segments, write switching logic. Or you use a protocol, a set of rules both client and server understand. **HLS (HTTP Live Streaming)** is the most widely used one. Apple created it, RFC 8216 documents it, and despite the name it works for recorded video too. It is not a new transport: it is plain HTTP GETs for plain files, which is exactly why any web server or CDN can serve it.

There are two kinds of playlist, both with the `.m3u8` extension.

1. **Master playlist** (the spec now calls it multivariant): lists the available versions. Each entry must give a peak bandwidth in bits per second and the URL of that version's media playlist. It usually also gives the resolution and the codecs (the compression formats, explained in the live unit).
2. **Media playlist:** for one version, lists every segment URL in order, with its duration. Segments are classically `.ts` files (MPEG transport stream); newer setups also use fragmented MP4.

A trimmed example:

```text
master.m3u8
#EXTM3U
#EXT-X-STREAM-INF:BANDWIDTH=1100000,RESOLUTION=768x432
432p/media.m3u8
#EXT-X-STREAM-INF:BANDWIDTH=7800000,RESOLUTION=1920x1080
1080p/media.m3u8

1080p/media.m3u8
#EXTM3U
#EXT-X-VERSION:3
#EXT-X-TARGETDURATION:6
#EXTINF:6.0,
segment0.ts
#EXTINF:6.0,
segment1.ts
#EXT-X-ENDLIST
```

`EXT-X-VERSION:3` is needed because the durations are decimals. `EXT-X-TARGETDURATION` is the maximum segment length. `EXT-X-ENDLIST` says "no more segments will ever be added". A recorded film has it from the start; a live match gets it only when the broadcast ends. Keep that tag in mind for the live unit.

To switch quality, the player first downloads the other version's media playlist, then picks the segment that covers the playback time it has reached.

```mermaid
sequenceDiagram
  participant P as Player
  participant A as App server
  participant C as CDN edge
  P->>A: Play video 42
  A-->>P: Path to master playlist
  P->>C: GET master.m3u8
  C-->>P: List of versions
  Note over P: Picks 1080p from screen and measured speed
  P->>C: GET 1080p media.m3u8
  C-->>P: List of segment URLs
  P->>C: GET segment0.ts, segment1.ts, ...
  Note over P: Downloads slowing, switch to 432p
  P->>C: GET 432p media.m3u8
  C-->>P: 432p segment URLs
  P->>C: GET the 432p segment for the current time
```

::: warning The lecturer simplified this
The lecture described the server deciding the quality, helped by a heartbeat from the client reporting bandwidth. In HLS the **player** decides: it times each segment download, estimates bandwidth, and picks the rung for the next segment. The server only serves files. Also, the board's playlist sketch wrote "BR 30FPS": bitrate is bits per second (the BANDWIDTH attribute), and frame rate is a separate attribute.
:::

<Board src="/boards/L07/hls-playlist.jpg" at="1:46:40" caption="The master playlist sketched as a list of variants (#v1 480p, #v2 720p) saved as .m3u8. Read 'BR 30FPS' as a frame rate; the bitrate is a separate number in bits per second." />

### TCP or UDP?

Students guessed UDP, since video is big and "real time". The lecture's answer for films is reliability. If frames drop, two viewers with perfect connections see different films, and a whole 6-second segment lost is a gap in the story. Late frames would be discarded anyway. So HLS runs over HTTP, which means TCP for HTTP/1.1 and HTTP/2, or QUIC over UDP for HTTP/3, where QUIC adds the reliability back (Session 2). A one-to-one video call is different: there, a late frame is useless, so dropping it is fine.

### Seeing it for real

The lecturer opened a Hotstar highlights video with the browser's DevTools Network tab. You can repeat this on most streaming sites:

- `master.m3u8` listed several resolutions and codecs, plus I-frame playlists (used for fast-forward and scrubbing previews).
- `media.m3u8` listed `segment-0.ts`, `segment-1.ts`, and so on.
- Opening one `.ts` URL directly downloaded and played a few seconds of the match: about 4 seconds per segment on Hotstar, not Apple's 6.
- Because the segments are plain files in order, a script can download them all and stitch them into one video with FFmpeg or VLC.
- A lecture-recording site showed only two resolutions and segments of 18 to 20 seconds: segment length is a configuration choice. There, a bare `.ts` URL did not open: it worked only with the access key from the original request attached. Platforms commonly sign their segment URLs like this so a copied link stops working.
- On YouTube there is no `.m3u8`. Segments still arrive, from `rr...googlevideo.com` hosts. YouTube in the browser uses **DASH** (Dynamic Adaptive Streaming over HTTP), a standard that does the same job with different file formats. Apple devices play HLS natively; Android apps commonly use DASH. Big platforms support both.

::: details Check yourself: what does the player need from the backend after it has the media playlist of a recorded film?
Nothing for playback. Every segment URL is in the playlist and points at the CDN. The backend is involved again only for things like saving watch progress.
:::

::: details Check yourself: a playlist ends with `EXT-X-ENDLIST`. Does that mean the video was recorded, not live?
Not necessarily. The tag only says no more segments will be added. A recorded film has it from the start, and a live match gets it when the broadcast ends. The tag that marks an on-demand playlist that will never change is `EXT-X-PLAYLIST-TYPE:VOD`.
:::

::: details Check yourself: Hotstar's segments came over HTTP/2. Which transport is underneath, and what would HTTP/3 change?
TCP. HTTP/3 runs over QUIC on UDP, which keeps delivery reliable but avoids TCP's head-of-line blocking across streams (Session 2).
:::

<Done id="L07-u5" />

## What happens between "Upload" and "ready to stream"?

A creator uploads a 2 GB, 1080p video. In the naive design, the upload request stays open while the server transcodes it into five versions, cuts each into segments and writes thousands of files. The creator watches a progress bar for an hour.

**Predict first:** which of those steps does the creator actually need to wait for?

Only the upload itself. **Accept the file, store it, acknowledge, and do all the heavy processing asynchronously, connected by message queues.** A message queue is a waiting list of jobs: one service drops a short message in, and workers take messages out when they are free.

The lecture split the system into two services with different jobs: an **upload (ingestion) service** and a **streaming (consumption) service**. Each scales separately.

### The upload path

```mermaid
flowchart TD
  C["Creator uploads 1080p"] --> LB["Load balancer"]
  LB --> U["Upload service: auth, checks, metadata"]
  U --> FS["File storage: original"]
  U --> DB["Relational DB: metadata"]
  U --> Q1["Message queue: video uploaded"]
  Q1 --> T["Transcoding workers"]
  FS -- "read original" --> T
  T -- "write segments" --> FS3["File storage: all versions"]
  T --> Q2["Message queue: segments ready, with paths"]
  Q2 --> I["Ingester: playlists and metadata"]
  I -- "write playlists" --> FS3
  I --> DB2["Relational DB: version locations"]
```

1. **Upload service.** Behind a load balancer, since on YouTube or Instagram every user is a potential uploader. It authenticates, checks the user may upload, validates the metadata, stores the original file in file storage and the metadata in the relational database. Some checks (content guidelines) can run later, which is why a video can be rejected 30 minutes after upload.
2. **Message queue (for example Kafka).** Once storage and database both acknowledge, the upload service publishes an event: "video 42 uploaded, here is where it is". It is done. The creator is done.
3. **Transcoding (downsampling) workers** consume those events, read the original from file storage, produce every lower resolution the platform supports, cut each into time-aligned segments, and write the segments to file storage. The original's resolution is the ceiling: platforms don't make a 4K version of a 1080p upload, because upscaling would cost storage and add no detail.
4. **A second queue and an ingester.** The workers publish "segments ready" with the files' paths, and a separate ingester generates the playlists and records the new versions' locations in the database.

::: warning The lecturer simplified this
The lecture had the workers push the segments themselves through the second queue, so an ingester could do the slow uploading while workers moved on. Message queues are built for short messages, not gigabytes of video, so in practice the queue carries the files' paths and the video goes through file storage. The lecture also allowed the workers to do the upload themselves, which is what the diagram shows.
:::

Why queues? The creator gets a fast response, the upload servers stay free for their single job (auth, validation, inserts), and workers can be added when a backlog builds up.

The lecture added a practical note: textbooks say each microservice owns its own database, but here the services share one metadata database and one storage bucket. Real systems share data more than the textbook rule suggests.

### The playback path

Clients go through a load balancer to stateless streaming servers. A server checks access, reads the metadata, and returns the **path to the master playlist**. From then on the client talks to the CDN, as in the previous unit.

**The CDN is not part of your backend.** Your backend is the upload service, the queues, the workers, the ingester, the database, file storage and the streaming service. The CDN is an outside system that fills itself from your file storage on first request.

::: tip Interview tip from the lecture
Name the concept, then give products as examples: "a message queue, for example Kafka", "file storage, for example S3", "a relational database such as Postgres or MySQL". Say "I'll use MySQL" and an expert interviewer can pull the discussion into MySQL versus Postgres internals, which is not what the interview is testing. If pressed to pick a product, the lecture's deciding factors were what the company already runs, what the team knows, and cost.
:::

<Board src="/boards/L07/upload-pipeline.jpg" at="2:47:00" caption="Top box: upload service with the RDBMS and file storage. First teal bar: the message queue. Middle box: transcoding workers producing chunks per resolution, pushing to the second queue. Bottom left: the client getting only the path to the .m3u8." />

::: details Check yourself: the transcoding workers crash for an hour. What do creators and viewers notice?
Creators can still upload: the upload service only needs storage, the database and the queue. Events pile up in the queue, so new videos stay "processing" longer. Viewers of existing videos notice nothing.
:::

::: details Check yourself: why does the upload service not need a cache, unlike the streaming side?
Ingestion is write-heavy. The uploader doesn't keep reading the same data back, so there is nothing hot to cache. Caching pays off on the read path.
:::

::: details Check yourself: from Session 4, why can the streaming servers be scaled by just adding more behind the load balancer?
They are stateless: everything they need is in the database and file storage, so any server can answer any request.
:::

<Done id="L07-u6" />

## How do you stream a match that hasn't happened yet?

The class first guessed that live is harder because of scale. The lecturer pushed back: a huge Netflix release can draw Hotstar-level traffic too. Scale is not the difference.

**Predict first:** look at the media playlist from the HLS unit. What is impossible about writing one for a match that is still being played?

You can't list segments that haven't been filmed. **In live HLS the media playlist keeps changing: the player re-downloads it every few seconds to find newly added segments.** New segments are added at the end, and usually the oldest drop off the top, so the playlist is a sliding window over the most recent segments.

```mermaid
sequenceDiagram
  participant P as Player
  participant C as CDN edge
  P->>C: GET media.m3u8
  C-->>P: segments 100 to 105
  P->>C: GET segment 103, 104, 105
  Note over P: About 6 s later
  P->>C: GET media.m3u8 again
  C-->>P: segments 101 to 106
  P->>C: GET segment 106
```

Polling is the only protocol change. A recorded film's playlist ends with `EXT-X-ENDLIST`; a live one doesn't until the broadcast ends, so the player keeps polling. The player starts at 103, not 100: three segments from the end, for the reason in the next section. RFC 8216 says the client waits at least one target duration before reloading a changed playlist, and half a target duration before retrying an unchanged one.

::: warning The lecturer simplified this
The lecture said the player re-downloads the "master" file. It re-downloads the **media playlist** of its chosen version. The master playlist, the list of versions, doesn't change during the match.
:::

### Why you're 10 to 20 seconds behind the stadium

You cannot ship frame by frame. Each segment exists only once its 6 seconds have been filmed, encoded, transcoded and pushed out. The RFC also tells live players not to start closer than three target durations from the end of the playlist. With 6-second segments, that alone puts you about 18 seconds behind the newest segment; with the roughly 4-second segments seen in the Hotstar demo, about 12 seconds. Filming, encoding and delivery add more on top. The lecture quoted 10, 15 or 20 seconds of delay for Hotstar.

### Why playlists and segments get different cache rules

The CDN caches files, and a live media playlist changes every few seconds. If an edge kept a copy for a minute, players would keep receiving an old list and stall. So the two kinds of file get very different expiry times. AWS's live packaging service, for example, tells CDNs to keep a regular HLS media playlist for only half a segment duration (3 seconds with 6-second segments) and a finished segment for 14 days. A segment never changes once written; a live playlist always does.

### The live pipeline, before your phone sees anything

```mermaid
flowchart LR
  CAM["Several cameras"] --> PR["Production: pick the feed"]
  PR --> EN["Encoder: compress"]
  EN --> TR["Transcoder: every rung, segmented"]
  TR --> FS["File storage"]
  FS --> CDN["CDN edges"]
  CDN --> V["Millions of players"]
```

- **Production.** A large team, now heavily assisted by AI, watches every camera angle and decides what goes out. Live TV also keeps an editorial delay. The lecture's example: the infamous 2008 IPL slap between two players never went out on the live feed, and the footage only surfaced years later.
- **Encoder.** Raw camera video is far too big to send, so it is compressed with a **codec** (coder plus decoder): an algorithm that removes detail your eye won't miss. JPEG does this for images; H.264, HEVC and AV1 do it for video.
- **Transcoder.** Produces every rung of the ladder from the one high-quality feed and cuts it into segments, so ABR works live exactly as it does for films. The lecture stressed the deadline: an upload to Netflix can take 5 or 10 minutes to process and nobody minds, but live processing must keep pace with the match. If a worker needs 8 seconds for every 6 seconds of footage, it falls 2 seconds further behind with each segment, 20 seconds after ten. Live pipelines run work in parallel or on faster machines so they never fall behind.
- **File storage, then CDN.** Segments land in storage; viewers are served from CDNs.

::: tip Correction
The lecture called MP4 a codec. MP4 and TS are **containers**, file formats that hold encoded video and audio. The codecs are things like H.264 inside them.
:::

**The live demo.** The lecturer opened a live channel on Hotstar with DevTools open. The media playlist for the 1080p version was fetched again and again every few seconds, each time followed by one or two new `.ts` segments. The segment URLs pointed at CloudFront, Amazon's CDN, and both playlists and segments came over HTTP/2, so TCP. Some other requests used HTTP/3. Either works, as long as delivery is reliable.

<Board src="/boards/L07/live-playlist.jpg" at="2:54:00" caption="The recorded-video design the lecture questioned for live: one playlist listing every chunk, c1.ts to cN.ts, handed to the circled laptop up front. During a match the later chunks on the timeline don't exist yet, which is why polling is needed." />

::: details Check yourself: what one tag tells a player whether to keep polling the playlist?
`EXT-X-ENDLIST`. If it is absent, more segments are coming, so the player keeps reloading.
:::

::: details Check yourself: you cut segment length from 6 s to 2 s to reduce delay. What gets worse?
Three times as many playlist reloads and segment requests per viewer, more per-file overhead, and less compression efficiency per segment. Latency drops, load on the CDN rises.
:::

::: details Check yourself: why does a live sports stream still use TCP-based delivery when a video call uses UDP?
A viewer watching 18 seconds behind live wants every frame of the match in order; a retransmit is fine. In a call, a late frame is useless, so it is better dropped (Session 1).
:::

<Done id="L07-u7" />

## How much traffic does one IPL match generate?

Dhoni walks out to bat in the last over of an IPL final. Hotstar's concurrent viewers jump. He gets out, and millions press Back at the same instant: the spike moves from the video stream to the homepage. The lecture said Hotstar plans capacity specifically around him.

The lecture's inputs: 30 million average concurrent viewers (peaks reach 60 million), an average of 3 Mbps per viewer, and a 4-hour match.

**Predict first:** roughly how many bytes does Hotstar deliver in one match, and could your own storage servers send that?

### The estimate

| Quantity | Calculation | Result |
|---|---|---|
| Throughput | 30 M × 3 Mbps | 90 Tbps |
| Match length | 4 hours | 14,400 s |
| Data per match | 90 Tbps × 14,400 s ÷ 8 | about 160 PB |
| Playlist reloads | 30 M viewers ÷ 6 s | 5 M requests/s |
| Segment fetches | one 6 s segment per viewer per 6 s | another 5 M requests/s |

The board rounded the match to 14,000 seconds and wrote about 150 PB; with 14,400 s it is about 160 PB. Either way, **roughly 160 petabytes per match and 10 million requests a second cannot come out of your own file storage or servers. Only CDN-scale networks of caches, spread across the country, have that capacity.**

<Board src="/boards/L07/capacity-estimate.jpg" at="3:13:40" caption="The estimate: 30M average watchers × 3 Mbps = 90 Tbps, about 150 PB per match on the board (160 PB with the full 14,400 s), and 30M / 6 s = 5M playlist requests per second." />

### "Live can't be cached." Wrong.

A student suggested live video can't be cached because it is generated in real time. The lecturer said this was exactly wrong: without caching, live at this scale is impossible. Each segment is static once written. Segment 1,402 at 720p is the same file for every viewer, and millions request it within the same few seconds, which makes it the most cacheable thing on the internet that minute. The lecture said Hotstar doesn't just use CDNs, it "abuses" them, and quoted 65 to 70 percent of the country's CDN capacity serving IPL at peak. Treat that number as the lecture's, not a measured fact.

### Warming the CDN

CDNs run on their own economics. The lecture tied this to the **Pareto principle**: roughly 20 percent of websites generate 80 percent of traffic, so most of a CDN's customers barely need it. The lecture's claim was that a CDN therefore won't cache your file just because you pay, and caches it only after it has been requested a couple of times. Treat that as a simplification: caching only on a repeat request is a setting some CDNs and proxies offer, not a universal rule.

The reason to warm holds either way. When a new segment appears, thousands of viewers ask every edge for it at the same moment. CDNs such as CloudFront collapse simultaneous misses for the same file at one edge into a single fetch from your origin storage (the source the CDN fills from). But that still means one fetch per edge, per rung, per CDN provider, every few seconds, all at once, and every viewer behind a miss waits for it. Across hundreds of edges and several providers, that burst is more than origin storage can comfortably serve, and viewers stall.

So Hotstar **warms** the CDNs: it sends artificial requests for each new segment, at every rung, so the edges already hold it before real viewers ask.

```mermaid
flowchart LR
  subgraph Cold["Cold CDN"]
    V1["First viewers"] -- "miss, wait" --> E1["Every edge"] -- "one fetch each" --> O1["Origin storage"]
  end
  subgraph Warm["Warmed CDN"]
    W["Warm-up requests from Hotstar"] --> E2["Edge, segment cached"]
    V2["All viewers"] -- "hit" --> E2
  end
```

::: details Check yourself: why is the segment request rate about equal to the playlist request rate?
Each 6-second playlist reload typically reveals one new 6-second segment, so each viewer makes one playlist request and one segment request every 6 seconds.
:::

::: details Check yourself: redo the estimate for 60 million viewers at 2 Mbps for 3 hours.
60 M × 2 Mbps = 120 Tbps. 120 Tbps × 10,800 s ÷ 8 ≈ 162 PB. Playlist reloads: 60 M ÷ 6 = 10 M per second.
:::

::: details Check yourself: from Session 5, what would happen at the origin if a popular new segment were not cached anywhere when the match restarts after a break?
Every edge misses at once and fetches from origin storage. Even if each edge collapses its own viewers' requests into one fetch, hundreds of edges across several CDNs hit the origin together: a stampede on a system that can't serve that volume, while viewers wait. Warming exists to prevent exactly that.
:::

<Done id="L07-u8" />

## What does Hotstar do when one CDN struggles, or a server dies?

During a match, your neighbour cheers a wicket. Two seconds later you see it on your screen. You're on the same street, watching the same match.

**Predict first:** why would two people next door to each other be at different points in the stream?

One possible reason, the one the lecture gave: they may be on **different CDNs**. (Different buffer levels or a recent stall on one phone can do the same on a single CDN.) **Hotstar spreads viewers across many CDN providers and moves them between providers during the match, based on how each one is performing.**

### Cohorts, not cities

One CDN can't carry a whole country, and in some ISPs or regions a given CDN performs badly or isn't reachable. So Hotstar holds contracts with every major provider, including CDNs run by ISPs, and splits viewers into small **cohorts**. A cohort is not a state or a city. It is grouped by ISP, bandwidth, location, retry counts, packet drops and buffering, so two neighbours on different ISPs can land in different cohorts.

A system the lecture called the **QoS (quality of service) manager** decides which cohort each CDN serves, and watches during the match. If one CDN is overloaded and another underused, it shifts cohorts. The mechanism the lecture described is the playlist poll you already know: the next media playlist a player downloads can carry segment URLs on a different provider. Your player moves from CloudFront to Akamai between two segments, and you never notice. This works only because playlists expire from CDN caches within seconds (see the live unit), so the new URLs reach players quickly. The lecture didn't say how two cohorts get different playlists from a cache; a common approach is to give each cohort its own playlist URL, so cached copies never mix.

For example, suppose CDN 1 can comfortably serve 10 million viewers but is carrying 12 million and buffering is rising, while CDN 2 has spare room. The QoS manager moves cohorts totalling about 2 million viewers to CDN 2. Within one or two playlist reloads, roughly 10 seconds, those players fetch their segments from CDN 2.

```mermaid
flowchart TD
  Q["QoS manager"] -- "watches buffering, errors, load" --> M["Per-cohort metrics"]
  Q -- "assigns" --> A["Cohort A: Jio users, Bangalore"]
  Q -- "assigns" --> B["Cohort B: Airtel users, Bangalore"]
  A -- "playlist URLs on" --> C1["CDN 1"]
  B -- "playlist URLs on" --> C2["CDN 2"]
  C1 -.->|"overloaded, shift A"| C2
```

Different CDNs and different routes can mean slightly different delays, which is one way your neighbour hears the wicket first.

<Board src="/boards/L07/qos-map.jpg" at="3:35:10" caption="The QoS manager's view: India split into small cohorts (coloured dots), each served by some CDN. The green-ringed phone is one viewer whose cohort can be moved to a nearby provider (the pink dot) when its current CDN struggles." />

### Plan for failure by dropping what nobody will miss

The lecture closed with a story from Hotstar. During an IPL match, some backend servers crashed. To replace them, Hotstar repurposed servers that had been building the personalized homepage (each user's posters and rows based on their history). The backup plan, prepared in advance, was to serve one static homepage from the CDN to everyone. During a match people already know what they want, so they went straight to it or used search. According to the lecture, Hotstar's reports showed no complaints about the missing personalization.

**The lesson: rank your features, and decide ahead of time which ones you will degrade or switch off under load.** Preparation for an IPL season starts three to four months before the first ball, with heavy load testing and failure drills.

::: details Check yourself: how does a player switch CDN mid-match without the app restarting?
Through the playlist it already re-downloads every few seconds. The next media playlist simply lists segment URLs on another CDN's domain.
:::

::: details Check yourself: using Session 5's caching ideas, why can a static homepage survive a load that the personalized one could not?
The static page is identical for everyone, so the CDN serves it from cache with no per-user work on your servers. A personalized page must be computed per user on the backend, which is exactly the capacity that was lost.
:::

::: details Check yourself: why group users by ISP rather than only by city?
CDN performance depends heavily on how a CDN connects to each ISP's network. Two users in the same city on different ISPs can get very different results from the same CDN.
:::

<Done id="L07-u9" />

## Interview angle

"Design YouTube", "design Netflix" and "design Hotstar live" are classic prompts. Structure your answer the way this session did:

1. Requirements and the four challenges (size, devices, bandwidth, concurrency).
2. A quick estimate: viewers × bitrate for egress, viewers ÷ segment length for requests.
3. Upload path: upload service, file storage plus metadata DB, queue, transcoding workers, ingester.
4. Playback path: stateless streaming service returns the master playlist path; player does ABR on CDN-served segments over HLS or DASH.
5. Live changes: growing playlist, polling, encoder and transcoder chain, warmed multi-CDN, graceful degradation.

Name concepts first ("object storage, for example S3"), and say early that video bytes never flow through your app servers.

::: details "Why not serve video directly from S3 behind your load balancer?"
Egress volume and distance. Viewers everywhere would pull every byte from one region, paying long round trips and huge transfer cost. A CDN serves each static segment from an edge near the viewer and hits your storage only on a miss.
:::

::: details "Where does the adaptive bitrate logic run?"
In the player. It times each segment download, estimates bandwidth, checks its buffer, and picks the rung for the next segment from the master playlist. The server only serves files, which is why it scales on plain CDNs.
:::

::: details "How do you choose segment length?"
It trades reaction speed and live latency against request count and per-file overhead. Apple's guidance is 6 seconds; 4 to 8 is common. Shorter segments react faster and cut live delay but multiply requests.
:::

::: details "A new episode of a huge show drops at 9 pm. What breaks first, and what do you do?"
CDN misses at launch can stampede the origin. Pre-position or warm the segments on CDNs before 9 pm, spread load across providers, and keep origin capacity for the misses that remain. The transcoding pipeline should have finished hours earlier, since it is asynchronous.
:::

::: details Twist: "Now latency must be under 3 seconds, for live betting or a watch party."
Classic HLS can't do it: with 6 s segments and three segments of safety margin you are 18 s or more behind. Options: Low-Latency HLS (partial segments advertised early, a newer Apple extension), or for sub-second, WebRTC over UDP, which gives up easy CDN caching and costs far more per viewer. State the trade-off: lower latency means less buffering and less cacheability.
:::

## Exam and assignment prep

No assignment had been published for this session when these notes were written; the lecturer said he would try to add coding questions for it. The networking sessions were tested with multiple-correct MCQs, and the HLD sessions so far with small coding problems that simulate a mechanism (a cache, a hash ring). Expect either style, on:

- Why a ladder of versions is stored, and the bound on its storage cost.
- Time-based segments and why they make switching possible.
- Master versus media playlist, what each contains, and what `EXT-X-ENDLIST` means (no more segments, not "recorded").
- Metadata in a relational DB, files in object storage, CDN as a cache.
- Async processing with queues on upload.
- The single change for live streaming, and the delay it causes.
- Back-of-the-envelope egress and request-rate maths.

**Common traps**

- "Store videos in the CDN." A CDN is a cache with TTLs and eviction, not storage.
- "The server picks the quality." In HLS and DASH, the player does.
- "Live can't be cached." Every finished segment is static and heavily shared, so it caches very well.
- Confusing bitrate (bits per second) with frame rate, or containers (MP4, TS) with codecs (H.264).
- Forgetting the ÷ 8 when converting bits to bytes.

**Q1. Select all that are true about the HLS master playlist.**
(a) It lists each available version with its peak bandwidth. (b) It lists every segment URL of the film. (c) It is re-downloaded every few seconds during a live match. (d) It can be served from a CDN.

::: details Answer
**a, d.** Segment URLs are in the media playlist (b), and the media playlist is what live players reload (c). Resolution is usually listed too, but only bandwidth is required.
:::

::: details Q2. A film's top rung is 10 GB and each lower rung is half the one above. What is the most storage the full ladder can need?
20 GB: 10 × (1 + 1/2 + 1/4 + ...) = 2 × 10.
:::

::: details Q3. 10 million viewers average 4 Mbps for a 3-hour match with 4-second segments. Total data delivered, and media playlist requests per second?
10 M × 4 Mbps = 40 Tbps. 40 Tbps × 10,800 s = 432,000 Tb; ÷ 8 = 54,000 TB = **54 PB**. Playlist reloads: 10,000,000 ÷ 4 = **2.5 million per second**.
:::

**Q4. Select all that are true about the upload path.**
(a) The upload request should wait until all resolutions are generated. (b) A message queue decouples the upload service from transcoding. (c) Upscaling a 720p upload to 1080p restores the detail of a native 1080p recording. (d) Video metadata goes in a relational database and the files in object storage.

::: details Answer
**b, d.** Transcoding is asynchronous (a is false). Upscaling makes a bigger picture but can't create detail that wasn't recorded (c is false), which is why platforms cap the ladder at the upload's resolution.
:::

::: details Q5 (code-shaped). Rungs are 365, 1100, 3000 and 7800 kbps. The player measured 4.2 Mbps and keeps a 20 percent safety margin. Which rung does it pick, and what is the rule?
Usable bandwidth = 4,200 × 0.8 = 3,360 kbps. Pick the highest rung at or below that: **3000 kbps**. As code: filter rungs with `bitrate <= measured * 0.8`, take the maximum, and fall back to the lowest rung if none fit.
:::

::: details Q6 (code-shaped). Segments are 6 seconds, named seg0.ts, seg1.ts, and so on. The viewer seeks to 2 minutes 15 seconds. Which file does the player fetch, and at what offset inside it does playback start?
135 s ÷ 6 = 22.5, so index = floor(135 / 6) = **22**, file `seg22.ts`, starting 135 − 22 × 6 = **3 seconds** into it. Same arithmetic at any rung here, because this ladder's segments are time-aligned.
:::

## Go deeper

- [RFC 8216: HTTP Live Streaming](https://www.rfc-editor.org/rfc/rfc8216): the protocol itself. Read sections 4 (playlist tags) and 6.3 (how clients load, reload and pick segments).
- [Apple HLS Authoring Specification](https://developer.apple.com/documentation/http-live-streaming/hls-authoring-specification-for-apple-devices): real-world rules, including the 6-second target, keyframe every 2 seconds, and full bitrate ladders.
- [Netflix Open Connect](https://openconnect.netflix.com/en/): how Netflix runs its own CDN by placing caches inside ISPs and filling them overnight.
- [How Disney+ Hotstar scaled to 60 million concurrent users (ByteByteGo)](https://blog.bytebytego.com/p/how-disney-hotstar-now-jiohotstar): how Hotstar split cacheable from non-cacheable APIs at the CDN and prepared for over 60 million viewers in 2023.

## Cheat sheet

| Idea | Remember |
|---|---|
| Four challenges | Size, device variety, fluctuating bandwidth, concurrency. Throughput is the bottleneck. |
| Bitrate | Bits per second the stream needs. Not frame rate. |
| Ladder | Transcode once into every rung, never on the fly. Only downscale. |
| Storage cost | y + y/2 + y/4 ... = 2y if each rung halves. Real ladders: sum of rung bitrates ÷ top bitrate (Apple's example ladder: about 3.3×, video only). |
| Segments | Cut by time (Apple: 6 s), start on aligned keyframes. 3 Mbps × 6 s = 2.25 MB. |
| ABR | Player measures download speed and picks the next segment's rung. |
| HLS | Master playlist (versions) → media playlist (segment URLs) → `.ts` segments. Plain HTTP. |
| DASH | Same idea, different formats. YouTube in browsers, common on Android. |
| Transport | Reliable delivery: HTTP/1.1 or 2 on TCP, HTTP/3 on QUIC over UDP. |
| Storage | Metadata in a relational DB; files in object storage; CDN is a cache, never the store. |
| Upload | Upload service → queue → transcoding workers → queue → ingester. Async. |
| Live | No `EXT-X-ENDLIST` until the broadcast ends; player re-polls the media playlist, which expires from CDN caches in seconds; starts 3 target durations from the end (12 s at 4 s segments, 18 s at 6 s). |
| Live chain | Cameras → production → encoder (codec) → transcoder → storage → CDN. |
| Codec vs container | H.264, HEVC, AV1 are codecs; MP4, TS are containers. |
| Hotstar maths | 30 M × 3 Mbps = 90 Tbps; × 14,400 s ÷ 8 ≈ 160 PB per match; 5 M playlist req/s. |
| CDN tricks | Warm caches before viewers arrive; many CDNs; QoS manager moves cohorts between them. |
| Failure plan | Rank features; fall back to static versions of optional ones (static homepage). |
