---
title: "Application layer protocols"
date: "2026-11-05"
part: "dns"
summary: "How TCP finds and resends missing bytes, why live calls use UDP, how DNS finds an address and what buying a domain controls, how far one lost packet stalls a page on HTTP/1.1, 2 and 3, and how a chat message reaches a phone."
---

## You'll be able to

- Work out TCP sequence and acknowledgement numbers by hand in both directions, from the handshake to the last FIN, and say what each side does when a segment or an ACK is lost.
- Explain why one lost packet freezes a video call on TCP, why a faster connection doesn't fix it, and when UDP is the wrong choice.
- Trace a DNS lookup through the caches and the resolver's walk from the root to the right server, and say how long a cached answer, or a cached "no", lasts.
- Say what buying a domain gives you, who keeps which record, and how far DNS can go in splitting traffic between regions.
- Follow one page through HTTP/1.1, HTTP/2 and HTTP/3, and name the wait each version removes: HTTP's response order, TCP's byte order, or neither, because the server itself is slow.
- Explain how QUIC saves round trips and survives a switch from Wi-Fi to mobile data, and design how a chat message reaches a phone that is online, offline or reconnecting.

## The story so far

[Network fundamentals](/sessions/network-fundamentals/) followed one request down through the layers and across the network: addresses, routing, ports, the TCP handshake and how a receiver finds where a message ends. Two questions were left open. What does TCP do when part of the data goes missing? And how do the protocols your code actually talks to sit on top of it?

This session answers both, from the bottom up. It starts with how TCP numbers and repairs bytes, and why live calls use UDP instead. Then DNS: where the browser looks for an address, how a resolver walks from the root to the right server, and what you control when you buy a domain. Then one page of three files goes through HTTP/1.1, HTTP/2 and HTTP/3, so you can see exactly which wait each version removes, before QUIC's faster start and the chat design the class ended with. The examples are the class's own: the board's lost segment, a frozen video call, `www.amazon.com`, GoDaddy and Route 53, an Amazon reload in DevTools and WhatsApp.

[WebRTC, scaling and consistent hashing](/sessions/scaling-consistent-hashing/) picks up where this ends: how two phones set up a call directly, then how a system grows beyond one server.
