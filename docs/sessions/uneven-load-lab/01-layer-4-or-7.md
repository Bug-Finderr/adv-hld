---
title: "Does your API need a layer 4 or a layer 7 balancer?"

actors: [phone, {id: alb, label: "ALB", icon: lb}, {id: a, label: "Backend A", icon: app}, {id: b, label: "Backend B", icon: app}, {id: o1, label: "Orders 1", icon: app}]
focus: alb
---

:::: beat
Two systems each need a load balancer in front of their servers.

The first is a shop. A shopper's phone opens one HTTPS connection to `api.example.com` and sends a search for jackets, then a lookup of past orders, then a search for boots. Searches and orders are handled by different groups of servers.

The second is a cold-storage warehouse. Thousands of temperature sensors each hold one raw TCP connection open to the warehouse's servers (plain TCP, a reliable stream of bytes with no HTTP on top) and send a tiny binary reading every 10 seconds: room 4, minus 18.2 °C. There are no URLs, no headers, nothing but bytes.

::: fig
```seq
note phone,alb: one HTTPS connection
phone -> alb: GET /search?q=jacket
phone -> alb: GET /orders
phone -> alb: GET /search?q=boots
note alb: which server for each?
```
:::

::: predict
Which of the two needs a balancer that reads every request, and which would be fine with one that never looks inside?
:::
::::

## You choose layer 4 or layer 7

A request meets balancing at several layers on its way in, and [What can a balancer see at each layer?](/sessions/failover-and-layers/06-balancer-layers) walks all of them. Layer 3 balancing happens inside routers run by network engineers, so, in the lecturer's words, "we don't make any choices here": the choices a software engineer makes are at layer 4 and layer 7.

Two definitions carry the whole unit:

- **Layer 4** is the transport layer, where TCP and UDP live. A layer 4 balancer sees addresses and ports. It picks a server when a connection opens and sends every byte of that connection there ([Why does a layer 4 balancer send all 20 searches to one server?](/sessions/failover-and-layers/08-per-connection)).
- **Layer 7** is the application layer, where HTTP lives. A layer 7 balancer reads each request's path and headers and picks a server for every request ([How does a layer 7 balancer split one connection's requests?](/sessions/failover-and-layers/09-per-request)).

On AWS the two are products. The **ALB** (Application Load Balancer) is the layer 7 one; the **NLB** (Network Load Balancer) is the layer 4 one. The class asked which to use, and when to use both.

> A layer 7 balancer picks a backend for every request; a layer 4 balancer picks one for every connection.

## ALB alone: a pick for every request

:::: beat
The class started with the default setup: an ALB alone in front of the backend. The lecturer's estimate is that 90% of HTTP apps and microservices run this way. Whatever the exact share, it is the default you start from.

The store's ALB has two **target groups**, each a named set of servers behind one service ([Why keep a standby copy in a second region?](/sessions/failover-and-layers/01-standby-region) introduces them). The search group holds Backend A and Backend B; the orders group holds Orders 1. The class's board called them Search A, Search B and Orders B; they are the same servers.

A **listener rule** on the ALB matches the path: `/search` goes to the search group, `/orders` to the orders group. Inside a group, a routing algorithm picks one server, by default round robin, where the healthy servers take turns; [Which backend should get the next request?](/sessions/uneven-load-lab/06-next-turn) asks whether that is the right rule.

Follow the shopper's three requests. All three arrive on one connection, yet they reach three different servers.

::: fig
```seq
note phone,alb: one HTTPS connection
phone -> alb: GET /search?q=jacket
note alb: /search: search group
alb -> a: search jackets
a --> alb: matching jackets
alb --> phone: results
phone -> alb: GET /orders
note alb: /orders: orders group
alb -> o1: past orders
o1 --> alb: order list
alb --> phone: order list
phone -> alb: GET /search?q=boots
alb -> b: search boots
b --> alb: matching boots
alb --> phone: results
```
:::

That works because the ALB ends the shopper's connection. It finishes the TCP and TLS handshakes itself (TLS is the encryption under HTTPS), decrypts the bytes, and reads each HTTP request. Then it sends that request to the chosen server over its own connection on the inside. The phone only ever talks to the ALB; Backend A, Backend B and Orders 1 only ever talk to the ALB.

Reading every request costs something: decrypting, parsing, and keeping connections open on both sides, to the phones and to the servers. In return you get routing by path or header, a fresh pick for every request, and one place to keep the TLS certificate.
::::

## NLB alone: a pick for every connection

:::: beat
Now the warehouse. A sensor's reading has no path to route on and no header to read. Every ingest server runs the same code and keeps nothing about any sensor between readings, so any server can take any sensor's stream. Reading each message would buy nothing.

So the warehouse puts an NLB alone in front of its servers. When Sensor 1 opens its TCP connection, the NLB picks a server, say Server A, and remembers the pick. Every reading on that connection, every 10 seconds for hours, goes to Server A. Sensor 2's connection gets its own pick, Server B. AWS's NLB makes the pick with a hash of the connection's protocol, addresses, ports and starting sequence number, and its [docs](https://docs.aws.amazon.com/elasticloadbalancing/latest/network/introduction.html) say each TCP connection is routed to a single target for the life of the connection. UDP has no connections, so the NLB treats packets with the same protocol, addresses and ports as one **flow** and keeps that flow on one server.

