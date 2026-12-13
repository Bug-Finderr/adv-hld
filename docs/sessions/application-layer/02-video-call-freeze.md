---
title: "Why does one lost packet freeze a video call?"

actors: [{id: p1, label: "Phone 1", icon: phone}, {id: p2, label: "Phone 2", icon: phone}]
focus: p2
---

:::: beat
The class put a video call on TCP. Two phones finish the three-way handshake, the three messages that open a TCP connection, and Phone 1's camera starts sending. Video is a sequence of images plus audio, and both get cut into small pieces; call them pieces 1 to 4. Piece 1 arrives and plays. Piece 2 is dropped somewhere on the way. Pieces 3 and 4 arrive fine. Phone 2's picture freezes.

::: fig
```seq
p1 -> p2: piece 1
ok p2: shown
p2 --> p1: ACK 2
p1 -x p2: piece 2
p1 -> p2: piece 3
p2 --> p1: ACK 2
p1 -> p2: piece 4
p2 --> p1: ACK 2
bad p2: 3, 4 held; frozen
```
:::

::: predict
Pieces 3 and 4 are already on Phone 2. Why can't the call show them, and would faster internet on both phones fix it?
:::
::::

## One gap holds up everything behind it

:::: beat
This is the receiver's rule from [How does the receiver know which bytes went missing?](/sessions/application-layer/01-missing-bytes), applied to a call. TCP numbers every byte, and an acknowledgement (ACK) names the first byte the receiver still needs. The board treats each piece as one byte, so an ACK number is just a piece number: ACK 2 means "I have piece 1; send piece 2." Phone 2's TCP stores 3 and 4 and keeps asking for 2. The call app reads the stream in order, so it gets nothing past the gap. When piece 2 finally arrives, TCP hands up 2, 3 and 4 at once, and the picture jumps ahead.

This is **head-of-line blocking (HOL blocking)**: one missing item at the front of a queue holds up everything behind it, even items that are ready. In TCP, a missing byte holds up the later bytes in the same direction of the same connection; other connections carry on. HOL blocking comes back later in this session. On one HTTP/1.1 connection each response waits for the one before it ([Why does one slow file hold up a whole page on HTTP/1.1?](/sessions/application-layer/06-http1-blocking)), and HTTP/2 sends a page's requests to one server over one TCP connection, so one gap can hold them all ([How does HTTP/2 send a whole page over one connection?](/sessions/application-layer/07-http2-one-connection)).

For a file download, waiting is exactly right: a file with a hole in it is useless. For a live call it is wrong twice. Every frame behind the gap freezes, and by the time piece 2 arrives it is often too old to be worth showing.

::: fig
<Board src="/boards/L02/video-call-board.jpg" at="0:33:50" caption="Handshake at the top, the camera's frames cut into pieces 1 to 4 at left. Pieces 3 and 4 arrive while the receiver keeps sending ACK 2; piece 2 comes last. Each piece is one byte on this board, so ACK 2 means piece 2." />
:::
::::

## Why more bandwidth doesn't help

:::: beat
The lecturer's point: both phones can be on fast connections and the call still freezes. If you are the goalkeeper in an online FIFA match, your screen freezes while the striker shoots, and when it unfreezes the ball is in the net. In a multiplayer shooter, the same lag can get you killed.

More bandwidth can mean fewer losses and shorter queues. But once a packet is lost, the freeze lasts until the repair arrives, and a repair takes at least one **round trip**, the time for a packet to get there and an answer to come back: the news of the loss travels back to Phone 1, and the resent piece travels forward again. A round trip is set mostly by distance and by the queues along the path, so a faster plan rarely shortens it by much.

How long is the freeze in practice? Each repeated ACK 2 is a **duplicate ACK**. After three of them Phone 1 resends at once, which is **fast retransmit**; otherwise it waits for its **retransmission timer** to run out ([How does the receiver know which bytes went missing?](/sessions/application-layer/01-missing-bytes) has both). Assume 30 frames a second (a new frame every 33 ms), a 100 ms round trip and no playback buffer on Phone 2 to hide a short delay. Then one lost packet costs about 4 frames when fast retransmit kicks in, and 6 to 30 or more when the timer has to fire.

