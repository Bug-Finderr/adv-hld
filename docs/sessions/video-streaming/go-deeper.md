---
title: "Go deeper"
order: 4
---

# Go deeper

## The standards

- [RFC 8216: HTTP Live Streaming](https://www.rfc-editor.org/rfc/rfc8216.html): the protocol itself. Section 4 defines every playlist tag, 6.2 says what a live server must do, and 6.3 how players load, reload and switch.
- [Apple's HLS authoring specification](https://developer.apple.com/streaming/hls-authoring-specification-for-apple-devices.html): the rules for real streams on Apple devices, including 6-second targets, a keyframe at the start of every segment, segments aligned across rungs, an example bitrate ladder and minimums for live playlists.
- [Enabling Low-Latency HLS (Apple)](https://developer.apple.com/documentation/http-live-streaming/enabling-low-latency-http-live-streaming-hls): partial segments and blocking playlist reloads, the way live HLS gets down to a few seconds of delay.
- [HLS Content Steering (Apple)](https://developer.apple.com/streaming/HLSContentSteeringSpecification.pdf): how a master playlist offers each rung once per CDN and a steering server ranks them while the video plays.

## How JioHotstar runs it

Posts by the engineers who built JioHotstar's streaming.

- [Orchestrating JioHotstar traffic](https://blog.hotstar.com/orchestrating-jiohotstar-traffic-the-difference-between-a-loading-spinner-and-a-winning-six-8a385b01380e): the QoS routing manager, from cohorts and heartbeat scores to smoothing, capacity steering and the 5% floor, with an A/B result from a T20 match.
- [A 24/7 watchdog for live sports streaming](https://blog.hotstar.com/beyond-manual-checks-how-we-built-a-24-7-watchdog-for-live-sports-streaming-026fdcaebc5e): automated checks on every live stream, from missing segments and ad markers to identical chunks on Akamai, CloudFront and Jio, and playback on real devices.
- [Scaling infrastructure for millions, part 1](https://blog.hotstar.com/scaling-infrastructure-for-millions-from-challenges-to-triumphs-part-1-6099141a99ef): preparing for record concurrency at the 2023 Cricket World Cup, and what was degraded so the video kept playing.
- [Discovering onboarding rate](https://blog.hotstar.com/scaling-tales-discovering-onboarding-rate-a862afe85345): why the number of people watching was the wrong signal for scaling login, the watch page and the homepage, and what replaced it.

## Encoding and delivery

- [Per-title encode optimization (Netflix)](https://netflixtechblog.com/per-title-encode-optimization-7e99442b62a2): why a cartoon and an action film shouldn't share one bitrate ladder.
- [CDN recommendations for MediaPackage (AWS)](https://docs.aws.amazon.com/mediapackage/latest/userguide/cdn-recommendations.html): how long a CDN should keep live playlists (half a segment duration) and segments (14 days), and which query strings belong in the cache key.
- [Origin Shield (Amazon CloudFront)](https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/origin-shield.html): the extra cache tier that lets an origin see as few as one request per file.
- [Netflix Open Connect](https://openconnect.netflix.com/en/): Netflix's own CDN. Its servers sit inside internet providers' networks and are filled with content overnight, before viewers ask for it.
