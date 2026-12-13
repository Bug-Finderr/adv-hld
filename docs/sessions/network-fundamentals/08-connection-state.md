---
title: "What does \"connection established\" actually mean?"

actors: [{id: laptop, label: "Laptop", icon: laptop}, dns, {id: r1, label: "Router 1", icon: router}, app]
---

:::: beat
On a hostel laptop, the browser has the request ready for api.example.com: this session's running example. Yet before a single byte of it is cut into segments, the laptop and the server exchange three small messages, and then each side says the **connection** is established. You have heard that phrase for years. The lecturer asked what it actually means: "Are we literally reserving some of the wires?"

::: fig
```seq
laptop -> dns: api.example.com?
dns --> laptop: 198.51.100.10
laptop -> app: SYN, seq 50
app --> laptop: SYN+ACK, seq 81, ack 51
laptop -> app: ACK, seq 51, ack 82
ok laptop,app: connection established
```
:::

::: predict
After those three messages, what exists that didn't exist before, and where: in the routers, on a reserved path, or somewhere else?
:::
::::

## Before the first byte: a name, then the OS

:::: beat
A URL is just a string. A packet needs an IP address. So the browser first asks **DNS**, the internet's directory of names, and gets back 198.51.100.10; how DNS finds the answer is part of [Application layer protocols](/sessions/application-layer/).

Then the browser hands the work to the operating system. It asks for a TCP connection to 198.51.100.10, port 80, and from there the **kernel**, the core of the operating system that controls the hardware, does everything: the handshake, cutting the request into segments, numbering bytes, resending, acknowledging. Finally the network card's driver passes each frame to the card. A program reaches the kernel through **system calls**, its doors into the kernel:

| Call | What happens |
|---|---|
| `socket()` | The kernel creates a **socket**, an empty record for one end of a connection |
| `connect(198.51.100.10, 80)` | The kernel runs the handshake |
| `send(request)` | The kernel cuts, numbers and resends |
| `recv(4096)` | The app reads up to 4,096 bytes that have arrived |

The networking functions in Java, Python or C all end in calls like these. The lecturer was sure nobody in the room had ever written a handshake in app code, and that is the point.

::: fig
```seq
laptop -> laptop: browser asks for a connection
laptop -> laptop: kernel: TCP handshake, segments
laptop -> r1: network card: frames on the Wi-Fi
```
:::
::::

Why the kernel and not the app? The lecturer's answer was abstraction: developers should spend their effort on their own app's logic. If every app developer had to write segmenting, ports and forwarding, the job would be extremely hard. In the kernel, one implementation serves every app, the same way each time.

::: fold More on why the kernel does it | network card, HTTP/3, kernel bypass
Earlier, the lecturer had asked why the operating system gets involved at all when you only press a button. A student answered that the network card can't be reached without it. That holds for ordinary programs: they all share one card, so one owner has to manage it.

The lecturer also said HTTP travels "primarily" over TCP, not only. HTTP/3 runs over QUIC, which runs on UDP; see [Application layer protocols](/sessions/application-layer/).

