---
title: "How does a chat message reach the other phone?"

actors: [{id: p1, label: "Phone 1", icon: phone}, {id: p2, label: "Phone 2", icon: phone}, app, db, {id: push, label: "Push service", icon: app}]
focus: app
---

:::: beat
The class ended with a design exercise: build a live chat like WhatsApp. When Phone 1 sends "hi", Phone 2 should show it in under 3 to 5 seconds. A student proposed TCP with WebSocket. The lecturer pushed back on purpose: if packets are dropped, TCP waits for them to be resent, and a live chat has to be fast, so why not send the messages over raw UDP?

::: fig
<Board src="/boards/L02/chat-via-server.jpg" at="2:40:20" caption="The requirement drawn straight across, 'Hi' in under 3 to 5 seconds, and the real path: up to the server, then down to the other phone. The board labels it HTTP [TCP], which is how a classic WebSocket starts before it is upgraded." />
:::

::: predict
Would raw UDP make this chat better? Say what a dropped or reordered packet would do to a message, and where the 3 to 5 seconds actually go.
:::
::::

## Why chat runs on TCP

The board's straight arrow is the requirement, not the path. "hi" goes up from Phone 1 to WhatsApp's servers and then down to Phone 2. So with both phones online, the 3 to 5 seconds cover two trips across the network plus the server's work.

That budget is generous. A one-way trip across a phone network takes tens to a couple of hundred milliseconds, so two 200 ms legs plus 50 ms on the server come to about half a second. A lost segment usually costs one more round trip to resend, or nearer a second if TCP's retransmission timer has to fire ([RFC 6298 §2](https://www.rfc-editor.org/rfc/rfc6298.html#section-2) sets its starting value and suggested minimum at 1 second). Only a bad network or an overloaded server blows the target.

What raw UDP would cost is worse. A student answered that order matters, and the lecturer added the other half: if part of a message never arrives, it can change its meaning. On UDP a short message in one datagram simply vanishes. A long one the app splits across several datagrams can arrive with a piece missing; show it anyway, and one lost word turns "I'm not coming" into "I'm coming". A video call is the opposite case: a dropped frame lowers the quality for a moment and the call goes on, which is why calls usually run on UDP ([Why does one lost packet freeze a video call?](/sessions/application-layer/02-video-call-freeze)). Chat needs every byte in order, which TCP already provides. On UDP you would have to rebuild it.

