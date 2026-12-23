---
title: "How do routers share traffic across equal paths?"

actors: [{id: p1, label: "Phone 1", icon: phone}, {id: p2, label: "Phone 2", icon: phone}, {id: r1, label: "Router 1", icon: router}, {id: r2, label: "Router 2", icon: router}, {id: r3, label: "Router 3", icon: router}, lb]
focus: r1
---

:::: beat
Somewhere inside an ISP, Router 1 holds a packet from shopper 1's phone, addressed to the store's load balancer at 198.51.100.10. It has two ways onward. Path A goes through Router 2: a link that costs 10, then another that costs 10. Path B goes through Router 3: 5, then 15. Both add up to 20. Router 2 and Router 3 sit at the same hop, side by side on parallel paths, not one after the other.

Shopper 1's connection has 100 packets to send. If all of them take path A, path B sits idle.

::: fig
<Board src="/boards/L09/ecmp-paths.jpg" at="1:35:50" caption="The class's ECMP board: path A costs 10 + 10 through neighbour router A, path B costs 5 + 15 through neighbour router B, both to the same balancer. The board's example address is 192.0.2.10; this session uses 198.51.100.10." />
:::

::: predict
Should Router 1 alternate the 100 packets between path A and path B, so both paths are used? What could go wrong if it does?
:::
::::

## Routers score paths, and some tie

Every HTTP request travels as IP packets. Each packet has a header with the source and destination IP addresses, then the TCP or UDP header with the two port numbers, then the payload, the data itself. A router reads the destination address and picks only the next hop, as [How does a packet find a server it has never heard of?](/sessions/network-fundamentals/06-hop-by-hop) showed.

To choose, routers run routing protocols that give each path a score. Inside one network, OSPF adds up a cost per link, a number the network's engineers set, and prefers the lowest total ([RFC 2328 §2.1.2](https://www.rfc-editor.org/rfc/rfc2328.html#page-18)). Between networks, BGP chooses by policy and, out of the box, installs one best route per destination ([RFC 4271 §9.1.2](https://www.rfc-editor.org/rfc/rfc4271.html#section-9.1.2)); using several BGP routes at once takes extra configuration. The lecturer treated the scoring as a black box, and that is the right depth for an application engineer.

