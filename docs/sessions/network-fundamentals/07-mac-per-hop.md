---
title: "Why does the MAC address change at every hop?"

actors: [{id: laptop, label: "Laptop", icon: laptop}, {id: r1, label: "Router 1", icon: router}, {id: r2, label: "Router 2", icon: router}, {id: r3, label: "Router 3", icon: router}, app]
---

:::: beat
Segment 1 of this session's running example, one request from a hostel laptop to api.example.com, is now a complete packet: ports 51514 and 80, its byte numbers, and an IP header from 192.168.1.8 to 198.51.100.10. It still has to physically leave the laptop, over the hostel Wi-Fi, to some device in the room.

On the board, the lecturer wrote one more line above the packet: the laptop's hardware address as the source, and a blank for the destination. A student answered "IP". The lecturer pointed at the boxes: the source and destination IP are already there, and so are both ports. IP is sorted, port is sorted. Something else goes in the blank.

::: fig
<Board src="/boards/L01/blank-dest-mac.jpg" at="2:04:50" caption="The class's board: source MAC filled in as Y:Y:Y:Y, destination MAC left blank, and the IP and TCP boxes already inside. Sequence number 1 is the class's own example, and 443 is the HTTPS port the class meant while setting encryption aside; the running example uses plain HTTP on port 80." />
:::

::: predict
Whose hardware address goes in the blank: the server's, the router right next to the server, or someone else's?
:::
::::

## Two addresses, two jobs

:::: beat
Every Ethernet or Wi-Fi card, or **NIC** (network interface card), has a **MAC address**: 48 bits, written as six pairs of hex digits, like 00:00:5e:00:53:08. A MAC address only means something on one local link: one Wi-Fi network, or one cable between two devices. The **data link layer** puts each packet in a **frame**, with a header naming the sending and receiving cards on this link and a check value at the end.

The lecturer offered three candidates for the blank: the server's MAC, a random router's, or the MAC of the router connected to the server. None of them. The frame only has to reach the next device, so the blank gets the **next hop's** MAC. For a packet leaving the laptop, that is Router 1. At Router 1, a new frame is built, with Router 1 as the source and Router 2 as the destination, and so on at every hop.

::: fig
```seq
note laptop,app: each frame's MACs: this hop's two ends
laptop -> r1: Laptop to Router 1
r1 -> r2: Router 1 to Router 2
r2 -> r3: Router 2 to Router 3
r3 -> app: Router 3 to server
note laptop,app: inside every frame: IP to 198.51.100.10
```
:::
::::

> IP addresses name the two ends of the whole journey; MAC addresses name the two ends of the current hop.

