---
title: "Where should a streaming platform store its data?"

actors: [{id: player, label: "Player", icon: phone}, lb, app, {id: db, label: "Metadata DB", icon: db}, store, cdn]
focus: store
---

:::: beat
Video 42 is a two-hour film. As in [Why store every film in several qualities?](/sessions/video-streaming/02-quality-ladder), it is kept at 9 qualities, the size of Apple's example ladder: about 23 GB of video. As in [Why cut every film into short pieces?](/sessions/video-streaming/03-cut-into-segments), each quality is cut into 6-second **segments**, short files of video that a player fetches one at a time (the lecturer called them chunks). That is 1,200 segments per quality and 10,800 files for one film, before a single audio track or subtitle file.

The class had just listed the tables a streaming app needs. Then the lecturer asked where all these files go.

::: fig Video 42's segment files
```strip
[1080p] 0 | 1 | 2 | … | 1199
[720p] 0 | 1 | 2 | … | 1199
[360p] 0 | 1 | 2 | … | 1199
> 9 qualities × 1,200 segments = 10,800 files for one film
```
:::

::: predict
Which table would you put these files in? What would one row hold?
:::
::::

## Start from what the screen shows

:::: beat
The lecturer reminded the class that they had designed Netflix's schema in a database course, and asked for five tables. Students named user, video, subtitles, audio and watch progress within seconds. You don't need to remember a schema to do this: read it off the product. Every table answers something a viewer can see.

Two details matter more than the list.

- **Account and user are different things.** One family pays for one account; each person picks their own profile. Watch progress belongs to the profile, so the progress table, `user_video`, links a user (not an account) to a video and stores where they stopped. That row is what drives "Continue watching" on another device; while the film plays, the player tracks the exact position itself, as [How does the player know which piece to fetch next?](/sessions/video-streaming/05-hls-playlists) shows.
- **One subtitle column is not enough.** A film can have subtitles in English, Hindi and Tamil, and audio in several languages. That is one-to-many, so it gets its own tables, `video_subtitle` and `video_audio`, with one row per track.

Everything here is **metadata**: facts about films and viewers. It is small, structured, queried all the time and joined, which is what a relational database is for. Call it the Metadata DB; the lecturer called it the RDBMS.

::: fig What the screen tells you
| On screen, so the data has | Table |
|---|---|
| "Who's watching?" profiles on one subscription: one account, many viewers | `account`, `user` |
| A title page with name, synopsis, cast and director: facts about one film | `video` |
| A progress bar under "Continue watching": a position per viewer per film | `user_video` |
| Audio in Hindi, English or Tamil: many audio tracks per film | `video_audio` |
| Subtitles in English or Hindi: many subtitle files per film | `video_subtitle` |
:::
::::

## Files in object storage, paths in the database

:::: beat
The lecturer put two ways of keeping segments in tables to the class.

1. **A table per quality**: `video_1080p`, `video_720p` and so on. The quality is data, but this design hides it in table names. Adding a rung (one more quality on the ladder) or a codec now means a schema change, and a query across all qualities has to union nine tables.
2. **One table with a row per segment**: video ID, quality, sequence number, type and the bytes. The shape is fine; the bytes are the problem. All 23 GB of video 42 would pass through the database server. Its **buffer pool**, the RAM where it keeps table and index pages so lookups skip the disk, would fill with video instead. Every backup and every replica would copy terabytes. And a CDN cannot fetch from a table, so an app server would have to stream every byte out of the database.

The class's answer was neither. Video files go into **object storage** (the lecturer said file storage, and used Amazon S3 as the example): a service that keeps very large files, called objects, under a key that looks like a path, and returns each one over HTTP by that path. The lecturer compared it to Google Drive: go to the path and the file is there. Video 42's segments might live at `videos/42/540p/seg_0001.ts`, and the `video` row stores where they are.

The lecturer pictured a link per segment in the tables. In practice the list of segments lives in a small text file stored beside them, a playlist, so the row needs only one path per film. The next unit opens those files.

