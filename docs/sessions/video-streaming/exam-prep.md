---
title: "Exam and assignment prep"
order: 2
---

# Exam and assignment prep

## What the assignment tests

The class posted two coding problems. The first plays one viewer's side of a live HLS stream: at each playlist reload, the player decides what to fetch from the CDN and at which rung. It draws on four units:

- The ladder: rungs are bitrates listed from low to high, and each rung has its own media playlist: [Why store every film in several qualities?](/sessions/video-streaming/02-quality-ladder) and [How does the player know which piece to fetch next?](/sessions/video-streaming/05-hls-playlists)
- Choosing a rung from the last completed download, the rule's edges (the first download, an exact tie, no rung fitting) and switching rungs without losing your place: [Why cut every film into short pieces?](/sessions/video-streaming/03-cut-into-segments)
- The sliding window, sequence numbers, and what a player does when the segment it needs isn't listed yet or has already left: [How do you stream a match that hasn't happened yet?](/sessions/video-streaming/08-live-streaming)
- Large numbers, exact comparisons and speed: the coding traps below.

The second problem simulates Raft leader election, which [Replication, CAP and quorums](/sessions/replication-cap-quorums/) teaches in [Who picks the new leader when the old one crashes?](/sessions/replication-cap-quorums/09-new-leader) and [Can a follower that missed a confirmed write become leader?](/sessions/replication-cap-quorums/10-missed-write). Practise it with that session's [Exam and assignment prep](/sessions/replication-cap-quorums/exam-prep).

## Common traps

### Units and arithmetic

- **Bits and bytes.** Bitrates are in bits per second, sizes in bytes. Divide by 8: 3 Mbps for 6 s is 18 Mb, which is 2.25 MB.
- **Big units.** A Tbps is a million Mbps, and a petabyte is a million gigabytes.
- **Delivered bitrate, not line speed.** A viewer on a 100 Mbps line watching a 3 Mbps rung downloads 3 Mbps. Upload speed doesn't enter it at all.
- **Delivered is not stored.** A match delivers petabytes; a 9 Mbps ladder for four hours is about 16 GB per feed.
- **Use the stated length.** Four hours is 14,400 s; the class's board rounded to 14,000.
- **Count requests per kind of file.** Playlist reloads and segment fetches are separate, and separate audio doubles both.
- **The halving series, not Σ 1/n.** 1 + 1/2 + 1/4 + … approaches 2. 1 + 1/2 + 1/3 + 1/4 + … grows forever. The class's board slipped from one to the other.

### Playlists

- **The name doesn't tell you the type.** A master lists rungs (`#EXT-X-STREAM-INF` lines, each followed by another playlist's address). A media playlist lists `#EXTINF` durations, each followed by a segment. The live channel's `master-ap-1080-4.m3u8` was a media playlist.
- **Target duration is a whole-number ceiling.** Every `EXTINF`, rounded to the nearest integer, must be at most `EXT-X-TARGETDURATION`. Shorter segments are fine, and the last one usually is.
- **`EXT-X-ENDLIST` means no segment will ever be added.** A live playlist gets it only when the broadcast ends.
- **`EXT-X-MEDIA-SEQUENCE` is the number of the first segment listed,** not a count of segments.
- **Live players reload the media playlist** of the rung they play, not the master.
- **Reload timing:** after a changed playlist, wait one target duration from when the last load began; after an unchanged one, half a target duration.
- **Starting live:** RFC 8216 says not to start on a segment that begins less than three target durations from the end of the playlist. Players may relax it, so read the question's rule.
- **The last listed number is `MEDIA-SEQUENCE` + count − 1.** Numbers go up by one per segment.
- **Three cases on every reload.** The number you need next is listed (fetch it), past the end (nothing new: wait for the next reload), or before the start (those segments are absent from the current playlist, so this player skips them).
- **No download, no new measurement.** A reload that fetches nothing leaves the last measured throughput in place.
- **Count lost segments by subtraction.** When the number you need is before the start, the first number listed minus the number you needed is how many left the window. A resume rule that starts later than the first listed segment skips more on top.
- **Read the problem's own rules** for where to start, where to resume after a gap, the first rung, the safety factor, any limit on climbing, and whether a tie counts. Real players differ on every one.
- **Switch by time, not by number,** unless the problem states that every rung uses the same numbers. Add up `EXTINF` durations; rungs may number their segments differently. Either way, changing rung never moves your place in the match.

