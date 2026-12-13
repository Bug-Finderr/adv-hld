---
title: "How does HTTP/3 stop one lost packet from stalling every stream?"

actors: [browser, app, db]
focus: browser
---

:::: beat
[How does HTTP/2 send a whole page over one connection?](/sessions/application-layer/07-http2-one-connection) ended with a JS file complete inside the browser's TCP buffer and still unusable, waiting for one lost piece of HTML. After the break the lecturer ran three quick polls, the kind of question he said interviews ask these days.

::: fig The three polls, as the lecturer summed them up
| Poll | How the class voted |
|---|---|
| You need data guaranteed to reach the receiver. Which transport? | About half said TCP; the rest had no opinion |
| Which transport does HTTP use? | 7 of 11 said TCP |
| Can UDP carry data reliably? | A few said yes |
:::

::: predict
Answer all three yourself before reading on. HTTP/3 frees the trapped JS: which of your answers does that challenge?
:::
::::

## Why TCP can't be patched

"Can this even be solved?" the lecturer asked. Not inside TCP. Its promise is one ordered byte stream in each direction of a connection, and operating systems build that rule into the TCP they ship. Nobody can ask TCP to hand over bytes past a gap for one stream; it does not know streams exist. Changing that would mean updating TCP at both ends of every connection, and boxes along the path that inspect TCP often break when it changes. So HTTP/3 leaves TCP.

The lecturer called UDP the only other transport protocol. It isn't (SCTP is another), but UDP already passes through most networks, so HTTP/3 builds on it. UDP adds almost nothing of its own: ports, a length and a checksum, with no acknowledgements, no order and no resends. [Why does one lost packet freeze a video call?](/sessions/application-layer/02-video-call-freeze) compares it with TCP.

