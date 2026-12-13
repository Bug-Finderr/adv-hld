---
title: "Why can't two phones just send each other packets?"

actors: [{id: p1, label: "Peer 1", icon: phone}, {id: n1, label: "NAT 1", icon: router}, app, {id: n2, label: "NAT 2", icon: router}, {id: p2, label: "Peer 2", icon: phone}]
---

:::: beat
WebRTC's plan, from [Why can't a video call run over a WebSocket?](/sessions/scaling-consistent-hashing/01-video-over-websocket), is to send a call's media straight from one phone to the other. That is **peer to peer** (P2P): only the two devices take part, with no server in between. The phones are Peer 1 and Peer 2 here; the lecturer called them A and B.

So is a WebSocket chat peer to peer? Send "hi" and follow it. Peer 1 sends it up its WebSocket to the chat server, and the server pushes it down Peer 2's WebSocket. Peer 1 never sends anything to Peer 2 itself, so this is client-server. Yet both ends send and both ends receive. What, then, makes the server a server? And when Peer 1 tries sending "hi" straight to Peer 2, why does it never arrive?

::: fig
```seq
p1 -> app: "hi"
app -> p2: "hi", pushed unasked
gap
p1 -> n1: "hi" to Peer 2
n1 -x n2: from NAT 1's address
bad n2: dropped
```
:::

::: predict
A student's answer: a server is the one that sends only when asked. Look at the second arrow. Does that rule survive?
:::
::::

## What makes a server a server?

:::: beat
In HTTP, the client sends a request and the server receives it. Then the server sends the response and the client receives it. Each side is the sender on one arrow and the receiver on the other, as the class's board shows.

The student's rule, "a server sends only when asked", fits an ordinary HTTP request and response. It breaks on the second arrow above: over a WebSocket the server pushes "hi" to Peer 2, which never asked for it. So sending cannot be the difference.

The lecturer's answer: **a server listens**. It has a known **port**, a numbered door on its machine, and it waits there for new connections from whoever its network and rules allow, which for a public website means anyone on the internet. That is why socket code differs by role. A TCP server calls `bind` (claim a port), `listen` (start waiting) and `accept` (take the next caller). A client calls `connect` to someone else's listening port. Your phone opens its connection to WhatsApp; WhatsApp never dials your phone.

::: fig
<Board src="/boards/L04/request-response.jpg" at="0:45:20" caption="A request and its response: each side is the sender on one arrow and the receiver on the other." />
:::
::::

A student then asked: with a WebSocket open, hasn't the phone opened a port too? The lecturer took it a step further: could some other server then send on it?

No on both counts. The phone did get a port: its operating system picked a temporary one for this connection. But nothing listens on it, so nobody can open a new connection there. The open connection is no way in either. A TCP connection is identified by four values: both IP addresses and both ports ([What does "connection established" actually mean?](/sessions/network-fundamentals/08-connection-state)). A packet from any other server fails that match, so the phone's TCP won't deliver it into the connection. The phone hears only from the server it connected to.

