---
title: "Why can't a video call run over a WebSocket?"

actors: [{id: p1, label: "Peer 1", icon: phone}, app, {id: p2, label: "Peer 2", icon: phone}]
focus: app
---

:::: beat
The lecturer opened the WebRTC part of the class with a design exercise. Pretend WebRTC, the technology browsers and apps use for live calls, does not exist, and build a video call yourself. Two people, two phones, live video both ways with no noticeable delay. Call the phones Peer 1 and Peer 2; the lecturer later calls them A and B. Like two people opening the same Google Meet link, both phones first join the same call room on the app's server.

Chat apps already push messages both ways over a **WebSocket**, a connection that stays open so either side can send at any moment. So a student proposed the obvious reuse: "open a WebSocket duplex with UDP". The figure shows what happens if the video goes down an ordinary WebSocket: one lost frame holds up every frame behind it.

::: fig
```seq
p1 -> app: join room
p2 -> app: join room
p1 -x app: frame 1
p1 -> app: frames 2 to 30
bad app: held until frame 1 is resent
app -> p2: frames 1 to 30, late
```
:::

::: predict
Frame 1 of the call is lost and frames 2 to 30 arrive. What should Peer 2's screen do? Would a WebSocket "with UDP" change what it does?
:::
::::

## Speed or reliability?

::: fold What the class revised first | recap
The class opened with 15 minutes of revision: the TCP handshake, lost segments and cumulative acknowledgements, head-of-line blocking from HTTP/1.1 to HTTP/3, DNS and WebSockets. [Network fundamentals](/sessions/network-fundamentals/) and [Application layer protocols](/sessions/application-layer/) teach all of it.

The WebSocket part is the one this unit leans on. A chat or a multiplayer game wants one connection that stays open both ways, not a new TCP connection, handshake and all, for every message. Over HTTP/1.1 the client opens an ordinary HTTP connection and asks to upgrade it to a WebSocket. The lecturer said you can see that upgrade request on WhatsApp Web; it shows in the browser's network tab.
:::

:::: beat
The lecturer turned the student's idea down at once and drew the trade-off that decides it: **speed vs reliability**. Every real-time design has to pick which one comes first.

- **Chat puts reliability first.** If WhatsApp showed a message as delivered and your friend never got it, the lecturer said, that would be chaos. So chat takes reliable delivery and then makes it as fast as it can. In the class's design it runs over a WebSocket, which rides on TCP: if a packet goes missing, TCP sends it again and delivers everything in order.
- **A call puts speed first.** Video is a stream of frames, still pictures sent many times a second. If the first frame is lost and the later ones arrive, the lecturer's answer was to show the newest frame you have instead of asking for the lost one again. Only then does the call feel live.

So the video should not ride on TCP, and a WebSocket shares TCP's drawback. A WebSocket is a reliable, ordered message channel. It can carry video, but it may never skip a lost message, so one gap stalls every frame behind it. Running it "with UDP" would not change that promise. The lecturer put it as "WebSocket only works over TCP", which is true of the original design.

::: fig
<Board src="/boards/L04/speed-vs-reliability.jpg" at="0:34:00" caption="Speed vs reliability, with a cross after TCP and WebSocket under it. Both computers set up the call over HTTP on TCP to the server in the middle; the stack of frames is the video." />
:::
::::

