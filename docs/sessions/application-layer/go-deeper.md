---
title: "Go deeper"
order: 4
---

# Go deeper

## The course's reading list

These four are the session's official extra resources from the course syllabus.

- [RFC 9113, section 4: HTTP frames](https://www.rfc-editor.org/rfc/rfc9113.html#section-4): the exact frame layout behind [How does HTTP/2 send a whole page over one connection?](./07-http2-one-connection). Read 4.1 for the 9-byte frame header with its stream ID, then skim the frame types.
- [RFC 9000: QUIC](https://www.rfc-editor.org/rfc/rfc9000): the transport under [How does HTTP/3 stop one lost packet from stalling every stream?](./08-http3-streams). It is long, so read section 2 (streams, the reason one lost packet no longer stalls the rest) and section 9 (connection migration, from [How does QUIC start faster and survive a network switch?](./09-quic-setup-migration)).
- [Amazon Route 53: geolocation routing](https://docs.aws.amazon.com/Route53/latest/DeveloperGuide/routing-policy-geo.html): answers by continent, country or US state only, which is why [What do you control when you buy a domain?](./05-buying-a-domain) uses geoproximity routing to split traffic between three Indian cities.
- [IANA: root zone management](https://www.iana.org/domains/root): who keeps the root zone, the list of root servers and the database of every TLD from [How does a resolver find amazon.com's address?](./04-dns-hierarchy).

## The standards behind the units

The lecturer kept pointing to the official documents. These are the ones the units lean on. Each RFC page shows its status and which later RFCs update it.

- [RFC 9293: TCP](https://www.rfc-editor.org/rfc/rfc9293.html): sequence numbers, the handshake and closing. Section 3.4 is the numbering in [How does the receiver know which bytes went missing?](./01-missing-bytes). [RFC 5681](https://www.rfc-editor.org/rfc/rfc5681.html) adds fast retransmit, and [RFC 2018](https://www.rfc-editor.org/rfc/rfc2018.html) adds SACK.
- [RFC 1034: DNS concepts](https://www.rfc-editor.org/rfc/rfc1034.html): zones, delegation and how a resolver walks the tree. [RFC 2308](https://www.rfc-editor.org/rfc/rfc2308.html) covers caching a "no", and [RFC 9471](https://www.rfc-editor.org/rfc/rfc9471.html) covers glue.
- [RFC 9112: HTTP/1.1](https://www.rfc-editor.org/rfc/rfc9112.html): section 6 on where a body ends, section 9 on persistent connections and pipelining.
- [RFC 7541: HPACK](https://www.rfc-editor.org/rfc/rfc7541.html), HTTP/2's header compression, with worked examples in its appendix C.
- [RFC 9114: HTTP/3](https://www.rfc-editor.org/rfc/rfc9114.html) and [RFC 9204: QPACK](https://www.rfc-editor.org/rfc/rfc9204.html): how requests map onto QUIC streams, and why header compression needed an encoder stream.
- [RFC 9001: QUIC and TLS](https://www.rfc-editor.org/rfc/rfc9001.html): the combined handshake and 0-RTT, with its replay warnings in section 9.2.
- [RFC 6455: WebSocket](https://www.rfc-editor.org/rfc/rfc6455.html): the upgrade, framing and masking from [How does a chat message reach the other phone?](./10-chat-delivery)

## Explainers

- [High Performance Browser Networking](https://hpbn.co/), Ilya Grigorik's free online book: its TCP, UDP, HTTP/1.x, HTTP/2 and WebSocket chapters are the best long version of this whole session.
- [How DNS Works](https://dnsimple.com/comics/how-dns-works/), DNSimple's illustrated comic: the root, TLD and authoritative walk in ten minutes.
- [Implement DNS in a weekend](https://implement-dns.wizardzines.com/), Julia Evans's guide to writing a tiny resolver: the fastest way to make referrals and glue stick.
- [HTTP/3 explained](https://http3-explained.haxx.se/): a short free book on why QUIC exists and how HTTP/3 maps onto it, from the people who build curl.
- [Head-of-line blocking in QUIC and HTTP/3: the details](https://calendar.perfplanet.com/2020/head-of-line-blocking-in-quic-and-http-3-the-details/), Robin Marx: what QUIC does and doesn't fix, with diagrams of streams sharing packets and of QPACK.
- [MDN: WebSocket API](https://developer.mozilla.org/en-US/docs/Web/API/WebSockets_API): how browsers open and use WebSockets, with pointers to WebTransport, the QUIC-based alternative.

## Chat at scale

- [Real-time messaging at Slack](https://slack.engineering/real-time-messaging/): gateway servers hold the WebSockets, and channel servers, placed with consistent hashing, fan each message out to the gateways whose users need it.
- [1 million is so 2011](https://blog.whatsapp.com/1-million-is-so-2011), WhatsApp's 2012 post on holding over 2 million TCP connections on one server.