Every trip through the kernel costs a little time: switching between the app and the kernel, and often copying data. High-frequency trading firms compete in microseconds, so they use **kernel bypass**: the app talks to the network card directly and runs its own, often simplified, transport. Open-source toolkits such as [DPDK](https://www.dpdk.org/) exist for this. Most systems never need it.
:::

The kernel opens the connection before it cuts anything. The lecturer's reason: if the connection fails, cutting the request would have been wasted work.

::: fold Could the request ride on the SYN? | Fast Open, 0-RTT
Not with the usual `connect()` call, which sends a bare SYN. Until the SYN+ACK arrives, the laptop doesn't know whether anything listens on port 80, how many bytes the server can take at once, or how much data fits in one segment. TCP itself does allow data on a SYN, but the server must hold it back from the app until the handshake completes ([RFC 7413 §2](https://www.rfc-editor.org/rfc/rfc7413.html#section-2)).

Two extensions let a returning client send some data sooner, at a cost. TCP Fast Open puts data in the first SYN, using a cookie the server handed out on an earlier visit ([RFC 7413](https://www.rfc-editor.org/rfc/rfc7413.html)). Early data in TLS 1.3, the encryption under HTTPS, rides with the first TLS message before that handshake finishes. Either kind of early data can reach the server twice ([RFC 7413 §6.1](https://www.rfc-editor.org/rfc/rfc7413.html#section-6.1), [RFC 8446 §2.3](https://www.rfc-editor.org/rfc/rfc8446.html#section-2.3)), so it suits only requests that are safe to repeat: the problem in [Why can one tap on Pay charge you twice?](/sessions/network-fundamentals/02-pay-twice)
:::

## The three-way handshake

:::: beat
Both ends must know the other is there and ready. Three messages do it, here with the class's numbers:

1. **SYN, sequence 50.** The laptop sets the SYN flag ("synchronise") and says: I will number my bytes starting from here.
2. **SYN+ACK, sequence 81, acknowledgement 51.** The server picks its own starting number, 81, and acknowledges the laptop's. An acknowledgement names the next number it expects, so "ack 51" means "I have 50, send 51 next."
3. **ACK, sequence 51, acknowledgement 82.** The laptop acknowledges the server's 81.

The SYN flag itself uses up one number, even with no data attached. That is why the request's first byte is 51, as in [Why does your request get cut into pieces?](/sessions/network-fundamentals/04-cut-into-pieces), and why the server's response starts at 82.

Real starting numbers aren't round ones like 50 and 81. Each side picks a 32-bit number that is hard to guess, so stray packets from an old connection are unlikely to fit, and an attacker who can't see the traffic can't easily forge packets that do ([RFC 9293 §3.4.1](https://www.rfc-editor.org/rfc/rfc9293.html#section-3.4.1)).

::: fig
<Board src="/boards/L01/handshake-socket.jpg" at="2:36:00" caption="The class's handshake: SYN 50; ACK 51 with SYN 81; ACK 82, with a stray SYN 51 beside it. Below are the two sockets. The laptop's, on the left, records the server as 250.10.7.10, port 443. The server's, on the right, records the laptop's port (xyz) and leaves the IP blank, a question the class answered only after private addresses and NAT." />
:::

Only the first two messages carry the SYN flag ([RFC 9293 §3.5](https://www.rfc-editor.org/rfc/rfc9293.html#section-3.5)). The third is a plain ACK, whatever the board's "SYN: 51" suggests. The board's server, 250.10.7.10 on port 443, sits in a block IANA keeps reserved ([registry](https://www.iana.org/assignments/iana-ipv4-special-registry/iana-ipv4-special-registry.xhtml)) and uses the HTTPS port. The running example uses 198.51.100.10, from a range set aside for documentation, and plain HTTP on port 80 until TLS is added below.
::::

::: fold What else the SYNs settle | MSS, who is ready first
The SYNs normally also carry each side's **MSS**, the most data it will accept in one segment, headers not counted ([RFC 9293 §3.7.1](https://www.rfc-editor.org/rfc/rfc9293.html#section-3.7.1)).

The two ends don't switch at the same moment. The laptop counts the connection as established when the SYN+ACK arrives; the server only when the final ACK does.
:::

## Established means state, not a wire

:::: beat
Nothing was reserved. Each packet of the connection is still routed on its own, hop by hop, as in [How does a packet find a server it has never heard of?](/sessions/network-fundamentals/06-hop-by-hop) Two packets of the same request may cross the mesh by different routes.

> A connection is memory at the two ends: each side's OS keeps a record of the other and accepts data that matches it.

::: fig
<Board src="/boards/L01/two-routes.jpg" at="2:27:40" caption="Two possible routes for packets of the same request, from H1, the client, to H2, Amazon. A connection fixes neither of them." />
:::

The lecturer clinched it with cost. Firms that need a reserved path rent a dedicated link, and that is extremely costly. You don't pay each time your laptop opens a TCP connection, so a connection can't be reserving cable. That is good intuition, not proof. The proof is in TCP itself: the handshake is three ordinary packets, routed like any others, and what TCP creates is memory at the two ends.

Boxes on the path that track connections can keep state too. When the SYN passes Router 1, the hostel router writes a row in its translation table ([RFC 5382 §4.2](https://www.rfc-editor.org/rfc/rfc5382.html#section-4.2)), and firewalls remember which connections they let through. That state decides what gets through; it reserves no capacity.
::::

::: fold What a reserved path looks like | dedicated links, Direct Connect
Reserved paths do exist. The lecturer described trading firms renting dedicated links to avoid the queues of the public internet, such as a line from India to the US. AWS Direct Connect is one product of this kind: a fibre link between your network and Amazon's that avoids the public internet, billed by the hour for the port ([AWS](https://docs.aws.amazon.com/directconnect/latest/UserGuide/Welcome.html)). What such a link guarantees depends on the service you buy, which the lecturer acknowledged: no congestion, or limited congestion, depending on the plan.
:::

## What setting up costs

:::: beat
The handshake is a full round trip before the request can leave. HTTPS adds a second handshake, for **TLS** (Transport Layer Security), the layer that encrypts it. On the running example's 250 ms round trip, with 20 ms of server work:

| Case | Round trips before the response | About |
|---|---|---|
| Fresh connection, plain HTTP | 2: handshake, then request and response | 520 ms |
| Fresh connection, HTTPS with TLS 1.3 | 3: handshake, TLS, then request and response | 770 ms |
| Connection already open | 1 | 270 ms |

**Now add TLS.** The browser connects to port 443 instead of 80. The order is TCP handshake, then the TLS handshake, then the request. The TLS handshake's own messages are bytes on the stream, so they take the numbers from 51 onward, and the encrypted request starts later; how it travels in TLS records is in [How does the server know where your request ends?](/sessions/network-fundamentals/05-where-requests-end) A full TLS 1.2 handshake needs two round trips instead of one.

This is why browsers keep connections open and reuse them. HTTP/3 goes further: it runs over QUIC, which merges the transport and TLS handshakes; that story is in [Application layer protocols](/sessions/application-layer/).

::: fig
```seq
laptop -> app: SYN
app --> laptop: SYN+ACK
laptop -> app: ACK, then TLS hello
app --> laptop: TLS hello, certificate, finished
laptop -> app: TLS finished, encrypted request
app --> laptop: encrypted response
```
:::
::::

## Who listens, who connects

The lecturer pushed on this. The laptop sends JSON to the server and the server sends data back: both send data. So why is the laptop not a server too?

Because a server **listens**. A server program asks the kernel for a socket, **binds** it to a port (80), and **listens**. Handshakes that complete wait in a queue until the program calls `accept()`, which hands it a new socket for that one connection. The browser listens for nothing: it accepts data only on connections it opened itself. A SYN to a port where nothing listens gets a reset back ([RFC 9293 §3.5.2](https://www.rfc-editor.org/rfc/rfc9293.html#section-3.5.2)), which the sender sees as "connection refused". A firewall may instead drop it silently, and the sender waits until it gives up.

The lecturer's example of traffic a machine refuses was a ping. Ping is ICMP, not TCP, and has no ports; most systems answer it inside the kernel ([RFC 1122 §3.2.2.6](https://www.rfc-editor.org/rfc/rfc1122.html#section-3.2.2.6)) unless a firewall blocks it. Refusing connections is TCP's job, port by port.

## Four values name a connection

:::: beat
The record each side keeps is its **socket**: an object in the kernel, not a physical plug. A connected socket holds the two ends' addresses, the sequence numbers, and two buffers. The **send buffer** holds bytes the app handed over that the other side has not yet acknowledged. The **receive buffer** holds bytes that arrived and wait for the app to read them. The two sockets mirror each other: what the laptop sends is what the server receives. Code that works with these objects is socket programming, and the lecturer offered to write a first one with the class: a simple client and server that handle one request, to be scaled up later.

::: fig One connection, two sockets
```strip
[Laptop socket] me 192.168.1.8:51514 | peer 198.51.100.10:80
[its buffers] *send: the request | receive: the response
[Server socket] me 198.51.100.10:80 | ~peer: ?
[its buffers] *receive: the request | send: the response
> the laptop's send buffer drains into the server's receive buffer, and the other way round
```
:::

A connection is named by four values: local IP, local port, remote IP, remote port ([RFC 9293 §3.4.1](https://www.rfc-editor.org/rfc/rfc9293.html#section-3.4.1)). An arriving segment goes to the socket whose four values match. That is how port 80 on one server can serve thousands of laptops at once, each with its own socket. Only the four values together must be unique, so a laptop can even use the same local port for connections to two different servers ([RFC 6056 §2.2](https://www.rfc-editor.org/rfc/rfc6056.html#section-2.2)).

The listening socket is different. It names only the local side, port 80 on the server's address (or on all its addresses), and leaves the remote side open, so it can accept a new connection from anyone. A segment that matches no connection goes to the listening socket on its port, and only a SYN can start something there. With no listener on that port, the kernel sends back the reset above.
::::

Now look at the server's socket. Its own side is 198.51.100.10:80. Its peer? The laptop's settings say 192.168.1.8, port 51514. The lecturer asked the class which IP the server should record, and left the field blank. There was a clue already: past Router 1, the packets in [How does a packet find a server it has never heard of?](/sessions/network-fundamentals/06-hop-by-hop) and [Why does the MAC address change at every hop?](/sessions/network-fundamentals/07-mac-per-hop) carried a different source, 203.0.113.7. [Why is your laptop's IP not the one websites see?](/sessions/network-fundamentals/09-private-addresses) shows why the answer is not 192.168.1.8, and [How does a whole hostel share one public IP?](/sessions/network-fundamentals/10-sharing-one-ip) fills it in.

::: check The server has 10,000 laptops connected to port 80, and one of them also has an SSH session open to the same server on port 22. How does the server's kernel decide which socket each arriving segment belongs to?
By all four values: source IP, source port, destination IP, destination port. Every web connection shares 198.51.100.10:80 on the server's side and differs in the other two. The SSH session differs in the server's port, 22, so it can never match a web socket even from the same laptop. A segment that matches no connection falls to the listening socket for its port, where only a SYN can open a new connection.
:::

::: check Your laptop sends a SYN to 198.51.100.10 on port 8080, where nothing listens. What comes back? What changes if a firewall in front of the server drops it instead?
With nothing listening, the server's kernel answers with a reset, and the laptop's `connect()` fails at once with "connection refused": one round trip, about 250 ms. If a firewall drops the SYN, nothing comes back; the laptop resends the SYN a few times, spaced out, and gives up only after seconds or minutes. A ping to the server says nothing about either case: it is ICMP and has no port.
:::

::: check The laptop sends three requests to the server, one after another, waiting for each response. Compare opening a fresh HTTPS connection for each with keeping one connection open.
Fresh each time: 3 × 770 ms, about 2.3 seconds. One connection: 770 ms for the first request, including the TCP and TLS handshakes, then 270 ms for each of the other two, about 1.3 seconds. Reuse saves about a second, all of it setup round trips.
:::