### Who does what

- **The player picks the rung,** not the server. HLS leaves the switching rule to the player; heartbeats are telemetry.
- **A CDN is a cache,** never the place video is stored.
- **The metadata lookup isn't the slow step.** One row by primary key takes about a millisecond; segments from a distant bucket take seconds.
- **A protocol adds no capacity.** "Use HLS" doesn't answer where 90 Tbps comes from.
- **Per-viewer tokens stay out of the cache key,** or every request misses.
- **Codec and container.** H.264, HEVC and AV1 are codecs; MP4 and TS are containers.
- **Bitrate, frame rate and resolution** are three separate numbers. Two rungs can share a resolution at different bitrates.
- **Upscaling adds pixels, not detail.**

### Reading evidence

- **A trace proves what one player fetched at that moment.** The class's 4-second segments belonged to an ad.
- **No `.m3u8` in any name doesn't prove DASH.** Check the response's type, or find the manifest.

### Coding problems

- **64-bit integers.** RFC 8216 lets sequence numbers reach 2<sup>64</sup> − 1, and a difference or a running total can pass 2,147,483,647, the largest 32-bit signed integer. Use `long` in Java or `long long` in C++ (the RFC's full range needs an unsigned 64-bit type). Python's integers never overflow, so code that works there can break when ported.
- **Compare exactly when a tie counts.** In floating point, 0.7 × 90 comes out as 62.99999999999999, so the test `63 <= 0.7 * 90` says no to a value that is exactly 70% of 90. Multiply across and compare integers instead: 63 × 10 ≤ 7 × 90. Check that the products still fit in 64 bits.
- **Search a long sorted list, don't scan it.** Binary search finds a value in a sorted list of n in O(log n) steps, where a scan takes O(n), and a scan repeated at every step of a long input multiplies the two. Learn your language's library version and what it returns when nothing qualifies: `lower_bound` and `upper_bound` in C++, `bisect` in Python, `TreeSet` in Java.
- **Keep each step's work to what the step touches.** Work that grows with the whole input, repeated at every step, is what makes a correct program too slow.

## Practice questions

**1. Viewers per server.** An edge server has a 100 Gbps link, and viewers average 4 Mbps. At most how many can it feed? How much does one of them download over a two-hour film?

::: details Answer
100,000 Mbps ÷ 4 Mbps = **25,000 viewers**, before the server does any other work. One viewer: 4 × 7,200 ÷ 8 = 3,600 MB, about **3.6 GB**.
:::

**2. Measure it.** A player downloads a 3 MB segment in 1.5 seconds. What throughput did it measure? A teammate's code reports 2 Mbps. What went wrong, and what would the player do with that number?

::: details Answer
3 MB is 24 megabits, and 24 ÷ 1.5 = **16 Mbps**. The teammate divided megabytes by seconds, 2 MB a second, and labelled it Mbps. Off by a factor of 8, the player would believe the connection carries 2 Mbps and pick a needlessly blurry rung.
:::

**3. A bound on the ladder.** A catalogue's 4K versions take 600 TB. Each lower rung is a quarter the size of the one above. At most how much does the whole ladder take?

::: details Answer
600 × (1 + 1/4 + 1/16 + …) = 600 ÷ (1 − 1/4) = **800 TB**. A ratio of r below 1 bounds the ladder at the top size ÷ (1 − r).
:::

**4. A real ladder.** A ladder's bitrates are 0.5, 1, 2, 4 and 8 Mbps. How much do the top rung and the whole ladder take for a 90-minute film, and how does that compare with the halving bound?

::: details Answer
90 minutes is 5,400 s.

- Top rung: 8 Mbps × 5,400 s ÷ 8 = 5,400 MB, about **5.4 GB**.
- Whole ladder: the bitrates add to 15.5 Mbps, so 15.5 × 5,400 ÷ 8 = 10,462.5 MB, about **10.5 GB**.

15.5 ÷ 8 is about 1.94 times the top rung, just under the bound of 2, because a halving ladder with only five rungs stops short of the infinite sum.
:::

**5. MCQ: Which does this session's design rely on so a player can change rung at any segment boundary?**

(a) every rung's segments have the same size in bytes\
(b) every segment starts with a keyframe\
(c) segment boundaries fall at the same moments in every rung\
(d) segments are numbered identically in every rung

::: details Answer
(b) and (c). A keyframe lets a segment decode without the one before it, and aligned boundaries let the next segment come from any rung without a jump. Byte sizes differ by design (a). Numbering (d) isn't relied on: the player finds the segment by playback time, as RFC 8216 tells players to. Some streams, and many exercises, do number every rung identically; this design just doesn't depend on it.
:::

**6. Simulate the player.** Rules:

- Segments are 6 s. Rungs are 1, 2.5 and 5 Mbps, so a segment is 6, 15 or 30 megabits.
- Before each download, the player takes the throughput measured on the previous download and finds the highest rung at or below 75% of it. If that is lower than the current rung, it drops to it; if higher, it climbs one rung only.
- Buffer after a download = (buffer before − download time) + 6 s. If the download takes longer than the buffer held, the bracket counts as 0 and the difference is a stall.
- It starts on 5 Mbps with 8 s buffered, and the previous measurement was 10 Mbps.

Throughput during downloads 1 to 5 is 10, 2, 2, 12 and 12 Mbps. For each download, give the rung, the download time and the buffer after. How long does the screen freeze in total?

::: details Answer
| # | Chosen from | Rung | Download | Buffer after |
|---|---|---|---|---|
| 1 | 10 Mbps: 75% is 7.5 | 5 Mbps | 30 ÷ 10 = 3 s | 8 − 3 + 6 = 11 s |
| 2 | 10 Mbps | 5 Mbps | 30 ÷ 2 = 15 s | stall 4 s, then 0 + 6 = 6 s |
| 3 | 2 Mbps: 75% is 1.5 | 1 Mbps, down two | 6 ÷ 2 = 3 s | 6 − 3 + 6 = 9 s |
| 4 | 2 Mbps | 1 Mbps | 6 ÷ 12 = 0.5 s | 9 − 0.5 + 6 = 14.5 s |
| 5 | 12 Mbps: 75% is 9 | 2.5 Mbps, up one | 15 ÷ 12 = 1.25 s | 14.5 − 1.25 + 6 = 19.25 s |

The screen freezes once, for **4 s**, on download 2: the player chose from a measurement taken before the connection fell. Download 5 could afford 5 Mbps but climbs only one rung.
:::

**7. MCQ: Select all that are true for this session's design.**

(a) Segment files belong in object storage, addressed by path.\
(b) Video 42's row in the Metadata DB says where its master playlist is.\
(c) The CDN keeps the durable copy of every segment.\
(d) Adding Tamil subtitles to a film adds a column to the `video` table.\
(e) Caching the `video` row in Redis is the first fix for buffering.

::: details Answer
(a) and (b). A CDN is a cache: copies expire, get evicted and may never be stored (c). Subtitles are one-to-many, so a new language is one new row in `video_subtitle`, plus the file in object storage (d). The row is one primary-key lookup, about a millisecond; buffering comes from downloading segments from far away (e).
:::

**8. The slow step.** A viewer watches a 3 Mbps rung in 6-second segments, straight from a distant bucket. That path sustains 2.5 Mbps for this viewer. How long does each segment take to download, and what happens to a 12-second buffer? What changes if a nearby CDN edge delivers 20 Mbps?

::: details Answer
A segment is 3 × 6 = 18 Mb, 2.25 MB. At 2.5 Mbps it takes **7.2 s** but adds only 6 s of video, so the buffer shrinks by 1.2 s per segment: 10.8, 9.6, 8.4, 7.2, then 6 s. The sixth download needs 7.2 s with only 6 s buffered, so the screen **freezes for 1.2 s, about 42 s in**, and again on every segment after that, unless the player drops a rung. A stall becomes certain as soon as the buffer holds less than one download time, long before it reaches zero, though the screen keeps playing until the buffer runs dry. From the edge, 18 ÷ 20 = **0.9 s** per segment, and the buffer grows by 5.1 s each time.
:::

**9. Find the segment.** A media playlist lists `seg_0.ts` to `seg_9.ts` with `EXTINF` durations 6.0, 6.0, 6.0, 4.5, then 6.0 for the rest. The viewer seeks to 0:29. Which segment does the player fetch, and how far into it does playback start? What does floor(29 ÷ 6) give, and why is it wrong?

::: details Answer
Running totals: 6, 12, 18, 22.5, 28.5, 34.5. So `seg_5.ts` covers 28.5 to 34.5 s, and playback starts **0.5 s** into it.

floor(29 ÷ 6) = 4 points at `seg_4.ts`, which ends at 28.5 s. Dividing works only if every earlier segment has exactly the same length. Add up the durations instead, and do the same on the other rung's playlist when switching.
:::

**10. MCQ: A media playlist's `EXTINF` durations are 5.96, 6.0, 6.49 and 3.2. Which values of `EXT-X-TARGETDURATION` are valid?**

(a) 5\
(b) 6\
(c) 7\
(d) 6.49

::: details Answer
(b) and (c). Rounded to the nearest integer, the durations are 6, 6, 6 and 3, so the target must be a whole number of at least 6. 6 is the usual choice. (a) is too small, and (d) isn't a whole number.
:::

**11. MCQ: Select all that are true.**

(a) In HLS, the server picks the rung of each segment.\
(b) RFC 8216 specifies how a player should choose between rungs.\
(c) HLS can run over HTTP/3.\
(d) MP4 is a codec.\
(e) Two entries in one master playlist can both be 1920x1080.

::: details Answer
(c) and (e). The player picks (a); RFC 8216 says switching algorithms are beyond its scope (b). HLS is plain HTTP, and HTTP/3 runs over QUIC, which still resends lost data (c). MP4 is a container (d). Hotstar's master listed 1920x1080 at two bitrates (e).
:::

**12. MCQ: You record a trace on a streaming site. Select all that are true.**

(a) A response that starts with `#EXTM3U` and lists `#EXTINF` lines, each followed by a file, is a media playlist.\
(b) If no request's name ends in `.m3u8`, the site uses DASH.\
(c) The segment durations in the trace are what the platform uses for all its content.\
(d) A `Key-Pair-Id` parameter in a segment's address points to Amazon CloudFront signed URLs.\
(e) `h2` in the Protocol column means those files came over HTTP/2, on TCP.

::: details Answer
(a), (d) and (e). A playlist can have any name if the server sends the right `Content-Type`, so filter by `mime-type:` and look for an MPD before concluding DASH (b). A trace shows what one player fetched for whatever was playing then: the class's 4-second segments belonged to an ad (c).
:::

**13. MCQ: Select all that are true about the upload path in this session's design.**

(a) The upload request waits until every rung is made.\
(b) The queue message carries the video's ID or path, not its bytes.\
(c) The row turns `ready` before the master playlist is written.\
(d) A worker that crashes mid-job may have its job redone by another worker, so a redo must be safe.\
(e) Upscaling a 720p upload to 1080p restores the detail of a native 1080p recording.

::: details Answer
(b) and (d). Transcoding is asynchronous (a). The row turns `ready` last, after every file the playlists name exists (c). Upscaling makes a bigger picture but can't create detail the camera never recorded (e).
:::

**14. MCQ: A file named `master-720.m3u8` contains this. Select all that are true.**

```text
#EXTM3U
#EXT-X-VERSION:3
#EXT-X-TARGETDURATION:4
#EXT-X-MEDIA-SEQUENCE:250
#EXTINF:4.0,
live-720-250.ts
#EXTINF:4.0,
live-720-251.ts
#EXTINF:4.0,
live-720-252.ts
```

(a) It is a master playlist.\
(b) A player will reload it during playback.\
(c) The first segment it lists is number 250.\
(d) The broadcast has ended.\
(e) It lists 12 seconds of video.

::: details Answer
(b), (c) and (e). It lists `EXTINF` durations and segments, so it is a media playlist whatever its name (a is false). It has no `EXT-X-ENDLIST`, so more segments are coming and players keep reloading it (d is false). Three segments of 4 s make 12 s.
:::

**15. Reload and start.** A live media playlist has `EXT-X-TARGETDURATION:6`. A player begins its first load at t = 0. When may it begin the next load? That load finds nothing new: when may it try again, measured from when that load began? The first load listed segments 0 to 4, each 6 s. Following RFC 8216's start rule, which is the latest segment it should start playing from?

::: details Answer
- Next load: **t = 6**, one target duration after the previous load began.
- After the unchanged load: half a target duration later, **t = 9**.
- The listed video ends at 30 s, and three target durations is 18 s. Segment 2 starts at 12 s, exactly 18 s from the end, so it is allowed. Segment 3 starts 12 s from the end, too close. The latest start is **segment 2**.
:::

**16. Keeping pace.** For a live match, one transcoder needs 9 s of work for every 6 s segment. How far behind is it after 10 segments? How many transcoders working on alternate segments keep up, and does that remove the 9 s?

::: details Answer
It falls 3 s further behind per segment, so **30 s** after 10 segments, and the gap keeps growing. **Two** transcoders finish 12 s of footage every 9 s, faster than it arrives, so the backlog stops growing. Each segment still takes 9 s, which stays in the delay; only a faster encode removes that.
:::

**17. A final's traffic.** 40 million viewers watch for 3.5 hours at an average delivered 2.5 Mbps, audio included. Segments are 4 s, and audio is a separate stream, so every 4 s each player reloads two media playlists and fetches two segments. Find the bandwidth, the data delivered and the requests per second. How much is stored for one feed if its ladder totals 8 Mbps?

::: details Answer
- Bandwidth: 40 M × 2.5 Mbps = **100 Tbps**.
- Delivered: 3.5 hours is 12,600 s. 100 Tbps × 12,600 s = 1,260,000 Tb; ÷ 8 = 157,500 TB = **157.5 PB**.
- Requests: 4 per player per 4 s, so 40 M × 4 ÷ 4 = **40 million a second**: 20 M playlist reloads and 20 M segment fetches.
- Stored: 8 Mbps × 12,600 s ÷ 8 = 12,600 MB, about **12.6 GB**. Viewers download the same bytes over and over.
:::

**18. MCQ: Which are sensible for a live HLS stream with 4-second segments?**

(a) let CDNs keep each segment for 14 days\
(b) let CDNs keep the media playlist for 2 seconds\
(c) let CDNs keep the media playlist for 60 seconds\
(d) include each viewer's token in the segment's cache key

::: details Answer
(a) and (b), AWS MediaPackage's own recommendations. A finished segment never changes, so it can stay for days. A playlist gains a segment every 4 s, so it gets half a segment duration. At 60 seconds (c), players keep getting an old list, play what it names, then stall. Per-viewer keys (d) make every request a miss.
:::

**19. Fetches reaching the origin.** Three CDNs share a match: 50 edges each, 6 rungs, 4-second segments. Every edge has viewers on every rung and merges simultaneous misses perfectly. How many segment fetches a second reach the origin if every edge goes straight to it, and with one origin shield per CDN? What if 20 million viewers each carry a token that is part of the cache key?

::: details Answer
- Straight to the origin: 50 edges × 6 rungs × 3 CDNs ÷ 4 s = **225 a second**.
- One shield per CDN: 6 × 3 ÷ 4 = **4.5 a second**.
- Tokens in the key: every request is unique, so nothing merges and nothing hits. Each viewer fetches one segment per 4 s: 20 M ÷ 4 = **5 million a second** at the origin.
:::

**20. One step of smoothing.** A routing system smooths each CDN's score with new = 0.6 × raw + 0.4 × previous. A CDN's smoothed score is 80. The next three raw scores are 20, 20 and 80. Give the smoothed score after each. If traffic moves away when the smoothed score falls below 40, in which window does that first happen?

::: details Answer
- Window 1: 0.6 × 20 + 0.4 × 80 = 12 + 32 = **44**.
- Window 2: 0.6 × 20 + 0.4 × 44 = 12 + 17.6 = **29.6**.
- Window 3: 0.6 × 80 + 0.4 × 29.6 = 48 + 11.84 = **59.84**.

It first acts in **window 2**. One bad reading alone wasn't enough; two in a row were. Unsmoothed, the first 20 would have moved traffic at once.
:::

**21. MCQ: A cohort must move from CDN 1 to CDN 2 mid-match. Select all that are true.**

(a) Under the lecturer's model, the next playlist can change segments it already listed to point at CDN 2.\
(b) Under the lecturer's model, the cohort needs a playlist cache key of its own, such as its own playlist URL.\
(c) With Content Steering, a player whose pathway fails on every rung moves to the next pathway without waiting for the server.\
(d) With DNS weights, players with open connections move at once.\
(e) JioHotstar's post says which of these methods it uses.

::: details Answer
(b) and (c). A live playlist may only add segments at the end, drop them from the front or end the stream, so listed addresses keep pointing at CDN 1 (a). DNS changes reach players only as cached answers expire, and open connections keep being used (d). The post describes how the weights are decided, not how players are moved (e).
:::

**22. Follow a live player.** A smart TV in a hotel room plays a live concert in 4 s segments. Its player's rules:

- Rungs are 365, 900, 1,800 and 4,500 kbps.
- On its first reload it starts at the third segment from the end of the window.
- On each reload it fetches at most one segment: the one it needs next, if it is listed.
- Every rung numbers its segments the same way, so changing rung keeps the same number.
- It picks the highest rung at or below 75% of the throughput measured on its last completed download. Before any download it assumes 1,500 kbps. If no rung fits, it takes the lowest.
- If the segment it needs has left the window, it counts how many it lost and resumes at the third segment from the end.

Reload 7 comes after the hotel's Wi-Fi dropped for about a minute.

| Reload | `MEDIA-SEQUENCE` | Segments listed | Download throughput, if any (kbps) |
|---|---|---|---|
| 1 | 5,210 | 6 | 2,000 |
| 2 | 5,210 | 6 | 2,400 |
| 3 | 5,211 | 6 | 600 |
| 4 | 5,211 | 6 | 6,400 |
| 5 | 5,212 | 6 | 400 |
| 6 | 5,212 | 6 | 3,000 |
| 7 | 5,230 | 6 | 2,000 |
| 8 | 5,231 | 6 | 1,500 |

For each reload, give the segment and rung it fetches, or why it fetches nothing. How many seconds of the concert does the guest never see, and how many of those segments had left the window?

::: details Answer
Each window ends at `MEDIA-SEQUENCE` + 6 − 1.

| Reload | Window | Position | 75% of last measurement | Result |
|---|---|---|---|---|
| 1 | 5,210 to 5,215 | starts at 5,213 | 75% of the assumed 1,500 = 1,125 | 5,213 at 900 |
| 2 | 5,210 to 5,215 | 5,214 | 75% of 2,000 = 1,500 | 5,214 at 900 |
| 3 | 5,211 to 5,216 | 5,215 | 75% of 2,400 = 1,800 | 5,215 at 1,800: a tie counts |
| 4 | 5,211 to 5,216 | 5,216 | 75% of 600 = 450 | 5,216 at 365 |
| 5 | 5,212 to 5,217 | 5,217 | 75% of 6,400 = 4,800 | 5,217 at 4,500 |
| 6 | 5,212 to 5,217 | 5,218 | | nothing: 5,218 is past the end. With no download, 3,000 measures nothing and 400 stays the last measurement |
| 7 | 5,230 to 5,235 | 5,218 | 75% of 400 = 300 | 5,218 to 5,229 have left the window: 5,230 − 5,218 = **12**. It resumes at 5,233, at 365: nothing fits, so the lowest |
| 8 | 5,231 to 5,236 | 5,234 | 75% of 2,000 = 1,500 | 5,234 at 900 |

The guest never sees 5,218 to 5,232: 15 segments, **60 s**. Only 12 had left the window. The other 3, 5,230 to 5,232, were still listed; the resume rule skipped them to sit closer to live. None of the rung changes moved the player's place in the concert.
:::
