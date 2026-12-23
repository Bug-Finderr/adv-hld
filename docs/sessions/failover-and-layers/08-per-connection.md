---
title: "Why does a layer 4 balancer send all 20 searches to one server?"

actors: [{id: p1, label: "Phone 1", icon: phone}, {id: p2, label: "Phone 2", icon: phone}, {id: nlb, label: "NLB", icon: lb}, {id: ba, label: "Backend A", icon: app}, {id: bb, label: "Backend B", icon: app}]
focus: nlb
---

:::: beat
The store's search runs on three servers, Backend A, B and C. Together they are the search **target group**: the servers behind one service. Put an **NLB** in front of them: AWS's Network Load Balancer. It works at layer 4, the transport layer, where TCP lives. (The name says "network", but layer 4 is transport.) The pictures here show only A and B.

Shopper 1 opens the app. It opens one TCP connection to the balancer on port 443 and keeps it open. Over the next minute the app sends 20 searches on it: a jacket, boots, a scarf, and so on. The NLB sends the connection to Backend B.

::: fig
```seq
p1 -> nlb: open TCP, port 443
nlb -> bb: connection to Backend B
p1 -> nlb: search 1
nlb -> bb: search 1
p1 -> nlb: searches 2 to 19
nlb -> bb: searches 2 to 19
p1 -> nlb: search 20
note ba: idle
```
:::

::: predict
Backend B has handled 19 searches so far, and Backend A none. Where does search 20 go, and why?
:::
::::

## What layer 4 can see

A layer 4 balancer reads two headers on each packet: the IP header, with the source and destination addresses, and the TCP or UDP header, with the two ports and, for TCP, flags and sequence numbers. The searches sit inside, as TLS-encrypted bytes. In the sealed envelope picture from [What can a balancer see at each layer?](/sessions/failover-and-layers/06-balancer-layers), the NLB reads the street address and the phone extension, and the letter stays sealed.

So the NLB knows one thing about shopper 1: a connection from 203.0.113.7 port 51514 to 198.51.100.10 port 443. It can't see where search 1 ends and search 2 begins. As the lecturer put it, "all the 20 searches are just one continuous stream of encrypted TCP bytes". (An NLB can be set up to decrypt TLS itself, but even then it only passes bytes along and never reads the HTTP requests inside.)

It does the only thing it can. It picks a backend once, when the connection opens, and sends every later packet of that connection to the same backend. The lecturer's picture was a telephone switchboard: the operator wires your call to one desk, and everything you say goes there until you hang up. Search 20 goes to Backend B, like the 19 before it. (The lecturer said it "cannot send that request to backend B"; he meant Backend A.)

> A layer 4 balancer picks a backend once per connection, and every byte on that connection follows the pick.

## Only a new connection moves load

:::: beat
Load moves only when a client opens a new connection. Shopper 2's app opens its own, and the NLB makes a fresh pick, which may be Backend A. Shopper 1's search 21 still goes to Backend B.

::: fig
```seq
p2 -> nlb: new TCP connection
nlb -> ba: connection to Backend A
p2 -> nlb: search 1
nlb -> ba: search 1
p1 -> nlb: search 21
nlb -> bb: still Backend B
```
:::

AWS makes the pick with a flow hash, the same idea as ECMP in [How do routers share traffic across equal paths?](/sessions/failover-and-layers/07-ecmp-paths). For TCP, the NLB hashes the protocol, both addresses, both ports and the connection's TCP sequence number, picks a target, and keeps the connection on it for its whole life ([How Elastic Load Balancing works](https://docs.aws.amazon.com/elasticloadbalancing/latest/userguide/how-elastic-load-balancing-works.html#routing-algorithm)). Two connections from the same phone usually differ in source port and starting sequence number, so each gets its own pick.

::::

A hash doesn't take turns. Round robin would hand three connections to A, B and C, one each. A hash gives each connection what is, in effect, its own random draw. If every connection is equally likely to reach each of three backends, three connections land on three different ones only 6 times in 27, about 22%. Over thousands of connections each backend gets close to a third; over a handful, one backend easily gets two or three.

## How do the packets reach Backend B?

:::: beat
Backend B lives at a private address, 10.0.2.12, and its search server listens on port 8443. The internet can't reach private addresses, and shopper 1's phone only knows the balancer's public address, 198.51.100.10. The lecturer described the balancer as a mailroom receptionist who readdresses each envelope:

1. The phone sends a packet to 198.51.100.10:443.
2. The connection is new, so the balancer picks Backend B and saves the pair in its **connection table**, one row per connection.
3. It rewrites the packet's destination to 10.0.2.12:8443 and forwards it. This is **destination rewriting**, a kind of network address translation (NAT, changing the addresses in a packet), which is the name the lecturer used.
4. Backend B's reply comes back through the balancer, which finds the row and rewrites the sender to 198.51.100.10:443.
5. The phone gets a reply from the exact address it connected to and never learns that Backend B exists.

::: fig The mailroom
```seq
p1 -> nlb: to 198.51.100.10:443
nlb -> nlb: pick Backend B, save a row
nlb -> bb: to 10.0.2.12:8443
bb --> nlb: from 10.0.2.12:8443
nlb -> nlb: find the row, rewrite sender
nlb --> p1: from 198.51.100.10:443
```
:::
::::

:::: beat
Every later packet of shopper 1's connection is a lookup in this table, not a new decision. The table is what keeps all 20 searches on Backend B.