::: fig
<Board src="/boards/L07/cdn-not-storage.jpg" at="1:31:10" caption="The tables grouped as metadata beside the database: user, video, user_video, video_subtitle, video_audio. S3 sits apart for the files, and the student's 'CDN' is crossed out as the answer to where files are stored." />
:::
::::

> Facts about the film go in the database, the film's bytes go in object storage, and a CDN only ever holds copies.

## Why "CDN" is the wrong place to store video

One student answered "CDN" to "where do the files go?". The lecturer called it a red flag in an interview: it suggests you understand neither databases nor CDNs. A CDN is a cache, whether you rent it or build it. Its copies expire when their time to live runs out ([What could go wrong if cached copies just expire?](/sessions/caching-sharding/06-expiry)). It evicts files when space runs short ([What do you throw out when the cache is full?](/sessions/caching-sharding/04-the-cache-is-full-what-do)). It may never store a file nobody requests, while you still pay for the subscription. And a rented CDN sits outside your system. Your source of truth has to be durable storage that you control.

Hold on to the word, though. Ten minutes later "CDN" was exactly the right answer to a different question.

## Find the step that costs seconds

:::: beat
Here is the first design end to end. A request reaches a load balancer, then an app server. The app server checks the login and whether this user may watch this title. It looks up video 42 in the Metadata DB and returns JSON: the title, the text you see when you hover over a poster, and the file paths. Then the player downloads segments straight from the bucket. The lecturer called this extremely slow and asked: what is the **rate-limiting step**?

Students answered that every server has its own rate limits. That is a different idea: a cap on requests per second. The lecturer meant the term from chemistry. A reaction that happens in several steps runs only as fast as its slowest step, so speeding up any other step changes almost nothing. Find that step first.

The lecturer tested one candidate himself: cache the metadata. Look at what that query is: one row by primary key, `WHERE id = 42`. No joins, no subqueries, no aggregates, and no fan-out to several shards. The database answers it from an index, usually from pages already in its buffer pool, typically in around a millisecond, network hop included. The lecturer put the saving from caching it at microseconds or milliseconds.

