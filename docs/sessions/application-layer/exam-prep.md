---
title: "Exam and assignment prep"
order: 2
---

# Exam and assignment prep

## What the assignment tests

The assignment is a set of multiple-correct questions: each describes a situation and lists statements, and you pick every one that is true. It goes well past the board, into the rules the RFCs set. The units teach each idea:

- **TCP numbers:** sequence and acknowledgement numbers through a handshake, data in both directions and a FIN, and what the receiver stores, acknowledges and asks for after a loss, with and without SACK: [How does the receiver know which bytes went missing?](./01-missing-bytes)
- **DNS lookups:** referrals, glue, aliases into other zones, separate TTLs and cached referrals: [How does a resolver find amazon.com's address?](./04-dns-hierarchy). Negative answers, and what each cached "no" covers: [Where does the browser look for amazon.com's address first?](./03-dns-caches)
- **HTTP/1.1:** persistent connections, pipelining and response order, and the three ways a body can end: [Why does one slow file hold up a whole page on HTTP/1.1?](./06-http1-blocking)
- **HTTP/2:** frames and streams, HPACK, the single TCP byte stream underneath, and flow-control windows: [How does HTTP/2 send a whole page over one connection?](./07-http2-one-connection)
- **HTTP/3 and QUIC:** delivery per stream after a loss, resends in new packets, shared congestion control, how requests map to streams, how its frames differ from HTTP/2's, QPACK, and the waits no protocol removes: [How does HTTP/3 stop one lost packet from stalling every stream?](./08-http3-streams)
- **QUIC's start and migration:** 0-RTT and its conditions, connection IDs and path checks: [How does QUIC start faster and survive a network switch?](./09-quic-setup-migration)
- **WebSocket:** the upgrade, masking, fragments and control frames, and the TCP stream underneath: [How does a chat message reach the other phone?](./10-chat-delivery)

[Why does one lost packet freeze a video call?](./02-video-call-freeze) and [What do you control when you buy a domain?](./05-buying-a-domain) are not in this assignment, but interviews ask about both.

## How to read a multiple-correct question

- **Judge each statement on its own.** One true statement says nothing about its neighbours; any number of them can be true.
- **Weigh the strength words.** "Can" and "may" are true if the protocol allows it at least sometimes. "Must", "always", "never", "every" and "only" need a rule with no exceptions, and one exception makes them false. Most protocol rules come with conditions.
- **Name the layer and the number before you judge.** A common wrong statement puts a true fact in the wrong place: a TCP rule credited to HTTP/2, or a stream ID treated as a position.
- **Ask what is shared.** Does the thing in the statement belong to one stream, one connection, or every connection?

## Common traps

### Counting the wrong thing

- **TCP counts bytes, and SYN and FIN count too.** The first data byte is the ISN plus one. A SYN or a FIN uses one number; a plain ACK uses none.
- **Each direction has its own count.** A side's ACK numbers always refer to the other side's bytes.
- **An ACK names the first byte still missing.** It stops at the first hole, however much arrived after it, and jumps to the next hole, or to the end, once the hole fills. SACK blocks describe bytes past the hole without moving the ACK.
- **Four numbers look alike.** A TCP sequence number names a byte in the connection and is reused on a resend. An HTTP/2 stream ID names a request, not a position. A QUIC stream offset names a byte in its stream and is kept on a resend. A QUIC packet number names one transmission and is new every time.

### Mixing up what is shared

- **HTTP/2 streams share** one TCP byte order and one connection flow-control window.
- **QUIC streams share** congestion control, but not delivery order.
- **Separate TCP connections share neither,** yet each one still holds up its own later bytes after a loss.
- **A WebSocket is one ordered stream,** whether it runs on its own TCP connection or as one stream of an HTTP/2 or HTTP/3 connection.

### Giving a job to the wrong layer

- **TCP can't see HTTP/2's stream IDs.** They sit inside the frames, which TCP treats as payload.
- **QUIC, not HTTP/3, resends lost data and runs flow control.** An HTTP/3 frame header holds only a type and a length; the QUIC stream it travels on says which request it belongs to.
- **Methods and status codes mean the same in every HTTP version.** Only the way they travel changes.
- **A slow query is the server's wait, not the network's.** No transport removes it.

### Reading "can" as "will"

- **Pipelined handlers for safe requests, such as GETs, may run at the same time,** yet their responses still leave in request order.
- **Many rules are permissions.** A server may refuse early data, a resolver may cap how long it keeps a "no", an HPACK encoder may decline to index a header, and a QUIC connection migrates only when every condition holds.
- **Reliable is not the same as successful.** QUIC repairs losses, but a stream can be reset and a connection can drop.