::: fold Does the phone itself turn away a stranger's UDP packet? | UDP sockets
Not always. For TCP, the phone's operating system is a real gatekeeper: a connection attempt to a port where nothing listens is refused. UDP, which calls use for media, has no connections to match. A UDP socket bound to a port accepts datagrams from any sender ([Linux's `udp(7)` manual](https://man7.org/linux/man-pages/man7/udp.7.html)), unless the app ties it to one peer with [`connect`](https://man7.org/linux/man-pages/man2/connect.2.html). So for a call's UDP packets, what usually turns strangers away is the NAT or firewall in front of the phone.
:::

## Who drops a stranger's packet?

:::: beat
The class's example cast Amazon's server as the stranger. If Amazon's server starts sending your laptop data you never asked for, the packets are rejected. If your laptop first sends Amazon a SYN, the opening packet of TCP's handshake, Amazon's reply gets in. What tells the two apart?

Usually a box in front of the laptop. Most phones and laptops have a **private address** that the internet cannot reach. A **NAT** (network address translation) box, such as your home router or your mobile carrier's equipment, rewrites each outgoing packet to come from its own public address and a port it picks, and remembers that pair, a **mapping**, so replies find their way back in. [Network fundamentals](/sessions/network-fundamentals/) builds that table step by step.

::: fig
<Board src="/boards/L04/stranger-vs-reply.jpg" at="0:57:30" caption="Top: Amazon sends packets nobody asked for, and they are crossed out. Bottom: the laptop sends a SYN first, so Amazon's reply is accepted (ticked)." />
:::

So the laptop's SYN made a mapping on its way out, and Amazon's reply came back through it. Amazon's unasked packets had no mapping to use and were dropped before they reached the laptop.

The lecturer described the rejecting as a whitelist kept by the operating system: a client accepts data only from IP addresses it has sent a request to. The effect is the same. On most networks the NAT, or a firewall, does it first, and the board draws the cross at the laptop for simplicity.
::::

:::: beat
A mapping only says where a reply should go. Whether an arriving packet may use it is a separate decision, **filtering**. [RFC 4787](https://www.rfc-editor.org/rfc/rfc4787.html#section-5) names three behaviours:

- The most open lets anyone send in through an existing mapping.
- A stricter one admits only addresses the phone has sent to from that port. The class's whitelist, which goes by IP address, is this one.
- The strictest admits only the exact address and port the phone has sent to.

A **firewall**, in the NAT box, the carrier's network or the phone, can block more on top.

::: fig Five jobs that decide what gets in
| Mechanism | Its job |
|---|---|
| Listening socket (TCP) or bound socket (UDP) | Accepts new connections, or datagrams, on its port |
| Established connection | Matches only packets between its own two endpoints |
| NAT mapping | Translates a private address and port to a public one, and back |
| NAT filtering | Decides which outside senders may use a mapping |
| Firewall | Adds its own allow and block rules |
:::
::::

So translation and permission to receive are separate. A phone can hold a working public mapping, made when it talked to some server, while its NAT still refuses a peer it has never sent to. Another NAT might let that same peer in at once.

## Hole punching: send first, then listen

:::: beat
Assume each phone already knows the other's public address and UDP port, the ones its NAT shows the world; [How does a call find a working path between two phones?](/sessions/scaling-consistent-hashing/03-call-setup) shows how they learn them. Assume too that each NAT keeps using that same public address and port whoever its phone sends to. Take the strictest filter: each NAT lets in only packets from an address and port its own phone has already sent to. Whatever works here works on looser NATs too. Here is one order it can happen in, the one on the board.

1. Peer 1 sends a UDP packet to Peer 2's public address and port. On the way out, NAT 1 notes that Peer 1 has written to that address and port, so packets from there may now come in. The packet reaches NAT 2, which has no such note for Peer 1, and is dropped.
2. Peer 2 sends a UDP packet to Peer 1's public address and port. NAT 2 now notes Peer 1 the same way. The packet reaches NAT 1, matches its note, and is delivered.
3. Each NAT now admits the other peer's packets, so the path is open both ways. A real call still checks the path and sets up encryption before any video flows; the unit linked above covers both steps.

::: fig
```seq
p1 -> n1: send to Peer 2
note n1: Peer 2 may send in
n1 -x n2: no note of Peer 1
p2 -> n2: send to Peer 1
note n2: Peer 1 may send in
n2 -> n1: matches the note
n1 -> p1: delivered
ok p1,p2: open both ways
```
:::
::::

> A strict NAT lets in replies, not strangers. Hole punching has each phone send first, so the other's packets arrive as replies.

:::: beat
This is **hole punching**, named after punching a hole in a wall so you can see through it. Look at what did the work in step 1: Peer 1's outgoing packet changed NAT 1, whether or not it arrived anywhere. Its rejection at NAT 2 was incidental. The lecturer first credited the sending (A sent to B, so A now accepts B), then summed it up as "what this rejection has done for us is it has opened this connection". The sending did it.

In real calls both phones send at about the same time and keep retrying. Either first packet may be dropped, or neither: both get in if each leaves before the other's arrives, or if a NAT filters loosely. The board's order is one possibility, not a rule.

The lecturer pictured the client as a person who leaves strangers' messages on "seen" but reads the reply from anyone they messaged first. Read that person as the NAT and the picture fits, with one difference: a NAT forgets. A mapping with no traffic expires, often within a few minutes ([RFC 4787](https://www.rfc-editor.org/rfc/rfc4787.html#section-4.3) asks for at least two), so a call keeps sending small keep-alive packets.

::: fig
<Board src="/boards/L04/hole-punching.jpg" at="0:59:00" caption="A's first packets are crossed out at B. B's packets reach A (ticked), then A's get through (ticked) and the video (cyan) flows both ways. Under each laptop is what it needed first: the other side's IP and UDP port." />
:::
::::

## What hole punching does not promise

- **Any acknowledgement.** The lecturer compared hole punching to TCP's handshake without the numbers. These are plain UDP packets, and UDP confirms nothing: Peer 1 never learns that its first packet died. Real WebRTC sends its probes as STUN requests, which do get answers, so each side learns which paths work. That check belongs to ICE, the procedure in [How does a call find a working path between two phones?](/sessions/scaling-consistent-hashing/03-call-setup)
- **The same public port for every destination.** Some NATs give the same phone socket a different public port for each destination. Then the port Peer 2 learned is not the one NAT 1 uses toward Peer 2, and hole punching can fail. The call then needs a relay server, covered in the same unit.
- **UDP at all.** Some office and campus firewalls block UDP outright. No amount of sending first gets through.

::: check Peer 1's first packet died at NAT 2. Was sending it a waste?
No. On its way out it made NAT 1 note Peer 2's address, which is why Peer 2's packet got in afterwards. Its arrival never mattered; leaving did.
:::

::: check Your phone runs no server, yet WhatsApp messages arrive without you asking. How do they get in, and could another server use the same way in?
Your phone opened the connection: the app called `connect` to WhatsApp's listening server and keeps that TCP connection open. Pushes come back along it, through the mapping your NAT made when the connection went out, and they match the connection's four values (both addresses, both ports). Another server's packets fail at least one of those checks. A strict NAT drops them because they don't come from WhatsApp's address and port; even if a loose NAT passes them in, the phone's TCP finds no connection with their four values and refuses them. (With the app in the background, the phone's push service plays the same trick: one outgoing connection, shared by all apps.)
:::

::: check Peer 1 is on the hostel Wi-Fi and Peer 2 is on mobile data across the city. Peer 2 reads Peer 1's address off Peer 1's Wi-Fi settings, 192.168.1.7, and sends packets there. What happens?
They never reach Peer 1. 192.168.1.7 is a private address, meaningful only inside the hostel network; from the carrier's network the same address belongs to some other device or to nobody. Peer 2 needs the public address and port that NAT 1 uses for Peer 1, which the phones discover in [How does a call find a working path between two phones?](/sessions/scaling-consistent-hashing/03-call-setup) Had both phones been on the same Wi-Fi, the private address would usually have worked, unless the network keeps devices apart, and a real call usually tries that path too.
:::