:::: beat
The lecturer called this a common interview trap: a WebSocket is not peer to peer. Peer to peer means two devices send data straight to each other, as BitTorrent does: you download a film in pieces from other users' machines, called seeders, instead of from a central server. A WhatsApp message always goes through WhatsApp's servers. Calls that send media straight between devices often use WebRTC: [Why can't a video call run over a WebSocket?](/sessions/scaling-consistent-hashing/01-video-over-websocket)

> In a server-based chat like WhatsApp, phones never send each other messages directly: each keeps its own long-lived connection to the server, which relays every message and holds it until it can be delivered.

::: fig
<Board src="/boards/L02/websocket-client-server.jpg" at="2:52:20" caption="Each phone holds its own wss connection to the server, with the notification screen at right. Peer-to-peer is crossed out and Client-Server ticked." />
:::
::::

## How does the server speak first?

Plain HTTP has one rule: the client asks and the server answers. Phone 2 never asked for "hi", so the server needs a way to reach it.

- **Polling.** Phone 2 asks "anything new?" every few seconds. Nearly every answer is no, and a message can wait a full interval. A million phones polling every 3 seconds is about 333,000 requests a second, almost all wasted.
- **Long polling and server-sent events** sit in between: the server holds a request or a response open and answers when something happens. The fold below compares all four.
- **WebSocket.** One long-lived connection on which either side can send at any moment ([RFC 6455](https://www.rfc-editor.org/rfc/rfc6455.html)). Chat apps use this. The lecturer suggested checking WhatsApp Web: its DevTools Network tab should show a `wss://` connection (a WebSocket over TLS), usually with Upgrade in its request headers. Open the tab before the page loads, since it records only while open.

The phone has to open the connection. It usually sits behind NAT ([How does a whole hostel share one public IP?](/sessions/network-fundamentals/10-sharing-one-ip)), with no address the server could connect to, and most NATs and firewalls let in only traffic on connections the phone started.

::: fold The four options side by side | cost, direction, reconnects
- **Long polling.** Phone 2 asks, and the server holds the request open until a message arrives or a timeout passes. Then Phone 2 asks again.
- **Server-sent events.** One HTTP response that stays open, with the server writing an event into it whenever something happens. Server to client only.

| | Polling | Long polling | Server-sent events | WebSocket |
|---|---|---|---|---|
| Who can send | Client asks | Client asks, server answers late | Server to client only | Either side, any time |
| Wasted requests | Many | Few | None | None |
| Delay for a new message | Up to one interval, plus the trip | Usually one trip from the server; more if it lands between requests | One trip from the server | One trip from the server |
| After a drop | Next poll | Next request | Browser reconnects by itself, sending the last event ID if the server set one | The app must reconnect |
| Good for | Rarely changing data | Fallback when nothing else works | Live feeds such as scores or order status | Chat, live location, games |

Server-sent events are defined in the [HTML standard](https://html.spec.whatwg.org/multipage/server-sent-events.html). Long polling's known problems are collected in [RFC 6202](https://www.rfc-editor.org/rfc/rfc6202.html).
:::

:::: beat
In the classic case, a WebSocket starts as an ordinary HTTP/1.1 GET on a TCP connection, after TLS for `wss`. The request asks to switch protocols and carries a random key. The server agrees with status **101 Switching Protocols** and a value computed from that key, proving it read the request as a WebSocket handshake, and from then on the connection no longer speaks HTTP ([RFC 6455 §1.3](https://www.rfc-editor.org/rfc/rfc6455.html#section-1.3)).

Each phone does this on its own: Phone 1 opens its WebSocket to the server, and Phone 2 opens a separate one. The server holds both and relays between them.

The upgrade is its own request, carrying no chat data, and apps usually make it when they start. Loading a chat's history, say with `GET /conversations/42/messages`, is a separate ordinary request. The lecturer tied the upgrade first to the first message sent, then to the history request.

::: fig
```seq
p2 -> app: TCP and TLS handshakes
p2 -> app: GET, Upgrade: websocket
app --> p2: 101 Switching Protocols
note p2,app: WebSocket frames from here on
app -> p2: "hi"
p2 -> app: "hey"
```
:::
::::

## What travels after the 101

:::: beat
After the 101, the connection carries WebSocket **frames**, not HTTP messages: no headers per message and no chunked encoding. Each frame has a small header with a FIN bit (the last piece of this message), an opcode (text, binary, continuation, close, ping or pong), a mask bit and the payload length ([§5.2](https://www.rfc-editor.org/rfc/rfc6455.html#section-5.2)).

::: fig
```seq
note p2,app: one long message, two pieces
p2 -> app: text, FIN 0, masked
p2 -> app: ping, between the pieces
p2 -> app: continuation, FIN 1, masked
app --> p2: pong, not masked
```
:::

- **The client masks every frame and the server never does** ([§5.1](https://www.rfc-editor.org/rfc/rfc6455.html#section-5.1)), even over `wss`. Masking scrambles the payload with a fresh random 4-byte key carried in the frame header. Its job isn't secrecy: it stops a web page from choosing the exact bytes on the wire. A server that receives an unmasked frame must close the connection, and so must a client that receives a masked one.
- **Big messages can be split.** A long message goes as a first frame, continuation frames and a last frame with FIN set. Control frames may slip in between the pieces, so a ping or pong need not wait for the rest of a big message ([§5.4](https://www.rfc-editor.org/rfc/rfc6455.html#section-5.4)).
- **Either side sends at any moment, over one ordered stream.** Underneath is one TCP connection. Lose a data segment and every later message in that direction waits for the resend: head-of-line blocking, from [Why does one lost packet freeze a video call?](/sessions/application-layer/02-video-call-freeze)
- **Newer HTTP versions don't change that.** A WebSocket can also run as one stream inside an HTTP/2 or HTTP/3 connection, but all its messages share that one stream, so they still wait for each other.
::::

::: fold Frame rules up close | why mask, control frames
**Why mask when TLS already encrypts?** Masking's job is not secrecy. Without it, a malicious web page could choose the exact bytes that leave the browser, bytes an old proxy could mistake for an HTTP request, caching the attacker's reply as if it were the real page ([§10.3](https://www.rfc-editor.org/rfc/rfc6455.html#section-10.3)). A fresh random key per frame makes those bytes unpredictable. RFC 6455 applies the rule whether or not TLS is in use ([§5.1](https://www.rfc-editor.org/rfc/rfc6455.html#section-5.1)).

**Control frames.** Ping, pong and close are never split and carry at most 125 bytes ([§5.5](https://www.rfc-editor.org/rfc/rfc6455.html#section-5.5)). A close may also slip between the pieces of a message, but then that message ends unfinished.
:::

::: fold WebSocket over HTTP/2 and HTTP/3 | extended CONNECT
A WebSocket can run as one stream of an HTTP/2 ([RFC 8441](https://www.rfc-editor.org/rfc/rfc8441.html)) or HTTP/3 ([RFC 9220](https://www.rfc-editor.org/rfc/rfc9220.html)) connection, opened with an extended CONNECT request that the server, if it has announced support, accepts with 200 instead of 101. On HTTP/3 a loss holds up only the streams whose bytes it carried, but the WebSocket's own messages still wait for each other: no version gives each message its own stream.
:::

::: fold Why can't a WebSocket run on raw UDP? | connection state, datagrams
A student asked exactly that: "WebSocket connection UDP se kyun nahi ho sakta?" Reliability is half the answer. The other half is what a connection is. The lecturer's point: a connection is not a pipe. It is state both ends keep: each side has written down the other's address and port and is ready to accept data at any moment, even after a long silence. TCP's state also holds the sequence numbers so far and what has been acknowledged. UDP itself keeps none of this: no handshake, no sequence numbers, no acknowledgements. A UDP server learns who sent a datagram only from the source address and port on that datagram when it arrives, and UDP promises nothing about the next one. WebSocket's framing assumes bytes arrive complete and in order, which needs TCP, or QUIC under HTTP/3.
:::

## When the other phone isn't listening

Here is the class's design, built out. The class stored the message, relayed it and sent a notification; the message numbers, tags, receipts and catch-up below are additions. The server numbers each conversation's messages in the order it stores them (m7 to m10 below). Phone 1's app tags every message with its own ID when the user taps Send, so the server can spot a repeat.

:::: beat
**Both online.** The server stores the message, tells Phone 1 it has it, and pushes it down Phone 2's WebSocket. Phone 2's app confirms it got it, and the server passes that back.

::: fig
```seq
p1 -> app: "hi"
app -> db: store as m7
app --> p1: stored m7
app -> p2: "hi" (m7)
p2 --> app: received m7
app --> p1: delivered m7
```
:::
::::

:::: beat
**Phone 2's app offline.** The app is closed or the system has suspended it, so no WebSocket is delivering to it, though the phone itself is still on the network. The server stores the message and asks Apple's or Google's push service to notify Phone 2.

The notification does not travel on the app's WebSocket. Each phone keeps one long-lived connection of its own to its platform's push service, Apple's APNs or Google's FCM, shared by every app on it that uses push ([Apple](https://developer.apple.com/library/archive/technotes/tn2265/_index.html), [Android](https://developer.android.com/training/monitoring-device-state/doze-standby)).

::: fold What the server and the push service keep | 30 days, one pending push
- WhatsApp keeps undelivered messages encrypted for up to 30 days and deletes them once delivered; chat history lives on the phones, says its [privacy policy](https://www.whatsapp.com/legal/privacy-policy).
- Push is best effort. If the phone itself is off the network, APNs keeps only one pending notification per app, may drop it, and tells apps to sync anything missed from their own server ([Apple](https://developer.apple.com/documentation/usernotifications/viewing-the-status-of-push-notifications-using-metrics-and-apns)).
:::

::: fig
```seq
p1 -> app: "hi"
app -> db: store as m8
app -> push: notify Phone 2
push -> p2: notification
```
:::
::::

**The stale notification.** A notification is a copy made when it was sent. If Phone 1 then deletes "hi" for everyone, the notification already on Phone 2's screen still shows it until something updates or removes it, such as a second push from the server. The lecturer proposed trying this; students said WhatsApp now shows "message deleted" instead. No one is recorded running the test in class. When Phone 2's user taps the notification, the app opens, loads the conversation with an ordinary request and opens its WebSocket. In this design the server's copy is the truth; the notification is a hint. A deletion is stored as one more numbered event, so a phone catching up learns of it like a new message.

:::: beat
**Drop, reconnect, catch up.** The lecturer called a WebSocket permanent, until the devices go offline or someone closes it. It is long-lived, not permanent. It can drop when the phone changes network, when a NAT or proxy forgets an idle connection (pings help keep it busy, [RFC 6455 §5.5.2](https://www.rfc-editor.org/rfc/rfc6455.html#section-5.5.2)), and when the operating system suspends the app in the background ([Android](https://developer.android.com/training/monitoring-device-state/doze-standby)). The app has to notice and reconnect, then catch up.

::: fig
```seq
p2 -x app: connection drops
p1 -> app: two more messages
app -> db: store as m9, m10
p2 -> app: reconnect: last I have is m8
app -> db: read after m8
app --> p2: m9, m10
```
:::

The numbers and tags make this safe. Phone 2 tells the server the highest number it holds with none missing before it, and the server sends everything stored after that. The server registers the fresh connection before it reads, so anything stored meanwhile comes down live and nothing falls between the two. The app places each message by its number, so a live one that overtakes the catch-up still shows in order, and a number it already shows is skipped. If Phone 1 never heard "stored" and sends a message again, the copy carries the same tag, and the server, which never stores two messages from one sender with the same tag, keeps one: idempotency, from [Why can one tap on Pay charge you twice?](/sessions/network-fundamentals/02-pay-twice)
::::

## Sent, delivered and read are three different facts

:::: beat
WhatsApp's ticks show three facts ([WhatsApp FAQ](https://faq.whatsapp.com/665923838265756/)). One grey tick: the message was sent. Two grey ticks: it reached the recipient's phone or one of their linked devices. Two blue ticks: the recipient read it, when read receipts are on. In the design above, each fact travels back through the server as its own small message, sent from where it became true.

::: fig
```seq
p1 -> app: "hi"
app --> p1: stored: one grey tick
app -> p2: "hi"
p2 --> app: received
app --> p1: two grey ticks
p2 --> app: read, chat opened
app --> p1: two blue ticks
```
:::

None of them is a TCP acknowledgement. A TCP ACK from the server only says the bytes reached the server's TCP buffer, and the server could crash before storing them. A tick is honest only if the app reports it from the place where that fact became true.
::::

::: check Your chat app connects with `wss`. A teammate removes the client's masking, arguing that TLS already hides every byte. What happens, and what was masking for?
The server must close the connection at the first unmasked frame. RFC 6455 requires masking whether or not TLS is used. Masking was never about hiding data from eavesdroppers: a fresh random key per frame stops a web page from choosing the exact bytes on the wire, so it cannot craft bytes an old proxy would read as an HTTP request.
:::

::: check Phone 2's WebSocket carries chat messages and "typing..." indicators. A TCP segment holding the middle of a long message is lost. When does the typing indicator sent just after it appear? Would running the WebSocket over HTTP/3 change that?
Not until the lost segment is resent and arrives. The indicator's bytes may already be on Phone 2, but TCP hands bytes to the app only in order, so they wait behind the gap. Over HTTP/3 the whole WebSocket is one QUIC stream, and the indicator is in that same stream behind the gap, so it still waits. Only other streams on the connection, such as an image loading as its own request, would carry on, unless the lost packet carried their bytes too.
:::

::: check Phone 2 spends ten minutes in a lift with no signal while the app is open. Three messages arrive for it, and Phone 1 sends one of them twice because its "stored" reply never came. How does Phone 2 end up showing each message exactly once?
Assume Phone 2's WebSocket timed out and closed. The server stored the three messages, keeping the repeated one once because both copies carried the same tag, and may have sent a push notification. When the signal returns, Phone 2's app opens a new WebSocket (TCP, TLS, upgrade), tells the server the highest message number it holds with none missing before it, and receives the three messages in order. If any of them reaches the phone twice, the app skips the number it already shows.
:::