### Reading DNS answers

- **Referral or "no"?** Both can arrive as NOERROR with an empty answer section. An SOA record in the authority section marks a real "no", even when NS records come with it; NS records without an SOA mean "ask these servers".
- **Glue is a hint for reaching name servers,** never an authoritative answer.
- **A cached NXDOMAIN covers the name; a cached NODATA covers the name and one type.** Both are kept for the smaller of the SOA record's TTL and its MINIMUM field, and a resolver may cap that further.
- **An alias and its target are separate records,** with separate TTLs, possibly in different zones.

### Where an HTTP/1.1 body ends

- **When a response has a body, Content-Length must match it exactly.** Chunked handles sizes nobody knows yet and keeps the connection reusable; closing the connection also ends a body, but the connection can't be reused.
- **Never send both** Content-Length and Transfer-Encoding in one message.
- **No body ever follows** a HEAD request, or comes with a 1xx, 204 or 304 response, whatever the headers say.

## Practice questions

**1. Lost data or a lost ACK? Pick every correct statement.** A client sends four 500-byte segments starting at byte 2,001. The server receives all four. Its ACK for the first segment, ACK 2,501, is lost; its later ACKs arrive.

(a) The client must resend the segment at 2,001, because no ACK for it arrived.\
(b) ACK 3,001 also confirms bytes 2,001 to 2,500.\
(c) The server sends duplicate ACKs, because one of its ACKs went missing.\
(d) Had the ACK for the last segment been lost instead, the client's timer could fire and resend bytes the server already has.\
(e) A resent copy of bytes the server already has is discarded, and the server repeats its latest ACK.

::: details Answer
(b), (d) and (e).

- (a) No. ACKs are cumulative, so the next ACK covers everything the lost one confirmed.
- (b) Yes. ACK 3,001 means every byte before 3,001 has arrived.
- (c) No. Duplicate ACKs come from a gap in the data the server received, and a lost ACK leaves no gap there.
- (d) Yes. Nothing is sent after the last segment, so no later ACK can cover it, and only the timer is left.
- (e) Yes. The server already holds those bytes, keeps one copy and acknowledges again, here with ACK 4,001.
:::

**2. Fill in a whole connection.** The client's ISN is 300 and the server's is 5,000. The client sends a 60-byte request, the server answers with 200 bytes, and the client closes first. Give: (i) the ACK in the server's SYN-ACK; (ii) the request's first sequence number; (iii) the server's ACK for the request; (iv) the response's first sequence number; (v) the client's ACK for the response; (vi) the sequence number on the client's FIN; (vii) the sequence number on the server's FIN; (viii) the ACK number on the client's last ACK, and the sequence number that ACK carries.

::: details Answer
- (i) **301.** The client's SYN used up 300.
- (ii) **301.** The client's third handshake message is a plain ACK and uses no number, so data starts right after the SYN.
- (iii) **361.** The request is bytes 301 to 360.
- (iv) **5,001.** The server's SYN used up 5,000.
- (v) **5,201.** The response is bytes 5,001 to 5,200.
- (vi) **361,** the next unused client number. The server answers ACK 362.
- (vii) **5,201,** the next unused server number.
- (viii) **ACK 5,202, carrying seq 362.** The server's FIN used 5,201, and the client's own FIN used 361.

In all, the client used 62 numbers (300 to 361: SYN, 60 bytes, FIN) and the server 202 (5,000 to 5,201).
:::

**3. Referral or no such name?** A resolver is looking up the MX record of `docs.example.org`. Response A comes from a `.org` server: NOERROR, an empty answer section, and an authority section listing NS records for `example.org` that name `ns1.example.org` and `ns2.example.org`, with their addresses added. Response B comes from `ns1.example.org`: NXDOMAIN, an empty answer section, and `example.org`'s SOA record in the authority section. The zone's owner set that record's TTL to 3,600 and its MINIMUM to 300. What is each response, what TTL should the SOA in B carry, how long does the resolver keep B, and which later questions does the cached B answer?

::: details Answer
- **A is a referral.** It carries NS records, not an SOA: "ask these servers". The addresses are glue, needed here because both name servers sit inside `example.org`; the resolver uses them only to reach those servers, and asks `ns1.example.org` next.
- **B says no such name.** Nothing exists at `docs.example.org`: no record of any type. With a negative answer the authoritative server sends the SOA with the smaller of its TTL and MINIMUM, so it carries 300. The resolver keeps this "no" for 300 seconds, or less if its own cap is lower.
- **The cached B answers more than the MX question.** Until it expires, an A, AAAA or TXT question about `docs.example.org` gets "no such name" from the cache too, and a resolver that follows RFC 8020 says the same for names below it, such as `old.docs.example.org`.
:::

