---
title: "How does a layer 7 balancer split one connection's requests?"

actors: [phone, {id: alb, label: "ALB", icon: lb}, {id: ba, label: "Backend A", icon: app}, {id: bb, label: "Backend B", icon: app}, {id: o1, label: "Orders 1", icon: app}]
focus: alb
---

:::: beat
Same shopper, same app as in [Why does a layer 4 balancer send all 20 searches to one server?](/sessions/failover-and-layers/08-per-connection). The app opens one HTTPS connection to `api.example.com` and sends 20 searches over it: a jacket, then boots, then 18 more. HTTPS here means a TCP connection, which delivers bytes in order, wrapped in TLS, which encrypts them.

Behind a Network Load Balancer (NLB, AWS's layer 4 balancer), all 20 went to Backend B while Backend A sat idle. The NLB picks a server once per connection and never sees where one search ends.

The class then swapped the NLB for an **Application Load Balancer** (ALB), AWS's layer 7 balancer, and followed two searches on one connection. Here we follow all 20, plus one look at past orders. Behind the ALB sit two **target groups**, the sets of servers behind one service: the search group holds Backend A, B and C, and the orders group holds Orders 1 and Orders 2.

::: fig
```seq
phone -> alb: open one TCP + TLS connection
phone -> alb: search 1: jacket
phone -> alb: search 2: boots
phone -> alb: GET /orders
note phone: searches 3 to 20, same connection
alb -> alb: which server for each?
```
:::

::: predict
How many servers can these 21 requests reach? What must the ALB do before it can choose for each one?
:::
::::

## The clerk opens every letter

:::: beat
The lecturer's picture: an NLB is a telephone switchboard that wires a whole call to one desk. An ALB is "a smarter mailroom clerk" who opens each letter and decides where that letter goes. To open anything, the clerk has to be the far end of the connection, not a point it passes through.

That step is **TLS termination**. The ALB holds the certificate for `api.example.com`, so the phone's TLS handshake is with the ALB itself, not with any backend. Terminating means the phone's connection stops at the ALB; it doesn't mean the ALB closes it. It stays open for the next search. In AWS's words, the load balancer "uses a server certificate to terminate the front-end connection and then decrypt requests from clients before sending them to the targets" ([AWS](https://docs.aws.amazon.com/elasticloadbalancing/latest/application/create-https-listener.html)). In the sealed-envelope picture from [What can a balancer see at each layer?](/sessions/failover-and-layers/06-balancer-layers), layer 7 is where the envelope gets opened.

Then it reads. TCP has already put the packets back into one ordered stream of bytes, and HTTP marks where each request starts and ends, so the ALB sees whole requests: the method, the path (`/search` or `/orders`), the query, the headers, the cookies. It reads requests, not packets: one search can span several packets, and one packet can carry the end of one request and the start of the next. The lecturer's "it can read individual packets" (1:50:22) meant this, loosely put.

::: fig One connection, two readers
```strip
[NLB sees] ~17 03 03 00 9f 3a c1 5e 88 0a 4d e2 b7 ...
[ALB sees] *GET /search?q=jacket | *GET /search?q=boots | GET /orders
> the same bytes on the same connection; only the side that decrypts can see where each request ends
```
:::
::::

A server that accepts clients' connections on behalf of a group of servers, reads each request and makes its own request to one of them is a **reverse proxy**. That is what an ALB is. The phone only ever talks to the ALB, and the backends only ever talk to the ALB.

> A layer 7 balancer terminates the client's connection so it can read each request, and reading each request is what lets it choose a server for every one.

## A pick for every request

:::: beat
AWS describes the choice in two steps, made fresh for every request ([AWS](https://docs.aws.amazon.com/elasticloadbalancing/latest/userguide/how-elastic-load-balancing-works.html#routing-algorithm)):

1. **Listener rules.** A listener is the ALB's process for one port, here HTTPS on 443. Its rules are checked in priority order, and each matches on the request: a path starting `/search` forwards to the search group, `/orders` to the orders group, and a default rule catches everything else.
2. **The routing algorithm** of the chosen group normally picks one of its healthy servers. **Round robin**, each server in turn, is the default; least outstanding requests and weighted random are the other options ([AWS](https://docs.aws.amazon.com/elasticloadbalancing/latest/application/edit-target-group-attributes.html#modify-routing-algorithm)).

So the predict has its answer: up to four servers. Search 1 can go to Backend A and search 2 to Backend B on the same connection. The `/orders` rule picks the orders group, and that group's own round robin picks Orders 1. If this shopper were alone, round robin would split the 20 searches 7, 7 and 6. On a busy night other shoppers' searches take turns in between, so this shopper's 20 land wherever their turns fall.

::: fig
```seq
phone -> alb: search 1
alb -> ba: search 1
phone -> alb: search 2
alb -> bb: search 2
phone -> alb: GET /orders
alb -> o1: GET /orders, orders group
ba --> alb: results 1
alb --> phone: results 1
```
:::
::::

Nothing on the phone's side had to change. With an NLB, load moves only when a client opens a new connection; with an ALB, every request is a fresh choice.

::: fold When requests stay on one server | sticky sessions, WebSockets
**Sticky sessions.** By default an ALB routes each request on its own. Turn on stickiness for a target group and the first request is picked by the algorithm; the ALB then sets a cookie so that client's later requests go to the same server, "bypassing the selected routing algorithm" ([AWS](https://docs.aws.amazon.com/elasticloadbalancing/latest/application/edit-target-group-attributes.html#sticky-sessions)). Teams use it when servers keep a user's session in memory. The price is a spread per user instead of per request: a newly added server gets only clients with no binding yet, such as new ones, ones whose cookie has expired, and ones whose old server became unhealthy or was removed.

**WebSockets.** When a connection upgrades from HTTP to a WebSocket, it becomes one persistent connection between the client and a single server, through the ALB ([AWS](https://docs.aws.amazon.com/elasticloadbalancing/latest/application/load-balancer-listeners.html)). The messages on it are not separate HTTP requests, so every chat message follows the connection: per-connection balancing again.
:::

## Two connections for every exchange

:::: beat
The ALB sits between two separate sets of connections ([AWS](https://docs.aws.amazon.com/elasticloadbalancing/latest/userguide/how-elastic-load-balancing-works.html#http-connections)).

- **The phone's side**: its one connection, HTTP/1.1 or HTTP/2. HTTP/2 needs an HTTPS listener and carries up to 128 requests at once on one connection.
- **The backends' side**: the ALB's own connections to each server, HTTP/1.1 unless the target group asks for HTTP/2 or gRPC (a protocol for calling remote services, which runs over HTTP/2). They are **keep-alive connections**, kept open and reused for request after request. AWS calls this connection multiplexing: requests from many clients on many front-end connections can reach a server over one backend connection.

How many backend connections there are isn't fixed: the ALB opens as many to each server as the load needs and shares them across shoppers. The lecturer described one connection per backend, two for two servers and a third for a third (1:51:26); the idea, the ALB's own connections behind the scenes, is right.

::: fig The two sides of one search
| | Phone to ALB | ALB to backends |
|---|---|---|
| Opened by | The phone | The ALB |
| How many | One in this example | As many per server as load needs, shared by all shoppers |
| Protocol | HTTP/1.1 or HTTP/2, over TLS | HTTP/1.1 by default; HTTP/2 or gRPC if chosen |
| Encrypted | Yes, until the ALB | Only if the target group uses HTTPS |
| Sender the far end sees | The phone's address | The ALB's private address |
:::
::::

Replies come back the same way: each server answers the ALB on the ALB's connection, and the ALB writes the answer onto the phone's connection. On HTTP/2 each reply travels on its own stream, so a fast reply can overtake a slow one, as in [How does HTTP/2 send a whole page over one connection?](/sessions/application-layer/07-http2-one-connection). On HTTP/1.1 the replies go back one after another, in the order the requests were sent. The lecturer's "it multiplexes them and it just replies back to the client over a single connection" (1:51:56) holds for HTTP/2.

Because every request reaches a backend on the ALB's connection, the backend sees the ALB's address as the sender. By default the ALB adds an `X-Forwarded-For` header with the address of whoever connected to it, normally the shopper, and says the shopper used HTTPS in `X-Forwarded-Proto` ([AWS](https://docs.aws.amazon.com/elasticloadbalancing/latest/application/x-forwarded-headers.html)). Logs and checks by address on the backend, such as a limit per IP, must read the header, not the connection.

## What reading every request costs

Reading is work. The ALB decrypts every byte, parses every request, holds two connections for every exchange and copies bytes between them. That takes compute and adds a little latency to each request, which is the trade against the layer 4 balancer of the previous unit.

What it buys:

- **A pick per request**, even when a client keeps one connection open for an hour.
- **Rules on the request itself**: paths, hostnames, headers, so search and orders can live on different servers behind one name.
- **Certificates in one place.** AWS pitches the HTTPS listener as a way "to offload the work of encryption and decryption to your load balancer so that your applications can focus on their business logic" ([AWS](https://docs.aws.amazon.com/elasticloadbalancing/latest/application/load-balancer-listeners.html)).

An NLB reads none of this, so it does less work per byte and carries any TCP or UDP protocol. When to use the ALB alone, an NLB alone or both is [Does your API need a layer 4 or a layer 7 balancer?](/sessions/uneven-load-lab/01-layer-4-or-7).

A pick per request spreads requests, not work. Round robin gives a slow server the same turns as a fast one; which algorithm notices the difference is [Which backend should get the next request?](/sessions/uneven-load-lab/06-next-turn). Envoy, NGINX and HAProxy in HTTP mode do the same job when you run the balancer yourself, and the course's lab repo has you build one in Go: [What does an L7 proxy do with every request?](/sessions/uneven-load-lab/08-inside-the-proxy) walks through what it does with each request.

## The whole path, start to finish

:::: beat
The class closed this part with one flow chart. A client wants to send `GET /search` to `api.example.com`. DNS answers which address to connect to: a load balancer's. At layer 3, routers pick path A or B toward that address with ECMP (equal-cost multipath: spreading flows over equally good paths), as in [How do routers share traffic across equal paths?](/sessions/failover-and-layers/07-ecmp-paths). Then the setup decides. With an NLB, layer 4 picks Backend B for the connection and every search on it. With an ALB, layer 7 sends search 1 to A and search 2 to B.

Each box splits something different: lookups, flows, connections, requests. [Why can load still be uneven at every layer?](/sessions/failover-and-layers/10-still-uneven) lines the four up in one table and asks what each one misses.

::: fig The class's flow chart (1:52:30), redrawn
```mermaid
flowchart TD
  C["GET /search<br/>api.example.com"] --> D["DNS<br/>which address?<br/>a balancer's"]
  D --> L3["Layer 3<br/>which path?<br/>ECMP picks<br/>A or B"]
  L3 -- "NLB setup" --> L4["Layer 4<br/>per connection<br/>B gets all<br/>20 searches"]
  L3 -- "ALB setup" --> L7["Layer 7<br/>per request<br/>search 1 to A<br/>search 2 to B"]
```
:::
::::

::: check A shopper's app sends 20 searches and one order lookup over one HTTP/2 connection. The search group holds A, B and C with round robin. How many servers can the 21 requests reach behind an ALB, and behind an NLB?
Behind the ALB, up to four. The listener rule for `/orders` sends the lookup to the orders group, where one server, say Orders 1, takes it, and each search takes the next turn in the search group's rotation, so the searches can spread over A, B and C. Behind an NLB, one: all 21 share a connection, so they all go to the server picked when it opened. The NLB can't even send the order lookup to a different group, because it never reads a path.
:::

::: check Your search servers log every request as coming from a few 10.0.x.x addresses. A teammate decides one office network is sending all your traffic. What is really going on, and where is each shopper's address?
Those are the ALB's own private addresses. It ends each shopper's connection and sends every request to the backend over its own connections, so the backend's TCP peer is always the ALB. The shopper's address is in the `X-Forwarded-For` header, which the ALB adds by default. Trust only the entry your ALB appended, the last one, which is whatever connected to the ALB: the shopper, or a proxy in front of it. Anything before it came from the client and can be made up.
:::

::: check The app fires two searches at once over one connection. Search 1 goes to Backend C and takes 300 ms; search 2 goes to Backend A and takes 50 ms. Ignoring network time, when does search 2's result arrive on HTTP/2, and on HTTP/1.1?
On HTTP/2 both go out together, and search 2's result arrives after about 50 ms: the ALB returns each reply on its own stream as soon as it has it, so search 2 overtakes search 1. On HTTP/1.1 one connection normally carries one request at a time, so the app sends search 2 only after search 1's reply, and search 2's result arrives after about 350 ms. Even if it sent both at once (pipelining), replies must come back in the order the requests were sent, so search 2's would still wait behind search 1's 300 ms. Either way the ALB picked a server per search; only the timing on the phone's connection differs.
:::