If Sensor 1's connection dies, the sensor opens a new one, and the NLB picks again. It may land on Server B this time. Nobody cares, because the servers are identical. (For what an open connection really is, two machines each keeping state about the other, see [What does "connection established" actually mean?](/sessions/network-fundamentals/08-connection-state).)

With a plain TCP listener, as here, the NLB never decrypts or parses anything. It forwards packets with little overhead, which is why it suits very many long-lived connections.

::: fig
<Board src="/boards/L10/sensors-nlb.jpg" at="0:26:50" caption="The class's warehouse: each sensor opens one TCP connection, the NLB picks a server once, and every 10-second reading follows that pick." />
:::
::::

Two corrections. Layer 4 is the transport layer, not the network layer, which is layer 3; the lecturer called it the network layer, a slip AWS's product name invites. And an NLB is not only for non-HTTP traffic. It carries any TCP or UDP traffic, HTTPS included, without reading it; the class described it as "specifically non-HTTP".

So reach for an NLB for three reasons:

- **Protocols that aren't HTTP:** raw TCP like the sensors, or UDP for games, voice and DNS. An ALB speaks only HTTP and HTTPS.
- **Fixed IP addresses** that a client can write into a firewall. An ALB's addresses change; [What address should a partner's firewall allow?](/sessions/uneven-load-lab/03-partner-allow-list) is about exactly that.
- **Huge numbers of long-lived connections**, where per-connection work must stay tiny.

The price of picking per connection: if connections differ in length or traffic, load is uneven. One chatty connection loads one server, and a newly added server gets only new connections while the old ones stay where they are. [Why can load still be uneven at every layer?](/sessions/failover-and-layers/10-still-uneven) collects these cases.

::: fold What each can do that the other can't | ALB, NLB, TLS
| | ALB (layer 7) | NLB (layer 4) |
|---|---|---|
| Unit it balances | Each HTTP request | Each TCP connection or UDP flow; a QUIC connection by its connection ID, so it survives an address change |
| Routes by | Path, host, headers, method, query string | The listener's port and protocol; nothing inside the connection |
| Protocols | HTTP and HTTPS (including WebSockets and gRPC over HTTP/2) | TCP, UDP, TLS, QUIC |
| TLS | Ends it, then reads the request | Passes it through untouched, or ends it with a TLS listener and still never reads HTTP |
| Client's address | Arrives in the `X-Forwarded-For` header | Can stay the packet's own source address (the default for instance targets) |
| Fixed IP addresses | No; nodes come and go | One static IPv4 address per availability zone |

An NLB with a TLS listener decrypts but still picks per connection and never parses a request. What makes a balancer layer 7 is that its choice uses the request, not that it can decrypt. Feature lists are from AWS's [ALB](https://docs.aws.amazon.com/elasticloadbalancing/latest/application/introduction.html) and [NLB](https://docs.aws.amazon.com/elasticloadbalancing/latest/network/introduction.html) guides.
:::

## Four setups and one rule of thumb

:::: beat
The class went through four setups. The two single-balancer ones are above; the two add-ons get a unit each.

::: fig Four setups
| Setup | Use it when |
|---|---|
| ALB alone | An HTTP API or microservices need routing by path or header. The default. |
| API gateway in front of the ALB | You must know who is calling: API keys, plans, quotas, rate limits. See [How do you stop one partner's bug from starving the others?](/sessions/uneven-load-lab/02-api-gateway) |
| NLB alone | The protocol isn't HTTP, or you have very many long-lived connections and nothing to route on. |
| NLB in front of an ALB | Clients need fixed IP addresses, and you still want per-request routing. See [What address should a partner's firewall allow?](/sessions/uneven-load-lab/03-partner-allow-list) |
:::

The lecturer's rule of thumb: start with the ALB alone, and add a layer only for a feature you actually need. Each extra balancer is another bill, another network hop, and another set of health checks and timeouts to debug.

Back to the opening. The shop needs layer 7: its searches and order lookups share one connection but belong to different servers, so only a balancer that reads each request can split them. The warehouse is happy at layer 4: every message on a connection can go to the same identical server.
::::

::: check A multiplayer game sends player positions over UDP 30 times a second, and its matchmaking API is HTTPS with `/match` and `/profile` paths served by different services. Which balancer goes in front of each?
An NLB for the game traffic: an ALB carries only HTTP and HTTPS, and positions have no path to route on anyway. An ALB for the matchmaking API, because `/match` and `/profile` go to different services and only a layer 7 balancer reads the path. Two workloads, two balancers; nothing forces one balancer to do both.
:::

::: check Sensor 1's connection to Server A drops at 2 a.m., and the sensor reconnects. Does its next reading go to Server A?
Not necessarily. A new connection gets a new pick, and the NLB may choose Server B. That is fine here because the ingest servers are identical and keep nothing about a sensor between readings. If they did keep per-sensor state, such as a running average in memory, the reconnect would lose it, and you would need that state in a shared store instead.
:::

::: check Your HTTPS API has one service and identical servers. A teammate wants an NLB instead of an ALB because it is "faster". What do you give up?
Per-request spreading: a phone that keeps one connection open for many requests stays on one server, however busy that server gets, and a new server gets only connections opened after it joins. You also give up path and header routing the day a second service appears. The rule of thumb says start with the ALB and switch only for a feature you need, such as fixed addresses or a non-HTTP protocol.
:::
