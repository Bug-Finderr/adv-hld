---
title: "What happens when ten people join the same call?"

actors: [{id: p1, label: "Peer 1", icon: phone}, {id: p2, label: "Peer 2", icon: phone}, {id: sfu, label: "SFU", icon: app}, {id: p3, label: "Peer 3", icon: phone}, {id: p4, label: "Peer 4", icon: phone}]
focus: sfu
---

:::: beat
A student asked how this class itself works, assuming the call had many viewers. The lecturer said this one doesn't, but an online class often has 400, 500 or even 1,000 students watching, and that is the easy case, because there is one source. One person's camera goes out and everyone receives a copy. A group call is harder: everyone has a camera on, so every person is a source and a viewer at once.

Take ten classmates on a study call, using the peer-to-peer design from [How does a call find a working path between two phones?](/sessions/scaling-consistent-hashing/03-call-setup) for every pair. Peer 1 has to send its own video to each of the others separately. The lanes show four of the ten.

::: fig
```seq
note sfu: not used in a mesh
p1 -> p2: my video
p1 -> p3: my video
p1 -> p4: my video
bad p1: 9 uploads
p2 -> p1: video
p3 -> p1: video
p4 -> p1: video
```
:::

::: predict
With ten people, how many direct connections does the call need in total, and how many copies of its own video does each phone upload?
:::
::::

> In a mesh every phone uploads its video once per other person; an SFU takes one upload from each phone and does the copying itself.

## Mesh: everyone sends to everyone

:::: beat
When every pair of people has its own direct connection, the call is a **mesh**. Drawn as a graph, with people as nodes and connections as edges, it is a **complete graph**: every node is linked to every other, the most edges a graph of that size can have.

Count the edges. Each of n people connects to the n-1 others, which gives n(n-1). That counts every link twice, once from each end, so halve it: **n(n-1)/2**. Six people need 15 connections. Ten need 45. Each phone also uploads n-1 copies of its video, one per connection, and receives n-1 streams.

::: fig
<Board src="/boards/L04/mesh.jpg" at="1:02:20" caption="Three laptops and three phones in a mesh. A full mesh of six needs 15 links; the board shows 13, because the left-hand phone never got lines to the right-hand laptop and the lower-right phone." />
:::

Connections grow with the square of the call size, but the number that hurts first is each phone's upload. Suppose one camera stream takes 1.5 Mbps (megabits per second), a rough figure for a 720p call; real apps adapt between a few hundred kbps (kilobits per second) and a few Mbps. In a ten-person mesh every phone uploads 9 × 1.5 = 13.5 Mbps and decodes nine incoming videos. Most home and mobile connections upload far less than they download, so the upload usually runs out first, and decoding nine videos strains the phone's processor and battery too.
::::

:::: beat
The lecturer said that is why early video calls were one-on-one, perhaps with one more person, while Google Meet now takes hundreds and Zoom more. At 100 people a mesh would need 4,950 links, and every phone would have to upload 148.5 Mbps.

Mesh still suits a call of two or three: it needs no media server, only a TURN server to relay media for any pair that can't connect directly.

::: fig Mesh, one 1.5 Mbps stream per camera
| People | Links | Copies sent | Upload |
|---|---|---|---|
| 2 | 1 | 1 | 1.5 Mbps |
| 3 | 3 | 2 | 3 Mbps |
| 6 | 15 | 5 | 7.5 Mbps |
| 10 | 45 | 9 | 13.5 Mbps |
| 100 | 4,950 | 99 | 148.5 Mbps |
:::
::::

## Each phone sends once, to an SFU

:::: beat
To get past a handful of people, WebRTC apps bring a server back. Every phone opens one connection, to a **selective forwarding unit (SFU)**, and uploads its video once. The SFU forwards each incoming stream to the others without decoding it. "Selective" because it chooses what each person receives: the people on their screen, the current speaker, nothing they have hidden. The lecturer put it as the server selecting which device gets what data.

The graph changes shape. Instead of n(n-1)/2 links there are n, each from a phone to the SFU: a **star**, with every link meeting at one hub. The lecturer called it a tree, which is also true, since a star is one kind of tree; "star" adds that everything passes through one point.

::: fig
```seq
p1 -> sfu: my video, once
sfu -> p2: Peer 1's video
sfu -> p3: Peer 1's video
sfu -> p4: Peer 1's video
p3 -> sfu: my video, once
sfu -> p1: Peer 3's video
ok p1: one upload
```
:::
::::

:::: beat
The SFU takes the copying off the phones; it doesn't make it disappear. In the ten-person call each phone now uploads 1.5 Mbps instead of 13.5, and still downloads up to nine streams, which most connections handle better than uploads. The SFU receives ten streams and sends up to 90, about 135 Mbps out for one call. That bill now belongs to the company running the SFU. Sending fewer or smaller streams to each person is how it keeps the bill down.

Reaching an SFU is also easier than reaching a peer. The SFU has a public address and is waiting for connections, so each phone only connects outward, which nearly every network allows; a very strict one may still need TURN to reach it. The phones still run the setup from the previous unit: ICE checks to find a working path, then a DTLS handshake that agrees the keys for SRTP, the encrypted media stream. But no hole has to be punched between two home networks.

