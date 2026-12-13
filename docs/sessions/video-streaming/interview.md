---
title: "Interview angle"
order: 1
---

# Interview angle

"Design YouTube", "design Netflix" and "design Hotstar for an IPL final" are classic prompts. Say these out loud without being asked:

1. **The problems before any solution.** Size, devices, bandwidth and concurrency. With video, throughput runs out before request capacity does.
2. **A quick estimate.** Viewers × average delivered bitrate gives bandwidth; viewers ÷ segment length gives requests per second, per kind of file.
3. **Two paths.** Upload: an upload service, object storage plus a metadata database, a queue and transcoding workers. Playback: stateless app servers hand out a playlist address, and the player fetches everything else from a CDN.
4. **Who decides what.** The player picks the quality of each next segment. Servers check access, hand out the playlist and collect telemetry.
5. **What breaks, and what you switch off.** Name the failure modes of the upload pipeline, and which features you degrade first under load.

Name the concept, then the product: "a message queue, for example Kafka", "object storage such as S3".

::: details "Where will you store the videos?"
**The bytes in object storage, facts about them in a relational database, and copies in a CDN in front.**

- **Not "a CDN".** The lecturer called that answer a red flag. A CDN is a cache: copies expire, get evicted, may never be stored at all, and the service sits outside your system.
- **Not database rows.** Every byte would pass through the database server, fill its memory, and be copied by every backup and replica. And a CDN can't fetch from a table.
- **Object storage** keeps each file under a path, like `videos/42/540p/seg_0001.ts`, and returns it over plain HTTP, so a CDN can fill from it.
- **The metadata tables come from what the screens show:** accounts and the profiles under them, films, watch progress per profile (`user_video`), and one row per audio or subtitle track (`video_audio`, `video_subtitle`).
:::

::: details "Why not serve video straight from S3 behind your load balancer?"
**The bucket scales. Distance, sustained bandwidth and the bill for data sent out don't.**

- **Find the slow step first.** The metadata lookup is one row by primary key, about a millisecond, so caching it saves almost nothing. The segment downloads are what cost seconds.
- **The request rate isn't the problem.** AWS documents at least 11,000 GET requests a second per partitioned prefix (the leading part of an object's path), and S3 adds partitions as traffic grows.
- **Every viewer needs about 3 Mbps for two hours,** often from a bucket on another continent. A round trip of about 220 ms between India and the US east coast comes before every download.
- **Data leaving the cloud is billed** per gigabyte, for every viewer, for the whole film.
- **A CDN serves each segment from an edge near the viewer** and reaches the bucket only on a miss.
- **For a few hundred viewers in one country,** serving straight from the bucket is fine. Say what scale changes your answer.
:::

::: details "How does a TV switch from 480p to 4K mid-film without restarting?"
**Every quality is cut into short segments that line up in time, and the player picks the quality of each next segment.**

- **Cut by time, not by size.** Equal 2 MB pieces cover 2 s at 8 Mbps and 8 s at 2 Mbps, so the timelines drift apart after one piece.
- **Each segment starts with a keyframe,** a frame that decodes with no earlier one, so it plays on its own.
- **The player decides.** It measures every download and sees its own buffer. HLS leaves the switching rule to the player, and asking a server would add a round trip for facts the player already has.
- **It switches by playback time:** load the other quality's playlist, add up durations to find the segment covering the point its buffer has reached, so it doesn't fetch seconds it already holds. Segment numbers may differ between qualities.
- **The picture sharpens a few seconds late,** once the segments already buffered have played.
:::

::: details "Video calls use UDP. Why not stream films over UDP?"
**A film must reach every viewer complete and in order; a call must arrive now.**

- **With plain UDP, a lost packet stays lost.** Two viewers with perfect connections could miss different lines of dialogue and see different films.
- **So HLS runs on HTTP:** HTTP/1.1 and HTTP/2 over TCP, or HTTP/3 over QUIC, which travels in UDP packets but resends lost data itself.
- **Reliable delivery guarantees the bytes, not their timing.** The buffer covers that: with 18 seconds already downloaded, a resend that takes 200 ms never shows on screen.
- **A call is the opposite case.** A frame that arrives after its moment is useless, so dropping it beats waiting for it.
:::

