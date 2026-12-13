---
title: "Why does your request get cut into pieces?"

actors: [{id: laptop, label: "Laptop", icon: laptop}, {id: r1, label: "Router 1", icon: router}, app]
focus: laptop
---

:::: beat
Your laptop's browser has built this request for api.example.com. It is the class's own example from the board, sent as plain HTTP so every byte is visible (the class set encryption aside at this point too).

```text
POST /upload HTTP/1.1
Host: api.example.com
Content-Type: application/json
Content-Length: 3100

{"data": "Aacd..."}
```

The body is shortened here. The real one is 3,100 bytes, the board's "Length 3100" taken at its word, and the lines above it take 102 bytes, so the whole request is **3,202 bytes**. [How does the server know where your request ends?](/sessions/network-fundamentals/05-where-requests-end) explains that layout. For now, the request sits in the laptop's memory, and nothing has left yet.

::: fig
<Board src="/boards/L01/http-request.jpg" at="1:50:00" caption="The class's request: method and version, host, JSON, length 3100, then about 3K of data; the board gives no path, so /upload is ours. Below it, the two things the network needs: IP and port. The board's 443 is the HTTPS port; this unit uses plain HTTP on port 80." />
:::

::: predict
Before it leaves, the request will be cut into pieces. Give one reason it can't travel as a single 3,202-byte blob, and one reason it's better off cut up anyway.
:::
::::

## What the network needs to know

:::: beat
The lecturer started with a smaller question: what is the least the network must know about the server? A student said the IP address. Is that enough?

No. An **IP address** gets bytes to the right machine; api.example.com is 198.51.100.10, which the laptop looks up from the name. But one server runs many programs, a web server, a database, a monitoring agent, each waiting on its own numbered **port**. The **port number** gets the bytes to the right program. Both are needed.

The same holds on your side. The browser and, say, a music app both use the network at once, and a reply must reach the program that asked: as the lecturer put it, an Amazon order should never show up in another app. So the request also carries a **source port**, the port of the program that sent it. Once a connection is open, the operating system matches arriving bytes on all four values, both addresses and both ports, as [What does "connection established" actually mean?](/sessions/network-fundamentals/08-connection-state) shows.

You normally type neither port. The **destination port** comes from the URL: the browser reads `http://` as port 80 and `https://` as 443, unless the URL names another, as in `http://api.example.com:8080/upload`. The **source port** is picked by the operating system when the connection opens: any free one from its range of short-lived ports, called **ephemeral ports**. In this session's running example, the laptop sends from port 51514 to port 80.

::: fig
```seq
laptop -> laptop: browser: port 80, from the URL
laptop -> laptop: OS: source port 51514
laptop -> r1: to 198.51.100.10 port 80
r1 -> app: to 198.51.100.10 port 80
```
:::
::::

