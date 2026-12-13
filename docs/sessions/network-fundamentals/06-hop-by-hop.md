---
title: "How does a packet find a server it has never heard of?"

actors: [{id: laptop, label: "Laptop", icon: laptop}, {id: r1, label: "Router 1", icon: router}, {id: r2, label: "Router 2", icon: router}, {id: r3, label: "Router 3", icon: router}, app]
focus: r2
---

:::: beat
The request for api.example.com has been cut into three TCP segments. Each carries ports 51514 and 80 and the numbers of the bytes it holds. Here the lecturer stopped on purpose: none of this has left the laptop. The segments say which program they are for, but not which machine. And nobody has worked out a route to the server, which sits in the US, about 250 ms there and back from the hostel.

::: fig
```seq
laptop -> laptop: segments 1, 2, 3 ready
note laptop,r2: no machine address yet
bad laptop,r2: still inside the laptop
```
:::

::: predict
The laptop knows one thing about the server: its address, 198.51.100.10. Who decides the route across the internet to it, and when?
:::
::::

## The IP header names both ends

:::: beat
The next layer down, the **network layer**, adds what is missing. Its protocol is **IP** (Internet Protocol), and every segment gets an IP header in front of it. A segment with an IP header is a **packet**. The lecturer was careful with the words: segments belong to the transport layer, packets to the network layer.

An **IP address** is the address the network delivers packets to, usually one machine's. In IPv4 it is 32 bits, written as four numbers from 0 to 255. The IP header holds two: the **source**, who sent the packet, and the **destination**, where it must end up.

In this session's running example, one request from a hostel laptop to api.example.com, the destination never changes. The source changes once: Router 1, the hostel router, swaps the laptop's own address, 192.168.1.8, for the hostel's public one, 203.0.113.7. [How does a whole hostel share one public IP?](/sessions/network-fundamentals/10-sharing-one-ip) explains why.

::: fig
<Board src="/boards/L01/ip-wraps-tcp.jpg" at="2:02:40" caption="The class's board: a green IP box, with source and destination IP, around each orange TCP box. Sequence numbers 1 and 3001 are the first and fourth pieces of the class's own example of 1,000-byte pieces, and 443 is the HTTPS port; the running example uses plain HTTP on port 80." />
:::
::::

:::: beat
Here is segment 1's IP header as it reaches Router 2. The header is 20 bytes when it carries no options. The two addresses matter most now; most of the rows below them come back later in this unit.

The laptop does not plan a route either. It knows one rule: anything not on the hostel Wi-Fi goes to its **default gateway**, Router 1 at 192.168.1.1. How it hands the packet over is the subject of [Why does the MAC address change at every hop?](/sessions/network-fundamentals/07-mac-per-hop)

::: fig Segment 1's IP header at Router 2
| Field | Value | What it is for |
|---|---|---|
| Source address | 203.0.113.7, the hostel's public address | Who to send replies and errors to |
| Destination address | 198.51.100.10 | Where it must end up |
| Protocol | 6, meaning TCP | Who gets the contents at the far end |
| Total length | 1,500 bytes | Header plus data |
| Time to live (TTL) | 63 | A hop limit: each router lowers it by 1 and drops the packet at 0 |
| Header checksum | Changes at every router | Catches damage to this header |
| Identification, flags, fragment offset | Don't Fragment set, offset 0 | Splitting the packet on the way |
:::
::::

## Every router picks one hop

:::: beat
A router has several links: to the hostel, to other routers, to customers. For each packet it answers one question: which link brings this closer to the destination? It looks the destination up in its **routing table**, a list of address ranges, each with the next hop and the link to reach it. It takes the most specific range that matches and sends the packet out that way. Then it forgets the packet.

Here is a slice of Router 2's table. `/24` means the first 24 bits, here the first three numbers, must match; [Why is your laptop's IP not the one websites see?](/sessions/network-fundamentals/09-private-addresses) does that arithmetic.

::: fig A slice of Router 2's routing table
| Destination range | Next hop | Out of |
|---|---|---|
| 198.51.100.0/24 | Router 3 | the link to Router 3 |
| 203.0.113.0/24 | Router 1 | the link to the hostel |
| 0.0.0.0/0, everything else | the provider's next router | the link upstream |
:::
::::

:::: beat
198.51.100.10 falls in the first range, so segment 1 goes to Router 3. Router 3 repeats the question with its own table. In the running example it is the last router: the server's range sits on one of its own links, so its table marks that range as directly connected and the next hop is the server itself. A real path repeats this at many more routers. Routers fill their tables by telling neighbours which ranges they can reach; between large networks the protocol for that is BGP.

The lecturer added that packets of one request can take different routes across the mesh. IP allows that and promises nothing about order.

> Nobody plans the whole route: each router looks at the destination IP and chooses only the next hop.

