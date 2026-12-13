---
title: "Exam and assignment prep"
order: 2
---

# Exam and assignment prep

## What the assignment tests

The questions are built from claims about single layers, so the skill is knowing exactly what each layer sees, changes and promises.

- **Each layer's job and address:** which layer each protocol and each kind of address belongs to: [What is the journey of a request from your laptop to a server?](/sessions/network-fundamentals/03-request-journey)
- **Cutting a request into segments:** sizes from the MSS, where the cuts fall in the HTTP message, and sequence numbers as byte positions: [Why does your request get cut into pieces?](/sessions/network-fundamentals/04-cut-into-pieces)
- **The byte stream:** how writes, segments and reads relate, Content-Length, a second request on the same connection, a lost segment, and TLS records: [How does the server know where your request ends?](/sessions/network-fundamentals/05-where-requests-end)
- **A smaller link on the way:** Don't Fragment set or clear, ICMP, fragment sizes and offsets, and reassembly: [How does a packet find a server it has never heard of?](/sessions/network-fundamentals/06-hop-by-hop)
- **What a router changes, frame sizes, and the "what's inside" fields:** [Why does the MAC address change at every hop?](/sessions/network-fundamentals/07-mac-per-hop)
- **Connections and the TLS handshake:** what names a connection, and what setting one up costs: [What does "connection established" actually mean?](/sessions/network-fundamentals/08-connection-state)

## Common traps

### Sizes

- **Work from the inside out.** Data, then the TCP header, then the IP header: the MTU caps that total. Ethernet II's 14-byte header and 4-byte FCS go on after the cap.
- **1,460 assumes no options.** Every byte of TCP options in each segment comes out of the data. Size the segments from what is actually left.
- **Size each frame from its own packet.** Ethernet's only padding rule is its 64-byte minimum frame.
- **Fragment room is a multiple of 8.** Each fragment except the last carries (MTU − 20) bytes of IP data, rounded down to a multiple of 8, because the offset field counts in 8-byte units; the offset is the fragment's first data byte ÷ 8. IP splits its own data, and the TCP header is simply the first 20 bytes of it.

### The byte stream

- **TCP cuts by the MSS and by what is waiting to send.** It sees one stream of bytes, however the program handed them over.
- **A read returns whatever is ready,** up to the size asked for. Only HTTP's framing says when a message is complete.
- **Content-Length counts the body only,** not the request line or headers. The body starts after the blank line.
- **Sequence numbers place bytes in the stream.** Where one HTTP message ends and the next begins is HTTP's business: Content-Length or chunk sizes.

### Loss

- **The acknowledgement names the first byte not yet received in order.**
- **The program reads only in-order bytes.** The receiver normally buffers what arrives after a gap until the gap fills.
- **Resending starts at the first unacknowledged byte.** Without SACK the sender can't tell which later bytes arrived, so it may resend some the receiver already holds, and the receiver drops the copies. Nobody asks for a resend by name.
- **A lost fragment loses the whole packet.** The destination throws away the other fragments; TCP resends the whole segment.

### Routers

- **The IP header names the two ends of the journey.** A next hop's IP address is used only to find its MAC with ARP.
- **A router builds a new frame for each link** and, in the IP header, lowers the TTL and recomputes the header checksum. The IP payload passes through untouched unless the router also does NAT.
- **Forwarding reads the frame's destination MAC and the IP header.** Only the sending host's TCP makes segments.
- **Don't Fragment set:** a router drops a packet too big for the next link and reports the link's limit with ICMP "fragmentation needed". Path MTU discovery learns the limit from that message.

### TLS

- **Each TLS 1.3 record adds 22 bytes:** a 5-byte header, 1 byte of content type and a 16-byte tag with the usual ciphers, assuming no padding. Cut segments from the record bytes, not the HTTP bytes.
- **TCP cuts records like any other bytes,** by the MSS.
- **A port names a program on the host.** Forwarding reads the IP header, encrypted payload or not.

## Practice questions

Unless a question says otherwise, assume IPv4 with 20-byte headers, no TCP options, a sender that fills every segment it can, and a receiver that keeps data arriving after a gap.

**1. A smaller MSS.** On a VPN, a phone's connection has an MSS of 1,360 bytes. It sends a 5,000-byte request whose request line, headers and blank line take 140 bytes. The first byte is numbered 1,001. How many segments, what sizes, and what sequence number starts each? Which segments carry any of the HTTP header?