The laptop never needs the server's MAC, and has no ordinary way to ask for it: only devices on the same link can be asked. A card's maker sets its MAC at the factory, but it is not fixed for life: the operating system can override it, and phones pick a random one per Wi-Fi network, as Android 10 and later do by default ([Android](https://source.android.com/docs/core/connect/wifi-mac-randomization-behavior)). The lecturer called the MAC burned in and permanent.

## How the laptop finds the next hop

:::: beat
First the laptop decides who the next hop is. It looks the destination up in its own **routing table**. On hostel Wi-Fi that table is two lines: addresses 192.168.1.0 to 192.168.1.255 (`192.168.1.0/24`) are on this link, and everything else goes to the **default gateway**, 192.168.1.1. Since 198.51.100.10 doesn't share the first three numbers, it is not local, so the next hop is Router 1.

The mask arithmetic behind "the first three numbers" is in [Why is your laptop's IP not the one websites see?](/sessions/network-fundamentals/09-private-addresses) Two lines make this the simple case; a VPN, for instance, adds more, and the lookup over all of them picks the next hop ([RFC 1122 §3.3.1](https://www.rfc-editor.org/rfc/rfc1122.html#section-3.3.1)).

The packet keeps 198.51.100.10 as its destination. Router 1's address on the hostel Wi-Fi, 192.168.1.1, never goes into it; the laptop uses that address only to find Router 1's MAC.

That is the job of **ARP** (Address Resolution Protocol, [RFC 826](https://www.rfc-editor.org/rfc/rfc826.html)). The laptop broadcasts "who has 192.168.1.1? Tell 192.168.1.8" to every device on the Wi-Fi, and Router 1 replies with its MAC. The laptop keeps the answer in its ARP cache for a while: `arp -a` shows it on Windows and macOS, `ip neigh` on Linux.

Had the destination been on the hostel network, say a printer at 192.168.1.20, the laptop would ARP for the printer and send the frame straight to it. Routers do the same on each of their links. The lecturer set ARP as homework.

::: fig
```seq
laptop -> laptop: 198.51.100.10 not local: next hop 192.168.1.1
laptop -> r1: ARP, to everyone: who has 192.168.1.1?
r1 --> laptop: ARP: me, 00:00:5e:00:53:01
laptop -> r1: frame to Router 1's MAC
```
:::
::::

This first hop is Wi-Fi, not Ethernet. A Wi-Fi frame has a longer header, with room for more addresses, including the access point's; in this hostel, Router 1 is also the access point. The idea is the same: the frame is addressed to the next hop.

## What a router changes, and what it leaves alone

:::: beat
Take segment 1 through Router 2, an ISP router doing plain forwarding, with Ethernet on both sides (an assumption: core links may use other technologies). Here each of Router 2's two links has its own card, so each side has its own MAC.

The source here is 203.0.113.7:40001, not the laptop's own address: Router 1 translated it, the one router on this path that does ([How does a whole hostel share one public IP?](/sessions/network-fundamentals/10-sharing-one-ip)). Every later router leaves IP addresses and ports alone; in the IP header it only lowers the **TTL** (time to live, the packet's hop limit) by 1 and recomputes the header's checksum to match.

::: fig Segment 1 through Router 2
| Field | Arriving from Router 1 | Leaving for Router 3 |
|---|---|---|
| Destination MAC | Router 2's card on that link | Router 3's |
| Source MAC | Router 1's | Router 2's other card |
| FCS, the frame's check value | Checked, then removed | New one |
| TTL | 63 | 62 |
| IP header checksum | Matches TTL 63 | Updated for 62 |
| Source IP and port | 203.0.113.7, port 40001 | Same |
| Destination IP and port | 198.51.100.10, port 80 | Same |
| Sequence numbers and data | Bytes 51 to 1,510 | Same |
:::
::::

:::: beat
The **FCS** (frame check sequence) is a 4-byte check over the rest of the frame. A router whose check fails drops the frame, and Ethernet never resends it. The laptop's TCP notices the missing bytes and sends them again: recovery happens between the two ends, not at the hop.

A router reads only what forwarding needs: the destination MAC, to accept the frame, and the IP header, to choose the next hop. Some peek at the ports to spread connections over equal paths, without changing them. When the request travels as HTTPS, its bytes are encrypted inside TLS records ([How does the server know where your request ends?](/sessions/network-fundamentals/05-where-requests-end)), and routers forward them exactly the same way, unread and undecrypted.

::: fig
<Board src="/boards/L01/layers-to-signal.jpg" at="2:08:50" caption="Frames leaving H1 carry source H1 and destination R1 (middle and right). On the left the lecturer struck those out and wrote R1 and R2: the addresses on the new frame for the next hop, with the IP and TCP boxes inside unchanged. The square wave is the frame as a signal on the wire. The board draws every hop as Ethernet; in the running example the first hop is Wi-Fi. The 443 inside is the class's HTTPS port; the running example uses port 80." />
:::
::::

## Boxes inside boxes

:::: beat
The lecturer pointed at the tiny part of the drawing that is the actual request: everything around it is control information. Adding these wrappers layer by layer is **encapsulation**: each layer treats everything above it as data and puts its own header around it. Here is segment 3, the last 282 bytes of the request.

On an Ethernet link, each frame adds a 14-byte header and the 4-byte FCS to the IP packet:

- Segment 1: 1,460 data + 20 TCP + 20 IP = **1,500-byte packet**, exactly Ethernet's **MTU** (maximum transmission unit, the biggest packet a link carries); + 14 + 4 = **1,518-byte frame**.
- Segment 3: 282 + 20 + 20 = **322-byte packet**; + 14 + 4 = **340-byte frame**.

The MTU counts the IP packet; the frame's 18 bytes come on top. Each frame is as long as its own packet needs: Ethernet pads only tiny frames, up to its 64-byte minimum, such as a bare acknowledgement. These sizes hold only on Ethernet hops; the same packets on Wi-Fi get different, longer wrappers.

::: fig Segment 3, wrapped
```strip
[HTTP data] *282 bytes of the body
[TCP segment] TCP 20 | *282
[IP packet] IP 20 | TCP 20 | *282
[Ethernet frame] Eth 14 | IP 20 | TCP 20 | *282 | FCS 4
> 282 bytes of request, 340 bytes on an Ethernet link, then signals on the wire
```
:::
::::

::: fold What a frame size leaves out | preamble, VLAN tag
On the wire, every Ethernet frame is also preceded by 7 bytes of preamble and a 1-byte start-of-frame delimiter, and followed by a gap of normally 12 byte-times, which frame sizes never count. Some networks add a 4-byte VLAN tag to the header, which is why AWS Direct Connect quotes a [1,522-byte frame](https://docs.aws.amazon.com/directconnect/latest/UserGuide/Welcome.html) for 1,500-byte packets.
:::

:::: beat
At the server, the wrapping comes off in reverse, and each header says what is inside it.

1. **Ethernet:** the network card accepts the frame because the destination MAC is its own and the FCS matches. The header's **EtherType**, 0x0800, says an IPv4 packet is inside, and the server's network stack removes the Ethernet header and trailer.
2. **IP:** the destination 198.51.100.10 is its own. If the packet came in fragments, they are rebuilt here. The **protocol** field, 6, says the contents go to TCP.
3. **TCP:** it finds the connection by four values, 203.0.113.7, 40001, 198.51.100.10 and 80 ([What does "connection established" actually mean?](/sessions/network-fundamentals/08-connection-state)), checks the TCP checksum, and puts the bytes in order in that connection's receive buffer.
4. **The web server** reads bytes from that buffer and parses HTTP, using Content-Length to know when the request is complete ([How does the server know where your request ends?](/sessions/network-fundamentals/05-where-requests-end)).

Each layer does its own job and treats what is inside as plain bytes.

::: fig
```seq
laptop -> r1: Wi-Fi frame: 802.11 header
r1 -> r2: Ethernet frame, 1,518 bytes
r2 -> r3: Ethernet frame, 1,518 bytes
r3 -> app: Ethernet frame, 1,518 bytes
app -> app: unwrap: EtherType, protocol, port
```
:::
::::

The same 1,460 bytes of segment 1 crossed one Wi-Fi hop and three Ethernet hops, in different wrappers each time:

- **Link header:** new at every hop.
- **IP header:** TTL and checksum changed at every router, and at Router 1 the source address too.
- **TCP header:** changed only at Router 1, which translated the source port and updated the checksum to match.
- **Sequence numbers and the request's bytes:** arrived exactly as the laptop sent them.

::: check Your laptop prints to a printer at 192.168.1.20 on the hostel network. Whose MAC goes in the frame's destination field, and does the packet's TTL go down?
The printer's. The laptop sees that 192.168.1.20 is on its own network, so it ARPs for the printer itself and addresses the frame to it. No router forwards the packet, so the TTL stays 64. On Wi-Fi the access point still relays the frame, but that is a link-layer relay, not a routing hop.
:::

::: check The laptop sends the 3,202-byte request again after learning the limit of the 1,000-byte tunnel from the previous unit. How many segments does it take now, how many bytes of TCP and IP headers do they add, and how big are the frames on a plain Ethernet hop?
TCP cuts by the smaller limit, 960 data bytes: 3,202 = 3 × 960 + 322 gives four segments instead of three, and 160 bytes of TCP and IP headers instead of 120. The packets are 1,000, 1,000, 1,000 and 362 bytes, so the frames on a plain Ethernet hop are 1,018, 1,018, 1,018 and 380. Inside the tunnel each packet also carries the tunnel's own headers. (The tunnel is the one from [How does a packet find a server it has never heard of?](/sessions/network-fundamentals/06-hop-by-hop).)
:::

::: check Router 3 receives segment 3's frame on an Ethernet link, and its FCS doesn't match. What happens, and who makes sure those bytes still reach the server?
Router 3 drops the frame; Ethernet has no resend. The server has segments 1 and 2 and acknowledges 2,971. Nothing arrives after the gap to repeat that ACK, so the laptop's TCP sends bytes 2,971 to 3,252 again once its timer runs out. Recovery happens end to end. Wi-Fi is different: radio loses far more, so it acknowledges frames sent to a single device, often several at once, and retries on the spot.
:::
