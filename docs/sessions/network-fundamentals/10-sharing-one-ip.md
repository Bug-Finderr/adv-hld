---
title: "How does a whole hostel share one public IP?"

actors: [{id: l1, label: "Laptop 1", icon: laptop}, {id: l2, label: "Laptop 2", icon: laptop}, {id: r1, label: "Router 1", icon: router}, app]
focus: r1
---

:::: beat
The handshake in [What does "connection established" actually mean?](/sessions/network-fundamentals/08-connection-state) left the server's socket unfinished. It knows its own end, 198.51.100.10 port 80. For the client's end, the lecturer wrote in the port the laptop's OS picked, 51514 in this session's running example, and left the address blank. Which address goes there?

::: fig The server's socket, unfinished
```strip
[local] 198.51.100.10:80
[peer address] *?
[peer port] ~51514?
```
:::
::::

:::: beat
Two laptops in one hostel make the question sharp. Laptop 1 is 192.168.1.8 and Laptop 2 is 192.168.1.9, and both open api.example.com at the same moment. Their operating systems pick source ports without asking each other, and both happen to pick 51514. Both connections leave through Router 1, the hostel router, whose only public address is 203.0.113.7. Both reach the same server.

::: fig
```seq
l1 -> r1: from 192.168.1.8:51514
l2 -> r1: from 192.168.1.9:51514
r1 -> app: both from 203.0.113.7
app --> r1: reply to 203.0.113.7
bad r1: Laptop 1 or Laptop 2?
```
:::

::: predict
The server can only reply to 203.0.113.7. What must Router 1 remember, and what must it change in each packet, so that each reply reaches the right laptop?
:::
::::

## One address, many machines

This session has solved this problem once already, one level down. One laptop runs many programs at once, all sharing the laptop's address, and the port in each packet says which program the data is for ([Why does your request get cut into pieces?](/sessions/network-fundamentals/04-cut-into-pieces)). Now one public address hides many machines, and something has to say which machine.

The ports as they stand can't do it. Each laptop's OS picks its source ports alone, so two laptops can pick the same one, as these two did. The destination doesn't help either: students in one hostel opening the same site can reach the same server, because they all look up the same name and can be sent to the same machine. Every reply still has to reach exactly one laptop, then exactly one program on it.

| Level | Decided by | Using |
|---|---|---|
| Which machine | Router 1 | to be designed below |
| Which program | the laptop's OS | the port, plus the rest of the connection's four values |

## Two answers that don't work

When the lecturer posed this, one student suggested telling Amazon which machine is the default. "There is no default machine here": every laptop in the hostel is busy at once, and each reply belongs to whichever one sent the request. The server can't pick either, since it knows nothing about what sits behind 203.0.113.7.

Another student suggested a load balancer in the router, and the lecturer called it partly right. It is right that the fix lives in the router, the one place every packet passes. It is wrong about the job. A load balancer picks a server for *new* work, and any of several servers could take it. A reply has exactly one correct laptop, settled when its request went out.

> Router 1 doesn't choose where a reply goes; it remembers where the request came from.

## Design the router's table

The lecturer called this an easy data-structures problem. Try it before reading on.

::: predict
What does Router 1 know about a packet going out? What will the reply carry when it comes back? So what is the key of the lookup for replies, and what is the value?
:::

Going out, Router 1 sees the inside source, 192.168.1.8:51514, and the destination. Coming back, the reply is addressed with what the server knows: 203.0.113.7 and a port. The address is the same for every laptop, so the port is the one thing Router 1 controls that returns on every reply. That makes it the key.

- **On the way out**, look up the inside address and port. No row yet means a new inside address and port: pick an outside port no other row is using, store the row, and rewrite the packet's source to 203.0.113.7 and that port. Later packets of the connection find the row and get the same port.
- **On the way back**, look up the outside port, rewrite the packet's destination to the inside address and port in that row, and send it on.

Two hash maps, or one table indexed both ways, make each lookup a single step. The first outgoing packet, the SYN that opens the connection, creates the row. So opening a connection does change something in the network: Router 1 now holds state for this one connection.

:::: beat
The class built this table on the board with five machines, X, Y, Z, T and P, behind one public address, A. X and Z both picked port 51, the same collision as the two laptops. The router gave them A,70 and A,72. Y kept its own number, A,71: nothing requires a change, only that no two rows share an outside port. The numbers can be sequential or random; for the lookup, any order works.

They are row labels, not programs. Nothing on the router listens on port 70. As the lecturer put it, this port tells you which machine, and which port that machine's OS assigned.

