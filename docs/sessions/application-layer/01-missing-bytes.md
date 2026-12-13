---
title: "How does the receiver know which bytes went missing?"

actors: [browser, app]
focus: app
---

:::: beat
Your browser sends a 400-byte HTTP request. TCP, the transport protocol under HTTP/1.1 and HTTP/2, carries it in pieces called **segments**: here four of 100 bytes each, which the class's board numbers 3, 103, 203 and 303. A TCP connection reserves no path through the network, so the first segment can take a slower route than the rest, or be dropped on the way. Here it is lost or badly delayed: 103, 203 and 303 reach the server, and 3 does not.

::: fig
```seq
browser -x app: seq 3 (lost)
browser -> app: seq 103
browser -> app: seq 203
browser -> app: seq 303
note app: has 103, 203, 303; no 3
```
:::

::: predict
The server holds 103, 203 and 303. Should its reply say "103 received", "3 missing", or something else? And how does it know that 3 comes first at all?
:::
::::

## TCP numbers bytes, not packets

:::: beat
A student guessed that the numbering always starts at 1. It doesn't. In the three-way handshake each side picks its own starting number, the **initial sequence number (ISN)**, and sends it in its SYN, the first message it sends on the connection. The ISN is hard to guess on purpose. With a fixed start, a stray segment from an earlier connection between the same two addresses and ports could land inside the new one and pass for fresh data, and an attacker could forge segments more easily ([RFC 9293 §3.4.1](https://www.rfc-editor.org/rfc/rfc9293.html#section-3.4.1)). The server read the client's ISN in that SYN. The SYN itself uses up that number, so the first data byte is ISN + 1, and the server knows which byte comes first.

From then on TCP numbers every byte it sends:

- A segment's **sequence number** is the number of its first data byte.
- The next segment starts at this one's sequence number plus the number of data bytes it carries. The class's first example: 100-byte segments starting at 1 run 1, 101, 201, 301.
- The count never restarts. TCP carries one stream of bytes in each direction and has no idea where one HTTP message ends. If a request ends at byte 402, the next request on the same connection starts at 403. (The numbers are 32 bits, so after about 4.3 billion they wrap around to 0.)

The board's data starts at 3, which keeps the sums easy and fits a client whose ISN was 2. The last section redoes everything with the class's handshake numbers.

::: fig One request, four segments
```strip
[400-byte request] 3 to 102 | 103 to 202 | 203 to 302 | 303 to 402
[sequence numbers] *3 | 103 | 203 | 303
> each segment is named by its first byte; the next one starts at start + length
```
:::
::::

Two students asked how the receiver learns the last segment's size, and whether a header carries the next segment's size. The receiver needs only the segment in its hands: its start plus its own length gives the next start. Nothing about the next segment is needed. Where that length comes from is in the fold below.

::: fold How long is a segment? | MSS, IPv4, IPv6
Standard Ethernet carries at most 1,500 bytes of packet per frame, its MTU (maximum transmission unit). Take away 20 bytes of IPv4 header and 20 of TCP header, both without options, and 1,460 bytes of data fit: the usual maximum segment size (MSS). Options such as timestamps take 12 more, with padding. So the lecturer's 3,200 bytes go as 1,460 + 1,460 + 280 when the sender fills each segment. He said two of 1,500 and one of 200, which forgets the headers.

Full segments are common, not a rule. A segment's size depends on how much data the app has handed over so far, how much the receiver will accept, the path's limits and the implementation. A resend can even cut the same bytes differently; they keep their numbers.

