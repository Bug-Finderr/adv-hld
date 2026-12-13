---
title: "Cheat sheet"
order: 3
---

# Cheat sheet

## Every fix brings a new problem

| Topic | Remember |
|---|---|
| The course's idea | No fix comes free. Name the new problem each one brings, and choose which you can live with |
| ACID | Atomic: commits together or not at all. Consistent: your rules hold. Isolated: concurrent transactions kept apart, to the level you choose. Durable: a reported commit survives a crash, usually because its log record reached disk first. One engine on one machine gives you all four; across shards they take extra coordination |
| Chat shard key | Conversation ID: opening a chat hits one shard, the home screen asks every shard. User ID: the home screen is one read, each message two writes, usually on two shards, that can half-fail |
| Two writes, two shards | Two-phase commit, or one local write plus a note that the other copy is owed, retried until it lands and safe to repeat |
| Replication | Spreads reads and survives losing a site. Not a backup: a bad `DELETE` reaches every copy. A write the leader confirmed before any follower had it dies with the leader |
| Three different things | Quorum: how many copies confirm a write or answer a read. Leader election (consensus): who takes writes next. 2PC: does one write that spans shards commit everywhere. None brings back a write no survivor holds |
| Sync vs async | Sync: wait for the reply. Async: drop an event in a queue and move on; with several workers, events can be handled out of order |
| Ambiguous output | One step succeeds, another fails quietly. Committed with the reply lost looks like never arrived. Detect with monitoring, then diagnose |
| Idempotency | Twice has the same effect as once: f(f(x)) = f(x). For a payment, one request ID per payment, not per attempt, claimed in a unique column in the same transaction; a repeat gets the stored result. The lost reply is the app's, not TCP's ACK |

## Layers

| Layer | Its job | Data unit | Address | Examples |
|---|---|---|---|---|
| 7 Application | What the program says | Message | Names, URLs | HTTP, DNS, SMTP |
| 6 Presentation | Encoding | | | UTF-8, JPEG, TLS encryption in OSI's view |
| 5 Session | Managing a conversation | | | |
| 4 Transport | Program to program | Segment (TCP) | Port, 16 bits | TCP, UDP |
| 3 Network | Machine to machine, across networks | Packet | IP, 32 bits in IPv4 | IP, ICMP |
| 2 Data link | To the next device on this link | Frame | MAC, 48 bits | Ethernet, Wi-Fi, ARP |
| 1 Physical | Bits as signals | Bits | | Copper, fibre, radio |

| Topic | Remember |
|---|---|
| Models | OSI has 7 layers. TCP/IP merges 5 to 7 into the application layer; the class drew 5 layers, RFC 1122 names 4. "Layer 7" is OSI's number |
| L4 vs L7 balancer | L7 reads the request (path, headers), so it ends TCP and TLS. L4 picks per connection without reading the request |
| Unwrapping | EtherType (0x0800 is IPv4) → IP protocol (6 is TCP) → port → program. Each layer reads only its own header |

## The running example

| Topic | Remember |
|---|---|
| Request | `POST /upload`, 102 bytes of request line, headers and blank line, then a 3,100-byte body: 3,202 bytes, plain HTTP to port 80 |
| Addresses | Laptop 192.168.1.8/24. Gateway: Router 1 at 192.168.1.1, public address 203.0.113.7. Server 198.51.100.10 |
| Ports | 51514 to 80. Router 1 maps 192.168.1.8:51514 to 203.0.113.7:40001; Laptop 2's 192.168.1.9:51514 gets 40002 |
| Handshake | SYN seq 50. SYN+ACK seq 81, ack 51. ACK seq 51, ack 82. The request starts at byte 51 |
| Segments | 1,460 (51 to 1,510), 1,460 (1,511 to 2,970), 282 (2,971 to 3,252). Packets 1,500, 1,500, 322. Ethernet frames 1,518, 1,518, 340. Final ACK 3,253 |
| Time | 250 ms round trip, 20 ms of server work. Open connection 270 ms; fresh plain HTTP 520 ms; fresh HTTPS with TLS 1.3 770 ms |

## Sizes

