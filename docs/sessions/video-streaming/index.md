---
title: "Case study: video streaming"
date: "2026-12-11"
part: "transcoder"
summary: "Why video strains a backend in a way JSON never does, a ladder of qualities cut into short segments, HLS playlists read in your own browser, the upload pipeline, a live IPL match and its traffic, and how JioHotstar keeps the match playing when a CDN or a server struggles."
---

## You'll be able to

- Explain why video runs out of throughput before it runs out of requests, tell resolution from bitrate, and measure bandwidth the way a player does.
- Justify making every quality once, ahead of time, bound what the ladder costs in storage, and say what a codec and a container are.
- Explain why each quality is cut into short, time-aligned segments, and follow a player's quality choices download by download, stalls included.
- Put facts about films in a relational database, the video in object storage and a CDN in front, and find the step that actually costs seconds.
- Read a master and a media playlist, say why a film needs reliable delivery when a video call doesn't, and check what a real player downloads with your browser's developer tools.
- Draw the upload pipeline with a queue and transcoding workers, and name three ways it breaks and the fix for each.
- Say what changes when the video is a live match, follow a player through a moving playlist and what it loses when it falls behind, and explain why your screen runs 10 to 20 seconds behind the stadium.
- Estimate a match's bandwidth and requests per second, and say which files a CDN may keep, for how long, and what still reaches the origin.
- Explain how JioHotstar spreads a match over several CDNs, and decide ahead of time what to switch off when servers struggle.

## The story so far

[Replication, CAP and quorums](/sessions/replication-cap-quorums/) ended with copies of a database kept in step. This class is a case study instead: one platform designed end to end, first for a library of recorded films like Netflix or YouTube, then for a live IPL match on Hotstar (now JioHotstar), watched by tens of millions at once.

It reuses parts from earlier classes:

- **Packets and idempotency** from [Network fundamentals](/sessions/network-fundamentals/). A segment of video is not a packet, and a transcoding job that runs twice must be safe to redo.
- **TCP, QUIC, HTTP/2, HTTP/3 and DNS** from [Application layer protocols](/sessions/application-layer/). Every playlist and segment is an ordinary HTTP GET, and DNS is one way to move viewers between CDNs.
- **Load balancers and stateless app servers** from [WebRTC, scaling and consistent hashing](/sessions/scaling-consistent-hashing/), which also covers WebRTC, how video calls skip segments altogether to keep the delay low.
- **CDNs, cache lifetimes, stampedes and sharding** from [Caching and sharding](/sessions/caching-sharding/). By the end, CDNs carry almost every byte of video.

The class's own examples run throughout: IRCTC's Tatkal rush, Fast.com, a schema read off Netflix's screens, Hotstar's playlists opened in Chrome, Dhoni walking out to bat, and a crash during an IPL match that ended with a static homepage. Recorded films follow one example, video 42, a two-hour film cut into 6-second segments, the length Apple recommends. The estimates use 3 Mbps, the average bitrate a viewer actually downloads.

## The assignment

Two coding problems came with this class:

- **A live player's requests.** One viewer's player follows a live playlist through a series of reloads, choosing what to fetch and at which quality, and must cope when the connection drops long enough for segments to leave the playlist. [Why cut every film into short pieces?](/sessions/video-streaming/03-cut-into-segments) and [How do you stream a match that hasn't happened yet?](/sessions/video-streaming/08-live-streaming) teach it.
- **Raft leader election.** A simulation of voting rounds, taught in [Replication, CAP and quorums](/sessions/replication-cap-quorums/), starting at [Who picks the new leader when the old one crashes?](/sessions/replication-cap-quorums/09-new-leader)

[Exam and assignment prep](/sessions/video-streaming/exam-prep) maps each to what to revise, with the coding traps and a practice run of a live player.

[DNS as a load balancer](/sessions/dns-load-balancing/) picks up where this ends: the first of three classes on load balancing, which follow one search from DNS to a server.