::: details Answer
- 5,000 = 3 × 1,360 + 920: four segments of 1,360, 1,360, 1,360 and 920 bytes.
- They start at 1,001, 2,361, 3,721 and 5,081. The last carries bytes 5,081 to 6,000.
- The 140 header bytes are 1,001 to 1,140, all in segment 1. The other three carry only body bytes, each behind its own TCP header.
:::

**2. Options take their share.** Every segment on a connection carries a 12-byte TCP option, and the path MTU is 1,500 on Ethernet II links. What is the most data one segment can carry? The server then sends a 4,500-byte response: give each segment's data, IP packet and frame sizes.

::: details Answer
- TCP header: 20 + 12 = 32 bytes. Data: 1,500 − 20 − 32 = **1,448**.
- 4,500 = 3 × 1,448 + 156: four segments.
- Packets: 1,500, 1,500, 1,500 and 156 + 32 + 20 = 208.
- Frames: 1,518, 1,518, 1,518 and 208 + 14 + 4 = 226.
:::

**3. Losing two in a row.** The server sends a 5,840-byte response as four full 1,460-byte segments, starting at sequence number 7,001. Segments 2 and 3 are lost; 1 and 4 arrive. What does the client's TCP acknowledge after each arrival, and what can the browser read? What must the server send again? Then the resent segment 2 arrives: what is the acknowledgement now?

::: details Answer
- The segments carry 7,001 to 8,460, 8,461 to 9,920, 9,921 to 11,380 and 11,381 to 12,840.
- After segment 1: ACK 8,461, and the browser can read 7,001 to 8,460.
- After segment 4: ACK 8,461 again. Segment 4 waits in the buffer; the browser gets nothing new.
- The server must send 8,461 to 11,380 again: both missing segments. Without SACK it can't tell that segment 4 arrived, so it may resend that too, and the client drops the copy.
- When segment 2 arrives: ACK 9,921, and the browser can read through 9,920. Segment 4 still waits behind the gap at 9,921. When segment 3 arrives, the ACK jumps to 12,841 and the browser gets the rest at once.
:::

**4. How many reads?** A server reads into a 1,024-byte buffer. A request's request line, headers and blank line take 180 bytes, and its Content-Length is 2,500. Nothing is lost. What is the fewest reads that can return the whole request? Could it take more? How does the server know it has all of it?

::: details Answer
- The request is 180 + 2,500 = 2,680 bytes. At most 1,024 per read: at least three reads (1,024, 1,024, 632).
- It can take many more. Each read returns whatever has arrived, which can be far less than the buffer.
- The server reads until the blank line, finds Content-Length: 2500, and keeps reading until it has 2,500 bytes after the blank line. Read sizes and segment boundaries play no part.
:::

**5. No Content-Length.** A response carries `Transfer-Encoding: chunked` instead of a Content-Length. Its body arrives as `190`, CRLF, 400 bytes, CRLF, then `96`, CRLF, 150 bytes, CRLF, then `0`, CRLF, CRLF. How many bytes of content does it deliver, and how does the browser know the body has ended? Why would a server send this?

::: details Answer
- Each chunk starts with its size in hex. 0x190 = 400 and 0x96 = 150, so the content is 550 bytes. The size lines and CRLFs around them are framing, not content.
- The chunk of size 0, then an empty line, marks the end. (Optional trailer fields may sit between the two.)
- A server uses it when it starts sending before it knows the total size, as when it streams a result as it builds it. Either way, the end comes from HTTP's framing, never from TCP.
:::

**6. Two responses, one stretch of bytes.** On a persistent connection the browser has sent two GET requests, and the two responses arrive back to back. The first response's status line, headers and blank line take 160 bytes, and it says Content-Length: 240. Counting from 1 at the start of the first response, at which byte does the second response start? How does the browser know?

::: details Answer
Byte 401. The first response is 160 + 240 = 400 bytes long, so the second starts right after. The browser learns that from the first response's Content-Length; TCP's sequence numbers only keep the bytes in order.
:::

**7. Fragments at MTU 576.** A 1,400-byte IPv4 packet with a 20-byte header, carrying a TCP segment, meets a link with MTU 576. Don't Fragment is clear. Give each fragment's data size, offset, more-fragments flag and total length. How many more bytes cross the narrow link than the packet itself held?

::: details Answer
- IP data: 1,400 − 20 = 1,380 bytes. Room per fragment: 576 − 20 = 556, rounded down to a multiple of 8: 552.
- Fragment 1: 552 bytes, offset 0, more fragments 1, length 572.
- Fragment 2: 552 bytes, offset 552 ÷ 8 = 69, more fragments 1, length 572.
- Fragment 3: 276 bytes, offset 1,104 ÷ 8 = 138, more fragments 0, length 296.
- 572 + 572 + 296 = 1,440 bytes, 40 more than the packet: two extra 20-byte IP headers.
:::