::: fig
<Board src="/boards/L01/nat-table.jpg" at="3:03:00" caption="Five machines inside, each with its own address and port; X,51 and Z,51 collide. The router's table maps each to public address A with ports 70 to 74, and Y keeps 71. Follow X: the server sees A,70 and replies there, and the router maps A,70 back to X,51. The small port numbers are the class's illustration; real source ports are usually much larger." />
:::

For the two laptops, Router 1's table holds two rows. Both laptops picked 51514, and the rows still differ: once by inside address, once by outside port.

| Inside: private address and port | Outside: public address and port |
|---|---|
| 192.168.1.8:51514 (Laptop 1) | 203.0.113.7:40001 |
| 192.168.1.9:51514 (Laptop 2) | 203.0.113.7:40002 |
::::

## Out and back through Router 1

:::: beat
Follow Laptop 1's connection from its first packet to the server's first reply.

1. Laptop 1 sends its SYN from 192.168.1.8:51514 to 198.51.100.10:80.
2. Router 1 finds no row, stores 192.168.1.8:51514 as 40001, and rewrites the source to 203.0.113.7:40001. The new address changes the IP header checksum and the TCP checksum, and the new port changes the TCP checksum, so Router 1 fixes both ([RFC 3022 §4](https://www.rfc-editor.org/rfc/rfc3022.html#section-4)).
3. The routers after Router 1 forward it by its destination and leave addresses and ports alone. The server's SYN+ACK goes to 203.0.113.7:40001.
4. Router 1 looks up 40001, finds 192.168.1.8:51514, rewrites the destination and sends the reply onto the hostel Wi-Fi.
5. Laptop 1's OS matches all four values, its own 192.168.1.8:51514 and the server's 198.51.100.10:80, and hands the packet to that connection's socket.

From then on every packet in either direction, the HTTP request and its response included, finds the same row and gets the same rewrite.

::: fig
```seq
l1 -> r1: SYN from 192.168.1.8:51514
note r1: new row: 40001
r1 -> app: from 203.0.113.7:40001
app --> r1: to 203.0.113.7:40001
note r1: 40001 = 192.168.1.8:51514
r1 --> l1: SYN+ACK to 192.168.1.8:51514
```
:::

Laptop 2's reply arrives at 40002 and reaches 192.168.1.9:51514 the same way. Router 1 picks the machine; each laptop's OS picks the program. Those are the two levels.

Rewriting only the address is basic **NAT**, network address translation: each inside machine gets a public address of its own, often borrowed from a pool while it is busy. Rewriting the port as well is what lets a whole hostel share one address. RFC 3022 calls that NAPT and the class called it **PAT**, port address translation. Home and hostel routers do PAT, and almost everyone calls it NAT.
::::

:::: beat
Now fill the blank, and fix the half that looked done. The server's socket holds 203.0.113.7:40001 as its peer: Router 1's address, and the port Router 1 chose, not the 51514 the laptop's OS picked. The server never sees 192.168.1.8:51514. Laptop 1's socket holds the other view, itself as 192.168.1.8:51514 and the server as 198.51.100.10:80. Neither end sees the translation, and each view is correct for its side.

::: fig
<Board src="/boards/L01/socket-after-nat.jpg" at="3:03:50" caption="The handshake board after the NAT discussion: the server's socket now reads IP: public IP, port: assigned by NAT (the frame cuts the last word short). The last arrow still reads 'ACK: 82 SYN: 51'; it is a plain ACK with no SYN. 250.10.7.10 sits in reserved address space, and 443 is the HTTPS port; the running example uses plain HTTP on port 80." />
:::

The lecturer ended the same way, back on the handshake board: the server's socket records the public address and the port NAT assigned, not the laptop's own address or the port its OS picked. Side by side, the three sockets:

```strip
[Laptop 1] me 192.168.1.8:51514 | peer 198.51.100.10:80
[Server, for Laptop 1] me 198.51.100.10:80 | *peer 203.0.113.7:40001
[Server, for Laptop 2] me 198.51.100.10:80 | *peer 203.0.113.7:40002
```
::::

## What the table does not promise

- **Mapping is not filtering.** Rewriting addresses is the **mapping**. Deciding which packets from outside may use a row is **filtering**, a separate behaviour ([RFC 4787 §5](https://www.rfc-editor.org/rfc/rfc4787.html#section-5), [RFC 5382 §4.3](https://www.rfc-editor.org/rfc/rfc5382.html#section-4.3)). An outside packet with no row is usually dropped, because Router 1 has nowhere to send it, and some NATs let any outside host send through an existing row. So "nobody outside can reach you" is a side effect, not a security promise; a firewall's rules make that promise.
- **Port forwarding is a row added by hand.** To run a game server on Laptop 1, an admin adds 203.0.113.7:8080 as 192.168.1.8:8080, and outside hosts can start connections in. If the ISP also runs carrier-grade NAT, with Router 1's own outside address in 100.64.0.0/10 (see [Why is your laptop's IP not the one websites see?](/sessions/network-fundamentals/09-private-addresses)), the ISP's router has no such row, and forwarding on Router 1 alone won't help.

::: fold Can two machines share one outside port? | port reuse, video calls
Yes. One outside port per inside address and port is the simple version, and it fits the hostel. A NAT may also give the same outside port to different inside machines whose connections head for different destinations, telling them apart by five values: protocol, both addresses and both ports ([RFC 7857 §3](https://www.rfc-editor.org/rfc/rfc7857.html#section-3)).

The standards also ask a NAT to keep one inside address and port on the same outside port whatever the destination ([RFC 4787](https://www.rfc-editor.org/rfc/rfc4787.html#section-4.1), [RFC 5382](https://www.rfc-editor.org/rfc/rfc5382.html#section-4.1)). Video calls lean on that to connect two phones behind different routers, in [WebRTC, scaling and consistent hashing](/sessions/scaling-consistent-hashing/).
:::

## Which clock frees what

The class's last question came from a student: when you disconnect, does anything free the ports so they don't repeat? The lecturer's answer: the address and the port have different owners. The DHCP server hands out the address; the OS hands out ports and keeps its list of ports in use, so leaving the Wi-Fi doesn't reset it. Four separate clocks decide when each thing frees up.

| What | Held by | Freed when |
|---|---|---|
| The laptop's local port | Laptop 1's OS | After the app closes the socket and TCP finishes its closing exchange |
| The old connection's four values | The side that closed first | After TIME-WAIT, twice the maximum segment lifetime: 4 minutes by the standard's 2-minute figure ([RFC 9293 §3.6](https://www.rfc-editor.org/rfc/rfc9293.html#section-3.6)), 60 seconds on [Linux](https://github.com/torvalds/linux/blob/master/include/net/tcp.h) |
| Router 1's row | Router 1 | A while after the connections using it close (each router sets how long), or once it sits idle past the router's timeout |
| The private address | The DHCP server | When the lease expires without renewal, or earlier if the laptop releases it |

TIME-WAIT exists so that a late packet from the old connection is never mistaken for part of a new one with the same four values. For idle rows, [RFC 5382 §5](https://www.rfc-editor.org/rfc/rfc5382.html#section-5) asks for at least 2 hours 4 minutes on an established TCP connection. A router that drops a row sooner leaves the next reply nowhere to go, one reason long-lived connections send small keepalive messages.

So disconnecting frees none of these by itself. What it can break is a connection that was open: if Laptop 1 comes back with a different address, or Router 1 has lost the row, replies for the old connection have nowhere to go and the app must open a new one.

::: check The server holds connections from Laptop 1 and Laptop 2, which both used source port 51514. What four values does the server use to tell them apart?
198.51.100.10, 80, 203.0.113.7, 40001 for Laptop 1, and 198.51.100.10, 80, 203.0.113.7, 40002 for Laptop 2. They differ only in the outside port Router 1 chose. If Router 1 rewrote addresses but kept ports, both would arrive as 203.0.113.7:51514. The two connections would share all four values, so the server could not tell them apart, and Laptop 2's opening packet would look like a stray packet on Laptop 1's connection instead of a new one.
:::

::: check Router 1 restarts while Laptop 1 waits for the response, and loses its table. The reply arrives at 203.0.113.7:40001. What happens next?
Router 1 has no row for 40001, so it drops the reply. The server's TCP resends it for a while, then gives up. Laptop 1 hears nothing at all, and TCP alone could wait a very long time; usually the app's own timeout fires first. The app then opens a new connection, which gets a new row and perhaps a different outside port. Whether it is safe to resend the request is the question in [Why can one tap on Pay charge you twice?](/sessions/network-fundamentals/02-pay-twice): the server may already have done the work.
:::

::: check A contest site allows each IP address 100 requests a minute. Ten minutes into a contest, everyone in your hostel is blocked at once. Why, and what should the site limit instead?
Everyone in the hostel reaches the site as 203.0.113.7, so the site counts the whole hostel as one very busy client. Behind carrier-grade NAT, several hostels can share that one address. Limit per logged-in account or API token, and keep any per-IP limit loose, as a backstop against floods.
:::