| Topic | Remember |
|---|---|
| MSS | MTU − 20 (IP) − 20 (TCP) = 1,460 on a 1,500-byte MTU. A ceiling: options and smaller links shrink it. None announced: 536 over IPv4 |
| Frame | Ethernet II adds a 14-byte header and 4-byte FCS outside the MTU. Wi-Fi headers are longer. Padding only below the 64-byte minimum frame |
| Fragments | Room = (MTU − 20) rounded down to a multiple of 8. Offset = first data byte ÷ 8. More-fragments set on all but the last. TCP header only in the first. Only the destination reassembles |
| Smaller link, DF set | Drop, ICMP "fragmentation needed" with the limit, sender shrinks its segments. Lost ICMP gives a black hole: probing or MSS clamping fixes it |
| IPv6 | Routers never fragment; they send "Packet Too Big". Every link carries at least 1,280 |
| TLS 1.3 record | 5-byte header + data + 1 content type + 16 tag = data + 22, with the usual 16-byte tag and no padding. Up to 16,384 data bytes per record |

## TCP and HTTP

| Topic | Remember |
|---|---|
| Sequence numbers | Count bytes, not segments: each segment carries its first byte's position. A SYN uses one number |
| Byte stream | One ordered stream, cut by the MSS and what is waiting to send. A read returns up to what was asked, often less |
| Lost segment | The program reads only in-order bytes; the receiver buffers what arrives after a gap. The ACK names the first byte not yet received in order. Resending starts there; without SACK, bytes that already arrived may go again too |
| Checksum | Inverted one's-complement sum over the segment plus both IPs, protocol and length. Damaged means dropped silently; the sender resends what was never acknowledged |
| Request layout | Request line, headers, blank line, each ending in CRLF, then the body. Header names in any order |
| Content-Length | Counts the body only. Keep reading until you have it. Chunked encoding is the other way to mark the end |
| Persistent connection | HTTP/1.1 keeps the connection open; later requests continue the same byte stream. HTTP framing marks where each ends |
| TLS | Sits between HTTP and TCP. TCP cuts the record bytes by the MSS like any others |

## Connections

| Topic | Remember |
|---|---|
| Handshake | SYN, SYN+ACK, ACK: one round trip. Real starting numbers are random 32-bit values. The SYNs normally carry each side's MSS |
| Established | State at both ends, not a reserved wire. NATs and firewalls on the way keep state too |
| Socket | Kernel object: both ends' addresses, sequence numbers, a send buffer and a receive buffer |
| Identity | Local IP, local port, remote IP, remote port. A listening socket names only its own port and takes new connections |
| Refusals | Closed port: reset, "connection refused". Firewall drop: silence until timeout. Ping is ICMP, with no ports |
| Setup cost | TCP 1 round trip, TLS 1.3 1 more, TLS 1.2 2 more. Reuse connections |

## Routing and links

| Topic | Remember |
|---|---|
| Next hop | AND the destination with your mask. Same network: ARP for it. Otherwise ARP for the default gateway |
| Router | Longest matching range in its routing table gives the next hop. Then it forgets the packet |
| Per hop | A new frame for each link; in the IP header, TTL down by 1 and its checksum redone. A NAT router also rewrites the source and both checksums |
| TTL | Minus 1 per router; at 0, drop and send ICMP "time exceeded". Starts at 64 on Linux, macOS and Android, 128 on Windows |
| MAC | Names a card on one link. Set at the factory, can be overridden; phones randomise it per network |

## Addresses and NAT

| Topic | Remember |
|---|---|
| Private ranges | 10.0.0.0/8, 172.16.0.0/12, 192.168.0.0/16. 100.64.0.0/10 is shared space for carrier-grade NAT. 169.254.x.x: link-local, usually because no DHCP server answered |
| DHCP | Address, mask, gateway, DNS servers and a lease. Renews at half the lease, asks any server at seven-eighths |
| Subnet | Usable = 2^(host bits) − 2: network and broadcast addresses reserved, the router uses a normal one. /24 gives 254, /22 1,022, /20 4,094 |
| NAT (PAT) | Router maps inside address and port to its public address and a free outside port. The first outgoing packet creates the row. The server only ever sees the public pair |
| Not a firewall | Mapping rewrites; filtering decides what gets in. Port forwarding is a row added by hand |
| Clocks | Socket closed, then TIME-WAIT (2 × MSL, 60 s on Linux). NAT row's idle timeout. DHCP lease. Each frees something different |