Now the other step. One 6-second segment at 3 Mbps is 2.25 MB, and a film is 1,200 of them. The lecturer put the bucket "probably somewhere in the USA". Azure measures about [220 ms](https://learn.microsoft.com/en-us/azure/networking/azure-network-latency) per round trip between its South India and US east coast regions, paid before each download starts, and a long path also slows how fast one TCP connection delivers data ([Application layer protocols](/sessions/application-layer/) explains why). Say that path manages 4 Mbps for one viewer: each 6-second segment takes about 4.5 seconds to arrive, so the player barely keeps ahead, and any dip below 3 Mbps starts draining its buffer. That is the step that costs seconds, and the one to remove.

::: fig
```seq
player -> lb: play video 42
lb -> app: play video 42
app -> db: select video 42
db --> app: row, about 1 ms
app --> player: JSON with paths
player -> store: GET seg 1
bad player,store: a long trip for every segment
```
:::
::::

:::: beat
Object storage itself scales. Amazon documents that S3 serves at least [11,000 GET requests per second](https://docs.aws.amazon.com/AmazonS3/latest/userguide/optimizing-performance.html) per partitioned **prefix** (a prefix is the leading part of an object's path, such as `videos/42/`), and S3 adds partitions as traffic grows. What hurts is distance from most viewers, the bandwidth each viewer needs for the length of a film, and **egress**: data sent from the cloud out to the internet is billed per gigabyte. The lecturer put it as "S3 is not optimized for retrieval", which blames the wrong thing.

::: fig
<Board src="/boards/L07/bucket-path.jpg" at="1:39:00" caption="Inside the purple backend: load balancer, app servers, the vid lookup returning metadata from the database, and S3. The green line is the step the lecturer wanted gone: the laptop pulling video straight from S3." />
:::
::::

## Put a CDN in front of the bucket

:::: beat
This is where "CDN" is the right answer. A **content delivery network** is a set of servers in many cities that keeps copies of your files near viewers; the one a viewer talks to is an **edge**. [When is a CDN worth paying for?](/sessions/caching-sharding/02-cdn-worth-it) covers how they work and what they cost. You rent one (Akamai, Cloudflare and Amazon CloudFront were the class's examples), and the bucket becomes its **origin**, the place the CDN fetches from.

The app server now returns CDN addresses. The first viewer in a city to ask for segment 1 misses: the edge fetches it from object storage once, keeps a copy and serves it. Every later viewer nearby gets that copy. Popular films stay warm; a film nobody has watched for months may have been evicted, so its first viewer waits for one fetch from the origin.

The lecturer's other point: a CDN is many servers with its own fault tolerance. When one edge fails, its viewers are sent to another edge. That edge may miss on a few segments and fetch them, but the audience does not fall back on your bucket. Netflix goes further and runs its own CDN, [Open Connect](https://openconnect.netflix.com/en/), with servers placed inside internet providers' networks. The lecturer said CDNs carry more than 80 to 85% of internet traffic and that video, 99.9% of the data Netflix serves, comes from CDNs; those are his figures, given without a source.

::: fig
```seq
player -> app: play video 42
app --> player: paths on the CDN
player -> cdn: GET seg 1
cdn -> store: miss: fetch once
store --> cdn: seg 1
cdn --> player: seg 1, copy kept
note player: next viewer
player -> cdn: GET seg 1
cdn --> player: hit, from nearby
```
:::
::::

The same word, two questions:

| Question | Is "CDN" the answer? | Why |
|---|---|---|
| Where do the video files live? | No | A cache: copies expire, get evicted, may never be stored, and a rented one sits outside your system |
| How do you remove the slow download? | Yes | Copies near viewers; the bucket serves only misses |

The rest of the backend scales the usual way. App servers keep no state about any viewer, so a load balancer can send each request to any of them and you add servers as viewers grow; [WebRTC, scaling and consistent hashing](/sessions/scaling-consistent-hashing/) explains why that tier is the easy one.

::: fold Could viewers just download from the bucket? | S3, egress
For a small audience near the bucket's region, yes. A course site with a few hundred students in one country can serve recordings straight from object storage, or through the cloud provider's own CDN in a few clicks. The bucket will not fall over either: S3 raises its request capacity gradually as traffic grows.

At national scale the numbers change. Every viewer needs about 3 Mbps for two hours, far from the bucket, and every byte is billed as egress. A CDN turns millions of long trips into a few fetches per edge, which is why the class's design puts one in front. How many fetches still reach the origin during an IPL match is worked out in [How much traffic does one IPL match generate?](/sessions/video-streaming/09-ipl-traffic).
:::

::: check An interviewer asks where you'll store the video files, and you say "a CDN". What's wrong with that, and where does a CDN belong in your answer?
A CDN is a cache: copies expire, get evicted when space runs short, may never be stored at all, and a rented CDN sits outside your system. The files belong in object storage you control, with their paths in the Metadata DB. The CDN goes in front of that storage, to serve copies from near the viewer.
:::

::: check Viewers complain about buffering, and a teammate proposes caching the `video` row in Redis. What do you ask first?
Which step is slowest. The row is one primary-key lookup, typically around a millisecond, so caching it saves almost nothing. Buffering comes from downloading megabytes of segments from a distant bucket. Fix delivery first by serving segments from a CDN. A metadata cache may still help the database under heavy load, but it won't stop a single stall.
:::

::: check The product team adds Tamil subtitles to video 42. What changes in each store?
Object storage gets the new subtitle file at a path such as `videos/42/subs/ta.vtt`. The Metadata DB gets one new row in `video_subtitle`: video 42, Tamil, that path. No table changes shape, which is the point of a one-to-many table. Players learn about tracks from the film's master playlist, which the next unit opens, so it gets a Tamil subtitles entry pointing at a small playlist for the new file.
:::