**4. How should each response end its body?** Pick Content-Length, chunked, closing the connection, or no body at all:

(a) a 350 KB image whose size the server knows, on a connection the browser will reuse;\
(b) a 40 MB backup file whose size the server knows, with a checksum the server works out while sending and wants to deliver after the body, to an HTTP/1.1 client that sent `TE: trailers`;\
(c) a body of unknown length for a client that speaks only HTTP/1.0;\
(d) a 304 Not Modified for a cached stylesheet.

::: details Answer
- (a) **Content-Length.** The size is known, so the receiver reads exactly that many bytes and the next response starts right after.
- (b) **Chunked,** even though the size is known. In HTTP/1.1 only a chunked body can be followed by fields: after the zero-size chunk come trailer fields, where the checksum goes, then an empty line. A Content-Length body ends at its last byte, with nowhere to put anything after it.
- (c) **Close the connection.** Chunked encoding arrived with HTTP/1.1, so an HTTP/1.0 client can't read it. The body ends when the server closes, and that connection is finished.
- (d) **No body.** A 304 never has one, whatever its headers say.
:::

**5. A brand-new HTTP/2 connection.** A browser opens a new HTTP/2 connection and sends two requests at once, on its first two streams, without changing any settings. (i) Before any WINDOW_UPDATE, how many DATA bytes can the server send across both responses? (ii) The browser's first SETTINGS frame had instead raised SETTINGS_INITIAL_WINDOW_SIZE to 1,048,576. Does your answer change? (iii) What must the browser send to let both responses run at full speed?

::: details Answer
- (i) **65,535 in total.** Each stream starts with 65,535 bytes of its own credit, but every DATA byte also uses the connection's window, which starts at 65,535 too.
- (ii) **No.** That setting raises each stream's starting window and never touches the connection's, so the total is still capped at 65,535.
- (iii) **A WINDOW_UPDATE for the whole connection, sent on stream 0,** because the connection window grows only that way; browsers send a large one as soon as the connection opens. After that, each stream needs WINDOW_UPDATEs of its own as its window runs low, since the smaller window always decides.
:::

**6. What would remove the wait?** For each delay, say whether moving from HTTP/1.1 to HTTP/2, moving from HTTP/2 to HTTP/3, or neither would remove it.

(a) Over HTTP/1.1 on one connection, without pipelining, a search box's suggestions arrive late because their request can leave only once a 2 MB product image has finished downloading.\
(b) Over HTTP/3, a packet carrying the next bytes of a video segment is lost, and the video stalls until the resend while the page's other streams keep loading.\
(c) A chat app runs its WebSocket as one stream of an HTTP/2 connection. A lost segment holding part of a photo message delays a text message sent after it.

::: details Answer
- (a) **HTTP/2.** The wait is HTTP/1.1's one response at a time per connection. On HTTP/2 the suggestions request leaves at once on its own stream, and its small response interleaves with the image's frames. A second HTTP/1.1 connection would also remove it.
- (b) **Neither.** A stream waits for its own missing bytes on any transport that delivers each stream in order; HTTP/3 already keeps the other streams from waiting with it. A player hides the stall by buffering ahead.
- (c) **Neither, on its own.** HTTP/3 would stop the loss from holding up other streams, but every WebSocket message travels in its one stream, so the text still waits behind the photo. Sending the photo as a separate HTTP request over HTTP/3 lets the text through; over HTTP/2 that request would still share TCP's one byte stream.
:::

**7. What changes on a resend?** Part of a CSS response is lost and sent again. For each number, does the resend keep the old value or get a new one?

(a) the TCP sequence number of the resent bytes, on HTTP/2;\
(b) the HTTP/2 stream ID in the resent frames;\
(c) the QUIC stream offset of the resent bytes, on HTTP/3;\
(d) the QUIC packet number that carries them.

::: details Answer
Only (d) changes. TCP sends the same bytes with the same numbers, and those bytes contain the same frame headers, so the stream ID is the same too. QUIC keeps each byte's place in its stream, so the offset stays, but it puts the bytes in a new packet with a new number. That way every acknowledgement says which copy arrived.
:::

**8. HTTP/2 frames against HTTP/3 frames.** Name two fields every HTTP/2 frame header carries that an HTTP/3 frame doesn't, and say where HTTP/3 gets that information instead.

::: details Answer
- **The stream ID.** HTTP/3 knows which request a frame belongs to from the QUIC stream it travels on.
- **The flags,** such as END_STREAM. HTTP/3 ends a request or response by closing its side of the QUIC stream.

