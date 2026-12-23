---
title: "Cheat sheet"
order: 3
---

# Cheat sheet

## Why video is different

| Topic | Remember |
|---|---|
| Four forces | Size (megabytes to hundreds of gigabytes; live has no known end), devices (screen, CPU and GPU, memory, decoders), bandwidth (the plan, then swings while watching), concurrency (a new season, or India vs Pakistan) |
| Throughput | Video adds megabits per second per viewer for hours, so throughput runs out first. A 1 Gbps server feeds about 333 viewers at 3 Mbps |
| Resolution vs bitrate | Resolution is the pixel grid; bitrate is bits per second after compression. One resolution can come at several bitrates: Hotstar's master listed 1920x1080 at 2.36 and 3.94 Mbps peak |
| Measuring bandwidth | Size ÷ time on a download, × 8 for bits. Only the download direction matters. Every segment the player fetches is a measurement |

## The ladder

| Topic | Remember |
|---|---|
| Transcoding | Make each version once, ahead of time, not per request. The set is the ladder; each version is a rung: a resolution, a bitrate and a codec |
| Storage | Halving rungs: at most 2× the top rung. Ratio r: top ÷ (1 − r). A real ladder: sum of rung bitrates ÷ top bitrate. Apple's nine-rung H.264 example is about 3.3×: 7 GB vs 23 GB for a two-hour film |
| Source ceiling | This design never goes above the upload's resolution. Upscaling adds pixels, not detail; YouTube's AI upscaling predicts detail, it doesn't recover it |
| Codec vs container | Codecs (encoder, decoder, format): H.264 (AVC), HEVC, AV1. Containers: MP4, TS. A device needs a decoder for the codec inside, whatever the file's extension |
| Not every rung at once | Ladders per title; costly encodes only once projected watch time justifies them. Live makes every rung as it happens |

## Segments and adaptive bitrate

