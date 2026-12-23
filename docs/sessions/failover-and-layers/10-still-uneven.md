---
title: "Why can load still be uneven at every layer?"

actors: [{id: resolver, label: "Resolver", icon: dns}, {id: r53, label: "Route 53", icon: dns}, {id: r1, label: "Router 1", icon: router}, {id: nlb, label: "NLB", icon: lb}, {id: alb, label: "ALB", icon: lb}, {id: bc, label: "Backend C", icon: app}]
---

:::: beat
The class ended with an exercise. A search for `api.example.com/search` meets up to four kinds of traffic split:

- **DNS** answers with the address the app connects to.
- **Layer 3**, the network layer where packets travel by IP address: routers pick a path.
- **Layer 4**, the transport layer of TCP and UDP: on AWS, an **NLB** (Network Load Balancer) picks a server.
- **Layer 7**, the application layer of HTTP: on AWS, an **ALB** (Application Load Balancer) picks a server. A setup may use either balancer, or both.

The lecturer drew a table with a row for each and four questions: who configures it, what it can read, which unit it balances, and why load can still be uneven there.

The class filled in the first three columns together. The last one stayed empty: "This column is your homework." It isn't graded, and this unit does it.

::: fig
<Board src="/boards/L10/layer-table.jpg" at="0:04:10" caption="The recap table as the next class opened on it: the DNS (Route 53) and layer 3 rows are on screen, and the last column, why load can still be uneven, is still empty. The full table is below." />
:::

::: predict
For each row, DNS, layer 3, layer 4 and layer 7, write one reason it could split its own unit perfectly evenly and still leave one server with more work.
:::
::::

## The table the class filled in

:::: beat
Every row makes a choice, and every row chooses among a different unit. Mostly the units get finer down the table: one lookup can lead to many connections, and one connection can carry many requests. DNS is configured in a **hosted zone**, Route 53's container for one domain's records.

::: fig Who balances what
| Layer | Who configures it | What it can read | Unit it balances |
|---|---|---|---|
| DNS (Route&nbsp;53) | You, in your hosted zone | The name asked for, and who is asking | Fresh lookups |
| Layer 3 (routers) | Network engineers at ISPs and AWS | IP addresses, plus ports to hash | Flows |
| Layer 4 (NLB) | You | IP addresses and TCP or UDP ports; TLS stays sealed with a TCP listener | TCP connections, UDP flows |
| Layer 7 (ALB) | You | The whole decrypted HTTP request | Requests |
:::
::::

::: fold Three cells, read closely | EDNS Client Subnet, ECMP ports, TLS listener
- **What DNS reads.** Route 53 reads the question, the name `api.example.com` and the record type asked for, A, and the address of the **resolver** asking (the server that looks names up for everyone on a network), or a shortened form of the user's own address when the resolver sends EDNS Client Subnet (see the traffic-split section of [What do you control when you buy a domain?](/sessions/application-layer/05-buying-a-domain#dns-as-the-first-traffic-split)). The board's "domain name, A record" is the question; the lecturer's spoken "the caller's resolver subnet or the IP address" (1:54:35) adds who is asking, which is what the location policies use.
- **Layer 3's ports.** Routers forward by destination address, but ECMP (equal-cost multipath, using several equally good paths at once) usually reads the ports too, to hash each **flow**: one connection's packets, named by protocol, both addresses and both ports. Exactly which fields go into the hash is up to the router's maker. That is why the row says "IPs + port"; [How do routers share traffic across equal paths?](/sessions/failover-and-layers/07-ecmp-paths) explains it.
- **Layer 4's seal.** An NLB can terminate TLS with a TLS listener, yet it still never reads HTTP. The line between layer 4 and layer 7 is whether the choice uses the request, not whether the bytes are decrypted.
:::

Now the homework, row by row.

## DNS balances lookups, not people

:::: beat
Route 53 decides once per lookup that reaches it. Three things stretch the gap between a split of lookups and a split of requests.