::: details "Storing every film at nine qualities must cost a fortune. How much extra?"
**A small multiple of the top quality, not 10 or 100 times.**

- **If each quality is half the size of the one above,** the total is at most twice the top one: y + y/2 + y/4 + … = 2y.
- **For a real ladder,** divide the sum of its bitrates by the top bitrate. Apple's example H.264 ladder comes to about 3.3: a two-hour film takes about 7 GB at 1080p alone and 23 GB with all nine.
- **Extra audio tracks, a second codec and the kept original** add more.
- **Making each version once is still far cheaper** than converting on every request, because thousands of viewers want the same version.
- **Platforms tune it:** a ladder per title, and expensive encodes only once a video's projected watch time justifies them.
:::

::: details "Walk me through what happens when a creator uploads a video."
**The creator waits only until the original is saved and the job is queued; workers make every quality later.**

- **The upload service** checks who you are, whether you may upload, and the title and other metadata.
- **It writes the original to object storage and a row in state `processing`,** waits for both to confirm, then publishes a small event such as "video 42 uploaded" and answers the creator.
- **The event carries a reference, never the bytes.** Kafka's default limit is about 1 MB per batch; the original is gigabytes.
- **Transcoding workers** take events, look the video up, fetch the original, make every quality up to the source's resolution, cut segments and write them back.
- **A pre-signed URL** lets the app upload straight to the bucket, so the bytes skip the upload servers. Then check the object exists before writing the row.
- **The queue absorbs bursts:** uploads keep working when workers fall behind, and viewers of existing videos notice nothing.
:::

::: details "What can go wrong in that pipeline?"
**The event is never published, a job runs twice, or a playlist goes out before its segments exist.**

- **Lost event:** the service crashes after both writes but before publishing, and the video sits in `processing` forever. Write a job row in the same transaction and publish from it (an outbox), or sweep for videos stuck too long.
- **Job runs twice:** a worker crashes before acknowledging its message, so another worker redoes it. Give each run its own folder, and record only a finished run's folder in the video's row, in one update.
- **Playlist before segments:** write segments, then each quality's playlist, then the master, and flip the row to `ready` last, only if it still says `processing`. App servers hand out paths only for `ready` rows.
:::

::: details "How long should each segment be?"
**Long enough to keep request counts down, short enough to react fast and keep live delay low.**

- **Apple recommends 6 seconds;** 4 to 8 is common.
- **Shorter** means a faster start, quicker reactions to a dip, and less delay behind a live match. A live player should start at least three target durations (the longest a segment may be) from the end of the playlist: 12 s with 4 s segments, 18 s with 6 s.
- **Shorter also means more requests:** 30 million viewers on 4 s segments send 7.5 million playlist reloads and 7.5 million segment requests a second. And Apple requires every segment to start with a keyframe, so segments shorter than the encoder's keyframe spacing force extra keyframes, which compress less well.
:::

::: details "What changes when the video is a live match?"
**The playlist is never finished, so players keep reloading it, and everything upstream has a deadline.**

- **No end tag until the match ends.** The packager appends each segment once it is complete; old ones drop off the top, and a sequence number tells the player where the window starts.
- **Players poll** the playlist of the quality they are playing: again one target duration after the last load began, or half that if nothing changed.
- **Delay adds up:** the start margin, the newest segment filling, encoding and packaging, delivery. That is roughly 14 to 18 s with 4 s segments, so 10 to 20 s behind the stadium is the right size.
- **The transcoder must keep pace.** If it needs 8 s of work per 6 s segment, it falls further behind every segment. Run enough in parallel.
- **Caching still works.** A finished segment never changes and can be cached for days; only the playlist needs a lifetime of a few seconds.
:::