The TCP header has no payload-length field. It records only its own length, in a field called the data offset ([RFC 9293 §3.1](https://www.rfc-editor.org/rfc/rfc9293.html#section-3.1)). Over IPv4 the receiver takes the IP header's total length and subtracts the IP header and then the TCP header. Over IPv6 the IP header's payload length already leaves out the fixed 40-byte header; subtract any extension headers and the TCP header ([RFC 8200 §3](https://www.rfc-editor.org/rfc/rfc8200.html#section-3)). The lecturer said the packet's header holds its size. Over IPv4 that is the IP header's total length; the TCP header holds only its own length.
:::

::: fold What the class recapped first | layers, ports, checksum, routing
The browser and HTTP sit in the application layer: the TCP/IP model folds OSI's top three layers (application, presentation, session) into that one. TCP sits a layer below, in the transport layer, usually inside the operating system.

Besides the sequence number, each TCP header carries a source port the operating system picked for this connection, a destination port, usually the protocol's default (443 for HTTPS), and a checksum. The server's replies carry the same two ports, swapped. The receiver recomputes the checksum and drops a damaged segment, which the sender later resends like any lost one.

The IP layer then adds source and destination addresses, and the link layer a MAC header: that wrapping is encapsulation, and the server unwraps in reverse. Routers forward each packet on its own, following routes that their routing algorithms (the class named the Dijkstra and Bellman-Ford families) recompute when links fail or change. So two segments of one connection can take different routes and arrive out of order.

[Network fundamentals](/sessions/network-fundamentals/) teaches each of these in full.
:::

## The receiver asks for the first byte it is missing

:::: beat
An **acknowledgement (ACK) number** means "I have every byte before this one; send me this one next." In the lecturer's words, the server "only sends an acknowledgement of what it is looking for". The ACK number never lists the segments that arrived (an add-on called SACK, in a fold below, can), and it cannot say whether byte 3 is lost, late or not sent yet. One number confirms everything before it, so it is called a **cumulative ACK**.

Walk the board. Segment 103 arrives first. The server checks it, stores bytes 103 to 202 in its **receive buffer**, and replies ACK 3: it still needs byte 3. Segments 203 and 303 get the same treatment and the same reply. An ACK that repeats the number the sender last heard, carrying no data while the sender still has data out, is a **duplicate ACK**. The standard asks the receiver to send one at once for every out-of-order arrival. Data that arrives in order can wait a little: the lecturer mentioned that a server acknowledges after some time or some number of packets, and the standard allows a short delay or one ACK per two full segments ([RFC 5681 §4.2](https://www.rfc-editor.org/rfc/rfc5681.html#section-4.2)).

The bytes past the gap are not ignored. TCP has already checked and stored them; only making them available to the app waits, because the app reads the stream in order and byte 3 comes first. The lecturer said they "will not be opened yet": the app cannot have them yet, but TCP has opened and kept them.

::: fig
<Board src="/boards/L02/tcp-gap-buffered.jpg" at="0:25:20" caption="Segment 3 is held up (hourglass) while 103, 203 and 303 arrive and are ticked. 'No ack' means none of them is acknowledged yet. The board draws one ACK 3; a real receiver sends one for each arrival. When the resent 3 arrives, the ACK jumps to 403." />
:::
::::

> An ACK number names the first byte still missing: it confirms everything before it and nothing after it.

:::: beat
When 3 is resent and arrives, the server holds 3 to 402 with no gap. All 400 bytes become available to the app, and the ACK jumps straight to 403. Segments 103, 203 and 303 are never sent again.

The class pushed on. The next segment starts at 403; if it carries 100 bytes, the reply is ACK 503. Had it carried 101 bytes, ACK 504. For any size x, 403 + x. The whole board, arrival by arrival:

| Arrives | Stored past the gap | Available to the app | ACK sent |
|---|---|---|---|
| 103 | 103 to 202 | nothing | 3 |
| 203 | 103 to 302 | nothing | 3 |
| 303 | 103 to 402 | nothing | 3 |
| 3, resent | none | 3 to 402 | 403 |
| 403, 100 bytes | none | 3 to 502 | 503 |

::: fig
<Board src="/boards/L02/tcp-next-ack.jpg" at="0:26:20" caption="The board's first byte is 3. After the resent 3 the server asks for 403; the next ACK is 403 plus that segment's size x, which the board shows as 503 for 100 bytes." />
:::
::::

::: fold SACK: telling the sender what else arrived | selective ACK, RFC 2018
A cumulative ACK tells the sender that byte 3 is missing but not what arrived after it. **Selective acknowledgement (SACK)** fills that in. A side that says in its SYN that it understands SACK lets the other side send it SACK blocks ([RFC 2018 §4](https://www.rfc-editor.org/rfc/rfc2018.html#section-4)). The receiver keeps the ACK number at 3 and adds a block naming a range it holds past the gap. A block's right edge is the byte after the last one held, so bytes 103 to 402 travel as the block 103 to 403 ([RFC 2018 §3](https://www.rfc-editor.org/rfc/rfc2018.html#section-3)). Once it decides 3 is lost, the sender can resend just the hole.

A block is advice, not a promise. A receiver short of memory may throw away data it already reported, so the sender keeps its copy until the cumulative ACK covers it ([RFC 2018 §8](https://www.rfc-editor.org/rfc/rfc2018.html#section-8)). TCP's 40 bytes of option space fit at most four blocks per ACK, three when timestamps are on.
:::

## How does the sender know to resend?

:::: beat
The sender keeps its own copy. Your app's bytes wait in the socket's **send buffer**, and TCP deletes them only once an ACK covers them, so anything lost can go out again ([Network fundamentals](/sessions/network-fundamentals/) covers sockets). Two signals make it resend:

- **The retransmission timer.** If no ACK covers the oldest unacknowledged segment before the timer runs out, TCP resends that segment. The timeout is set from measured round trips with a floor: [RFC 6298 §2](https://www.rfc-editor.org/rfc/rfc6298.html#section-2) recommends at least 1 second, and Linux's default floor is 200 ms. When the lost segment is the last one sent, nothing behind it can produce duplicates, so only a timer can reveal the loss.
- **Three duplicate ACKs.** In the walk above, the sender had already been asked for byte 3, and 103, 203 and 303 each drew another ACK 3. Three duplicates tell the sender that later data is arriving but byte 3 is not, so it resends 3 at once instead of waiting for the timer. This is **fast retransmit** ([RFC 5681 §3.2](https://www.rfc-editor.org/rfc/rfc5681.html#section-3.2)). Newer stacks also judge loss by timing, can act on fewer duplicates, and send an early probe when the last segment goes unanswered ([RFC 8985](https://www.rfc-editor.org/rfc/rfc8985.html)).

The resend carries the same sequence number, 3. Sequence numbers name bytes, and these are the same bytes.

::: fig
```seq
browser -x app: seq 3 (lost)
browser -> app: seq 103
app --> browser: ACK 3, duplicate 1
browser -> app: seq 203
app --> browser: ACK 3, duplicate 2
browser -> app: seq 303
app --> browser: ACK 3, duplicate 3
browser -> app: resend seq 3
app --> browser: ACK 403
```
:::
::::

:::: beat
A lost ACK is a different failure from lost data. Lost data leaves a gap, with duplicate ACKs, held bytes and a resend. A lost ACK leaves no gap at the receiver, and because ACKs are cumulative, the next one confirms everything the lost one did. If ACK 203 vanishes but ACK 303 arrives before the timer runs out, the sender learns that every byte before 303 is in and resends nothing.

Only when no later ACK comes in time, as after the last segment of a request, does the timer fire. The sender then resends bytes the receiver already has; the receiver discards the copy and repeats its ACK. Later in the class the lecturer started one example with a lost ACK and then drew lost data; keep the two apart.

::: fig
```seq
browser -> app: seq 103
app -x browser: ACK 203
browser -> app: seq 203
app --> browser: ACK 303
ok browser: nothing resent
```
:::
::::

::: fold When the receive buffer fills | window, zero window
Every ACK also carries a **window**: how many bytes, counting from the ACK number, the receiver has room for. The sender must not send past that right edge. While a gap holds the ACK number still, the bytes stored past it fill the room and the right edge stops moving forward; an app that reads slowly has the same effect. Once the sender reaches the edge it waits, and if the receiver advertises a window of zero, it sends a small probe now and then until room opens ([RFC 9293 §3.8.6](https://www.rfc-editor.org/rfc/rfc9293.html#section-3.8.6)).

The window is also why the exact rule for a duplicate ACK asks for more than a repeated number: the window must be unchanged as well. An ACK that repeats the number only to announce new room is a window update, not a hint of loss, and does not count toward fast retransmit ([RFC 5681 §2](https://www.rfc-editor.org/rfc/rfc5681.html#section-2)).

A receiver that runs out of memory may drop out-of-order segments it holds and keep asking for the missing one, as the lecturer said. The sender still has those bytes, since no cumulative ACK covered them, so it sends them again. The standard asks receivers to keep such segments when they can ([RFC 9293 §3.10.7.4](https://www.rfc-editor.org/rfc/rfc9293.html#section-3.10.7.4)).
:::

## Both directions, from hello to goodbye

:::: beat
The handshake on the class's board used numbers that look real: the client picked 50 and the server 81.

- The client's SYN carries seq 50. A SYN uses up one sequence number, so the server's reply asks for 51: SYN-ACK, seq 81, ack 51.
- The client's third message is a plain ACK: seq 51, ack 82. A plain ACK uses no number, so the client's first data byte is also 51. The lecturer said the data would start at 52 "because 51 has been sent", and the board labels that third message "SYN: 51", but only the first two messages carry SYN.
- The two directions count separately. The client's bytes run from 51 and the server's from 82, and each side's ACK numbers refer to the other side's bytes.

The 400-byte request goes out as bytes 51 to 450, and the server replies ACK 451. Its 1,000-byte response runs from 82 to 1,081. A loss works as before in these numbers: had the request gone as four 100-byte segments with the first one lost, the server would repeat ACK 51 until the resend, then jump to 451. Now the roles flip: the browser is the receiver and sends the ACKs, and a lost response segment is handled the same way in the other direction. The browser's ACK 1,082 confirms the whole response.

::: fig
```seq
browser -> app: SYN, seq 50
app --> browser: SYN-ACK, seq 81, ack 51
browser -> app: ACK, seq 51, ack 82
browser -> app: request, seq 51, 400 bytes
app --> browser: ACK 451
app --> browser: response, seq 82, 1,000 bytes
browser -> app: ACK 1,082
```
:::
::::

:::: beat
Here the browser closes first. Each side closes its own direction with a **FIN**, and like a SYN, a FIN uses up one sequence number so that the other side can acknowledge it.

- The browser sends FIN, seq 451. The server replies ACK 452.
- The server sends FIN, seq 1,082. The browser replies ACK 1,083, and that last ACK carries seq 452.

Had the server's FIN ridden on its last data segment, a single ACK 1,083 would have confirmed both. Every number in this trace follows one rule:

| Sent | Sequence numbers used |
|---|---|
| SYN | 1 |
| Each data byte | 1 |
| FIN | 1 |
| Plain ACK | 0 |

::: fig
```seq
browser -> app: FIN, seq 451
app --> browser: ACK 452
app --> browser: FIN, seq 1,082
browser -> app: ACK 1,083, seq 452
ok browser,app: both directions closed
```
:::
::::

::: check The browser sends 3, 103, 203 and 303. Segment 103 is lost, and so is the server's ACK for segment 3. Which ACK numbers reach the browser, and which segments does it resend?
Two ACK 103s reach the browser, one each for 203 and 303. The first already confirms bytes 3 to 102, so the lost ACK cost nothing and segment 3 is never resent. The second is the only duplicate, two short of fast retransmit's three, so the timer resends 103 (a newer stack may act sooner). The server then holds 3 to 402 and the ACK jumps to 403.
:::

::: check On the class's connection, instead of closing after its 400-byte request, the browser sends a second request of 300 bytes and then closes. Where does the second request start, what sequence number does the FIN carry, and what ACK answers it?
The second request starts at 451, where the first left off, and runs to 750. The FIN carries seq 751 and the server answers ACK 752. If you started the second request at 1 or 51, you restarted the count; TCP numbers one continuous stream and does not know where an HTTP message begins.
:::

::: check Four segments start at 3 (100 bytes), 103 (150 bytes), 253 (50 bytes) and 303 (100 bytes). Segments 103 and 303 are lost; 3 and then 253 arrive. What ACK follows 253's arrival, 103's resend and 303's resend?
After 253: ACK 103, sent at once because the segment arrived out of order; bytes 253 to 302 wait in the buffer. After the resent 103: the server holds 3 to 302 with no gap, so the ACK jumps to 303, past the stored 253, and stops at the next hole. After the resent 303: ACK 403. An ACK moves to the first missing byte, not to the end of what has arrived.
:::