| Topic | Remember |
|---|---|
| Segment | A few seconds of one rung (the lecturer: chunk), fetchable and decodable alone, starting on a keyframe, with boundaries at the same moments in every rung. Cut by time, never by size |
| Length | Apple: 6 s targets; 4 to 8 common. Shorter: faster start, faster reactions, less live delay, more requests |
| ABR | The player picks each next segment's rung from measured throughput and its buffer. A quality change reaches the screen after the buffered segments play |
| ABR edges | First download: no measurement yet, so a low or configured rung or a default guess (hls.js: a 500 kbps default). A sample needs a download (in the class's rule, a completed one). "At or below" includes a tie; if nothing fits, the lowest rung. Safety factors and climb limits vary by player: follow the problem's rule |
| Buffer | After = max(0, before − download time) + segment length. A download longer than the buffer stalls the screen for the difference. Startup threshold and steady-state target are separate settings, counted in seconds |
| Heartbeats | Telemetry (failures, rebuffering, round-trip time), not the rung choice |

## Playlists

| Topic | Remember |
|---|---|
| Master | The spec's multivariant playlist: one `EXT-X-STREAM-INF` per variant, then its media playlist's address. RFC 8216 requires `BANDWIDTH` (peak, audio included); Apple also requires `AVERAGE-BANDWIDTH`, `CODECS`, `RESOLUTION`, `FRAME-RATE` |
| Media | `EXTINF` duration, then the segment's address, in order. Every `EXTINF`, rounded, ≤ `EXT-X-TARGETDURATION`. A film: `PLAYLIST-TYPE:VOD` and `ENDLIST` |
| Name vs type | Read the tags, not the file name. `.m3u8` is a convention; a `Content-Type` also marks a playlist |
| Switching | Load the other rung's media playlist and add up durations to find the segment covering the point the buffer has reached. Don't match by segment number unless the problem says every rung numbers alike |
| Transport | Reliable delivery: HTTP/1.1 or HTTP/2 over TCP, HTTP/3 over QUIC. A video call drops late frames instead |
| DASH | Same idea with an XML manifest (MPD). JioHotstar's website in Chrome used HLS; its engineers describe DASH on Android. Google documented DASH for YouTube's browser player |
| Inspecting | DevTools Network, Keep log, filter `m3u8` or `mime-type:`. A trace proves what one player fetched at that moment: the class's 4 s segments were an ad's. `Key-Pair-Id` in an address marks a CloudFront signed URL |

## Storage and upload

| Topic | Remember |
|---|---|
| Three stores | Metadata DB (tables read off the screens: account, user, video, user_video, video_audio, video_subtitle). Object storage for bytes, by path. A CDN in front for copies, never the store |
| The slow step | A metadata row by primary key: about 1 ms, so caching it saves almost nothing. Segments from a distant bucket: seconds. S3 scales (at least 11,000 GETs a second per partitioned prefix, more as traffic grows); distance, sustained bandwidth and egress cost don't |
| Upload | Upload service checks auth, permission and metadata; writes the original and a `processing` row; waits for both acks; publishes a small event. Workers transcode up to the source, segment, write |
| Queue | Carries a reference, never the bytes. Shields the creator from the wait and absorbs bursts |
| Three failures | Lost event: outbox or sweep. Job runs twice: a folder per run, recorded in one update. Playlist before segments: segments, media playlists, master, then the row to `ready`, conditionally |

## Live

| Topic | Remember |
|---|---|
| Playlist | No `ENDLIST` until the end. A sliding window; `MEDIA-SEQUENCE` numbers the first segment listed. The packager lists a segment only once it is complete |
| Polling | Players reload the media playlist, not the master: one target duration after the last load began, half that if unchanged. Switching rung: stop reloading the old rung's playlist, reload the new one's, keep your place |
| Position | The number of the next segment needed. Numbers rise by one per segment; last listed = `MEDIA-SEQUENCE` + count − 1. Up to 2<sup>64</sup> − 1: 64-bit integers, unsigned for the full range |
| Falling behind | Each reload, the needed number is listed (fetch), past the end (wait; no download, no new measurement) or before the start (absent from the playlist, so skipped). If behind: left the window = first listed − needed; resuming later than the first listed skips more. Resume at a listed segment by policy: oldest, or nearer the live edge (hls.js) |
| Start | RFC 8216: should not start on a segment beginning less than three target durations from the end: 12 s with 4 s segments, 18 s with 6 s |
| Delay | Start margin + newest segment filling + encode, transcode and package + delivery: roughly 14 to 18 s with 4 s segments. A few seconds needs Low-Latency HLS; under one, usually WebRTC |
| Chain | Cameras, production, encoder, transcoder (every rung, must keep pace: run enough in parallel), packager, CDN, player |

## Scale and CDNs

| Topic | Remember |
|---|---|
| Estimate | 30 M × 3 Mbps = 90 Tbps. × 14,400 s ÷ 8 = 162 PB delivered. 30 M ÷ 6 s = 5 M playlist + 5 M segment requests a second. JioHotstar: 60 to 80 Tbps per live event; 55.2 M peak for IPL 2025 |
| Delivered vs stored | A 9 Mbps ladder for four hours is about 16 GB per feed |
| Cache lifetimes | Segments: days (MediaPackage recommends 14). Playlists: half a segment duration |
| Each tier | Edges merge simultaneous misses; an origin shield leaves about one origin fetch per file per CDN. Per-viewer tokens in the cache key undo both |
| Warming | How many requests before an edge stores a file is a setting. The lecturer: Hotstar sends artificial requests. JioHotstar: a 5% floor keeps every CDN warm |
| Multi-CDN | QoS routing manager: cohorts (ASN, country, state, city, user type), scores from heartbeats with failures weighted most, smoothing (α ≈ 0.6), capacity steering, a cap per step, a 5% floor. Players move by a new playlist, Content Steering or DNS |
| Failure plan | Rank features and decide ahead what to degrade: a static homepage from the CDN, slower scorecards. Scale each service on its own signal: new sessions per minute for login and the watch page; for the homepage, that plus the number watching times a post-match factor |