This is the home router's trick turned around. A home router rewrites the source of packets going out, so many laptops can share one public address, and keeps a table to undo it on replies ([How does a whole hostel share one public IP?](/sessions/network-fundamentals/10-sharing-one-ip)). A layer 4 balancer rewrites the destination of packets coming in, so one public address can stand in front of many servers. Both rewrite and remember; they rewrite opposite ends of the packet.

::: fig Connection table for 198.51.100.10:443
| Client | Backend |
|---|---|
| 203.0.113.7:51514 | B, 10.0.2.12:8443 |
| 203.0.113.9:50022 | A, 10.0.1.11:8443 |
:::
::::

## Not every layer 4 balancer is a mailroom

The class's story is one way to forward. Real layer 4 balancers differ in two ways. In some designs the backend replies straight to the client and the replies skip the balancer. And on AWS's NLB, a setting decides whether Backend B sees shopper 1's real address or the NLB's own.

::: fold Other ways a layer 4 balancer forwards | IPVS, client IP
**Linux IPVS**, the kernel's own layer 4 balancer, has three modes ([ipvsadm](https://man.archlinux.org/man/ipvsadm.8.en)). NAT mode ("masquerading") is the class's story. Its default, direct routing, and its tunnelling mode hand the packet to the backend with the public address and port still as its destination, so Backend B would have to accept 198.51.100.10 port 443 itself. It then replies straight to the client from that address. Replies, usually the bigger half of the traffic, skip the balancer.

**AWS's NLB** rewrites the destination address before forwarding ([NLB target groups](https://docs.aws.amazon.com/elasticloadbalancing/latest/network/load-balancer-target-groups.html#request-routing-ip-addresses)). Whether Backend B sees shopper 1's real address is a setting called client IP preservation. It is on by default for targets registered by instance ID, and off by default for targets registered by IP address over TCP or TLS. When it is off, the backend sees the NLB's own private address ([NLB target group attributes](https://docs.aws.amazon.com/elasticloadbalancing/latest/network/edit-target-group-attributes.html#client-ip-preservation)). It can still learn the client's address if you turn on proxy protocol version 2: the NLB then adds a small header with the original addresses and ports at the start of the TCP stream. The backend's server must expect it, or it will fail to read the first request.
:::

::: fold How long does a row last? | idle timeout, UDP
The NLB tracks every TCP connection and forgets one that carries no data in either direction for 350 seconds by default; on TCP listeners you can set this from 60 to 6,000 seconds. Data sent on it after that gets a TCP reset ([NLB idle timeout](https://docs.aws.amazon.com/elasticloadbalancing/latest/network/network-load-balancers.html#connection-idle-timeout)). A connection that stays quiet longer needs TCP keepalive packets from either end, which restart the clock; otherwise its next send gets that reset.

UDP has no connection, so the NLB keeps a UDP flow, packets with the same addresses and ports, on one target while packets keep coming. After 120 seconds of silence the next packet counts as a new flow and is routed afresh.
:::

## What does picking once per connection cost?

Picking once is cheap. It is also blind to everything that happens after the pick.

- **Long connections pin their load.** HTTP/2, gRPC and WebSocket clients reuse a connection for minutes or hours, and behind a layer 4 balancer everything sent over it lands on one backend. A Kubernetes post on gRPC puts it plainly: once the connection is up, "there's no more balancing to be done" ([Kubernetes blog](https://kubernetes.io/blog/2018/11/07/grpc-load-balancing-on-kubernetes-without-tears/)).
- **New servers start empty.** Add Backend D during the sale and it takes new connections straight away, but none of the work already on A, B or C moves to it. Every open connection stays where it is until its client reconnects, so the busy servers get relief only as old connections close.
- **Equal connections, unequal work.** One connection carries 20 searches, another a single one, another a large export. The balancer spreads connections, not what flows over them. [Why can load still be uneven at every layer?](/sessions/failover-and-layers/10-still-uneven) collects this with the other layers.

Why use it anyway? It never parses a request, so it does little work per packet, adds little delay, and carries any protocol over TCP or UDP: databases, message brokers, game traffic, or HTTPS that only your own servers should decrypt. Whether an API needs one is the next session's subject, in [Does your API need a layer 4 or a layer 7 balancer?](/sessions/uneven-load-lab/01-layer-4-or-7). Sent through a layer 7 balancer instead, the same 20 searches can reach every backend: [How does a layer 7 balancer split one connection's requests?](/sessions/failover-and-layers/09-per-request).

::: check A shopper's app holds one HTTP/2 connection through an NLB and sends 500 searches over 10 minutes. Five minutes in, you register Backend D. How many of the remaining searches can reach Backend D?
None. The connection was pinned to its backend when it opened, and the NLB never makes a new choice for it. Backend D gets only connections opened after it is registered and healthy. This app's searches move only when its connection closes, for example when the app reconnects, the server closes it, or it sits idle past the NLB's timeout.
:::

::: check In the class's mailroom design, Backend B skips the balancer and sends its reply straight to the phone, from 10.0.2.12:8443. What happens to the reply?
It is lost. A private address like 10.0.2.12 isn't routed on the public internet, and even if the packet arrived, the phone's connection is with 198.51.100.10:443, so a reply from another address matches nothing and is dropped. In NAT mode every reply must pass back through the balancer to have its sender rewritten. Direct replies work only in designs where the backend answers with the public address as its source, like IPVS's direct routing.
:::

::: check Three shoppers each open one connection through an NLB in front of Backend A, B and C. Can all three land on Backend C? Could round robin over connections do that?
With the NLB's flow hash, yes: each connection is, in effect, its own random draw. If each draw is equally likely to reach any of the three, all three land on C 1 time in 27, and on some single backend 3 times in 27. Round robin over connections would give one to each. The hash evens out only over many connections.
:::