::: fold Can a WebSocket run over UDP? | HTTP/2, HTTP/3
A WebSocket usually runs over one TCP connection ([RFC 6455](https://www.rfc-editor.org/rfc/rfc6455.html)). It can also run inside an HTTP/2 or HTTP/3 stream ([RFC 8441](https://www.rfc-editor.org/rfc/rfc8441.html), [RFC 9220](https://www.rfc-editor.org/rfc/rfc9220.html)), and HTTP/3 travels over UDP. The stream on top is still reliable and ordered, so the stall stays.

WebRTC itself can fall back to TCP when a network blocks UDP. It is the last resort, not the plan.
:::

::: fold Does a TCP ack mean "delivered"? | chat ticks
No. A TCP acknowledgement tells the sending phone only that the server's machine received the bytes. The "delivered" tick needs your friend's app to confirm receipt with a message of its own, sent back through the server; [Application layer protocols](/sessions/application-layer/) follows that message.
:::

## What should a lost frame cost?

:::: beat
"Show the newest frame" is the right instinct, but frames are not independent pictures. A **codec**, the method that compresses and decompresses video, sends a full picture, a **keyframe**, only now and then. Most frames in between hold just what changed since an earlier frame. Lose a frame that later frames were built on, and those later frames cannot be decoded properly either.

So a call's receiver does wait, briefly and on purpose:

- It holds arriving packets in a **jitter buffer**, a short queue, often a few tens of milliseconds, that smooths out uneven arrival times and adjusts to the network.
- If a packet is missing, it can ask for it again with a NACK (negative acknowledgement), but only if the resend can still arrive in time to be useful: usually before the frame is due on screen, its **playout deadline**. WebRTC's [media rules](https://www.rfc-editor.org/rfc/rfc8834.html#section-6.1) allow this and warn that a resend which arrives too late is useless.
- If the frame cannot make its deadline, the receiver gives up on showing it. If later frames were built on it, the receiver can ask the sender to repair the picture, usually by sending a fresh keyframe ([picture loss indication](https://www.rfc-editor.org/rfc/rfc8834.html#section-5.1.2)). A lost frame that nothing depends on needs no repair at all.

TCP cannot give up on a gap. It hands the app bytes strictly in order, so everything after a missing byte waits until the byte arrives or the connection fails, however stale the data is by then. That waiting is **head-of-line blocking**; [Application layer protocols](/sessions/application-layer/) defines it and compares TCP with UDP in full.

::: fig Frame 1 is lost, frames 2 to 30 arrive
| | TCP or WebSocket | Media over UDP |
|---|---|---|
| While frame 1 is missing | Frames 2 to 30 sit undelivered | Frames that don't need frame 1 still play |
| Frame 1 is resent in time | All released in order | Resent and used |
| Frame 1 can't arrive in time | Still waits; the picture freezes | Skip it; if later frames need it, ask for a keyframe |
:::
::::

> TCP never skips a missing byte, however stale the data behind it gets. A call can wait only until the frame is due on screen, so its media prefers UDP, and a WebSocket brings TCP's problem with it.

The lecturer's version was that a call needs speed, not reliability. More exactly, a call needs recovery that knows its deadline. **UDP** gives an app that freedom: it sends each packet on its own, with no connection setup, no resends and no ordering, and leaves any recovery to the app.

## A first design: set up over TCP, stream over UDP

:::: beat
With UDP chosen for the video, the class built the simplest call that works. It has two parts.

**Setup, over HTTP on TCP.** Each phone opens an HTTP connection to the app's server, Meet's server in the class's example. Over it the phone joins the room, proves who it is, and sends its device details and the codecs it supports. This part must be reliable: if the message listing your codecs never arrives, the call cannot start. The connection stays open for the whole call.

**Media, over UDP through the server.** Once the call starts, each phone sends its video and audio frames over UDP to the server, which forwards them to the other phone. UDP needs no handshake, so each phone just starts sending. Both directions run at once, each carrying audio and video.

::: fig
```seq
p1 -> app: join, codecs (HTTP)
p2 -> app: join, codecs (HTTP)
note p1,p2: setup connections stay open
p1 -> app: video, audio (UDP)
app -> p2: forwarded
p2 -> app: video, audio (UDP)
app -> p1: forwarded
```
:::
::::

Why send the codec list at all? A phone can play only video and audio in a codec it has, so each side must know what the other can decode.

::: fold Which codecs, and why MP4 isn't one | VP8, H.264, Opus
A codec (coder-decoder) compresses video or audio for storing and sending, and decompresses it to play, the way JPEG and PNG do for still images, which was the lecturer's comparison. Common video codecs are VP8, VP9, H.264 and AV1; Opus is the usual one for voice. The lecturer gave MP4 as an example (after first saying MP3), but MP4 is a container, a file format that holds streams already encoded by a codec.

Years ago browsers needed a Flash plugin or a Java applet to play some video formats. Today they ship common codecs built in: every WebRTC browser must support VP8 and H.264's Constrained Baseline profile for video ([RFC 7742](https://www.rfc-editor.org/rfc/rfc7742.html#section-5)) and Opus and G.711 for audio ([RFC 7874](https://www.rfc-editor.org/rfc/rfc7874.html#section-3)). Support for the rest still varies.
:::

## Why is the server still in the way?

:::: beat
The design works, but it is slow, and the class's example shows why. You are in your hostel on one campus in Bangalore. Your friend is on the other campus in the same city; the lecturer pictured you "sitting next to each other". The server is in the USA. Every frame crosses an ocean to the server and crosses back.

That route costs three things:

- **Latency.** Each frame makes two long trips instead of one short hop.
- **Central bandwidth.** Every call's video and audio flows into the company's servers and back out, for every call at once, and the company pays for all of it.
- **Congestion.** All that media squeezes through the same servers and links, so delays and losses grow with load.

::: fig
<Board src="/boards/L04/video-via-server.jpg" at="0:38:30" caption="Both computers set up the call over HTTP on TCP (green) with the server in the USA. The video frames (cyan) go from the left computer up to the server and down to the right one; the other direction takes the same route. The pink line between the two Bangalore campuses is the direct path the class wants instead." />
:::

How much delay is that? The class gave no figures, so the ones below are illustrative, to show the scale. The ITU's planning guide for voice ([G.114](https://www.itu.int/rec/T-REC-G.114)) says that below about 150 ms one way, most conversations feel effectively instant. The detour through the USA spends that budget before any processing.

| Path, illustrative | One way |
|---|---|
| Bangalore to a server in the USA | about 100 to 150 ms |
| Back from the USA to Bangalore | about 100 to 150 ms |
| Through the server, in total | about 200 to 300 ms |
| Direct, across the same city | a few ms to a few tens of ms |
::::

## WebRTC's idea: keep the server, move the media

:::: beat
For a call between two people, this is the problem **WebRTC** (Web Real-Time Communication) solves. Keep the server for the jobs that need it: checking who you are, letting you into the room, and passing the call details between the phones. Then send the media **peer to peer** (P2P), straight from one phone to the other with no server in between.

Two friends on nearby campuses then skip the trip to the USA, and the provider stops paying to carry their video. The lecturer added one more benefit: once media flows directly, a call in progress can survive the server dying; you just cannot start a new one. That holds only while the direct path keeps working, as [How does a call find a working path between two phones?](/sessions/scaling-consistent-hashing/03-call-setup) explains.

::: fig
```seq
p1 -> app: join, call details
p2 -> app: join, call details
p1 -> p2: video, audio, direct
p2 -> p1: video, audio, direct
ok p1,p2: no server in the media path
```
:::
::::

::: fold What WebRTC is, and where it came from | suite of protocols, history
Three points the class glossed over. WebRTC is a suite of protocols plus browser APIs, not one protocol ([RFC 8825](https://www.rfc-editor.org/rfc/rfc8825.html)). It leaves the setup messages to the app: a permanent TCP connection to the server is one choice, not a requirement ([webrtc.org's guide](https://webrtc.org/getting-started/peer-connections)). And a direct path is usually the fastest, not always: two phones on poorly connected networks can sometimes do better through a well-placed server.

On its history: Google bought Global IP Solutions, a company that made voice and video software, in 2010 and [released WebRTC as open source in 2011](https://lists.w3.org/Archives/Public/public-webrtc/2011May/0022.html). The W3C and IETF made it a standard in [January 2021](https://www.w3.org/press-releases/2021/webrtc-rec/). Many video apps use it, not all. The lecturer said Google created WebRTC while designing Meet and that every video-call app now uses it.
:::

Sending media straight from phone to phone sounds like the obvious design. The lecturer's next question was what makes it hard: [Why can't two phones just send each other packets?](/sessions/scaling-consistent-hashing/02-phone-to-phone)

::: check WebSockets can run over HTTP/3, and HTTP/3 runs on UDP. Does that make a WebSocket fit for a call's video?
No. What hurts video is not TCP itself but the promise a WebSocket makes: every message, in order. Over HTTP/3, QUIC keeps that promise by resending lost data and holding back later data in the same stream until the gap is filled. A lost video frame would still stall the frames behind it. Live video wants a transport that is allowed to give up at a deadline.
:::

::: check Peer 2 loses a keyframe, and the next ten frames hold only changes from it. Should it just show the newest frame?
It can't, properly: those frames describe changes to a picture Peer 2 doesn't have, so decoding them gives a frozen or broken image. If a resend can arrive before the frames are due on screen, Peer 2 asks for it (a NACK). If not, it drops the dependent frames and asks the sender to repair the picture, usually with a fresh keyframe. "Show the newest" works only for frames that can be decoded.
:::

::: check Both callers are in Bangalore and the media goes through a server in the USA. Moving that server to Bangalore fixes which of the three costs, and which remain?
It fixes most of the latency: two short trips instead of two ocean crossings. It does not fix the other two. Every call's media still flows into the company's servers and back out, so the company still pays for that bandwidth, and the shared servers and links still congest as calls grow. Peer to peer, where a direct path works, takes the company's servers out of the media path entirely, which removes that bandwidth bill and that congestion point and usually shortens the route too. The phones' own networks can still be slow or congested.
:::