Losses keep coming, too. A call at 1.5 Mbit/s sends about 150 packets a second, so at 1% loss a packet goes missing more than once a second on average. TCP also treats loss as a sign of congestion and cuts its sending rate ([RFC 5681 §3](https://www.rfc-editor.org/rfc/rfc5681.html#section-3)), so the picture can get worse as well as later.

::: fig Delay per lost packet, no playback buffer
| How TCP repairs it | Repair delay | Frames late at 30 fps |
|---|---|---|
| Fast retransmit, call still sending | about 120 ms | about 4 |
| Timer, Linux default floor | 200 ms or more | 6 or more |
| Timer, RFC 6298 floor | 1 s or more | 30 or more |
:::
::::

::: fold Where the freeze times come from | fast retransmit, timer
Both cases assume Phone 1 sends packets at a steady pace.

- **The call keeps sending.** A real call sends a packet every few milliseconds: 1.5 Mbit/s of video in 1,200-byte packets is about 150 a second. Three later packets reach Phone 2 within about 20 ms of the loss, their three duplicate ACKs trigger fast retransmit, and the resent piece lands about 120 ms later than the original would have. That is about 4 frames late.
- **Too few packets follow.** The class's drawing has only two pieces after the gap, so only two duplicate ACKs, one short of the classic trigger. The sender waits for its retransmission timer: 1 second or more under [RFC 6298](https://www.rfc-editor.org/rfc/rfc6298.html#section-2)'s recommended floor, 200 ms or more under Linux's default. That is 6 or more frames at Linux's default, 30 or more at RFC 6298's floor. Newer stacks can spot the loss sooner ([RFC 8985](https://www.rfc-editor.org/rfc/rfc8985.html)), but the news still has to travel back and the resend forward, so no repair takes less than a round trip.
:::

## The handshake is not the reason

:::: beat
A common interview question: why do video calls avoid TCP? A common answer: TCP's three-way handshake makes it slow. The lecturer flagged that answer as wrong.

The handshake happens once, before any video flows, and costs one round trip, about 100 ms in this example. Over a 45-minute call that is nothing. The lecturer put it at a few microseconds; a round trip is really tens to hundreds of milliseconds, but the conclusion holds. Setup round trips do add up for short connections, such as a page fetching from several servers, which is why HTTP/3 works to cut them ([How does QUIC start faster and survive a network switch?](/sessions/application-layer/09-quic-setup-migration)).

::: fig
```seq
p1 -> p2: SYN
p2 --> p1: SYN-ACK
p1 -> p2: ACK
note p1,p2: once, about 100 ms
p1 -> p2: video, 45 minutes
bad p2: each loss stalls it
```
:::
::::

> TCP hurts a live call because each lost packet makes the data behind it wait for a resend, not because of the handshake.

## UDP: four header fields and no promises

:::: beat
The fix the class reached is **UDP**, the User Datagram Protocol. Its whole header is four fields in 8 bytes: source port, destination port, length and checksum ([RFC 768](https://www.rfc-editor.org/rfc/rfc768)). The checksum is optional over IPv4 and normally required over IPv6. There is no handshake, no sequence number, no acknowledgement, no resend, no ordering and no congestion control. A **datagram** is one self-contained message. Each goes to the app as it arrives; one can also arrive out of order, now and then twice, or not at all, and a lost one stays lost.

Over UDP, piece 2 is simply gone. Phone 2's app gets 3 and 4 the moment they arrive, so the picture can carry on with a glitch instead of freezing. What to do about the damage is the app's choice. Most video frames only describe what changed since earlier frames, so one lost piece can smear the next few until a full frame arrives. Call apps hide the gap, ask again only for pieces that can still arrive in time, or ask the sender for a fresh full frame. How such calls find a path between two phones is taught in [WebRTC, scaling and consistent hashing](/sessions/scaling-consistent-hashing/).

You use UDP every day without a call. A DNS lookup, which turns a name like amazon.com into an address, usually sends one small question over UDP and gets one small answer; if nothing comes back the client asks again, and an answer too big for UDP comes back cut short, so the client asks again over TCP ([Where does the browser look for amazon.com's address first?](/sessions/application-layer/03-dns-caches)).

::: fig TCP and UDP side by side
| | TCP | UDP |
|---|---|---|
| Setup | Three-way handshake | None, just send |
| Delivery | Resends losses; delivers every byte or reports the connection failed | A lost datagram stays lost |
| Order | Bytes handed up in order | Whatever order they arrive |
| One lost packet | Everything behind it waits | Only that packet is missing |
| Speed control | Slows down on loss | None; the app must pace itself |
| Typical uses | Web pages, APIs, payments, chat | Live calls, games, DNS lookups |
:::
::::

TCP and UDP are both transport protocols, the layer below your app. The lecturer was careful here: neither is an application layer protocol. The app picks one when it opens a socket, its endpoint for sending and receiving, and everything it sends on top (HTTP requests, DNS questions, a call's audio and video) is the app's business.

UDP is still only as fast as the network. On a congested link packets queue up and latency rises whatever protocol you use; UDP only removes the waiting TCP adds on top. With no congestion control, an app that keeps blasting UDP into a full link makes the loss worse, so call apps measure the network and lower their own bitrate.

## When UDP is the wrong choice

:::: beat
Use plain UDP only when losing some data is acceptable. A payment, a file or a chat conversation must arrive whole and in order: lose one datagram and a message vanishes or arrives with a piece missing; swap two and the conversation says something else. Those run over TCP, or over UDP with reliability rebuilt on top, which is what QUIC does for HTTP/3 ([How does HTTP/3 stop one lost packet from stalling every stream?](/sessions/application-layer/08-http3-streams)). Chat gets its own unit: [How does a chat message reach the other phone?](/sessions/application-layer/10-chat-delivery)

::: fig
```seq
p1 -> p2: Book the 6 pm bus
p1 -x p2: No, the 9 pm
bad p2: books the 6 pm
```
:::
::::

::: check Your home internet goes from 50 to 500 Mbit/s. Does a TCP video call stop freezing when a packet is lost?
No. The freeze lasts as long as the repair: at least a round trip for fast retransmit, longer when the timer has to fire. A faster plan barely changes either, because a round trip depends mostly on distance. It helps only if your own link was so full that it caused the losses or long queues; each loss that still happens still stalls the call.
:::

::: check A game sends each player's position 20 times a second. One update is lost and TCP repairs it 150 ms later. What does the player see? What would they see over UDP?
Over TCP, the updates sent 50 and 100 ms after the lost one arrive on time but wait behind the gap. Unless the game smooths over the gap, other players freeze for about 150 ms, then the held updates are handed up together and everyone jumps. Over UDP the lost update is skipped: the next one arrives 50 ms later and replaces it, so the player sees at most a small hitch.
:::

::: check A candidate says: "Video calls use UDP because TCP's handshake adds latency to every packet." What is wrong with the claim, and what should they say instead?
The handshake does not touch every packet. It runs once, before any media, and costs one round trip. The cost that matters comes after a loss: TCP holds every later packet until the resend arrives. A live call would rather skip the lost piece and keep playing, which UDP allows.
:::
