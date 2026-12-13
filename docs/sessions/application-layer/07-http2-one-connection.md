---
title: "How does HTTP/2 send a whole page over one connection?"

actors: [browser, app]
focus: browser
---

:::: beat
Back to the page and numbers from [Why does one slow file hold up a whole page on HTTP/1.1?](/sessions/application-layer/06-http1-blocking): one HTML file behind a 300 ms database query, a CSS and a JS file ready about 20 ms after they are asked for, a 100 ms round trip, a connection already open, and a browser that knows all three files at the start. On one HTTP/1.1 connection the CSS arrived at 520 ms because it queued behind the HTML.

The lecturer's next drawing keeps one connection but lets all three requests go at once. That is HTTP/2.

::: fig
```seq
browser -> app: stream 1: GET /index.html
browser -> app: stream 3: GET /style.css
browser -> app: stream 5: GET /app.js
app -> app: 300 ms query for stream 1
app --> browser: stream 3: CSS, at 120 ms
app --> browser: stream 5: JS, at 120 ms
app --> browser: stream 1: HTML, at 400 ms
```
:::

::: predict
Pieces of all three responses now share one connection. How does the browser tell the CSS bytes from the HTML bytes? And what, underneath, still has to arrive in order?
:::
::::

## Binary frames instead of text

:::: beat
HTTP/1.1 is text: the method, the headers and their values are characters you could read. The lecturer's point was that text costs space and parsing time, so HTTP/2 switched to **binary framing**. Every message is cut into **frames**, and each frame starts with the same 9-byte header ([RFC 9113, section 4.1](https://www.rfc-editor.org/rfc/rfc9113.html#section-4.1)). The field that matters most here is the **stream ID**: which request and response the frame belongs to.

::: fig One frame header, 9 bytes
| Field | Size | Holds |
|---|---|---|
| Length | 3 bytes | The payload's size |
| Type | 1 byte | HEADERS, DATA, SETTINGS, WINDOW_UPDATE and a few others |
| Flags | 1 byte | Such as "this is the end of the stream" |
| Stream ID | 4 bytes, one bit reserved | Which request and response the frame belongs to; 0 for frames about the whole connection, such as SETTINGS |
:::

Methods, status codes and headers keep their meaning; only the way they travel changed. The exceptions are a few headers that only managed HTTP/1.1's connection, such as `Connection` and `Transfer-Encoding`, which HTTP/2 forbids ([RFC 9113, section 8.2.2](https://www.rfc-editor.org/rfc/rfc9113.html#section-8.2.2)).
::::

