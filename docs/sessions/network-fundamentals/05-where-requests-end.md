---
title: "How does the server know where your request ends?"

actors: [{id: laptop, label: "Laptop", icon: laptop}, {id: r1, label: "Router 1", icon: router}, app]
focus: app
---

:::: beat
The running example's request, 3,202 bytes of plain HTTP, has left the laptop as three TCP segments: pieces of one numbered byte stream, each stamped with the **sequence number** of its first byte. Now lose segment 1. A burst of Wi-Fi noise or a full queue in some router swallows it, and segments 2 and 3 reach the server with nothing in front of them.

::: fig
```seq
laptop -x app: seg 1: bytes 51 to 1,510
laptop -> app: seg 2: bytes 1,511 to 2,970
laptop -> app: seg 3: bytes 2,971 to 3,252
```
:::

::: predict
The server now holds bytes 1,511 to 3,252. What can it hand to the web server program? Which number does it send back to the laptop?
:::
::::

## What TCP promises, and what it costs

:::: beat
The lecturer asked which layer makes delivery reliable (the transport layer, so TCP here) and broke "reliable" into parts. Put together, TCP promises the program on the other end:

- **every byte arrives**: the sender keeps trying, and if it finally gives up, the connection fails rather than quietly leaving a hole;
- **intact**, as far as the checksum can tell;
- **in order**, rebuilt from the sequence numbers;
- **confirmed**, by acknowledgements back to the sender (which say the server's TCP has the bytes, not that the program has dealt with them);
- and when something is lost, only the missing part needs to go again.

None of this starts until the connection is open: on an ordinary new connection, the laptop's TCP sends the request's segments only after the opening exchange in [What does "connection established" actually mean?](/sessions/network-fundamentals/08-connection-state).

The promise has a price, and it is time. In the lecturer's account of why TCP was built, reliability came first and speed second. One lost segment shows what that trade means.
::::

## A gap holds back everything behind it

:::: beat
Segments 2 and 3 say they start at bytes 1,511 and 2,971, so the server's TCP knows exactly where those bytes go and keeps them in its receive buffer. It can't hand any of them to the program. TCP gives a program bytes in order and nothing else, and the stream's first 1,460 bytes are missing, so the program gets nothing at all: everything waits behind the gap.

What the server sends back is an **acknowledgement (ACK)**, a number meaning "I have every byte before this one". TCP's ACK is **cumulative**: it names the first byte still missing. Segments 2 and 3 each bring back ACK 51, the number the server's SYN+ACK already carried, because byte 51 is still the first one missing. The laptop sends bytes 51 to 1,510 again. When they land, the gap closes, all 3,202 bytes are ready for the program at once, and the ACK jumps to **3,253**.

::: fig
```seq
app -> app: hold 1,511 to 3,252
app --> laptop: ACK 51 again
laptop -> app: seg 1 again: 51 to 1,510
app -> app: hand over 51 to 3,252
app --> laptop: ACK 3,253
```
:::
::::

:::: beat
All that time, segments 2 and 3 sit waiting while news of the gap travels back to the laptop and the resent bytes travel forward: at least one more round trip, about 250 ms between the hostel and the US server, and often more. One missing piece at the front holding up everything behind it is called **head-of-line blocking**; [Why does one lost packet freeze a video call?](/sessions/application-layer/02-video-call-freeze) shows where it hurts most.
::::

::: fold When does the laptop resend? | timer, duplicate ACKs
This picture is simplified. The receiver only reports what it has; the sender decides when to resend. It keeps one retransmission timer covering all unacknowledged data, not one per segment, and may resend sooner, after several duplicate ACKs or other signs that modern systems use ([RFC 6298](https://www.rfc-editor.org/rfc/rfc6298.html#section-5), [RFC 5681](https://www.rfc-editor.org/rfc/rfc5681.html#section-3.2), [RFC 8985](https://www.rfc-editor.org/rfc/rfc8985.html)). [How does the receiver know which bytes went missing?](/sessions/application-layer/01-missing-bytes) teaches that side in full.
:::

## Writes, segments and reads are cut separately

:::: beat
Three different things cut the same 3,202 bytes, and their boundaries are independent: they may happen to match, and usually don't.

- **Writes.** The browser hands bytes to TCP with write calls. It might write the whole request at once, or the 102 bytes before the body and then the 3,100-byte body. TCP can send the same three segments either way, because it sizes them from the bytes waiting to go: with two writes, segment 1 holds all 102 bytes of the first and the first 1,358 of the second.
- **Segments.** TCP cuts by what it may send and how much is waiting, never by content: here 1,460, 1,460 and 282.
- **Reads.** The server program takes bytes with read calls, and a read returns up to the amount asked for, often less: whatever is ready, in order, at that moment ([recv(2)](https://man7.org/linux/man-pages/man2/recv.2.html)). With segment 1 lost, a program reading 4,096 bytes at a time gets nothing at first; once the gap fills, one read can return all 3,202 bytes. With nothing lost, the same program might get the bytes in several reads as segments land, or in at least seven if it reads 512 bytes at a time.

So a read's size says nothing about segment sizes or about the message. A read can stop in the middle of a header, a word or a number. The program has to find where the message ends on its own.

::: fig Three cuts of the same bytes
```strip
[writes] headers 102 | body 3,100
[segments] 1,460 | 1,460 | 282
[reads, segment 1 lost] *3,202
> one possible run; none of the three boundaries tells the program where the request ends
```
:::
::::

> TCP delivers bytes in order and nothing more: the application has to mark, and find, where each message ends.

## Where one request ends: Content-Length

:::: beat
HTTP/1.1 sends a request as text in a fixed layout ([RFC 9112 §2.1](https://www.rfc-editor.org/rfc/rfc9112.html#section-2.1)):

1. A **request line**: method, target and version, `POST /upload HTTP/1.1`.
2. **Header lines**, one per line: `Name: value`.
3. A **blank line**, marking the end of the headers.
4. The **body**: here 3,100 bytes of JSON.

Every line up to and including the blank line ends with two characters, carriage return and line feed, written **CRLF** or `\r\n`. The body follows no line rules: it is just bytes, and may contain anything, CRLFs included.

::: fig Counting the bytes before the body
| Line | Characters | With CRLF |
|---|---|---|
| `POST /upload HTTP/1.1` | 21 | 23 |
| `Host: api.example.com` | 21 | 23 |
| `Content-Type: application/json` | 30 | 32 |
| `Content-Length: 3100` | 20 | 22 |
| blank line | 0 | 2 |
| Request line to blank line | | **102** |
:::
::::

:::: beat
The server reads until it meets the blank line, 102 bytes into the message. It parses the headers and finds `Content-Length: 3100`: the body is the next 3,100 bytes, no more and no less. **Content-Length counts the body only**, not the request line or headers. So the request ends 3,202 bytes in, at sequence number 3,252, however the bytes were cut on the way.

A read that returns fewer bytes means keep reading. Only a closed connection or a time limit makes the request short.

This text layout is HTTP/1.1's. HTTP/2 and HTTP/3 carry the same method, headers and body as binary frames instead ([How does HTTP/2 send a whole page over one connection?](/sessions/application-layer/07-http2-one-connection)).
::::

::: fold Header order and the other way to end a body | chunked encoding
- **Header order.** Headers with different names can come in any order. Several lines with the same name keep their order, and that order can matter ([RFC 9110 §5.3](https://www.rfc-editor.org/rfc/rfc9110.html#section-5.3)); the request line always comes first. The lecturer said HTTP fixes the order of the headers.
- **Chunked encoding.** Instead of Content-Length, a sender can mark the end of a body by sending it in pieces that each state their own size, ending with a piece of size zero, any trailer fields and a blank line ([RFC 9112 §7.1](https://www.rfc-editor.org/rfc/rfc9112.html#section-7.1)).
:::

## Two requests, one connection

:::: beat
HTTP/1.1 keeps a connection open after a response unless either side says otherwise: a **persistent connection** ([RFC 9112 §9.3](https://www.rfc-editor.org/rfc/rfc9112.html#section-9.3)). The next request rides the same byte stream. Say the laptop follows the upload with a status check:

```text
GET /status HTTP/1.1
Host: api.example.com

```

That is 22 + 23 + 2 = 47 bytes. It has no body, so it carries no Content-Length: a request with neither a Content-Length nor a Transfer-Encoding header has an empty body ([RFC 9112 §6.3](https://www.rfc-editor.org/rfc/rfc9112.html#section-6.3)). Its bytes simply continue the stream: 3,253 to 3,299.

Suppose the browser sends it before the upload's response comes back, which HTTP/1.1 calls **pipelining**. If both requests are written before the third segment leaves, segment 3 can carry 329 data bytes, 2,971 to 3,299: to TCP they are just the next bytes in the stream.

The server finds the join with HTTP's rules: Content-Length says the upload ends at 3,252, so 3,253 starts the next request line.

Browsers rarely pipeline in practice; [Why does one slow file hold up a whole page on HTTP/1.1?](/sessions/application-layer/06-http1-blocking) explains why. HTTP/1.1 also discourages pipelining behind a POST unless the client can recover from a partial failure ([RFC 9112 §9.3.2](https://www.rfc-editor.org/rfc/rfc9112.html#section-9.3.2)); assume the laptop can.

::: fig Segment 3, both requests written early
```strip
[segment 3, 329 data bytes] TCP header | body 2,971 to 3,252 | *GET 3,253 to 3,299
> Content-Length 3100 puts the join at 3,253
```
:::
::::

## Now add TLS

:::: beat
Switch the URL to `https://`. The port becomes 443, and **TLS** (Transport Layer Security) encrypts everything HTTP sends. TLS sits between HTTP and TCP. On an ordinary new connection, before the first HTTP byte moves, the two sides run a TLS handshake whose messages travel on the same TCP stream, so in this version the stream from byte 51 belongs to handshake messages and the encrypted request starts later. [What does "connection established" actually mean?](/sessions/network-fundamentals/08-connection-state) covers the handshake's order and round trips.

TLS sends data in **records**. Each record starts with a 5-byte header (type, version, length) that anyone on the path can read. Once the handshake is done, everything after that header is encrypted: in TLS 1.3, the data plus 1 byte naming its real content type, followed, with the usual ciphers, by a 16-byte tag that lets the receiver detect tampering ([RFC 8446 §5.2](https://www.rfc-editor.org/rfc/rfc8446.html#section-5.2)). A record carries up to 16,384 bytes of data, so the 3,202-byte request fits one, assuming no padding:

5 + 3,202 + 1 + 16 = **3,224 bytes**

::: fig Plain vs TLS, same request
| | Plain HTTP | HTTPS, connection already open |
|---|---|---|
| Port | 80 | 443 |
| Bytes TCP carries | 3,202 | 3,224 |
| Segments | 1,460, 1,460, 282 | 1,460, 1,460, 304 |
:::
::::

:::: beat
Those segment sizes hold for a second request on a TLS connection that is already open. On a fresh connection, the client's last handshake message can share a segment with the start of the request, so the sizes shift again.

TCP cuts the record's bytes by the MSS like any others, so this one record spans all three segments. TLS can check a record's tag only once all of it has arrived, and it passes none of the record's data to HTTP until that check succeeds. Then the server reads the decrypted request with exactly the same rules as before: blank line, Content-Length, done.
::::

::: check Now lose segment 3 instead, while segments 1 and 2 arrive. What does the server's program get, what does the ACK say, and what does the laptop send again?
The program gets bytes 51 to 2,970 straight away: there is no gap in front of them. The ACK says 2,971. The laptop resends only bytes 2,971 to 3,252, and the ACK then jumps to 3,253. One difference from losing segment 1: no later segment arrives to trigger a duplicate ACK, so the sender's timer, or a probe, has to notice the loss.
:::

::: check On one connection the laptop sends the upload and then the 47-byte status GET. A bug makes the upload say `Content-Length: 3050`, though its body is 3,100 bytes, and TCP delivers every byte perfectly. Where does the server think the upload ends, where does it think the next request starts, and what goes wrong?
The body really runs from byte 153 to 3,252. Trusting the header, the server ends the upload after 3,050 body bytes, at 3,202, so the program gets JSON that is cut short. It then reads from byte 3,203 as the next request: the last 50 bytes of JSON, then the GET. That is not a valid request line. What happens next depends on the server; a typical one answers with an error such as 400 Bad Request and closes the connection, so the real GET at 3,253 is never handled. TCP did its job: only HTTP's framing says where a request ends, and here the framing was wrong.
:::

::: check As plain HTTP, a 2,920-byte request fills exactly two segments at an MSS (the most data one segment may carry) of 1,460. Sent as one TLS 1.3 record on a connection that is already open, how many segments does it take?
Three. The record is 5 + 2,920 + 1 + 16 = 2,942 bytes: 1,460, 1,460 and 22. Twenty-two bytes of overhead cost a whole extra segment, with its own TCP and IP headers.
:::