An HTTP/3 frame is only a type, a length and a payload. Jobs that needed HTTP/2 frames of their own, such as flow control, resets and pings, belong to QUIC.
:::

**9. QPACK with no room to wait.** A browser leaves SETTINGS_QPACK_BLOCKED_STREAMS at its default of 0 but allows a 4,096-byte dynamic table. What does that force the server's encoder to do, and what does it cost?

::: details Answer
No stream may ever wait for a table entry. So the encoder may use the static table, dynamic entries the browser has already acknowledged, or fields sent in full, and nothing else. Header blocks then always decode on arrival, at the cost of weaker compression for headers whose entries are still in flight. Had the browser also left the table size at its default of 0, there would be no dynamic table at all: only the static table and fields sent in full.
:::

**10. Who can send 0-RTT data?** Which of these phones can send its first request as 0-RTT data to a site?

(a) a phone visiting the site for the first time;\
(b) a phone that connected yesterday, but whose session ticket didn't offer early data;\
(c) a phone holding a ticket that allowed early data, issued 9 days ago;\
(d) a phone holding a ticket from two hours ago that allows early data, sending a GET for a product page.

What happens to (d)'s request if the server refuses the early data anyway?

::: details Answer
Only (d).

- (a) A first connection has no secret from an earlier one to derive early keys from.
- (b) The server has to have offered early data in the ticket.
- (c) TLS 1.3 caps a ticket's lifetime at 7 days, so this one has expired.
- (d) Yes, and a GET is safe to repeat if the early data is replayed.

If the server refuses, it ignores the early packets and finishes a normal handshake, and the phone sends the GET again with full protection, one round trip later than if the early data had been accepted.
:::

**11. Migration rules. Pick every correct statement.** A phone has an HTTP/3 connection to a video site.

(a) If the phone's home router gives its traffic a new public port while the phone stays on the same Wi-Fi, the server sees a known connection ID from a new address and checks that path.\
(b) The server can move the connection to a new server address in the middle of the connection, as long as it checks the path.\
(c) If the server sent `disable_active_migration`, the phone must not deliberately move this connection to another network.\
(d) A phone that stays offline longer than the idle timeout finds the connection gone, however many spare connection IDs it holds.\
(e) Until the new path is checked, the server sends at most three times as many bytes as it has received from that address.

::: details Answer
(a), (c), (d) and (e).

- (a) Yes. NAT rebinding looks like a move to the server, and it validates the new address before trusting it.
- (b) No. Only the client changes address during a connection. A server can offer one preferred address during the handshake, and the client may move to it once the handshake is confirmed.
- (c) Yes, while it uses the server address of the handshake. The rule doesn't cover moving to a preferred address the server offered.
- (d) Yes. After the idle timeout both sides drop the connection's state.
- (e) Yes. That limit stops an attacker from pointing a big response at a victim's address.
:::

**12. Frames inside a long WebSocket message.** A browser is sending a long message as several fragments. Which of these may it send between the first and the last fragment?

(a) a ping;\
(b) a pong answering the server's ping;\
(c) the first frame of a different text message;\
(d) a close frame.

What does that mean for a short chat message typed while a large file goes out as one fragmented message?

::: details Answer
(a) and (b). Ping and pong are control frames, and control frames may go between the fragments of a message. A close is a control frame too, but once it is sent no more data frames may follow, so the message never gets its last fragment. The fragments of two data messages may not be mixed unless an extension allows it, so (c) waits.

So the short chat message waits for the file's last fragment: a queue inside the WebSocket itself, on top of TCP's. Apps avoid it by sending big files as many small messages or over a separate request.
:::

::: tip How this course is graded
The published split, 50% assignments and 50% a capstone project, is in [Network fundamentals](/sessions/network-fundamentals/). At the end of this class the lecturer added detail:

- **The project** is done in teams. Where projects turn out not to be practical, since some need a lot of compute or simulation, vivas may replace them; the syllabus says a viva or assessment can follow the project.
- **Submitting is not enough.** Your problem-solving percentage (PSP on the board) is multiplied by your score in the exam on the assignments, held at the end of term (the lecturer called it a quiz), and that product is the assignment half.
- **The exam** can include questions taken straight from the dashboard MCQs and questions on the assignments set outside the dashboard.
- **Dashboard assignments** can include coding questions as well as MCQs. Once the advanced topics start, expect at least one assignment outside the dashboard every two classes, implemented and submitted as a Docker image, on GitHub or on a cloud platform.
- **Official reading** goes in the syllabus sheet's additional resources column (column E). It may not count towards grades directly. This session's four are on [Go deeper](./go-deeper).
:::
