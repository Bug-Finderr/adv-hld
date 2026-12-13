---
title: "What does your browser download when you press Play?"

actors: [browser, app, cdn]
focus: browser
---

:::: beat
The lecturer opened Hotstar (now JioHotstar) in Chrome, on the highlights of South Africa vs India, the only Test, Day 3, with the developer tools' Network panel open. Within a couple of minutes the panel listed 404 requests and 21.3 MB transferred: scripts, images, analytics, ads and, somewhere among them, the two kinds of playlist from [How does the player know which piece to fetch next?](/sessions/video-streaming/05-hls-playlists). The master playlist lists the film's **rungs**, its versions at different resolutions and bitrates; each media playlist lists one rung's **segments**, the few-second files of video the player downloads one after another.

This unit is that investigation as a lab. You repeat it on Apple's public test stream, a fixed recording with no ads, and compare what you see with what the class saw.

::: fig
```seq
browser -> app: open the watch page
app --> browser: page, player script
browser -> cdn: GET master.m3u8
cdn --> browser: the ladder
browser -> cdn: GET media.m3u8
cdn --> browser: segment list
browser -> cdn: GET segment-0.ts …
note browser: +400 more
```
:::

::: predict
Out of 400 requests, how would you find the master playlist? And how would you prove that a file is a media playlist, whatever its name says?
:::
::::

## Record what the player fetches

