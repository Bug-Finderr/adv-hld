---
title: "Go deeper"
order: 4
---

# Go deeper

## The request's journey

- [Primer on latency and bandwidth (High Performance Browser Networking)](https://hpbn.co/primer-on-latency-and-bandwidth/): where a request's time goes, from the speed of light in fibre to the last mile. A longer take on the 250 ms round trip in this session.
- [Building blocks of TCP (High Performance Browser Networking)](https://hpbn.co/building-blocks-of-tcp/): the handshake, flow control and lost packets turned into latency numbers. The best next read for design work.
- [What happens when you type google.com](https://github.com/alex/what-happens-when): a community write-up of every step from keypress to page, including ARP and DNS. Good material for the interview classic.
- [Path MTU discovery in practice (Cloudflare)](https://blog.cloudflare.com/path-mtu-discovery-in-practice/): how lost "fragmentation needed" messages break real connections, and what a large network does about it.
- [Beej's guide to network programming](https://beej.us/guide/bgnet/): a free, friendly guide to sockets in C: `socket()`, `bind()`, `listen()`, `accept()` and `recv()`, with working code.

## The standards behind this session

- [RFC 9293, TCP](https://www.rfc-editor.org/rfc/rfc9293.html): section 3.1 is the header field by field, 3.4 sequence numbers, 3.5 the handshake.
- [RFC 9112, HTTP/1.1](https://www.rfc-editor.org/rfc/rfc9112.html): section 2 is the message layout, section 6 how a receiver finds where a body ends.
- [RFC 8446, TLS 1.3](https://www.rfc-editor.org/rfc/rfc8446.html): section 2 walks the handshake, section 5 the record layer and its overhead.
- [RFC 1918](https://www.rfc-editor.org/rfc/rfc1918): the short document that defines the private address ranges and why they exist.
- [RFC 3022, traditional NAT](https://www.rfc-editor.org/rfc/rfc3022.html): basic NAT and NAPT, the port-rewriting kind every home router runs, with the checksum fixes.

## The course's first hour

- [Designing robust and predictable APIs with idempotency (Stripe)](https://stripe.com/blog/idempotency): why network calls fail in ambiguous ways, and how idempotency keys make retries safe.
- [Consensus on transaction commit (Gray and Lamport)](https://www.microsoft.com/en-us/research/publication/consensus-on-transaction-commit/): two-phase commit, why it blocks when the coordinator dies, and how consensus fixes that.