When two paths tie for the best score, the router doesn't have to choose. **ECMP**, equal-cost multipath, keeps the tied paths, up to a limit the router sets, and uses them all. OSPF's own specification says that when several equal-cost routes exist, "traffic is distributed equally among them" ([RFC 2328 §1.1](https://www.rfc-editor.org/rfc/rfc2328.html#page-7)). The lecturer's picture was two equally fast expressway lanes to the same balancer. If the costs differ, say path B costs 25, everything takes the cheaper path and the other waits as a backup.

## Why not alternate the packets?

:::: beat
Spraying, one packet down path A and the next down path B, would use both paths evenly. It also breaks the order. The two paths have different queues and cable lengths, and their delays change from moment to moment, so packet 2 can arrive before packet 1.

TCP numbers its bytes, so the receiver can put them back in order ([How does the receiver know which bytes went missing?](/sessions/application-layer/01-missing-bytes)). Waiting is the small cost.

The bigger cost is a false alarm. Each packet that arrives past a gap makes the receiver repeat its last acknowledgement, and three repeats in a row look exactly like a lost packet. The sender then resends data that was never lost and slows down, so the connection can run slower over two paths than over one ([RFC 2991 §2](https://www.rfc-editor.org/rfc/rfc2991.html#section-2)). The lecturer warned of retries and latency spikes, then played them down: at worst, packet 2 waits for packet 1.

::: fig Spraying one connection
```seq
p1 -> r1: packets 1 to 6
r1 -> r2: 1, 3, 5 on path A
r1 -> r3: 2, 4, 6 on path B
r3 -> lb: 2, 4, 6 arrive first
bad lb: 3 repeated ACKs, looks like a loss
r2 -> lb: 1, 3, 5 arrive late
```
:::
::::

Some routers can be set to spray, but in practice ECMP spreads connections, not packets.

> ECMP keeps every packet of one connection on one path, so it balances flows, not bytes.

::: fold How much does TCP slow down? | classic TCP, CUBIC, RACK
After a false loss signal the sender cuts its congestion window, the amount it may send before hearing back. Classic TCP cuts it to about half ([RFC 5681 §3.2](https://www.rfc-editor.org/rfc/rfc5681.html#section-3.2), which names reordering as one cause of repeated acknowledgements). CUBIC, the default on Linux, Windows and Apple systems, cuts it by about 30% ([RFC 9438 §4.6](https://www.rfc-editor.org/rfc/rfc9438.html#section-4.6)).

Newer loss detection, RACK, judges a loss by time instead of counting repeats, so it tolerates some reordering ([RFC 8985 §3.3](https://www.rfc-editor.org/rfc/rfc8985.html#section-3.3)). Steady spraying over paths with different delays can still trip it.
:::

## Hash the flow, pick a path

:::: beat
A **flow** is the packets of one connection, named by five values: the protocol (TCP or UDP), the source and destination IP addresses, and the source and destination ports. The lecturer listed the addresses and ports; the protocol is the fifth.

For each packet, Router 1 feeds those five values into a **hash**, a function that turns them into a number that looks random but is always the same for the same input. The number picks the path. Every packet of shopper 1's connection carries the same five values, so they all take the same path and normally arrive in order. Shopper 2's connection has a different source address or port, so its hash is a fresh draw and may land on the other path. In the lecturer's words, it is "every car of the same convoy in the same highway lane".

::: fig One hash per flow
```strip
[flow 1] TCP | 203.0.113.7:51514 -> 198.51.100.10:443
[hash] *path A
[flow 2] TCP | 203.0.113.9:50022 -> 198.51.100.10:443
[hash] ~path A | *path B
> same five values in, same path out, for every packet
```
:::
::::

:::: beat
Nothing here needs memory. Router 1 keeps no list of connections and never learns who shopper 1 is, as the lecturer stressed; it recomputes the hash for every packet and gets the same answer. That is what lets core routers do this at full speed for millions of flows.

Which values go into the hash is a setting. Many routers use all five, which [RFC 6438](https://www.rfc-editor.org/rfc/rfc6438.html#section-1) describes as common practice. Some use only the two addresses, which is [Linux's default](https://docs.kernel.org/networking/ip-sysctl.html) for IPv4 (its `fib_multipath_hash_policy` setting); then every connection from one phone to one balancer shares a path.

::: fig Two flows, two paths
```seq
p1 -> r1: flow 1, 100 packets
r1 -> r1: hash flow 1: path A
r1 -> r2: all 100, in order
p2 -> r1: flow 2, 10 packets
r1 -> r1: hash flow 2: path B
r1 -> r3: all 10, in order
r2 -> lb: flow 1
r3 -> lb: flow 2
```
:::

Reading ports bends the sealed envelope rule from [What can a balancer see at each layer?](/sessions/failover-and-layers/06-balancer-layers). Routers forward on the destination address alone, yet they peek one header deeper, at the TCP or UDP ports, to hash. TLS doesn't hide them: it encrypts what TCP carries, not TCP's own header. That is why the class's recap table lists "IPs + port" for layer 3.

::::

## Balanced flows, unbalanced bytes

The lecturer's last question on this layer: shopper 1's connection carries 100 packets and shopper 2's carries 10. The answer is as plain as it sounds. Path A carries 100 and path B carries 10. ECMP split the flows one each, perfectly fair by its own count, and the traffic came out ten to one.

Two more ways the split goes wrong:

- **Big flows dominate.** A few long downloads or backups can carry most of the bytes, and each stays on one path whatever the others do. Network engineers call them elephant flows.
- **Hashes collide.** The hash gives each flow a fair coin, not a turn in a rota. With two paths and two big flows, both land on the same path half the time, and the other path idles.

Over thousands of small flows, such as searches, the shares come out close to even, and most traffic looks like that. When it doesn't, the fix belongs to the network's engineers, not to the application. [Why can load still be uneven at every layer?](/sessions/failover-and-layers/10-still-uneven) puts this row beside the other layers.

## What happens when a path fails?

:::: beat
Router 1's routing protocol notices that path A is gone and drops it. The hash now maps every flow onto the paths that are left. Packets that were on the dead link are lost, and TCP resends them like any other loss. Shopper 1's connection carries on over path B with no new handshake, because a connection lives in the two machines at its ends ([What does "connection established" actually mean?](/sessions/network-fundamentals/08-connection-state)), not in the paths between them. The lecturer's explanation of this case is hard to follow in the recording; the part to keep is that TCP resends the lost packets on the same connection.

::: fig Path A fails
```seq
bad r2: path A fails
r1 -> r1: rehash flow 1: path B
r1 -> r3: flow 1 and flow 2
r3 -> lb: same balancer as before
ok lb: connection carries on
```
:::
::::

Rehashing can move more flows than the ones on the dead path. With the simplest mapping, hash mod N, going from N paths to N - 1 moves most flows, even ones on healthy paths: the same arithmetic as in [How do you decide which shard holds each user?](/sessions/scaling-consistent-hashing/07-pick-a-shard).

A moved flow usually costs only a few reordered or resent packets, as long as every path ends at the same machine and the routers settle before TCP gives up on the connection. Otherwise it can break: when the paths end at different machines that each keep their own record of connections, such as a fleet of layer 4 balancers, or when rerouting takes longer than TCP will wait. The fold "ECMP in front of a balancer fleet" below shows how one such fleet copes.

::: fold How many flows move? | mod N, hash threshold, highest random weight
It depends on how the router maps hash values to paths ([RFC 2991 §4](https://www.rfc-editor.org/rfc/rfc2991.html#section-4)):

| Method | Share of flows that move when paths go from N to N - 1, or back |
|---|---|
| Hash mod N | (N - 1)/N, even flows on healthy paths |
| Hash threshold ([RFC 2992](https://www.rfc-editor.org/rfc/rfc2992.html#section-2.2)) | between 1/4 and 1/2 |
| Highest random weight | only the 1/N on the path that went or came |
:::

## Who runs it

You never configure ECMP. ISP and AWS network engineers run it in their routers, and the lecturer told the class to treat all of layer 3 as a black box. You meet it only through its effects: a connection that is reordered now and then, or one path congested while its twin is idle. Your own choices start one hop later, at the balancer in your region. A layer 4 balancer there also hashes connections, but it keeps a table of them, which is the next unit: [Why does a layer 4 balancer send all 20 searches to one server?](/sessions/failover-and-layers/08-per-connection).

::: fold ECMP in front of a balancer fleet | Maglev, connection tracking
Google's [Maglev](https://www.usenix.org/conference/nsdi16/technical-sessions/presentation/eisenbud) (NSDI 2016) is a layer 4 balancer built from ordinary Linux servers. Many Maglev machines announce the same service address to the routers in front of them over BGP, and the routers spread packets across the machines with ECMP. Each Maglev hashes a packet's five values, picks a backend, and records the choice in its own connection table, so later packets of that connection go to the same backend.

The paper names the weak spot: the routers don't keep a connection on the same Maglev when the set of Maglev machines changes. A rolling restart, an added machine or a removed one makes ordinary ECMP reshuffle many flows, so a connection's next packet can reach a Maglev with no table entry for it. Maglev's answer is its own consistent hash: every machine computes nearly the same backend for the same five values, so the newcomer usually picks the backend the old machine chose. A moved connection can still break when the hash now gives a different backend, for example because backends were added or removed meanwhile.

Replies skip the fleet. Maglev wraps each packet in an outer IP header addressed to the chosen backend (GRE encapsulation), and the backend answers the client directly, so Maglev handles only the smaller, incoming half of the traffic.

Many machines announcing one address is anycast, even inside one site as here; ECMP is what spreads the flows across them when their routes tie. Anycast across many cities is in [How can one IP address answer from a hundred cities?](/sessions/dns-load-balancing/05-anycast-routing).
:::

::: check A router sprays one TCP connection's packets across two equal-cost paths, and path B runs a few milliseconds slower. Nothing is lost. Why can the connection still slow down?
Packets from path A keep arriving ahead of earlier packets still on path B. Each early arrival makes the receiver repeat its last acknowledgement, and enough repeats look like a loss (three in a row, in classic TCP). The sender resends data that was never lost and slows down. That is why ECMP routers hash whole flows onto one path instead of spraying packets.
:::

::: check Two equal paths, a five-value hash. One shopper streams a 2 GB video over one connection while a thousand others run small searches. Path A carries far more bytes than path B. Would adding a third equal path fix it?
Not for the video. With a five-value hash it is one flow, so it stays on one path however many paths the router has. A third path takes about a third of the searches, so the video's path carries fewer of them, but the video's bytes still sit on a single path. Spraying its packets to split it would bring back reordering.
:::

::: check A router has three equal paths, A, B and C, and maps hashes with mod N. Path A fails, and many flows on healthy path B move to path C. Does a shopper's connection that was on path B break?
Usually not, if paths B and C end at the same balancer. The connection's state lives in the phone and the balancer, so a new path means only a few reordered or resent packets, as long as the routers settle before TCP gives up. It would break if the paths ended at different layer 4 balancer machines, each with its own connection table, and the new machine couldn't work out which backend the old one chose.
:::
