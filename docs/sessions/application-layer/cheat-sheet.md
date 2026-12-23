---
title: "Cheat sheet"
order: 3
---

# Cheat sheet

## TCP and UDP

| Topic | Remember |
|---|---|
| Sequence numbers | Count bytes, not segments. First data byte = ISN + 1. Next start = start + length. SYN and FIN use one number each, a plain ACK none. Each direction counts separately, from its own random ISN |
| ACK | "I have every byte before this one; send this one next." Cumulative: it stops at the first hole and jumps when the hole fills. A lost ACK is covered by the next one |
| After a loss | Later bytes are checked and stored but not handed to the app. Each out-of-order arrival draws a duplicate ACK. SACK blocks report what sits past the gap; the ACK doesn't move |
| Resend | Same sequence numbers. Sent after 3 duplicate ACKs (fast retransmit) or when the timer fires (RFC 6298 recommends a 1 s floor; Linux uses 200 ms). The sender keeps bytes in its send buffer until an ACK covers them |
| Closing | Each side sends its own FIN. Data ending at byte N, then a FIN at N + 1, is acknowledged with N + 2 |
| HOL blocking | One missing item at the front of a queue holds up everything behind it. In TCP: the later bytes in that direction of that connection |
| UDP | 8-byte header: ports, length, checksum. No handshake, order, resend or congestion control. Live calls, games, DNS lookups |
| Calls avoid TCP | Because of the wait after every loss, not the one-round-trip handshake. More bandwidth doesn't shorten the wait |

## DNS

| Topic | Remember |
|---|---|
| Caches | Browser, OS, home router, resolver is one common order; secure DNS can skip the OS and router. A never-seen name and an expired one are both a miss |
| Resolver | Handed out by your network, replaceable (8.8.8.8, 1.1.1.1), and a policy point. UDP port 53, TCP for big answers |
| The walk | Root, then TLD, then authoritative: two referrals, one answer. Phone to resolver is recursive; resolver to servers is iterative. 13 root identities, 12 operators, 2,058 anycast instances in December 2026 |
| Zones | A server answers only for its zone; authority stops where a part is delegated. Glue: name-server addresses sent with a referral, a hint and never an answer |
| Aliases | A CNAME restarts the lookup at its target, maybe in another zone. A CNAME and its target keep their own TTLs (a Route 53 alias record takes its target's). Cached referrals skip the root and TLD |
| Negative answers | NXDOMAIN: no such name, any type. NODATA: NOERROR, empty answer, the name exists without that type. Both carry the SOA, sometimes with NS; a referral carries NS without an SOA. Kept for min(SOA TTL, MINIMUM), capped by the resolver |
| What a "no" covers | Cached NXDOMAIN: the name, every type. Cached NODATA: that name and type only; other records are untouched |

## Domains and traffic

| Topic | Remember |
|---|---|
| Four parties | ICANN leads the policy and IANA carries it out. The registry runs a TLD (Verisign `.com`, NIXI `.in`). The registrar sells names (GoDaddy). The DNS host runs your authoritative servers (Route 53, Cloudflare) |
| Buying | Availability is checked at the registry, never by a lookup. A lease of 1 to 10 years. The registry keeps your name servers' names, plus glue. Nothing loads until records exist and the registry points at their servers |
| Records | A, AAAA, CNAME (never on the bare domain), MX, TXT, NS, SOA |
| Traffic split | Route 53 can pick a region per lookup: geoproximity, latency, failover with health checks. It sees the resolver unless EDNS Client Subnet is sent. The TTL delays failover. Each region still needs load balancers |

## HTTP/1.1, 2 and 3

| Topic | Remember |
|---|---|
| HTTP/1.1 | Text. Persistent connections by default. One response at a time per connection, in request order: application-layer HOL. Up to 6 connections per host, each with its own handshake and buffers |
| Pipelining | Requests go without waiting; handlers of safe requests may run at once; responses still leave in request order. Off in browsers |
| Body ends | Content-Length (must match the body), chunked (size unknown, connection reusable) or closing the connection (not reusable). Never both headers. No body for HEAD, 1xx, 204, 304 |
| HTTP/2 | Binary frames, 9-byte header with a stream ID. Browser streams are odd. DATA frames interleave; a ready response goes first. HPACK: static and dynamic tables, the encoder chooses what to index |
| Flow control | Stream and connection windows. The connection starts at 65,535 and grows only by WINDOW_UPDATE. Only DATA counts. An empty connection window stops DATA on every stream; HEADERS still go |
| Transport HOL | Every HTTP/2 stream shares one TCP byte stream: a lost segment traps later bytes of every stream. Six HTTP/1.1 connections can win on lossy links |
| HTTP/3 | QUIC over UDP; order within a stream only. One browser-opened two-way stream per request (0, 4, 8); one-way control and QPACK streams. A frame header is type and length, no stream ID. QUIC does resends and flow control |
| Four numbers | TCP sequence number: a byte's place, reused on a resend. HTTP/2 stream ID: which request. QUIC stream offset: a byte's place in its stream. QUIC packet number: one transmission, new on every resend |
| QPACK | Table changes travel on the encoder stream. A header block can wait for an insertion still in flight; only streams that refer to it wait. The decoder caps waiting streams; the default cap is 0 |
| Three waits | HTTP response order: fixed by HTTP/2 or more connections. TCP byte order: narrowed by QUIC. The server's own work: no protocol fixes it |

## QUIC's start and migration

| Topic | Remember |
|---|---|
| Round trips before the request | TCP + TLS 1.2: 3. TCP + TLS 1.3: 2. QUIC: 1. QUIC 0-RTT: 0. The response always takes one more |
| 0-RTT | Needs a ticket allowing early data from an earlier connection, at most 7 days old. The server may refuse: resend, one round trip lost. Replayable, so safe requests only. Weaker forward secrecy |
| Migration | Found by connection ID, not IP and port. The server checks the new path (PATH_CHALLENGE, PATH_RESPONSE), sends at most 3× what it received until then, and restarts congestion control unless only the port changed. Needs: server allows it, client moves after the handshake, UDP passes, no idle timeout, spare IDs, a load balancer that routes by ID |
| Finding HTTP/3 | An Alt-Svc header or an HTTPS DNS record. Fall back to TCP when UDP is blocked |

## Live updates and chat

| Topic | Remember |
|---|---|
| Server speaks first | Polling (wasteful), long polling, server-sent events (server to client only), WebSocket (either side, any time) |
| WebSocket | HTTP/1.1 Upgrade, then 101, then frames, not HTTP. The client masks every frame, even over `wss`; the server never does. Control frames, at most 125 bytes, may sit between fragments. One ordered stream, so HOL still applies, even over HTTP/3 |
| Chat path | Client to server, never peer to peer. Store, then deliver: down the WebSocket if connected, a push through APNs or FCM (best effort) if not |
| Reconnect | Long-lived is not permanent. Send the highest message number held with none missing; the server sends the rest. Client-chosen message IDs stop duplicates |
| Ticks | Sent (the server stored it), delivered (the phone got it), read (the person opened it). None is a TCP ACK |