::: details "Estimate the traffic for an IPL match."
**30 million × 3 Mbps is 90 Tbps; with 6 s segments, about 5 million playlist and 5 million segment requests a second.**

- **3 Mbps is the average bitrate viewers actually download,** not their line speed. A 100 Mbps line watching a 3 Mbps quality downloads 3 Mbps.
- **A 4-hour match delivers** 90 Tbps × 14,400 s ÷ 8 = 162 PB. JioHotstar's engineers say a live event needs 60 to 80 Tbps, the same size.
- **Delivered is not stored.** A full ladder of about 9 Mbps is about 16 GB for four hours. Viewers download those bytes over and over.
- **"Use HLS" is not an answer to capacity.** A protocol coordinates; it adds no bandwidth. CDNs do.
:::

::: details "A huge match starts at 7:30 pm. How do you stop the origin melting?"
**Make every viewer's request for a segment look the same to the cache, merge misses at every tier, and keep every CDN warm.**

- **One cache key per segment.** Check per-viewer tokens at the edge and keep them out of the key, or every request misses and goes to the origin.
- **Merge simultaneous misses.** An edge sends one request upstream when thousands ask for a new segment at once, and an origin shield in front of the origin cuts its load to about one fetch per file per CDN.
- **Right lifetimes:** segments for days, playlists for half a segment duration.
- **Warm the caches.** How many requests an edge needs before it keeps a file is a setting. The lecturer described Hotstar sending artificial requests so edges hold each segment early. JioHotstar's engineers keep at least about 5% of traffic on every working CDN to keep its caches warm.
- **Scale the homepage for the start and the end.** JioHotstar saw homepage traffic jump 300 to 400% as a match began and 200 to 300% at the end of an innings or match. The number watching was the wrong signal, so they scale it on the rate of new sessions plus the number watching times a post-match factor.
:::

::: details "One CDN starts failing for viewers on one internet provider. What happens?"
**Move that group's traffic to other CDNs a step at a time, driven by what players report.**

- **Groups, not individuals.** JioHotstar's QoS routing manager groups viewers into cohorts by network (ASN), country, state, city and user type.
- **Scores from heartbeats.** Playback failures, rebuffering and round-trip time per cohort and CDN, with failures weighted most.
- **Brakes,** so one bad minute can't swing everyone: a moving average, a cap on how much share can move per step, capacity limits per CDN, and a 5% floor so a CDN can take load back at once.
- **How a player actually moves** is a separate choice: a new playlist listing new segments on another CDN, HLS Content Steering, or DNS weights. JioHotstar's post doesn't say which it uses.
:::

::: details "Your backend servers crash during the final. What do you do?"
**Keep the video playing and degrade everything else, in an order decided before the match.**

- **Rank features ahead of time.** JioHotstar's engineers put it as "The video must play!" They slowed scorecard refreshes at the peak and list graceful degradation among their techniques.
- **The lecturer's story:** Hotstar moved servers that built personalized homepages to replace the crashed ones, and served one static homepage from the CDN. Treat the details as his account.
- **Prepare and watch.** The lecturer said load and failure testing starts three to four months before the season. During it, JioHotstar runs automated checks on every stream.
:::

::: details Twist: "Now latency must be under 3 seconds, for a watch party or live betting."
**Ordinary HLS can't do it. Low-Latency HLS gets close; under a second usually means WebRTC. Both cost more.**

- **Why ordinary HLS is slow:** with 6 s segments the start margin alone is 18 s, before the newest segment fills. Even 2 s segments leave about 8 to 10 s.
- **Low-Latency HLS** publishes parts of a segment, such as 200 ms each, before the whole segment is done, and the server holds a playlist request until the next part exists. Apple says this brings latency into the range of television broadcasts.
- **WebRTC** drops segments altogether and sends media over UDP as video calls do. It reaches under a second, but every viewer needs a live connection to a media server, so a plain CDN cache no longer serves them.
- **State the trade-off:** lower latency means a shallower buffer, so more stalls on weak networks, and fewer shared copies to cache.
:::