- **One answer covers many people.** A **resolver**, the server that looks names up for everyone on a network, keeps an answer for its **TTL** (time to live, the seconds a copy may be kept) and hands it to everyone behind it. A big ISP's resolver can serve one answer to many thousands of users for 60 s; a small office's covers a handful. Route 53 counts each as one lookup.
- **One lookup covers many requests.** After a lookup an app may send one search or a hundred, over a connection it keeps open. In [Why doesn't a 90/10 weight split requests 90/10?](/sessions/failover-and-layers/04-weighted-split), 10 lookups that each led to 100 searches beat 90 lookups that each led to one: the side with a 10% weight served about 92% of the searches.
- **More caches below.** Browsers and operating systems keep their own copies too, and don't ask the resolver again while those are fresh.

::: fig
```seq
resolver -> r53: api.example.com?
r53 --> resolver: primary ALB, TTL 60
note resolver: one answer for everyone behind it
resolver -> resolver: answers its users for 60 s
note r53: counts one lookup
```
:::
::::

AWS's own documentation has a sharper case ([AWS](https://docs.aws.amazon.com/elasticloadbalancing/latest/userguide/how-elastic-load-balancing-works.html#cross-zone-load-balancing)). An ALB or NLB is a set of **nodes**, at least one in each **availability zone** (AZ, one or more data centres in a region with their own power and network) it is enabled in. DNS answers lookups with node addresses, and AWS's example assumes one node per zone and an even result: with two zones, each node gets half the traffic. What a node does with its half depends on **cross-zone load balancing**. On, each node spreads its half over the targets in every zone. Off, it uses only the targets in its own zone.

:::: beat
AWS's example has 2 targets in one zone and 8 in the other. With cross-zone on, each of the 10 gets 10%. With it off, the 2 in the small zone can expect 25% each and the 8 in the big zone 6.25% each: four times the load on two servers, from a DNS split that was perfectly even.

Which balancers behave like this? An NLB has cross-zone off by default. An ALB always has it on at the balancer, and only a target group that turns it off gets the skew.

::: fig 2 targets in zone A, 8 in zone B
| | Cross-zone on | Cross-zone off |
|---|---|---|
| Each zone's node | 50% | 50% |
| Each of 2 targets in zone A | 10% | 25% |
| Each of 8 targets in zone B | 10% | 6.25% |
:::
::::

## Layer 3 balances flows, not bytes

:::: beat
An ECMP router (equal-cost multipath: it spreads traffic over several equally good paths) hashes each packet's **flow**, its connection's protocol, addresses and ports, to pick one of the paths. While the paths stay the same, every packet of a connection takes one lane, so packets don't get reordered by racing down different paths. Two things keep that from being even.

- **Flows differ in size.** The class's example: client 1 sends 100 packets and client 2 sends 10. Path A carries 100 and path B carries 10, even though the router split flows one to one.
- **A hash is even only on average.** Across thousands of small flows the paths come out close. With a few heavy ones, two can hash onto the same path while the other path idles, and the router won't move a flow mid-way, because keeping each flow on one path is the point.

Network engineers run this layer, not your team. It matters little when there are many flows of similar size; it shows up when a few huge ones, such as backups, share the paths.

::: fig
```strip
[path A] *client 1's flow: 100 packets
[path B] client 2's flow: 10 packets
> one flow each, so even by the router's unit; 10 to 1 by packets
```
:::
::::

## Layer 4 balances connections, not requests

:::: beat
An NLB picks a server when a TCP connection opens, using a hash of the protocol, both addresses and ports, and the TCP sequence number, and keeps every byte of that connection on that server ([AWS](https://docs.aws.amazon.com/elasticloadbalancing/latest/userguide/how-elastic-load-balancing-works.html#routing-algorithm)). [Why does a layer 4 balancer send all 20 searches to one server?](/sessions/failover-and-layers/08-per-connection) showed the cost.

- **Connections differ in length and traffic.** One app holds an HTTP/2 or gRPC (remote calls over HTTP/2) connection for an hour and sends 2,000 searches on it; another opens a connection for a single search. Each counts as one.
- **Few connections hash unevenly,** just like flows.
- **A new server gets only new connections.** Add servers during a spike and the busy old connections stay where they are until clients reconnect.

::: fig
```strip
[Backend A] conn 1: 3 searches | conn 4: 1 search
[Backend B] *conn 2: 2,000 searches
[Backend C] conn 3: 5 searches
[new server] ~only connections opened from now on
> four connections over three servers looks fair; one long connection decides who is busy
```
:::
::::

## Layer 7 balances requests, not work

:::: beat
An ALB picks per request, so a long connection no longer pins its requests to one server (WebSockets and sticky sessions aside), as [How does a layer 7 balancer split one connection's requests?](/sessions/failover-and-layers/09-per-request) showed. A request is still only a count.

- **Requests differ in cost.** A one-word search may return in a few milliseconds; a search with ten filters over a large catalogue may take a hundred times longer. Round robin gives each the same turn.
- **A slow server still gets its turn.** Round robin counts turns. It never asks how long a server takes to answer.

That second point is the puzzle the class started from in [Why does one server drown when round robin is fair?](/sessions/dns-load-balancing/01-fair-but-slow). On sale night, round robin sent Backend A, B and C 100 searches a second each, yet C held 20 searches in flight to A's 5 and B's 5. **In flight** means sent by the balancer and not yet answered or given up on. C answered more slowly, so its unfinished searches piled up while its turns kept coming.

About one search in three lands on C, so its slow ones can fill the slowest 1% and push up the **P99**: the time that 99% of searches finish within. Latency per backend shows whether they do: [What does P99 latency show that the average hides?](/sessions/dns-load-balancing/02-p99-latency).

::: fig
```seq
alb -> bc: search, C's turn
alb -> bc: search, C's turn again
note bc: 20 unanswered; A and B hold 5 each
alb -> bc: still about one search in three
bad bc: these searches wait longest
```
:::
::::

Why equal turns produce four times the unfinished work, and which rule sends less to a slow server, is where the next session starts: [Why does the slow server hold four times as many requests?](/sessions/uneven-load-lab/04-in-flight) and [Which backend should get the next request?](/sessions/uneven-load-lab/06-next-turn).

## Every layer sees only its own unit

Each layer evens out the unit it can see and is blind to what that unit carries. A lookup can mean one search or a thousand. A flow can be 10 packets or 100. A connection can carry one request or 2,000. A request can be 5 ms of work or 500. So a perfectly fair count at one layer can hand the next layer a lumpy load, and no layer can fix what it can't read.

> Each layer evens out only the unit it can see, so a fair split of lookups, flows, connections or requests can still leave one server with far more work.

:::: beat
A finer unit gives a balancer more chances to spread the load. The ALB's per-request picks even out much of what DNS and layer 4 leave lumpy, which is one reason an ALB alone is the usual default for HTTP APIs. What no count can even out is work: to notice a slow server, a balancer has to watch something about the work itself, such as each server's unfinished requests or its response times, not just its turns. The lecturer named that as the next class's subject (1:58:37), diagnosing in-flight load and choosing a routing policy, in [Uneven load and the L7 proxy lab](/sessions/uneven-load-lab/).

::: fig The homework column, filled in
| Layer | Unit | Why load can still be uneven |
|---|---|---|
| DNS | Fresh lookups | One cached answer covers a whole resolver's users; one lookup can lead to 1 request or 1,000; with cross-zone off, an even split across nodes turns uneven across servers |
| Layer&nbsp;3 | Flows | Flows differ in size; a few heavy flows can hash onto one path |
| Layer&nbsp;4 | Connections | Connections differ in length and traffic; few connections hash unevenly; new servers get only new connections |
| Layer&nbsp;7 | Requests | Requests differ in cost; round robin keeps giving a slow server its turn |
:::
::::

::: check Two regions sit behind Route 53 weights of 50 and 50, and exactly half the fresh lookups get each region's address. Yet one region's ALB serves 70% of the searches. Give two reasons that need no bug.
Weights apply per lookup. A few large resolvers may have landed on that region, and each of their answers covers every user behind them for the TTL. And clients behind that side may simply make more searches per lookup, or keep one connection open for a long session without looking the name up again. Browser and operating system caches widen the gap further.
:::

::: check An NLB, with cross-zone load balancing off as it is by default, has 3 servers in one zone and 1 in another. Each zone's node gets half the traffic, all servers are healthy, and connections carry similar loads. What share can each server expect, and what would even it out?
Each zone's node spreads its half over its own zone only. The three servers in the first zone share their half, about 16.7% each; the lone server in the second zone takes the whole other 50%, three times as much. Turn cross-zone on, so each gets 25%, or run the same number of servers in each zone.
:::

::: check A gRPC service runs behind an NLB with four servers; each client makes many short calls over one long-lived HTTP/2 connection. During a spike you add four more servers, and an hour later the new ones are nearly idle while the old ones are overloaded. Why, and what would spread the load?
An NLB picks a server only when a connection opens. The existing connections stay on the old four, and the new servers get only connections opened after they joined. A layer 7 balancer, such as an ALB with a gRPC target group, picks per call, so new calls can reach the new servers as soon as they pass their health checks. With an NLB, servers can gracefully close each connection after a set age (gRPC calls this a maximum connection age), so clients reconnect and spread out. Either way, a long streaming call that has already started stays on its server until it ends.
:::