1. **Open a player.** Use the [hls.js demo player with Apple's advanced test stream](https://hlsjs.video-dev.org/demo/?src=https%3A%2F%2Fdevstreaming-cdn.apple.com%2Fvideos%2Fstreaming%2Fexamples%2Fimg_bipbop_adv_example_ts%2Fmaster.m3u8). hls.js is an open-source JavaScript HLS player, so this works in any current desktop browser. In Safari you can also open the [playlist address](https://devstreaming-cdn.apple.com/videos/streaming/examples/img_bipbop_adv_example_ts/master.m3u8) directly.
2. **Open the developer tools** (F12, or Cmd+Option+I on a Mac) and choose **Network**.
3. **Tick Keep log**, so a reload doesn't wipe the list. Older versions, and Chrome's docs, call it Preserve log.
4. **Type `m3u8` in the filter box**, with All selected. (The Manifest button is for web app manifests, not playlists.)
5. **Reload and press Play.**
6. **Click a row.** **Headers** shows the full address, the status and the response headers, such as `Content-Type`. **Response** shows the file's text.

The demo page itself also matches, because its own address contains the stream's; skip it. Judge each match by its Response: every playlist starts with `#EXTM3U`. To see segments as well, clear the filter.

On the class's Hotstar page the playlists showed up under the **Fetch/XHR** filter, which means the page's own JavaScript requested them, just as hls.js does here. So the site's scripts were fetching HLS, not the browser's built-in support. The lecturer had expected to see these files because his Mac has HLS built in, though he was watching in Chrome.

## Read the master

:::: beat
The master is the playlist whose entries point at other `.m3u8` files, each after an `EXT-X-STREAM-INF` line with a bandwidth and a resolution. A media playlist instead lists `EXTINF` durations followed by segment files. Answer these from Apple's master before opening the fold.

- Among the entries with `AUDIO="aud1"`, how many say `RESOLUTION=1920x1080`, and at what bitrates?
- What are the `EXT-X-I-FRAME-STREAM-INF` lines for?
- What does the `AUDIO=` attribute tell you about where the sound comes from?

The class's Hotstar master had seven rungs, from 320x180 to 1920x1080, and 1920x1080 appeared twice, at 2.36 and 3.94 Mbps peak. That is the clearest real evidence for the idea in [Why is video harder to serve than JSON?](/sessions/video-streaming/01-why-video-is-hard) that resolution and bitrate are separate choices. It also had I-frame playlists for every resolution.

Its codec strings differed (`avc1.42C0…`, `avc1.4D40…`, `avc1.6400…`), but every one is H.264. The first two hex digits after `avc1.` are the H.264 profile number ([RFC 6381 §3.3](https://datatracker.ietf.org/doc/html/rfc6381#section-3.3)), and in H.264's numbering 42 is Baseline, 4D is Main and 64 is High. `mp4a.40.2` is AAC audio. The lecturer read them as different codecs.

::: fig
<Board src="/boards/L07/hotstar-master.jpg" at="1:57:00" caption="The master the class opened: rungs up to 1920x1080, which appears twice, at 2.36 and 3.94 Mbps peak, then the I-frame playlists. Its address was on an ads host, so it is most likely an ad's ladder, though still a real production one." />
:::
::::

::: fold Answers for Apple's stream | master
- Three, at about 4.8, 6.3 and 8.1 Mbps on average. Same resolution, three bitrates: the higher ones can keep more detail in busy scenes. The whole list then repeats for two more audio groups, `aud2` and `aud3`, both 6-channel surround, so the master has nine 1080p entries in all. Each entry is one way to play the film: a video rung plus an audio choice.
- I-frame playlists list only keyframes, the frames that decode on their own. Players use them for scrubbing thumbnails and fast-forward.
- `AUDIO="aud1"` points at an `EXT-X-MEDIA:TYPE=AUDIO` line with its own playlist, `a1/prog_index.m3u8`. The sound is not inside the video segments: it arrives as separate `.aac` files, and subtitles as `.webvtt` files from a playlist of their own.
:::

## Follow one rung to its segments

:::: beat
Find the video media playlist the player picked, such as `v4/prog_index.m3u8`. The audio playlist loads alongside it, and the subtitle one if subtitles are on; a second video playlist, such as `v9`, followed by segments from it, means the player switched rungs. Read the target duration and the `EXTINF` lines: every video segment lasts exactly 6 seconds, but the last entry in `a1/prog_index.m3u8`, the audio, lasts 0.576. Then copy one segment's full address from its Headers tab (playlist entries are relative paths) into a new tab. The file downloads, and VLC plays it, silently, for the reason the master's `AUDIO=` attribute gives.

The class did the same. Hotstar's `media.m3u8` said `TARGETDURATION:4`, then segment-0 to segment-3 at 4.000000 seconds and segment-4 at 3.960000, then `ENDLIST`: 19.96 seconds in all. The target is a ceiling, not a promise; the last piece is often shorter, as in Apple's audio playlist. The lecturer opened segment-2.ts, and it played for 4 seconds.

Two things in this frame matter more than the numbers. The player shows **"Ad · 1 of 2"**, and the master's address was on `hesads.akamaized.net`, an Akamai delivery host. This playlist was most likely the ad, 20 seconds long, and the clip that played showed an awards ceremony, not the match. So "4-second segments" describes that ad, not Hotstar's cricket.

The clip lasted 4 seconds, just as its playlist says. The lecturer guessed the player was wrong and the clip should be Apple's recommended 6 seconds.

::: fig
<Board src="/boards/L07/hotstar-ad-playlist.jpg" at="1:58:00" caption="Top left: 'Ad · 1 of 2'. Left: master.m3u8, media.m3u8 and segment-0 to segment-4.ts among the requests (one row masked). Right: the media playlist: VERSION 4, VOD, target 4, four segments of 4.000000 s, one of 3.960000 s, ENDLIST." />
:::
::::

> A network trace proves what one player fetched for whatever was playing at that moment, and nothing more.

The lecturer added that a script could loop over the segment addresses and join them with FFmpeg into one file; a student suggested VLC. Joining the files end to end works only for the simplest streams, and the fold below shows why. The lecturer also suggested building a downloader this way. This lab stops at reading: YouTube's [terms](https://www.youtube.com/t/terms), for one, forbid downloading content unless YouTube offers a download button or you have written permission.

::: fold Why joining segments rarely works | encryption, audio, init sections
Joining the files end to end works for unencrypted segments, one file each, with the sound inside and no breaks in the timeline. Each of these tags, in the media or the master playlist, breaks one of those conditions:

- `EXT-X-KEY` with a `METHOD` other than `NONE`: the segments are encrypted. With DRM, the key needs a licence that only an authorised player can obtain.
- `EXT-X-MEDIA:TYPE=AUDIO` with a `URI` in the master: the sound has its own playlist, so the joined video segments play without it. Apple's test stream is built this way.
- `EXT-X-MAP`: the segments need an initialization section, a separate piece the decoder must read first. Fragmented MP4 segments always need one.
- `EXT-X-DISCONTINUITY`: something changes at that point, such as the encoding, the timestamps or the file format, often where an ad or another source is spliced in.
- `EXT-X-BYTERANGE`: segments are slices of one large file. Apple's [Bip Bop example](https://developer.apple.com/streaming/examples/advanced-stream-hevc.html) does this: each rung's segments are ranges of that rung's one `main.mp4`, and DevTools shows the same address requested again and again, each with a different `Range` header and a `206 Partial Content` reply.
:::

## Can you inspect the class itself?

:::: beat
A student asked exactly that in the chat: "Can we check that in the class now like inspecting this lecture?" The lecturer opened the panel on the live class, said it was a live stream, and switched to a recording. At that moment the panel showed a run of logging requests to the class's video-call service and no playlist. A class that takes questions needs far less delay than HLS's usual seconds, so it most likely runs as a real-time call, the kind [WebRTC, scaling and consistent hashing](/sessions/scaling-consistent-hashing/) covers, but the trace didn't show its video transport.

The recording of an earlier lecture, on the course's own lecture-recording platform, was plain HLS:

- The master had two rungs: 852x480 at 1.24 Mbps and 1280x720 at 3.99 Mbps, pointing at `stream_0.m3u8` and `stream_1.m3u8`. Both are H.264 (Main and High profiles), though the lecturer again called them two codecs.
- The media playlist's visible entries were 16.666667 seconds each, with one of 8.333333 seconds among them. A downloaded segment played for 0:17. The lecturer said "18 or 20 seconds"; the playlist settles it at 16.67. Segment length is the platform's choice.
- The lecturer said a segment's address would not work on its own, without its "access key". Copying the entire address, query string included, downloaded the segment. That query string carried `Key-Pair-Id`, a parameter Amazon CloudFront uses for **signed URLs**: addresses that carry their own policy or expiry time and a `Signature`, so a copied link stops working once it expires.

The class didn't show the bare link failing, and even a failure wouldn't prove that. CloudFront also offers [signed cookies](https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/private-content-choosing-signed-urls-cookies.html), which AWS suggests for "all of the files for a video in HLS format"; other schemes, such as a token the server checks or a referrer check, also make a copied link fail. The parameter name in the query string is what identifies the method.

::: fig
```seq
browser -> app: open the recording
app --> browser: master playlist address
browser -> cdn: GET master, then stream_0.m3u8
cdn --> browser: segment list
browser -> cdn: GET data000000.ts?Key-Pair-Id=…&…
cdn --> browser: 17 s of lecture
```
:::
::::

## What a missing .m3u8 proves

:::: beat
Then YouTube. Students reloaded with the Network panel open and found no `.m3u8` at all, yet video was still arriving from hosts named `rr` plus a number and some letters, then `.googlevideo.com`. That shows video arriving in pieces, over ordinary web requests, from Google's own hosts. It doesn't show the protocol. Before the break the lecturer concluded that YouTube uses DASH; after it he said "probably DASH", the right strength of claim.

No name ending in `.m3u8` proves little, because a playlist can have any name if the server labels its type. The RFC names `application/vnd.apple.mpegurl` and `audio/mpegurl`; many servers, Apple's test server included, send the older `application/x-mpegURL`. Type `mime-type:` in the filter box to search by the response's type instead of its name. Proving DASH needs a manifest, an MPD with the type `application/dash+xml`, or the platform's own word. Google's [YouTube HTML5 case study](https://developers.google.com/media/pdf/Youtube-HTML5-VP9-Case-Study.pdf), from the mid-2010s, says its browser player used MPEG-DASH; that is documentation, not something your trace proved.

When a request puzzles you, Chrome's developer tools can explain it: right-click the request and choose **Debug with AI** or **Ask AI**, depending on your Chrome version. It sends the address, some headers, the timings and what started the request to Google's AI, so use it on the test stream, not on a platform whose addresses carry your access tokens. It needs a signed-in Chrome, and it is limited to adults in [supported regions](https://developer.chrome.com/docs/devtools/ai-assistance/get-started#requirements), so it may not appear for you.

::: fig What each clue proves
| You see | What it proves |
|---|---|
| A response starting `#EXTM3U`, with `EXT-X-` tags | An HLS playlist was fetched. Its tags tell master from media |
| No `.m3u8` in any name | Only that no name ended that way. Check `Content-Type` before ruling out HLS |
| Repeated media responses from `googlevideo.com` | Video arrives in pieces over HTTP, not which protocol carries it |
| An MPD (`application/dash+xml`) | DASH |
:::
::::

How a live channel looks in the same panel, where one playlist keeps changing, is in [How do you stream a match that hasn't happened yet?](/sessions/video-streaming/08-live-streaming).

::: check The class's Hotstar trace showed 4-second segments. Why doesn't that tell you Hotstar streams cricket in 4-second segments?
Because it was most likely an ad's playlist: the screen said "Ad · 1 of 2" while it loaded, the master came from an ads host, and the media playlist lasted 20 seconds. The trace shows what that ad used. To learn what the match uses, record again while the match itself plays and read that media playlist.
:::

::: check A media playlist says `TARGETDURATION:4`, and its last segment lasts 3.96 seconds. Is something broken?
No. The target is a ceiling: every duration, rounded to a whole second, must be at most 4. Segments may be shorter, and the last one usually is. Here, the five pieces add up to 19.96 seconds, the length of that ad.
:::

::: check On some site you find no `.m3u8`, but steady requests to one host return about 1 MB each. A friend concludes the site uses DASH. What would you check first?
Whether any response has the type `application/dash+xml` (an MPD), or `application/vnd.apple.mpegurl`, `audio/mpegurl` or `application/x-mpegURL` (a playlist with an unusual name), using `mime-type:` in the filter box. Without a manifest or the platform's documentation, all you can say is that media arrives in pieces over HTTP.
:::