**8. After the warning.** A sender has learned from an ICMP message that the path MTU to a server is 576. How much data can each segment carry with no TCP options, and with a 12-byte option? Over IPv6, who may split a packet that is too big for a link on the way?

::: details Answer
- No options: 576 − 20 − 20 = **536** bytes. (536 is also what TCP assumes over IPv4 when the other side announces no MSS.)
- With a 12-byte option: 576 − 20 − 32 = **524** bytes.
- Only the sending machine. IPv6 routers never fragment: they drop the packet and send ICMPv6 "Packet Too Big" with the limit.
:::

**9. A router that also does NAT.** On an HTTPS connection, Laptop 2 sends a segment from 192.168.1.9:50000 to 198.51.100.10:443. Router 1, the hostel router, receives it over Wi-Fi and forwards it over Ethernet, and its NAT table maps 192.168.1.9:50000 to 203.0.113.7:40003. What changes in the packet, and what stays the same?

::: details Answer
- **Changes:** the whole link header (an 802.11 header in, an Ethernet header out, with Router 1's outside card as the source MAC and the next router's as the destination), the FCS, the TTL (down by 1), the source IP (to 203.0.113.7), the source port (to 40003), the IP header checksum and the TCP checksum. Both checksums cover the address, and the TCP one also covers the port.
- **Stays:** the destination IP and port, the sequence and acknowledgement numbers, and the data. The data is TLS records, which Router 1 forwards without reading.
:::

**10. Read the "what's inside" fields.** A frame arrives with EtherType 0x86DD. The header inside says the next protocol is 17, and the destination port is 53. What is in each layer? Which of these fields does a router read to forward the packet?

::: details Answer
- 0x86DD means an IPv6 packet. Protocol 17 is UDP. Port 53 is DNS, so this is most likely a DNS query.
- A router accepts the frame by its destination MAC, then reads the IPv6 header to choose the next hop. It needs neither the protocol nor the port, though some routers hash the ports to spread flows over equal paths.
:::

**11. A big upload over TLS.** A client sends 40,000 bytes of HTTP over an open TLS 1.3 connection, with a 16-byte tag and no padding per record. TLS fills each record with up to 16,384 bytes of data before starting the next. How many records, and how many bytes does TCP carry? With an MSS of 1,460, how many segments does that take, compared with plain HTTP? Does the first record end at a segment boundary?

::: details Answer
- Records carry 16,384, 16,384 and 7,232 bytes of data. Each adds 22, so they are 16,406, 16,406 and 7,254 bytes: 40,066 in all.
- 40,066 bytes is 27 full segments and one of 646 bytes: 28 segments. Plain HTTP's 40,000 bytes also take 28, the last one 580 bytes. The overhead changed the last segment's size, not the count.
- No. The first record ends at stream byte 16,406, which falls in segment 12, 346 bytes in. The rest of segment 12 is the start of the second record.
:::

**12. Setup cost.** The round trip to a server is 180 ms and it does 30 ms of work per request. How long until the response arrives on a fresh HTTPS connection with TLS 1.3, on a fresh plain HTTP connection, and on a connection already open? What if the server only speaks TLS 1.2?

::: details Answer
- TLS 1.3, fresh: TCP handshake, TLS handshake, then request and response: 3 × 180 + 30 = 570 ms.
- Plain HTTP, fresh: 2 × 180 + 30 = 390 ms.
- Already open: 180 + 30 = 210 ms.
- TLS 1.2 needs two round trips for its handshake: 4 × 180 + 30 = 750 ms.
:::

**13. Same network?** A network uses mask 255.255.255.224. How many devices fit? Are 10.0.5.70 and 10.0.5.100 on the same network?

::: details Answer
- 224 is 11100000, so 5 host bits: 2⁵ − 2 = 30 devices.
- 70 AND 224 = 64, and 100 AND 224 = 96. They are on 10.0.5.64 and 10.0.5.96: different networks, so traffic between them goes through a router.
:::

**14. How big can one NAT get?** Router 1 has one public address and gives each inside address and port its own outside port, from 1,024 to 65,535. If every laptop opens each connection from a new source port, how many connections can the whole hostel hold open at once? What do real NATs do to stretch that?

::: details Answer
65,535 − 1,024 + 1 = 64,512 connections, shared by everyone behind the router. Real NATs can give the same outside port to different inside machines whose connections head for different destinations, telling them apart by the far end's address and port. Rows for idle connections also expire and free their ports.
:::