This looks like the first design in [Why can't a video call run over a WebSocket?](/sessions/scaling-consistent-hashing/01-video-over-websocket), where every frame went through one server in the USA. The difference is what the server is for: an SFU forwards without re-encoding, saves each phone from sending many copies, and can be placed near the people on the call.

::: fig
<Board src="/boards/L04/sfu.jpg" at="1:04:10" caption="The same six devices after the change: each has one two-way link to the SFU in the middle, which picks what to forward to whom." />
:::
::::

## Simulcast: one sender, several qualities

:::: beat
One person on the call has a weak phone on a slow network. It can't take nine HD streams. The SFU can't shrink an ordinary single-quality stream either, because that would mean decoding and re-encoding it, exactly what it avoids.

So the sender helps. With **simulcast**, each phone uploads its video at two or three qualities at once, say 1.5 Mbps, 500 kbps and 150 kbps. The SFU forwards whichever copy suits each viewer: the top one for the speaker on a big screen, the small one for thumbnails and weak phones. The sender's upload grows to about 2.15 Mbps in this example, far below a mesh's 13.5.

::: fig Peer 1 sends three qualities
```strip
[Peer 1 uploads] *1.5 Mbps | 500 kbps | 150 kbps
[to a laptop, Peer 1 speaking] *1.5 Mbps
[to a weak phone] ~150 kbps
> the SFU picks a copy per viewer; it never re-encodes
```
:::
::::

::: fold Another way: layered video | SVC, VP9, AV1
Instead of separate copies, some codecs (VP9 and AV1 among them) can encode one stream in layers: a base layer every receiver can decode, and extra layers that add resolution or frame rate. This is **scalable video coding (SVC)**. The SFU drops the layers a viewer can't use. Browsers expose it through the [WebRTC SVC extension](https://www.w3.org/TR/webrtc-svc/). The trade-off against simulcast is mostly codec support and encoder cost.
:::

## The third option: mix it on the server

:::: beat
An SFU still sends each person up to n-1 streams to decode. A **multipoint control unit (MCU)**, in its usual mixing form, goes further. It decodes every incoming stream, combines the videos into one picture, usually a grid, mixes the audio, re-encodes, and sends each person one stream. Each person's audio mix usually leaves out their own voice.

For the phones this is usually the cheapest design: one upload, one download, one decode. For the server it is the most expensive. Decoding every incoming stream and encoding a mix for every call takes a lot of processing, adds delay, loses some quality in the re-encode, and fixes the layout on the server. That is why SFUs are the common choice for group calls; mixing still suits clients that can take only one stream, such as phone dial-in. [RFC 7667](https://www.rfc-editor.org/rfc/rfc7667) describes all three shapes.

::: fig Three ways to run a call of n people
| | Mesh | SFU | MCU |
|---|---|---|---|
| Phone sends | n-1 streams | 1, or 2 to 3 copies | 1 |
| Phone gets | n-1 streams | up to n-1, picked by the SFU | 1 mixed stream |
| Server work | none for media | forwards without re-encoding | mixes every stream |
| Added delay | none | one hop | one hop, plus mixing |
| Fits | 2 or 3 people | most group calls | weak phones, dial-in |
:::
::::

## What if the SFU crashes?

:::: beat
In a one-to-one peer-to-peer call the server only helped with setup. If it goes down mid-call, media keeps flowing between the two phones, Peer 1 and Peer 2 (the class's A and B), until something needs a new signalling message. In an SFU call every stream passes through the SFU. If it crashes, everyone loses everyone at the same moment.

::: fig
```seq
p1 -> sfu: my video
sfu -> p2: Peer 1's video
bad sfu: crashed
p1 -x sfu: my video
p3 -x sfu: my video
bad p2: nothing arrives
```
:::

Media stays down until the service recovers, and how depends on how it was built. The app may move every phone to another SFU through signalling, each phone redoing ICE and DTLS with it, or people may have to rejoin. That is the trade: the mesh had no single point of failure but could not grow, and the SFU grows but is one.
::::

::: check A five-person call runs as a mesh with 1.5 Mbps per camera. How many connections are there, and how much does each phone upload? What changes with an SFU?
5 × 4 / 2 = 10 connections, and each phone uploads 4 × 1.5 = 6 Mbps. With an SFU there are 5 connections and each phone uploads 1.5 Mbps (a bit more with simulcast). The SFU sends up to 5 × 4 = 20 streams, about 30 Mbps for the call.
:::

::: check A six-person call runs through an SFU, and the SFU crashes. Separately, a one-to-one peer-to-peer call loses its signalling server. What happens to each?
The group call stops for everyone, because every stream went through the SFU; it resumes only when the service recovers, say by moving everyone to another SFU, or when people rejoin. The one-to-one call carries on, because its media never touched the server. It just can't renegotiate anything, such as restarting ICE after a network switch, until signalling returns.
:::

::: check A twelve-person call includes one participant on an old phone with a slow connection. Which design is kindest to that phone, and what does each design cost?
A mesh is worst: the phone would upload 11 copies and decode 11 streams. An SFU helps a lot: the phone keeps one connection, can send just one low-quality copy of its own video, and the SFU can send it only a few small streams chosen from the others' simulcast copies, at the price of the SFU's bandwidth. An MCU is easiest on the phone, one stream each way, but makes the server decode every stream, encode the mix, and add delay for everyone.
:::