The reliability comes from **QUIC** ([RFC 9000](https://www.rfc-editor.org/rfc/rfc9000.html)), a transport protocol that runs on UDP. It brings back what TCP gave (connections, acknowledgements, resends, flow and congestion control), adds TLS 1.3 encryption, and keeps order per stream instead of per connection. The lecturer called QUIC an application-layer protocol. It is a transport protocol, but it usually runs inside the browser or server program rather than in the operating system's kernel like TCP, so teams can improve it without waiting for new operating systems.

> QUIC keeps bytes in order within each stream, never across streams, so a lost packet holds back only the streams whose bytes it carried, and any that wait on them.

## Two numbers where TCP had one

:::: beat
On the board, the lecturer added "+ Seq No" and "+ Stream Id" to every piece before handing it to UDP. Real QUIC splits that one sequence number into two, at two levels.

- **Packet number**, once per packet: which transmission this is. Each side numbers the packets it sends and never reuses a number ([section 12.3](https://www.rfc-editor.org/rfc/rfc9000.html#section-12.3)). Lost data is not resent as "the same packet again". It goes in a new packet with a new number ([section 13.3](https://www.rfc-editor.org/rfc/rfc9000.html#section-13.3)).
- **Stream ID and offset**, on each piece of data inside the packet: which stream the bytes belong to, and where they sit in it. Data travels in STREAM frames that carry both ([RFC 9000, section 2.2](https://www.rfc-editor.org/rfc/rfc9000.html#section-2.2)). The first byte the server sends on the CSS stream is offset 0, whatever else the connection carries, and a resent byte keeps its offset.

The receiver acknowledges packet numbers in ranges, such as "got 1 to 6 and 8 to 9". From the gaps, the sender works out which packets, and so which stream bytes, were probably lost.

::: fig
<Board src="/boards/L02/http3-quic.jpg" at="2:33:20" caption="HTML green, CSS pink and JS yellow. Each piece gets a sequence number and stream ID and travels inside ordinary UDP datagrams. At the right the pieces arrive mixed, and the receiving app uses each stream ID to put them back in their own streams. The board's one Seq No is two numbers in QUIC: packet number and stream offset." />
:::
::::

::: fold Packet numbers up close | number spaces, which copy arrived
- During the handshake, packets use separate number spaces, and two special setup packets carry no number at all ([section 12.3](https://www.rfc-editor.org/rfc/rfc9000.html#section-12.3)). "Never reuses a number" holds within each space.
- Because a resend has its own number, an acknowledgement always says which copy arrived, which keeps QUIC's round-trip measurements clean. TCP resends a byte under its old sequence number, so an ACK after a resend can't say which copy it answers; TCP needs an extra option such as timestamps to tell ([RFC 9002, section 4.2](https://www.rfc-editor.org/rfc/rfc9002.html#section-4.2)).
:::

::: fold The four numbers questions mix up | TCP, HTTP/2, QUIC
| Number | Lives in | Identifies |
|---|---|---|
| TCP sequence number | TCP header | A byte's place in its direction's one byte stream; a resend reuses it |
| HTTP/2 stream ID | HTTP/2 frame header | Which stream, so which request and response, a frame belongs to (0 means the whole connection); no position |
| QUIC stream offset | QUIC STREAM frame | A byte's place within its own stream |
| QUIC packet number | QUIC packet header | One transmission; a resend gets a new one |
:::

## The same loss over QUIC

:::: beat
Run the **Loss** scenario once more: all three responses are ready and flowing. HTTP/3 sends each request on a stream the browser opens, numbered 0, 4, 8 and so on, so here the HTML is stream 0, the CSS stream 4 and the JS stream 8. Packet 7 carries the next HTML bytes and is lost. Packet 8 carries CSS bytes and packet 9 JS bytes, and both arrive.

::: fig
```seq
app -x browser: packet 7: HTML bytes
app -> browser: packet 8: CSS bytes
app -> browser: packet 9: JS bytes
ok browser,app: CSS and JS handed up at once
browser --> app: ACK 8 to 9
note app: 7 counted lost after a short wait
app -> browser: packet 10: 7's bytes again
ok browser,app: HTML continues
```
:::

- **The CSS and JS**: nothing is missing in streams 4 and 8, so QUIC hands them to the browser straight away. The JS that was trapped over TCP arrives.
- **The HTML**: its bytes in packet 7 are missing, so it waits. If later HTML bytes arrive first, QUIC keeps them in the HTML stream's buffer until the gap fills.
- **The repair**: packets after 7 are acknowledged and 7 isn't. With only two of them, the server waits a little: by default it counts 7 as lost once 9/8 of a round trip has passed since sending it ([RFC 9002, section 6.1](https://www.rfc-editor.org/rfc/rfc9002.html#section-6.1)). The missing bytes go out again in packet 10 with their original stream offsets, so each stream slots them back in place.
- **Still shared: congestion control.** The loss tells QUIC the path may be congested, so it can slow the whole connection's sending rate ([RFC 9114, section 1.2](https://www.rfc-editor.org/rfc/rfc9114.html#section-1.2)). Streams are independent for delivery, not for bandwidth.
::::

The lecturer said there is "no head of the line blocking at all". The accurate version: no request stream waits for another request stream's missing bytes. A stream still waits for its own, and its headers can wait on a shared table, as the next section shows.

## How HTTP/3 sits on QUIC

:::: beat
QUIC already provides streams, so HTTP/3 is a thin layer on top ([RFC 9114, section 6](https://www.rfc-editor.org/rfc/rfc9114.html#section-6)). Follow the CSS request through it.

::: fig
```seq
browser -> app: control stream: SETTINGS
app --> browser: control stream: SETTINGS
browser -> app: stream 4: HEADERS GET /style.css
note browser,app: browser ends its side
app --> browser: stream 4: HEADERS 200
app --> browser: stream 4: DATA, then end
```
:::

Each side opens one one-way **control stream** and sends its SETTINGS on it; it carries what concerns the whole connection. To ask for the CSS, the browser opens a new two-way stream, 4, sends a HEADERS frame saying `GET /style.css` and ends its side. An HTTP/3 frame is just a type, a length and a payload ([section 7.1](https://www.rfc-editor.org/rfc/rfc9114.html#section-7.1)), with no stream ID: stream 4 itself says which request this is. The server answers on the same stream with HEADERS (`200`) and DATA frames, then ends its side.

If a packet carrying those frames is lost, QUIC resends the bytes; HTTP/3 has no resend or flow-control frames of its own. GET is still GET and 404 is still 404. Only the way they travel changed.
::::

::: fold HTTP/2 and HTTP/3 frames side by side | frame header, removed frames
From [RFC 9114, appendix A.2](https://www.rfc-editor.org/rfc/rfc9114.html#appendix-A.2):

| | HTTP/2 | HTTP/3 |
|---|---|---|
| Frame header | 9 bytes: length, type, flags, stream ID | Type and length, each a variable-length number; no flags, no stream ID |
| Which request a frame belongs to | Stream ID in every frame | The QUIC stream it travels on |
| End of a request or response | END_STREAM flag | The sender ends its direction of the QUIC stream |
| Flow control | WINDOW_<wbr>UPDATE frames; only DATA payloads count | QUIC's own; every frame on the stream counts, headers too |
| Resets and pings | RST_STREAM and PING frames | Done by QUIC; no HTTP frame |
| Large headers | HEADERS plus CONTINUATION frames | One larger HEADERS frame |
| Header compression | HPACK | QPACK |

Even frame types with the same name do not behave identically, because HTTP/2 could rely on one order across all streams and HTTP/3 cannot.
:::

:::: beat
HPACK, HTTP/2's header compression, keeps a shared table of recent headers on both sides, and it relied on header blocks arriving in the order they were encoded, which TCP's one byte stream guaranteed. QUIC keeps order within a stream, but nothing orders bytes across streams. **QPACK** ([RFC 9204](https://www.rfc-editor.org/rfc/rfc9204.html#section-2.1.2)) handles that in three steps:

1. Every change to the table travels on one one-way **encoder stream**, in order.
2. A header block on a request stream can point at table entries or spell fields out in full. It also says how many insertions the table must have received before the block can be decoded.
3. If a block arrives before an insertion it needs, its stream waits, along with any other stream that needs that insertion. Streams that need nothing missing carry on.

The decoder caps how many streams the encoder may put at risk of waiting this way, and the encoder has to plan around that cap.

::: fig Two ways to encode the same headers
```strip
[encoder's table] user-agent, acknowledged | ~accept-language, not yet acknowledged
[safe block] refers to user-agent, spells out accept-language | *decodes on arrival
[compact block] refers to both entries | ~may wait for accept-language
> a block that refers only to acknowledged entries never waits; the shorter one might
```
:::
::::

::: fold Why an encoder chooses which entries to use | acknowledged entries, limits
The browser compresses its request headers. Each entry it has added before is either **acknowledged**, meaning the server's decoder has confirmed receiving it, or **not yet acknowledged**, so its insertion may still be on the way. A header block that refers only to acknowledged entries can always be decoded on arrival. One that refers to an unacknowledged entry may compress better but may have to wait.

So the risk is the encoder's choice, within the number of streams the decoder lets it put at risk. The decoder sets that number and the largest table it will hold in its SETTINGS, and both default to 0: with the defaults, QPACK never blocks. Referring only to acknowledged entries, or sending a field in full, never blocks; it may just cost more bytes.
:::

## What each version fixed, and what none can

:::: beat
Here are both scenarios from [Why does one slow file hold up a whole page on HTTP/1.1?](/sessions/application-layer/06-http1-blocking) across all four setups. Same assumptions: a 100 ms round trip, connections already open, a browser that knows all three files at the start, and a page that paints once its HTML and CSS are in. **Slow**: the HTML waits on a 300 ms query; the CSS and JS are ready in about 20 ms. **Loss**: all three files are ready, and one packet carrying HTML bytes is lost.

::: fig Same page, four setups
| | Slow | Loss |
|---|---|---|
| HTTP/1.1, one connection | HTML 400 ms, CSS 520, JS 640, in turn. Paints at 520 | All wait; CSS and JS aren't even requested yet |
| HTTP/1.1, six connections | CSS and JS 120 ms, HTML 400. Paints at 400 | Only the HTML's connection waits |
| HTTP/2 | Same as six, on one connection | CSS and JS bytes behind the gap wait too |
| HTTP/3 | Same as HTTP/2 | CSS and JS at once; HTML waits for packet 10 |
:::

In the Loss column the missing HTML bytes are late in every row, so this page paints only after the repair. The rows differ in what else is ready by then.
::::

::: fold When the lost packet carries only an image | how far one loss spreads
Lose a packet that carries only image bytes instead. HTTP/2 holds the HTML, CSS and JS bytes that came after it, because TCP has one byte stream. HTTP/3 holds only the image's stream. Six HTTP/1.1 connections hold the image's connection, including anything sent after the image on it, while the others carry on.
:::

:::: beat
In the Slow column the HTML arrives at 400 ms in every row: a protocol decides how files share the network, and none makes the query faster. That gives three kinds of waiting, and only two are the network's:

1. **HTTP response order.** HTTP/1.1 on one connection: one response at a time, in request order. Fixed by HTTP/2, or by separate connections.
2. **TCP byte order.** Any TCP connection after a loss; on HTTP/2 that is every stream with bytes behind the gap. QUIC limits it to the streams with bytes in the lost packet.
3. **The app's own work.** A slow query, or one file that depends on another, such as a stylesheet named only inside the slow HTML. No transport fixes this. Caching, a faster query or sending the top of the page early do.

::: fig
```seq
browser -> app: requests: HTML, CSS, JS
app -> db: query for the HTML
app --> browser: CSS and JS, at 120 ms
db --> app: rows, after 300 ms
app --> browser: HTML, at 400 ms
```
:::
::::

One more limit. QUIC resends lost stream data until it is acknowledged, unless the stream is reset ([RFC 9000, section 13.3](https://www.rfc-editor.org/rfc/rfc9000.html#section-13.3)). A stream can still fail: either side can cancel it, and the whole connection can drop or time out ([section 3](https://www.rfc-editor.org/rfc/rfc9000.html#section-3)). "Reliable" means what you receive is complete and in order, or you learn the stream failed, so apps still need timeouts and retries. QUIC also changes how a connection starts and what happens when a phone changes networks: [How does QUIC start faster and survive a network switch?](/sessions/application-layer/09-quic-setup-migration)

::: check Over HTTP/3, a packet carrying only bytes of a half-loaded image is lost, and a moment later the user scrolls away and the browser cancels the image. Does the server still send the lost bytes again, and is any other stream waiting for them?
Not once the stream is reset. The browser asks the server to stop sending on that stream (a STOP_SENDING frame), the server abandons it with RESET_STREAM, and QUIC resends no data for a stream it has reset ([RFC 9000, section 13.3](https://www.rfc-editor.org/rfc/rfc9000.html#section-13.3)); a resend that left before the server heard is simply discarded. No other stream was waiting for those bytes. QUIC's repairs last only as long as the stream does.
:::

::: check Over HTTP/3 on a clean network, a shop's admin page takes 2 s to appear, and its HTML waits on a 1.8 s query that totals the day's sales. Which kind of waiting is this, and would a newer protocol help?
The app's own work. No packet is lost and no response queues behind another, so no transport can help. A faster or cached query, or a page that shows its frame first and loads the sales total separately, would.
:::

::: check Why does QPACK need a separate encoder stream when HPACK managed without one?
HPACK assumed header blocks arrive in the order they were encoded, which one TCP byte stream guarantees, so both tables stayed in step. QUIC orders bytes only within a stream. QPACK puts every table change on one stream, in order, and lets header blocks refer to it; the price is that a block can wait for an insertion still in flight.
:::
