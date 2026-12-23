---
title: "What happens between upload and ready to stream?"

actors: [{id: creator, label: "Creator", icon: user}, {id: upload, label: "Upload service", icon: app}, {id: db, label: "Metadata DB", icon: db}, store, queue, transcoder]
focus: queue
---

:::: beat
A creator uploads video 42, a two-hour film in 1080p, about 8 GB. In the simplest design, the upload request stays open while the same server makes all nine rungs of the ladder, from 1080p down to 416 × 234, cuts each rung into 6-second **segments** (short files that each hold a few seconds of video, which the lecturer called chunks) and writes 10,800 files. A **rung** is one version of the video at a set resolution and bitrate, as in [Why store every film in several qualities?](/sessions/video-streaming/02-quality-ladder). The creator watches a progress bar for hours, and the upload server spends those hours on one video.

::: fig
```seq
creator -> upload: 8 GB, 1080p
upload -> store: save original
upload -> upload: make all nine rungs
upload -> store: write 10,800 segments
bad creator: waiting
upload --> creator: done, hours later
```
:::

::: predict
Which of those steps does the creator actually need to wait for?
:::
::::

## Two services for two kinds of traffic

The class split the platform in two. Creators reach an **upload service**, which the lecturer called the ingestion service. Viewers reach the app servers, which the class called the streaming or consumption service. They scale apart. On YouTube, TikTok or Instagram every user may upload, so the upload service needs its own load balancer and many servers, but its work is writes. Playback is millions of reads. Stateless servers are covered in [WebRTC, scaling and consistent hashing](/sessions/scaling-consistent-hashing/), and load balancers in full in the three sessions that start with [DNS as a load balancer](/sessions/dns-load-balancing/).

The upload service has a narrow job. It checks who you are, whether you may upload, and whether the title, description and other metadata are valid. Some policy checks run later in the background, which is why a platform can reject a video 5 or 30 minutes after accepting it. Then it stores two things:

- the original file in **object storage** (the lecturer said file storage, for example S3), at a path such as `originals/42.mp4`;
- a row in the **Metadata DB** (the lecturer's RDBMS), split across machines because there is a lot of it, as in [How do you split a database that outgrew one machine?](/sessions/caching-sharding/09-split-by-what)

The upload path needs no cache. Ingestion is inserts: the creator doesn't keep reading the same rows back, so nothing is hot.

Then the lecturer asked: make the other rungs while the creator waits, or later? A student answered: "Just one upload, one copy, and once that's done, say done, and async makes copies."

> The creator waits only until the original is saved and the job is queued; every rung is made later by workers that take jobs from the queue.

## Trace video 42 through the upload

:::: beat
A **message queue** is a durable waiting list: one service appends a short message, and workers take messages off when they are free. The lecturer's example product was Kafka.

The upload service writes the original and the row, waits for both **acknowledgements** (acks: each store's reply that the write is safe), then publishes one event and answers the creator. The row starts in state `processing`.

::: fig
```seq
creator -> upload: video 42, 1080p
upload -> store: put originals/42.mp4
store --> upload: ack
upload -> db: insert 42, processing
db --> upload: ack
upload -> queue: video 42 uploaded
upload --> creator: processing
```
:::
::::

The event is tiny, for example `{"event": "uploaded", "video": 42}`. It carries a reference, never the video. Kafka's default limit for one batch of messages on a topic is about 1 MB ([`max.message.bytes`](https://kafka.apache.org/43/configuration/topic-configs/)). The original is 8 GB and already safe in object storage, so the message only says which video to look up.

The lecturer gave two reasons to make the rungs asynchronously, and the queue adds a third:

- **The creator's wait.** Done synchronously, uploading feels like it takes hours.
- **Single responsibility.** Upload servers do auth, validation and inserts: a simple CRUD (create, read, update, delete) service. Making the rungs, **transcoding**, is another job that needs different machines.
- **A backlog absorbs bursts.** If uploads spike, messages wait in the queue and workers drain them at their own pace. Add workers when the queue grows.

::: fold Uploading 8 GB in practice | multipart, pre-signed URLs
An 8 GB upload over home Wi-Fi fails partway often enough to matter. Object storage handles this with **multipart upload**: the file goes up as parts, in parallel and in any order, and a failed part is retried alone instead of restarting from zero. AWS recommends it for objects of 100 MB or more ([S3 multipart upload](https://docs.aws.amazon.com/AmazonS3/latest/userguide/mpuoverview.html)), and S3 takes at most 5 GB in a single upload, so video 42 has to go up in parts.

Many designs also let the creator's app send the parts straight to the bucket with **pre-signed URLs**: time-limited upload links, one per part, that the upload service signs after its checks ([S3 pre-signed uploads](https://docs.aws.amazon.com/AmazonS3/latest/userguide/PresignedUrlUploadObject.html)). The 8 GB then never passes through the upload servers. When the app reports the upload complete, the upload service checks with the bucket that the object really exists at the expected path and size before it writes the row and publishes the event; an app's word alone proves nothing. The class didn't go this far; it is a common interview follow-up.
:::

## What the workers do

:::: beat
The lecturer called the next tier the downsampling service; this site calls the work transcoding. Each worker takes one event and follows the class's route: event, then Metadata DB, then the object's path, then the original itself.

Workers pull jobs from the queue when they are free, so the queue already spreads the work and no load balancer is needed in front of them. The lecturer gave this tier one, like the upload service, but a load balancer spreads requests sent to a service, and nothing sends these workers requests: they fetch their own jobs.

::: fig
```seq
queue -> transcoder: video 42 uploaded
transcoder -> db: where is video 42?
db --> transcoder: originals/42.mp4, 1080p
transcoder -> store: get original
transcoder -> transcoder: 9 rungs, 6 s segments
transcoder -> store: write segments
```
:::
::::

:::: beat
The other option puts the path in the event and skips the database read. The class's route costs one lookup by primary key per job and gives the worker the latest row. If the background policy check rejected video 42 while it waited in the queue, the worker sees that and skips the job. Either is defensible in an interview; say which you chose and why.

Then the worker makes the rungs. This design stops at the source: video 42 arrived in 1080p, so its rungs top out at 1080p, never 4K, because enlarging a picture adds no detail. That is this design's choice, not a rule every platform follows; the quality ladder unit linked above covers the exception. Each rung is cut into time-aligned segments, as in [Why cut every film into short pieces?](/sessions/video-streaming/03-cut-into-segments), and the segments go back to object storage.

::: fig
<Board src="/boards/L07/worker-lookup.jpg" at="2:39:30" caption="The worker tier (bottom box) takes events off the message queue, and its green arcs go back to the same RDBMS and file storage (S3) the upload service wrote to." />
:::
::::

Writing 10,800 files takes time too. The lecturer added a second queue: the worker hands the writing off and moves on to the next video, and an **ingester**, or the same service, writes the segments into the bucket and records where each rung lives in the Metadata DB. When the last rung is written, the master playlist goes up and the video is marked ready, in the order shown under "Three ways it breaks" below.

::: fold What the second queue carries, and whether it pays | ingester, trade-off
The lecturer described the worker as "pushing the events" and never said what each message held. The same rule applies as before: messages carry paths, bytes go through storage. So the worker first leaves its segments in a staging area the ingester can read, such as a shared disk, and the message says where they are and where they go: `{"video": 42, "rung": "540p", "from": "staging/42/run-1/540p/", "to": "videos/42/run-1/540p/"}`. Both paths name the run, so two workers on the same video never overwrite each other's files.

The trade-off is worker time against an extra hop. Transcoding machines are the expensive ones, so freeing them sooner can pay off; but every segment is now written twice, and a second queue is one more system to run. Writing straight from the worker is simpler, and it wins when encoding, not writing, is the slow step.
:::

**The stores are shared.** The transcoding tier has no database of its own: it reads and writes the same Metadata DB and the same bucket as the upload service. The lecturer contrasted this with the textbook rule that every microservice owns its data; in practice some data is shared. **Replication**, keeping copies of one database on several machines for safety and read capacity ([Replication, CAP and quorums](/sessions/replication-cap-quorums/)), is a different thing from giving each service its own copy.

## Three ways it breaks

The class's design works when nothing fails. Three failures are worth naming in an interview.

**1. The upload is saved but the event is never published.** The upload service gets both acks, then crashes before publishing. Video 42 sits in `processing` forever. This is writing to two places, a database and a queue, with nothing that makes both happen or neither ([Why did the app show the old price?](/sessions/caching-sharding/05-stale-price)). Two fixes:

- **An outbox.** Insert the video row and a job row in the same database transaction, so both exist or neither does. A separate relay reads job rows and publishes them, retrying until the queue acks ([transactional outbox](https://microservices.io/patterns/data/transactional-outbox.html)).
- **A sweep.** A scheduled job finds videos stuck in `processing` for too long and publishes their events again.

**2. A job runs twice.** A worker writes half the segments, then crashes before telling the queue it finished, so the queue hands the same message to another worker. The outbox relay can also publish a message twice. Design for it: make a redo safe, a property called **idempotency**, introduced in [Network fundamentals](/sessions/network-fundamentals/). Each run writes under its own folder, such as `videos/42/run-2/`, and only a run that finished everything records its folder in video 42's row, in one database update. A crashed or duplicate run leaves an unused folder to clean up, never a mix of two runs. Reusing the simple layout so far, the same paths on every run such as `videos/42/540p/seg_0017.ts`, is not enough: two overlapping runs can interleave their segments, and an encoder run twice does not always produce identical bytes.

:::: beat
**3. A playlist is served before its segments exist.** If the master playlist (the list of rungs a player starts from) went up first, a viewer could press Play and hit missing segments. Write in order and change the state last. The app servers hand out a playlist path only for rows in state `ready`, and by then every file it points to exists. Make that last step conditional, `ready` only if the row still says `processing`, so a policy rejection that landed mid-job stays rejected.

"Ready" need not mean every rung. YouTube says a new upload is first processed in low quality, and higher qualities appear once high-resolution processing finishes, up to 4 hours for a 60-minute 4K video at 30 fps ([YouTube Help](https://support.google.com/youtube/answer/71674)). The same order works per rung: add a rung to the master playlist only after its segments and media playlist are written. Players that load the master after that see the new rung.

::: fig Write order for video 42
```strip
[1] segments, every rung
[2] media playlist per rung
[3] master playlist
[4] *row: this run's master, state ready
> a viewer can only get the path after step 4, so every file the playlists name already exists
```
:::
::::

## The whole system on one page

:::: beat
Viewers take the other path, through their own load balancer to stateless app servers, which the lecturer scaled separately because millions of people stream. An app server checks access, reads video 42's row from the same Metadata DB, and returns the path to its master playlist. From then on the player fetches every playlist and segment from the CDN (content delivery network: rented servers near viewers that keep copies), which fills itself from object storage on a miss, as in [Where should a streaming platform store its data?](/sessions/video-streaming/04-where-video-lives). The lecturer stressed that the CDN is not part of your backend: it is an outside system you rent.

::: fig
```mermaid
flowchart TB
  C["Creator"] --> U
  V["Viewer"] --> A
  V --> CDN["CDN edges, rented"]
  subgraph Backend["Your backend"]
    U["Upload service"] --> Q1[["Queue: uploaded"]] --> W["Transcoding workers"] --> Q2[["Queue: write jobs"]] --> I["Ingester"]
    A["App servers"]
    U & W & I & A --> DB[("Metadata DB")]
    U & W & I --> S[("Object storage")]
  end
  CDN -- "fills on a miss" --> S
```
:::
::::

:::: beat
The class's final board draws the same system, without the ingester as a separate box. Notice two things the redrawn diagrams often lose: both services use one database and one bucket, and the CDN sits outside the backend's boundary.

::: fig
<Board src="/boards/L07/upload-pipeline.jpg" at="2:47:00" caption="Inside the red boundary: the upload service writing to the RDBMS and file storage (S3), the first message queue, the workers reading those same two stores along the green arcs, the second queue, and the app servers returning only the path to the .m3u8. The pink CDN at left sits outside the boundary." />
:::
::::

::: fold Name the concept, then the product | interviews, Kafka, S3, MySQL
Say "a message queue, for example Kafka", "object storage such as S3", "a relational database such as Postgres or MySQL". The lecturer's warning: say "I'll use MySQL" and an interviewer can ask why not Postgres. Answering "either works" suggests you don't know they differ (different storage engines, different features), and a specialist can turn a design interview into a database-internals one. If pushed to pick, weigh the lecturer's factors: whether it supports the features you need, what the company already runs, what the team knows, cost, and where the product is heading.
:::

::: check The transcoding workers crash for an hour. What do creators and viewers notice?
Creators can still upload: the upload service needs only object storage, the Metadata DB and the queue. Events pile up in the queue, so new videos stay in `processing` longer. Viewers of existing videos notice nothing. When the workers return they work through the backlog. Adding workers drains it faster, as long as the queue can hand jobs to that many at once; in an ordinary consumer group, Kafka gives each partition, a slice of a topic, to one worker at a time.
:::

::: check A teammate wants to put the video bytes in the queue message so workers never touch object storage. What do you say?
Keep messages small. Kafka's default limit is about 1 MB per batch, the original is 8 GB, and the queue would store and replicate every byte a second time. The original is already safe in object storage, so send the video ID or its path and let workers fetch the bytes they need.
:::

::: check A worker finishes video 42's 720p segments, then crashes before acknowledging its message, and another worker gets the same message. What happens, and what keeps it safe?
The second worker redoes the whole job in its own run folder. The first run's 720p segments sit unused until a cleanup job deletes them; nothing points at them, because only a finished run records its folder in video 42's row. The state turns `ready` only after every file of that run exists, so no viewer ever saw the half-finished work.
:::