::: fold Port details the class got wrong | 8080, DNS, port ranges, tabs
- **Who picks the destination port:** the program, from the URL's scheme ([RFC 9110 §4.2](https://www.rfc-editor.org/rfc/rfc9110.html#section-4.2)), not the operating system. Your ISP plays no part. DNS usually doesn't either, but a newer kind of DNS record, the HTTPS record, can tell a browser that supports it to connect on another port ([RFC 9460 §7.2](https://www.rfc-editor.org/rfc/rfc9460.html#section-7.2)).
- **8080:** registered with IANA as "HTTP Alternate" ([registry](https://www.iana.org/assignments/service-names-port-numbers/service-names-port-numbers.xhtml?search=8080)), and common for test and internal servers. A browser never picks it on its own: the URL has to name it, or, rarely, the site points the browser there itself, with an HTTPS record or an `Alt-Svc` header in a response ([RFC 7838 §3](https://www.rfc-editor.org/rfc/rfc7838.html#section-3)).
- **Source port ranges** depend on the operating system: Linux uses 32768 to 60999 by default ([kernel docs](https://www.kernel.org/doc/html/latest/networking/ip-sysctl.html)), Windows 49152 to 65535 ([Microsoft](https://learn.microsoft.com/en-us/troubleshoot/windows-server/networking/default-dynamic-port-range-tcpip-chang)). How it picks inside the range also varies.
- **Tabs don't get ports.** Ten tabs on one site may share a few connections. The operating system delivers bytes to the browser by connection; the browser works out which tab they belong to.

The lecturer called 80, 443 and 8080 reserved, said the operating system knows the destination port, and gave every browser tab its own port.
:::

## Why not send it in one piece?

:::: beat
All 3,202 bytes have to arrive either way, so why cut them? A student said bandwidth. The lecturer pushed back: whatever the bandwidth, the same bytes cross the network. **Bandwidth** is how many bytes a link can move per second. It sets how long the transfer takes, not how big one piece may be.

Two real reasons remain: one limit and one benefit.

1. **Every link has a size limit.** The biggest packet a link carries in one go is its **maximum transmission unit (MTU)**. On Ethernet and most Wi-Fi it is 1,500 bytes. Different wires on the path can have different limits, which a second student pointed out and the lecturer accepted.
2. **Bits get damaged.** The lecturer asked whether physical files travel down the wires. They don't: on copper the bits are ups and downs in voltage, in fibre pulses of light, on Wi-Fi radio waves. Noise can turn a 1 into a 0 in a cable, in any device on the way, or as the receiver reads the signal. Send 3,202 bytes as one unit and one flipped bit means sending all of it again. Send small pieces and only the damaged one has to go again.

::: fig
<Board src="/boards/L01/pieces-as-signals.jpg" at="1:37:40" caption="The client's pieces leaving on the left. Further along, on two links, the lecturer drew them as square waves: on the wire they are only signals." />
:::
::::

:::: beat
So the **transport layer** cuts the request into pieces called **segments**. On the web that layer is usually **TCP** (Transmission Control Protocol), and it runs inside the operating system, not the browser; [What does "connection established" actually mean?](/sessions/network-fundamentals/08-connection-state) shows how the app hands the work over.

TCP never looks inside. The browser knows what the request says; TCP sees 3,202 bytes to deliver, nothing more. That is the separation of concerns the class kept returning to.
::::

> TCP cuts the request without regard to what is in it, so a piece can end anywhere, and only its position number lets the receiver put the bytes back in order.

## How big is each piece?

:::: beat
The 1,500-byte MTU limits the whole IP packet: TCP's data plus a 20-byte TCP header plus a 20-byte IP header, with no extra options in either. What is left for data is the **maximum segment size (MSS)**:

1,500 − 20 − 20 = **1,460 bytes**

The lecturer said "1460 or 1450"; the arithmetic settles it.

So the 3,202 bytes leave as two full segments and a smaller last one. The first byte is numbered 51 rather than 0 or 1, because numbering starts where the connection's opening exchange left off ([What does "connection established" actually mean?](/sessions/network-fundamentals/08-connection-state)).

::: fig The running example's segments
| Segment | Data bytes | Byte numbers | IP packet |
|---|---|---|---|
| 1 | 1,460 | 51 to 1,510 | 1,500 |
| 2 | 1,460 | 1,511 to 2,970 | 1,500 |
| 3 | 282 | 2,971 to 3,252 | 322 |
:::
::::

::: fold What the table assumes | IPv4, MSS option, 536
The table assumes IPv4, a 1,500-byte MTU on every link, data segments that carry no options, and a sender that fills every segment but the last.

1,460 is a ceiling, not a fixed size. When a connection opens, each side may announce its MSS: the most data it will accept in one segment. Here both announce 1,460. The sender's real limit on a path can be lower: options carried on every segment, such as timestamps, take room from the data, and a narrower link somewhere on the way shrinks what fits. A side that announces nothing is assumed to accept 536 bytes over IPv4 ([RFC 9293 §3.7.1](https://www.rfc-editor.org/rfc/rfc9293.html#section-3.7.1), [RFC 6691](https://www.rfc-editor.org/rfc/rfc6691.html)).
:::

:::: beat
Look at where the cuts fall. Segment 1 holds the 102 bytes of request line, headers and blank line, and the first 1,358 bytes of the body. Segments 2 and 3 hold body bytes only, each behind its own TCP header. The first cut falls after the request's 1,460th byte, wherever in the body that lands. Nobody can parse segment 2 on its own.

And 1,460 is only a ceiling: a narrower link on the way can force smaller segments, as [How does a packet find a server it has never heard of?](/sessions/network-fundamentals/06-hop-by-hop) shows.

::: fig Where the request lands
```strip
[the request] *head 102 | body 3,100
[segment 1] TCP header | *head 102 | body 1,358
[segment 2] TCP header | body 1,460
[segment 3] TCP header | body 282
> head = request line, headers, blank line; every segment gets a TCP header, only the first carries the head
```
:::
::::

## Every piece needs a position

:::: beat
The lecturer then boxed a piece of the request line and a piece of the Host line on the board, and moved them to other places in the request. Picture the same move on the running example: the first 16 bytes, `POST /upload HTT`, cut off and stuck on after the body.

```text
P/1.1
Host: api.example.com
Content-Type: application/json
Content-Length: 3100

{"data": "Aacd..."}POST /upload HTT
```

::: predict
Would a server still understand this request? What would it make of the first line?
:::

No. `P/1.1` is not a method, a target and a version, so the server rejects the request at its first line. HTTP is a **protocol**: a set of rules both sides agree on. The class's example: you call someone and say hello, and they say hello back. An HTTP server expects the request line first, then headers, then the body. Scramble them and the request means nothing to the server, or to a person.

Could the network scramble it by accident? Yes. TCP cuts without looking at the content, so one piece could end in the middle of a word, `POST /upload HTT`, and the next begin `P/1.1`, exactly the cut above. Pieces can also arrive out of order, since packets of one connection may take different routes. A receiver that glued pieces together in arrival order would rebuild exactly the scrambled request.

::: fig
<Board src="/boards/L01/shuffled-request.jpg" at="1:51:10" caption="The lecturer's demo: a piece of the request line and a piece of the Host value boxed, with arrows moving them elsewhere in the request." />
:::
::::

:::: beat
So every segment carries a **sequence number**: the position in the stream of its first data byte. **TCP numbers bytes, not segments.** Segment 2 of the running example says 1,511, not "2", and the receiver puts its 1,460 bytes in slots 1,511 to 2,970 wherever they arrive from.

The class's board shows the same idea with its own numbers: 1, 1001, 2001 for pieces of 1,000 bytes, starting at byte 1.

::: fig
<Board src="/boards/L01/tcp-segments.jpg" at="1:55:50" caption="The class's own example: sequence numbers 1, 1001, 2001 for 1,000-byte pieces, not the running example's. Each piece has its own header. The board's destination 443 is HTTPS; the running example uses 80." />
:::
::::

## What TCP writes on every piece

:::: beat
Each segment's **TCP header** is 20 bytes without options. Besides the two ports and the sequence number, it holds:

- **Acknowledgement number:** the next byte this side expects from the other, meaning "I have everything before this". [How does the server know where your request ends?](/sessions/network-fundamentals/05-where-requests-end) puts it to work.
- **Flags:** one-bit switches for the segment's role. SYN opens a connection, ACK says the acknowledgement number counts, FIN says this side has finished sending, RST aborts.
- **Window:** how many bytes, counting from the acknowledgement number, this side can accept right now, so the other side doesn't flood it.
- **Checksum:** a 16-bit check that catches most damage.
- **Options:** extras such as the MSS announcement, which each side sends only in its opening SYN.

For the **checksum**, the sender adds up the whole segment as a list of 16-bit numbers and writes a value built from that sum into the header. The receiver redoes the sum over what arrived. If it doesn't check out, the receiver drops the segment as if it never arrived. No message asks for it again: the sender notices those bytes were never acknowledged and sends them again. A match is not proof, though: some damage, such as two 16-bit chunks swapping places, leaves the sum unchanged.

The lecturer described the checksum as a hash over, say, the first character of each line, and had the receiver ask for a resend.

::: fig One field per problem
```strip
[reach the right program] source port 51514 | destination port 80
[catch damage] + checksum
[put bytes back in order] + sequence number
[confirm and pace] + ack number | flags | window
> each field answers a problem this unit raised; the class added them one at a time
```
:::
::::

::: fold The checksum by hand | one's complement, wraparound
The sum also covers a few fields from the IP layer: both IP addresses, the protocol number and the segment's length. It uses **one's-complement** addition, where a carry out of the top bit wraps around to the bottom, and the sender writes the inverted sum into the header ([RFC 9293 §3.1](https://www.rfc-editor.org/rfc/rfc9293.html#section-3.1)).

A toy input, far smaller than any real segment: three 16-bit words, in hex, `8001`, `9002`, `0003`. (For a real segment the checksum field counts as zero while summing, and an odd last byte is padded with a zero byte.)

1. `8001 + 9002 = 1 1003`. The carry out of 16 bits wraps around: `1003 + 1 = 1004`.
2. `1004 + 0003 = 1007`.
3. Invert every bit: `1007` becomes `EFF8`. That is the checksum.

The receiver adds all four words, checksum included: `1007 + EFF8 = FFFF`. All ones means it passes.

Flip one bit, so `0003` arrives as `0002`: the sum is `FFFE`, and the segment is dropped. Swap `8001` and `9002`: the sum is still `FFFF`, and the damage gets through. [RFC 1071](https://www.rfc-editor.org/rfc/rfc1071.html) shows how real code computes it fast.
:::

::: check A 6,000-byte request goes out on a fresh connection like the running example's: MSS 1,460, no options, first byte numbered 51. How many segments, how big is the last one, and what is its sequence number?
Five. Four full segments carry 5,840 bytes, so the last carries 160. Segments start at 51, 1,511, 2,971, 4,431 and 5,891, so the last one's sequence number is 5,891 and it carries bytes 5,891 to 6,050.
:::

::: check The URL now adds `:8080` after the host name, and the browser sends the same request. Which port numbers change, and who picks each one?
The destination port becomes 8080, picked by the browser because the URL names it. The Host line changes too, to `api.example.com:8080`, five bytes longer. The source port is still whatever free ephemeral port the operating system hands out when the connection opens; it may or may not be 51514 again. Nothing about 8080 is automatic: drop it from the URL and the browser goes back to 80.
:::

::: check A faulty router flips one bit in segment 1's data while the packet sits in its memory. What does the server's TCP do, and how do the missing bytes get there?
Its checksum doesn't check out, so it drops segment 1 as if it had never arrived. The checks each link runs can't catch this: the router computed the next link's check after the damage happened, so only TCP's checksum, written by the laptop and checked by the server, sees it. No message says "resend segment 1": as segments 2 and 3 arrive, the server's acknowledgements keep naming 51, the first byte it lacks. Bytes 51 to 1,510 stay unacknowledged, so the laptop's TCP sends them again, usually once its timer runs out. [How does the server know where your request ends?](/sessions/network-fundamentals/05-where-requests-end) follows a lost segment from the gap to the resend.
:::