::: fold Do one connection's packets really split up? | equal-cost paths, hashing
Rarely. A router with several equally good next hops usually hashes each packet's addresses, and often its ports, to pick one, so a connection's packets stay on one path, which suits TCP ([RFC 2992](https://www.rfc-editor.org/rfc/rfc2992.html)). But a failed link or a routing change can move traffic mid-connection, so packets still arrive out of order now and then. TCP's byte numbers put them back, as [How does the server know where your request ends?](/sessions/network-fundamentals/05-where-requests-end) shows.
:::

::: fig
<Board src="/boards/L01/two-routes.jpg" at="2:27:40" caption="The class's network: H1 is the client, H2 the server (Amazon), and R1 to R5 and the unlabelled circles are routers. The dark green line is the route the lecturer drew first; the two bright lines are two more routes the same packets could take. No one chose any of them in advance: each router picked only its next hop." />
:::
::::

## What stops a packet from circling forever?

:::: beat
Routing tables can be wrong. If Router 2 and Router 3 each believe the other is the way to some range, a packet bounces between them. The **TTL** field stops that. Every router subtracts 1 before forwarding; a router that brings it to 0 drops the packet and reports back with **ICMP** (Internet Control Message Protocol), the network's own error and test messages, here a "time exceeded" ([RFC 1812 §5.3.1](https://www.rfc-editor.org/rfc/rfc1812.html#section-5.3.1)).

The laptop sends with TTL 64, the default on Linux, macOS and Android (Windows uses 128). Router 1 forwards it with 63, Router 2 with 62 and Router 3 with 61, so the server sees 61. On a real path, with more routers, it arrives lower. Because TTL changed, every router also recomputes the **IP header checksum**, a check that covers the IP header only, not the data.

::: fig
```seq
laptop -> r1: TTL 64
r1 -> r2: TTL 63
r2 -> r3: TTL 62
r3 -> app: TTL 61
```
:::
::::

::: fold See the hops yourself | traceroute, tracert
Run `tracert` on Windows or `traceroute` on macOS and Linux, followed by any real site's name, such as `tracert wikipedia.org`. It sends packets with TTL 1, then 2, then 3. Each router that drops one sends back a "time exceeded", and each reply reveals one router on the path and how long the round trip to it took. If the site itself answers, its reply is the last line. A `*` means no reply came back in time: some routers and sites never answer.
:::

## Now meet a smaller link

The lecturer's next point: the laptop chose 1,500-byte packets on its own, inside the machine. It cannot know every link ahead. Suppose the link from Router 2 to Router 3 carries at most 1,000-byte packets: its **MTU** (maximum transmission unit, the biggest packet a link carries in one go) is 1,000. Say it is a **tunnel**, a link that wraps every packet in extra headers of its own; real ones lose a few dozen bytes, and 1,000 keeps the arithmetic easy.

Segment 1 arrives as a 1,500-byte packet. Router 2 cannot send it as it is. IPv4 has two answers, chosen by the **Don't Fragment (DF)** flag the sender set in the IP header.

:::: beat
**DF clear: Router 2 cuts the packet into fragments.** Each **fragment** is a packet of its own, with a copy of the IP header. Three fields let the server rebuild the original ([RFC 791](https://www.rfc-editor.org/rfc/rfc791.html)): the same **identification** number on every fragment, which together with the addresses and protocol marks which fragments belong together; a **fragment offset** saying where this piece's data starts, counted in 8-byte units; and a **more fragments** flag set on all but the last.

1. Room for data per fragment: 1,000 − 20 = 980 bytes, rounded down to a multiple of 8, because offsets count in 8s: **976**.
2. Fragment 1: data bytes 0 to 975 of the packet's 1,480, offset 0, more fragments 1. Size 996.
3. Fragment 2: the other 504 bytes, offset 976 ÷ 8 = **122**, more fragments 0. Size 524.

The TCP header was the first 20 of those 1,480 data bytes, so it rides in fragment 1 only. Routers on the way forward fragments as separate packets; only the server's IP layer puts them back together. Lose either fragment and it gives up on the other, so the laptop's TCP must send all 1,460 bytes again.

::: fig Segment 1 split for a 1,000-byte link
| | Fragment 1 | Fragment 2 |
|---|---|---|
| Data bytes | 976 | 504 |
| Offset, in 8-byte units | 0 | 122 |
| More fragments flag | 1 | 0 |
| Packet size | 996 | 524 |
:::

The router never touches the TCP header, so the fragments carry no new TCP sequence numbers; the identification, offset and flag do that job. The lecturer said the router will "assign its own sequence number".
::::

:::: beat
**DF set: Router 2 drops the packet and says so.** It sends an ICMP "fragmentation needed" message carrying the next link's limit, 1,000, back to the source, 203.0.113.7. The message quotes the start of the dropped packet, so Router 1 can match it to the laptop's connection and pass it on ([RFC 5508 §4.2.1](https://www.rfc-editor.org/rfc/rfc5508.html#section-4.2.1)).

The laptop's TCP then lowers its limit for this path to 1,000 − 20 − 20 = **960** data bytes and sends the lost bytes again in smaller segments. Learning the smallest limit on a path this way is **path MTU discovery** ([RFC 1191](https://www.rfc-editor.org/rfc/rfc1191.html)).

DF set is the usual case for TCP: Linux, for example, sets it by default ([kernel docs](https://www.kernel.org/doc/html/latest/networking/ip-sysctl.html)). Fragmenting costs routers work, and one lost fragment wastes all the others. The price of DF is a delay: the dropped bytes get through only after the warning comes back from Router 2, and how soon the laptop resends varies by system ([RFC 1191 §6.4](https://www.rfc-editor.org/rfc/rfc1191.html#section-6.4)).

Either way, only the laptop's TCP makes segments; routers forward packets, or fragments of them.

::: fig
```seq
laptop -> r1: 1,500 bytes, DF set
r1 -> r2: same packet
bad r2: next link takes 1,000
r2 --> r1: ICMP: frag needed, 1,000
r1 --> laptop: ICMP passed on
laptop -> r1: resend: 960 + 500
```
:::
::::

::: fold When the warning never arrives | black holes, probing, clamping
ICMP messages can be lost, and some firewalls drop all of them. Then the laptop never learns the limit. Big packets vanish silently while small ones pass: the connection opens, small requests work, and a large upload hangs. This is a **path MTU black hole**. Two common fixes:

- **Probing.** The sender stops relying on ICMP: when large segments keep going unacknowledged, it tries smaller ones and grows again carefully ([RFC 4821](https://www.rfc-editor.org/rfc/rfc4821.html)). Linux has this as `tcp_mtu_probing`.
- **Clamping.** A router at the tunnel's edge rewrites the **MSS** (maximum segment size, the most data a side will accept in one segment) that each side announces in its opening SYN, so segments start small enough and never need the warning.
:::

::: fold IPv6 does it differently | Packet Too Big, minimum MTU
IPv6 routers never fragment; only the sending machine may ([RFC 8200 §4.5](https://www.rfc-editor.org/rfc/rfc8200.html#section-4.5)). A router facing a smaller link drops the packet and sends an ICMPv6 "Packet Too Big". Every IPv6 link must carry packets of at least 1,280 bytes ([RFC 8200 §5](https://www.rfc-editor.org/rfc/rfc8200.html#section-5)), so a sender that never sends more than that needs nothing else; one that wants bigger packets runs path MTU discovery.
:::

::: check A routing mistake makes Router 2 and Router 3 each send packets for 198.51.100.0/24 to the other. Segment 1 reaches Router 2 with TTL 63. What stops it, and what does the laptop notice?
Each crossing costs 1 TTL: Router 2 forwards with 62, Router 3 sends it back with 61, and so on. After 62 crossings it arrives with TTL 1. That router would bring it to 0, so it drops the packet and sends ICMP "time exceeded" to 203.0.113.7, which Router 1 passes to the laptop. The laptop's TCP never gets an acknowledgement for those bytes, so it sends them again, and they meet the same fate. If the loop outlasts TCP's retries, TCP gives up and the connection fails.
:::

::: check Same 1,500-byte packet, DF clear, but the narrow link carries 1,280-byte packets. What fragments come out? If the second is lost, what crosses the network again, and who sends it?
Room for data: 1,280 − 20 = 1,260, rounded down to a multiple of 8: 1,256. Fragment 1 carries 1,256 bytes at offset 0, more fragments 1, 1,276 bytes in all. Fragment 2 carries the last 224 bytes at offset 1,256 ÷ 8 = 157, more fragments 0, 244 bytes in all. If fragment 2 is lost, the server holds fragment 1 for a while, then discards it; its TCP never saw the segment. No router resends anything. The laptop's TCP, missing an acknowledgement, sends all 1,460 bytes again, and Router 2 fragments the new packet the same way.
:::

::: check The hostel's provider starts sending its traffic through a tunnel with a smaller limit, and a firewall on that path drops all ICMP. Connections to api.example.com still open and small requests work, but the 3,202-byte upload hangs. Why?
The handshake and small requests travel in small packets, which fit the tunnel. The packets carrying segments 1 and 2 are 1,500 bytes with DF set: the tunnel's router drops them and its "fragmentation needed" is thrown away by the firewall. The laptop resends the same size and they vanish again. Segment 3's 322-byte packet gets through, but the server can't hand it to the app while bytes before it are missing. Probing with smaller segments, lowering the segment size each side announces (MSS clamping) at the tunnel, or letting that ICMP message through fixes it.
:::