Binary framing does not remove JSON. The frame header is binary, but the body inside DATA frames is whatever the app sends, so a JSON API on HTTP/2 still sends JSON text and still parses it. The lecturer linked binary framing to the coding-test task of turning JSON into a string and back, and suggested HTTP/2 makes that unnecessary. Binary bodies come from a separate choice, such as **gRPC**, a framework many backends use for calls between services. It runs on HTTP/2 and by default sends Protocol Buffers, a compact binary format ([gRPC over HTTP/2](https://github.com/grpc/grpc/blob/master/doc/PROTOCOL-HTTP2.md)).

For headers, the lecturer's illustration was to code GET, POST and PUT as 0, 1 and 2: two bits instead of several characters, because both sides follow the same rules. The real scheme, **HPACK** ("HPEC" in the transcript; [RFC 7541](https://www.rfc-editor.org/rfc/rfc7541.html)), works on that idea. Both sides keep a table of header fields: common ones fixed in the standard, plus ones already sent on this connection. A field found in the table can travel as its entry number instead of its text. The encoder decides what goes into the table, so a header sent twice is not always sent as a number.

::: fold How HPACK's tables work | static table, dynamic table, never-indexed
- The **static table** holds 61 common header fields, fixed in the standard. `:method: GET` is entry 2 and `:method: POST` is entry 3, so a GET can travel as a single byte. PUT has no entry; it can go as entry 2's name plus the text "PUT".
- The **dynamic table** holds fields already sent on this connection, one table for each direction, 4,096 bytes by default. A cookie sent with the first request can be added to it, and later requests refer to it by number.
- **Repetition alone does not guarantee a number.** The encoder decides what enters the dynamic table, and old entries fall out when it fills. Some fields are sent as never-indexed ([RFC 7541, section 6.2](https://www.rfc-editor.org/rfc/rfc7541.html#section-6.2)), typically secrets such as a session cookie, to keep them away from attacks that probe the compression.
:::

## Streams let frames take turns

:::: beat
Each request and its response form a **stream** with its own ID ("string" in the transcript is stream). Streams the browser opens get odd numbers: 1, 3, 5 and so on ([RFC 9113, section 5.1.1](https://www.rfc-editor.org/rfc/rfc9113.html#section-5.1.1)). Because every frame carries its stream ID, frames of different streams can be **interleaved** on one connection: some HTML, some CSS, more HTML, some JS. That is **multiplexing**.

The class's board numbered the pieces inside each stream: HTML 1 to 4, CSS 100 to 160, JS 300 to 450, sent as HTML 1, CSS 100, HTML 2, JS 300. Real frames carry only the stream ID, with no per-stream number. They don't need one: the frames of one stream stay in order because TCP delivers every byte in order.

::: fig
<Board src="/boards/L02/http2-multiplexing.jpg" at="2:05:30" caption="Three streams on one connection: HTML red, CSS green, JS yellow, sent as HTML 1, CSS 100, HTML 2, JS 300. The numbers inside the boxes are the board's illustration, not fields in real frames." />
:::
::::

Two rules shape what the server sends.

- **A ready response can go first**, whatever its stream ID. On our page the CSS and JS leave at about 70 ms and arrive at 120 ms, and the HTML follows at 400 ms. The 300 ms query no longer holds the other files back, so HTTP/1.1's response queue is gone.
- **One stream's headers go as an unbroken block.** A HEADERS frame and any CONTINUATION frames after it cannot have another stream's frames between them ([RFC 9113, section 4.3](https://www.rfc-editor.org/rfc/rfc9113.html#section-4.3)). DATA frames, which carry the bodies, can mix freely.

:::: beat
"There is no concurrency," a student objected. The lecturer replied that one connection instead of many is the point. The objection mixes up two things. HTTP/2 does give concurrency: many requests in progress at once. What it does not do is put bytes on the wire at the same instant. Keep three ideas apart.

::: fig Three different things
| | HTTP/1.1, six connections, no pipelining | HTTP/2 |
|---|---|---|
| Requests in progress at once | Up to six, one per connection | Many, one per stream |
| Frames of different requests interleaved on one connection | No | Yes |
| Connections | Up to six | One |
:::

In each direction, one connection still sends one byte after another; interleaving is taking turns, not running at the same instant. What HTTP/2 gives is many requests in progress over one connection, set up once. It removes the wait for another response's turn, yet streams still share the connection's bandwidth and flow-control credit, and the server's own work still takes as long as it takes.
::::

::: fold Flow control: who may send how much | WINDOW_UPDATE, starting windows, credit
A fast server could flood a slow phone. **Flow control** lets the receiver say how much it is ready to take. HTTP/2 keeps two windows: one per stream and one for the whole connection. The sender may send DATA only while both have room, and every DATA byte uses up room in both. The receiver adds room with WINDOW_UPDATE frames ([RFC 9113, section 6.9](https://www.rfc-editor.org/rfc/rfc9113.html#section-6.9)).

- **Starting values.** The connection window starts at 65,535 bytes and grows only through WINDOW_UPDATE. Each new stream starts at the receiver's `SETTINGS_INITIAL_WINDOW_SIZE`, 65,535 unless the receiver changed it, and that setting never touches the connection window. Browsers raise both: [Chrome's source](https://chromium.googlesource.com/chromium/src/+/main/net/http/http_network_session.cc) sets 6 MB per stream and 15 MB for the connection.
- **Only DATA counts.** HEADERS, SETTINGS and the WINDOW_UPDATE frames themselves are free, so a stream with no credit can still send its headers. An empty DATA frame that only marks the end of a stream may go even with no credit, and the 9-byte frame header is never counted.
- **The smaller window decides,** and an empty connection window stops every stream, whatever their own credit.

Here is the credit a server has for sending to the browser, partway through a connection:

| Step | CSS (stream 3) | JS (stream 5) | Connec&shy;tion |
|---|---|---|---|
| Partway through | 30,000 | 4,000 | 12,000 |
| 4,000 JS bytes sent | 30,000 | 0 | 8,000 |
| 8,000 CSS bytes sent | 22,000 | 0 | 0 |
| Browser adds 24,000 to the connection | 22,000 | 0 | 24,000 |
| Last 1,000 CSS bytes sent | 21,000 | 0 | 23,000 |

After step 3 neither stream may send any DATA bytes: the connection is empty, even though the CSS stream has 22,000 bytes of its own credit. Step 4 is a WINDOW_UPDATE for the connection. At the end the connection has room, but the JS waits until the browser gives stream 5 more credit, usually with a WINDOW_UPDATE on stream 5 itself.
:::

## What TCP sees

:::: beat
The lecturer then asked which layer assigns the stream IDs. HTTP/2 does, at the application layer. Then he drew an eye labelled TCP. To TCP, HTML frames, CSS frames, requests and responses all look the same: bytes handed down by the application. TCP numbers each direction's bytes in one sequence of its own and promises that order, as in [How does the receiver know which bytes went missing?](/sessions/application-layer/01-missing-bytes). The stream ID sits inside the frame header, which TCP treats as payload.

::: fig
<Board src="/boards/L02/tcp-eye.jpg" at="2:00:10" caption="Top: frames of three streams interleaved (HTML red, CSS green, JS yellow; the first sent is on the right). Bottom: the same pieces through TCP's eye, identical boxes numbered 1 to 8 from the right." />
:::

> HTTP/2 labels every frame with its stream, but TCP underneath still delivers one ordered byte stream, so one missing piece holds back every stream behind it.
::::

## One lost piece traps a finished stream

:::: beat
Now the **Loss** scenario: all three responses are ready and flowing. The lecturer's redraw had the browser sending and the server answering ACK 1; here the same pieces run the other way, as responses. Piece 1 carries HTML frames. Pieces 2 and 3 carry the last frames of the JS, and piece 4 carries more HTML. The board numbers TCP's pieces 1, 2, 3 to keep the sums easy; real TCP numbers bytes. Piece 1 never arrives. Pieces 2, 3 and 4 do, and each time the browser's TCP answers ACK 1: "I still need piece 1."

::: predict
Every byte of the JS is now inside the browser's TCP buffer. Can the browser run it?
:::

::: fig
```seq
app -x browser: piece 1: HTML frames
app -> browser: piece 2: JS frames
browser --> app: ACK 1
app -> browser: piece 3: last JS frames
browser --> app: ACK 1
app -> browser: piece 4: HTML frames
browser --> app: ACK 1
bad browser,app: JS complete, stuck behind piece 1
app -> browser: piece 1, resent
ok browser,app: ACK 5: all released at once
```
:::
::::

:::: beat
No. TCP hands bytes to the application only in order, and the JS bytes sit after the gap. The browser's HTTP/2 code never sees them until piece 1 is resent. Here the repeated ACK 1s tell the server to resend at once (three duplicate ACKs are the usual trigger); with fewer pieces behind the gap it may have to wait for its timer. Either way the repair lands at least a round trip after the loss. Any CSS frames sent after piece 1 wait the same way. A stream that has fully arrived waits for a stream it has nothing to do with. This is **transport-layer HOL**: the same queue as before, now inside TCP. HOL, head-of-line blocking, is defined in [Why does one lost packet freeze a video call?](/sessions/application-layer/02-video-call-freeze).

Three details keep this precise.

- **Only bytes after the gap wait.** HTML that arrived before piece 1 is already with the browser and stays usable.
- **Lost data is not a lost ACK.** The lecturer first said an ACK was dropped, then drew lost data. Had piece 1 arrived and only its ACK been lost, the browser would hand everything up in order and the next ACK would cover piece 1, as in [How does the receiver know which bytes went missing?](/sessions/application-layer/01-missing-bytes): no gap, no stall.
- **No loss is needed.** A piece that takes a slower path holds everything behind it in the same way, usually for less time.

::: fig
<Board src="/boards/L02/http2-trapped-stream.jpg" at="2:03:00" caption="The loss redraw, narrated as the browser sending to the server: green is HTML and yellow is JS here. HTML's first piece is marked lost, both JS pieces arrive, every ACK says 1. The last box is labelled 2 by its place in the HTML stream; it is TCP's fourth piece. The board labels this HOL Blocking (Transport Layer) at 2:05:40." />
:::
::::

## When six HTTP/1.1 connections win

The lecturer drew the conclusion the other way round too: lose one JS piece, and the complete HTML and CSS sit unusable, where on HTTP/1.1, he said, at least the HTML or one of the other files would show after a while. On six HTTP/1.1 connections, a lost HTML packet stalls only the HTML's connection while the CSS and JS keep arriving on theirs. On HTTP/2, the same loss stalls every stream with bytes behind it. TCP also slows a connection down after a loss (congestion control), and on HTTP/2 that one connection is carrying everything.

So six HTTP/1.1 connections can beat one HTTP/2 connection when three things hold: noticeable packet loss, as on a crowded mobile network; several files in flight at once; and connections already open. On a clean network HTTP/2 usually wins: one connection to set up, one slow start, compressed headers and no response queue. And six connections don't carry six equal shares. If one large file owns most of the bytes, a loss on its connection still holds most of the page.

gRPC runs on HTTP/2, so many service calls sharing one connection inherit the same stall on a lossy link. The lecturer's conclusion: the fix has to leave TCP. That is [How does HTTP/3 stop one lost packet from stalling every stream?](/sessions/application-layer/08-http3-streams)

::: check Can HTTP/2 suffer transport-layer head-of-line blocking when no packet is ever lost?
Yes. A segment that takes a slower path is enough. Until it arrives, TCP holds every byte behind it, whichever streams they belong to, even though everything turns up in the end. A loss makes the stall longer because the gap has to wait for a resend.
:::

::: check Partway through a connection, stream 7 has 2,500 bytes of send credit, stream 9 has 50,000 and the connection 6,000. The server has 5,000 bytes of DATA for each stream. How much can it send before any WINDOW_UPDATE, and can it still send HEADERS for a new response on stream 11?
At most 6,000 bytes in total, because every DATA byte also uses connection credit. Stream 7 can send at most 2,500 of them; the rest can go on stream 9. Once the connection window is empty, no stream sends any more DATA bytes. The HEADERS on stream 11 can still go: only DATA counts against the windows.
:::

::: check Which header carries the HTTP/2 stream ID, which carries the number TCP orders by, and why can't HTTP/2 tell TCP to skip a gap?
The stream ID is in the HTTP/2 frame header, which TCP sees as payload. The sequence number is in the TCP header. TCP orders and repairs using only its own header and offers one ordered byte stream with no way to hand up bytes past a gap, so skipping needs a different transport.
:::
