---
title: Network fundamentals
description: The course map, then the full journey of one HTTP request through the network layers, the TCP handshake, sockets, private IPs, DHCP, subnets and NAT.
outline: [2, 2]
---

# Session 1: Course overview and network fundamentals

30 Oct 2026 · about 55 minutes of reading, in 9 stand-alone units

**You'll be able to**

- Trace a Bitebuddy order from a tap on the phone to the server, naming what each network layer adds and why.
- Work out how a request is cut into TCP segments, IP packets and Ethernet frames, with exact byte counts.
- Say what a router changes in a packet at every hop and what it never touches.
- Explain what "connection established" really means, and what a socket is.
- Explain how 50 phones behind one hostel router share a single public IP, and calculate how many devices a subnet can hold.

**The story so far.** This is the first session. If words like client, server, latency or round trip are new, read [Basics you need first](../basics) first: 15 minutes. The first hour of the lecture laid out the whole course; the rest traced one HTTP request through the network. Bitebuddy, our food delivery app, is still one server in one city. Before it can grow, you need to know what happens on the wire between a customer's phone and that server, because most of the waiting happens there.

## Why does every fix in system design create a new problem?

Bitebuddy is taking off. One database can't hold every order, so you split the data across machines. Now placing an order touches two machines, and one of them can fail halfway. You add copies of the database so reads are fast. Now the copies disagree when the main one dies. You add automatic retries so flaky mobile networks don't lose orders. Now a customer gets charged twice.

**Predict first:** if every fix brings a new problem, what is the actual skill a system designer needs?

The lecture's answer: **in high level design you rarely get a solution, you get a new set of problems, and the skill is choosing which problems you can live with.** The course is built as a chain of exactly these trade-offs.

```mermaid
flowchart LR
  P1["Too much data for one machine"] --> F1["Split it across machines: sharding"]
  F1 --> P2["One order now writes to two machines"]
  P2 --> F2["Make both writes land or neither: two-phase commit"]
  P3["Too many reads, data could be lost"] --> F3["Keep live copies: replication"]
  F3 --> P4["Copies disagree when the main one dies"]
  P4 --> F4["Copies agree on a new main one: consensus"]
  P5["Requests get lost on bad networks"] --> F5["Retry"]
  F5 --> P6["Same payment applied twice"]
  P6 --> F6["Make repeats harmless: idempotency"]
```

::: details The full course map: what later sessions cover
Part one revises the foundations; part two is the advanced material.

| Block | What the lecture said it covers |
|---|---|
| Sessions 1 and 2: computer networks | How a request actually travels. Networks are where most latency lives, so they are where most optimisation potential lives. |
| HLD revision, planned as three classes (sessions 3 to 6 on this site) | A fast replay of the earlier HLD course: caching, scaling, replication, quorum, and the vocabulary used later. |
| [A new case study](./07-case-study) | One design not seen in the earlier course, to close part one. |
| [Load balancing](./08-load-balancing) | Load balancing that starts at DNS, L4 vs L7 balancers, weighted round robin, least connections, health checks, and what happens when a server or the balancer itself dies. |
| [Sharding and distributed transactions](./09-sharding-distributed-transactions) | Hot shards, skewed workloads, cross-shard and scatter-gather queries, and how to implement two-phase commit. |
| [Distributed consensus](./10-distributed-consensus) | How the remaining nodes agree on a new leader when the master dies. |
| [Large-scale data processing](./11-large-scale-data-1) | How systems like MapReduce, Hive and Spark are built: partitioning, fault tolerance, efficiency on petabytes. |
| [Microservices](./13-microservices-1) | Ways to split a monolith (by business area, technology, database or events) and how the pieces talk: queues, RPC. |
| Sync vs async, ambiguous output | Failures where one step succeeds and another silently fails, and how to debug them. |
| Idempotency and retries | Making repeated requests safe. |
| Cloud cost optimisation | Spending less compute by building efficiently, not by switching AWS products. |
:::

The lecture previewed several of these with small examples worth keeping.

**Transactions and ACID.** A transaction is a sequence of queries that a relational database (MySQL, Postgres) treats as one unit with four guarantees:

- **Atomic:** the changes commit together or none of them do. If one query fails, everything rolls back.
- **Consistent:** the data obeys its rules afterwards. A bank balance can't vanish or go below the minimum.
- **Isolated:** concurrent transactions don't interfere, to a level you choose (the isolation level).
- **Durable:** once committed, the result is on disk, not just in RAM.

On one server, the operating system's shared memory and locks make this possible. Spread the data over machines and there is no shared RAM and no shared lock, so all four guarantees become hard.

**Picking a sharding key for a chat app.** A sharding key is the property that decides which machine stores a row. For a WhatsApp-style app:

- Shard by conversation ID: user A's chats with B, C and D land on different machines. A's home screen (every chat, latest message first) must ask all of them and merge. That is a **fan-out** or **scatter-gather** query.
- Shard by user ID: A's inbox lives on one machine, but each message A sends to B must be written to A's shard *and* B's shard. If one write succeeds and the other fails, the data is inconsistent. You need both writes to happen atomically, which is what two-phase commit provides.

The lecture also listed message ID, message length and date as candidate keys before weighing these two. Group chats change the answer: one group's messages can sit on several shards, so loading a group means fetching from each and sorting by send time, another scatter-gather query.

Bitebuddy has the same tension: shard orders by customer, and a restaurant's "orders for me today" screen becomes a scatter-gather query.

**Replication is not backup.** Replication keeps identical copies on several live servers. It does two jobs: spreads read traffic so no single server becomes the bottleneck (better throughput and latency), and keeps data alive if a whole data centre is destroyed, if the copies sit in different places. Backup is different: a way to restore data later, not a way to keep serving requests. The new problem replication creates: in a leader-follower ("master-slave") setup, the leader takes every write and the followers copy it a moment later. If the leader dies, followers may hold different versions, and writes they hadn't copied yet can be lost. Electing a new leader safely is the consensus problem.

**Idempotency.** In maths, f is idempotent if f(f(x)) = f(x). Absolute value is: |−3| = 3 and ||−3|| = 3. Squaring is not: (−3)² = 9 but 9² = 81. In systems, a request is idempotent if sending it twice has the same effect as sending it once. You tap Pay for ₹5,000 and the UI lags, so two requests go out. Or you tap once, the server's acknowledgement is lost, and the client retries on its own. Either way you must be charged once. That lost "acknowledgement" is the server's reply to the app, not TCP's ACK (unit 5): TCP resends lost bytes by itself and never hands the server duplicates, and a TCP ACK only says bytes arrived, not that the payment succeeded. The double charge comes from the app resending the whole request. How strict to be depends on the cost: a duplicate Instagram comment is annoying, a duplicate payment is a financial loss.

**Ambiguous output.** In synchronous communication the caller waits for the reply, as with an HTTP API call. In asynchronous communication it pushes an event to a queue and moves on; consumers process events later, not always in the order sent, and a different order can change the result: handle "order cancelled" before "order placed" and a cancelled order goes live. One step can also succeed while another fails quietly: the database update commits but the response is lost, or the confirmation email event is dropped. Nobody notices until monitoring catches it.

**Large-scale data.** Sorting a list on one machine is an O(n log n) exercise. Sorting petabytes spread over thousands of servers, with the output stored back in order across them, is a hard engineering problem. The lecture's example: a company buys ride and app data in hundreds of petabytes, strips personal details and sells the cleaned data to AI labs within three or four days. Cleaning is slow because much of the data is unstructured and the same personal detail turns up under different names in different tables and documents. A machine does very roughly 10⁹ simple operations a second, so this only works with careful partitioning and jobs that survive failures without rerunning everything.

**Cost.** Two cheap tricks for write-heavy systems: batch writes instead of one query per request, and, when you only need trends (analytics, view counts), sample and store 10 to 20% of events.

::: tip How the course runs
These were the lecturer's expectations at the time. Classes are three hours with a short break. Attendance is mandatory; whether watching recordings counts was still undecided. Later sessions are taught by practitioners and expect a lot of self-study. Grading was not final: expect MCQ assignments on the dashboard plus implementation assignments outside it (GitHub or cloud machines, undecided), possibly a project, a quiz on the implementations and maybe a mock interview. No viva and no end-term exam. You probably won't need your own AWS account; the course would arrange access where a session needs it. To prepare for the revision sessions, watch one or two case studies from the earlier HLD course end to end.
:::

::: details Check yourself: you shard Bitebuddy orders by restaurant ID. Which screen becomes a scatter-gather query?
The customer's "my past orders" screen. A customer's orders are spread over every restaurant they ordered from, so the app must query many shards and merge the results by time.
:::

::: details Check yourself: is "set order 9817's status to DELIVERED" idempotent? What about "add ₹50 to the rider's wallet"?
Setting a status is idempotent: doing it twice leaves the same state. Adding ₹50 is not: twice means ₹100. That one needs a unique request ID so the server can spot the repeat.
:::

::: details Check yourself: the basics page says app servers can crash freely but databases must not lose data. Which preview topic protects the database side?
Replication, for durability: copies in different places survive a machine or a whole data centre being lost, though writes the copies hadn't received yet can still go. (And it creates the consensus problem when the leader is the one that dies.)
:::

<Done id="L01-u1" />

## Where does the time go between your phone and the server?

Bitebuddy's server answers an order in 20 ms. Yet a customer in Chennai, hitting a server in the US, waits a quarter of a second before anything comes back.

**Predict first:** where do the other 230 ms go?

Into the network. Start with the vocabulary.

- A **computer network** is any set of connected machines: the laptops on your hostel Wi-Fi are one.
- The **internet** is the giant network of networks that lets any connected machine reach any other.
- A **host** is anything connected to the internet that sends or receives data: your phone, Bitebuddy's server, a smart washing machine. Client or server doesn't matter.

The internet has two zones.

- **The edge** is where hosts live. Hosts sit in small local networks (a home, a hostel, an office), each joined to the outside through a router. A building can have several such sub-networks (subnets), joined by another router that acts as the **gateway** to the internet.
- **The core** is the mesh of routers run by internet service providers (ISPs), joined by fast copper or optical links. Hosts almost never sit in the core.

<Board src="/boards/L01/edge-and-core.jpg" at="1:12:20" caption="Yellow is the edge: hosts hanging off local routers. White is the core mesh of ISP routers. The client on the left must cross the core to reach the Amazon server on the right." />

```mermaid
flowchart LR
  subgraph Edge1["Edge: your hostel"]
    P["Your phone"] --> R1["Hostel router"]
  end
  subgraph Core["Core: ISP routers"]
    C1["Router"] --> C2["Router"]
    C2 --> C3["Router"]
    C1 --> C4["Router"]
    C4 --> C3
  end
  subgraph Edge2["Edge: data centre"]
    R2["DC router"] --> S["Bitebuddy server"]
  end
  R1 --> C1
  C3 --> R2
```

Every request crosses this path twice: there and back. **For a user-facing request, the network trip is usually far bigger than the time your code and database spend, so faster algorithms can't rescue a design that makes too many round trips.**

**Worked example.** From the basics page: a round trip to another continent costs roughly 150 to 250 ms, a same-datacenter hop roughly 0.5 ms. Suppose Bitebuddy's order screen makes 4 sequential calls to a US server from Chennai:

- Network: 4 × 250 ms = 1,000 ms.
- Server work: 4 × 20 ms = 80 ms.

Halving the server's work saves 40 ms. Moving the server to India (round trip maybe 30 ms) saves about 880 ms. Merging the 4 calls into 1 saves 750 ms even without moving anything.

::: tip War story: when the public internet is too slow
High-frequency trading firms can't accept the delay that comes from congestion on shared links. They write their own transport protocols and routing, and rent dedicated physical links between exchanges so their traffic never queues behind anyone else's. It is extremely expensive. Ordinary apps share the public internet and pay nothing per connection.
:::

::: details Check yourself: name three hosts involved when you order on Bitebuddy from your laptop.
Your laptop, Bitebuddy's server, and the restaurant's tablet that receives the order. Routers in between are network devices, not hosts.
:::

::: details Check yourself: an engineer proposes rewriting Bitebuddy's menu endpoint in Rust to cut latency for users in Delhi. The server takes 8 ms, the round trip is 60 ms and the app makes 3 sequential calls. What would you suggest first?
Cut round trips. Network time is 3 × 60 = 180 ms against 24 ms of server time. Combining the calls into one saves 120 ms; a Rust rewrite saves at most a few ms.
:::

<Done id="L01-u2" />

## Why split the network into layers at all?

You're debugging a slow Bitebuddy order. A teammate says "it's an L7 problem", another says "no, L4". You need a shared map to even have that argument.

**Predict first:** is the internet actually built as seven separate pieces?

No. The layers are a way of *looking* at it, the same way you can describe Bitebuddy as "frontend, backend, database" or as "load balancer, app servers, cache, database". Same system, different lens. **A layer model is a separation of concerns: each layer solves one problem and ignores what the others carry.** There are no hard walls; work in one layer can be done in another.

Two models exist.

| # | OSI layer | Job | TCP/IP model |
|---|---|---|---|
| 7 | Application | What the app says: HTTP, DNS, SMTP | Application (covers 5 to 7) |
| 6 | Presentation | Encoding: UTF-8 vs ASCII, JPEG vs PNG, encryption | Application |
| 5 | Session | Managing a conversation | Application |
| 4 | Transport | How data travels end to end: reliable (TCP) or not (UDP), ports | Transport |
| 3 | Network | Finding a route across networks with IP addresses | Network (Internet) |
| 2 | Data link | Moving a frame to the next device: Ethernet, Wi-Fi, MAC addresses | Data link |
| 1 | Physical | Bits as voltage on copper, light in fibre, radio | Physical |

<Board src="/boards/L01/osi-vs-tcpip.jpg" at="2:11:50" caption="OSI on the left, TCP/IP on the right with the tick: the model used in practice. OSI layers 5 to 7 collapse into one application layer, still called layer 7." />

**Which one is used?** TCP/IP. The internet grew out of ARPANET, funded by the US Defense Department. Its core problem was reliability: if one site sends data to another, it must know the data arrived, complete and in order. Speed came second. Vint Cerf and Bob Kahn designed TCP/IP for this, and ARPANET switched to it on 1 January 1983. The OSI model was published in 1984, after the real internet already ran on TCP/IP. OSI's layer names stuck anyway, as a vocabulary for saying which layer does what.

**The naming trap.** Whichever model you use, people keep the OSI numbers. The application layer is always "layer 7", never "layer 5". So an **L7 load balancer** reads HTTP (paths, headers), while an **L4 load balancer** only sees IP addresses and ports. You'll meet both in [Load balancing](./08-load-balancing).

::: warning The lecture simplified this
The lecture drew TCP/IP with 5 layers. The original standard (RFC 1122) defines 4: link, internet, transport and application, with physical folded into link. Textbooks often show the 5-layer hybrid. The lecture also told ARPANET's origin as moving critical data between army bases; its actual first aim was linking research computers. Neither detail changes anything you build.
:::

::: details Check yourself: where does HTTPS encryption (TLS) sit in OSI terms, and where in TCP/IP?
OSI would put encryption in presentation (layer 6). In TCP/IP it is part of the application layer: TLS sits between HTTP and TCP.
:::

::: details Check yourself: a load balancer routes /payments traffic to one server group and /menu to another. L4 or L7?
L7. The path /payments lives inside the HTTP request, which an L4 balancer never reads.
:::

<Done id="L01-u3" />

## What does the network need to know to deliver your order?

You tap **Place order**. The app builds this HTTP request:

```text
POST /orders HTTP/1.1
Host: api.bitebuddy.com
Content-Type: application/json
Content-Length: 2996

{"restaurant": 42, "items": [...], "address": "..."}
```

The body is shortened here. The real one is 2,996 bytes, and the request line and headers above take 104 (counting each line's `\r\n` and the blank line), so the whole request is 3,100 bytes.

**Predict first:** what is the minimum the network needs to know to get these bytes to the right program on the right machine?

Two things.

1. **The IP address** of the server. It gets the bytes to the machine.
2. **The port number.** One server runs many programs; the port says which one gets the bytes.

The request itself follows the HTTP **protocol**: a set of rules both sides agree on, like answering "hello" with "hello". HTTP/1.1 fixes the layout: first a **request line** with the method (POST, GET), the path and the HTTP version, then header lines (host, content type, body length), then a blank line, then the body. Every line ends with `\r\n`. Different headers can come in any order, but break the layout and the server can't understand you. `Content-Length` counts the **body bytes only**, not the request line or headers. The lecture wrote 3,100 to "include more"; the real rule is body only.

### Where do ports come from?

You never type a port. So who picks it?

- **Destination port.** Fixed by convention for each protocol: 80 for HTTP, 443 for HTTPS. The browser or app reads the scheme in the URL (`https://`) and uses 443 unless the URL says otherwise, like `https://api.bitebuddy.com:8443`. ISPs, DNS and CDNs have nothing to do with it.
- **Source port.** The operating system picks a free one at random for each new connection, called an **ephemeral port** (typically somewhere in 32768 to 65535). Replies to that port reach the socket of the program that opened the connection. Your Bitebuddy tab and an Amazon tab use separate connections, so separate ports, and an Amazon reply never lands in the wrong place. Two tabs on the same site may share one connection; then the browser, not the OS, matches each response to its request (HTTP/2 tags every request on a connection with a stream ID).

<Board src="/boards/L01/http-request.jpg" at="1:50:00" caption="The request as drawn: method and version, host, content type, length, then the JSON body. Below it, the two things the network needs: IP and port, with 80 and 443 noted." />

```mermaid
flowchart LR
  subgraph Phone["Your phone, 192.168.1.23"]
    A1["Bitebuddy app, port 51514"]
    A2["Browser tab, port 51515"]
  end
  subgraph Server["api.bitebuddy.com"]
    S1["Web server on port 443"]
    S2["Database on port 5432"]
  end
  A1 -->|"to port 443"| S1
  A2 -->|"to port 443"| S1
```

**IP gets the data to the machine; the port gets it to the program.** Two different apps on your phone can talk to the same server port, because the pair (your IP and port, server IP and port) is still unique.

::: warning The lecture simplified this
The lecture listed 8080 among "reserved" HTTP ports and said the operating system knows the destination port. Only 80 and 443 are the defaults browsers use; 8080 is just a common choice for test and internal servers. The application picks the destination port from the URL; the OS assigns only the source port. The lecture also said each browser tab gets its own port: ports belong to connections, and tabs can share one. And it said HTTP headers must come in a fixed order: only the request line must come first.
:::

::: details Check yourself: Bitebuddy's API runs on port 9000 instead of 443. What must change for the app to reach it?
The URL must say the port explicitly, like `https://api.bitebuddy.com:9000/orders`. Without it, the client assumes 443 and connects to whatever listens there, or fails.
:::

::: details Check yourself: two Bitebuddy tabs on the same laptop send orders to the same server at the same moment. How does each reply find its tab?
The OS delivers each reply to the socket for its connection, found by the destination port on the reply. If the tabs opened separate connections, their ports differ. If the browser sent both orders over one shared HTTP/2 connection, the port is the same and the browser matches each response to its request by stream ID. Either way the OS only gets the bytes to the browser; the browser picks the tab.
:::

<Done id="L01-u4" />

## Why does your order get chopped into pieces?

The order request above is 3,100 bytes. The network won't carry it as one blob.

**Predict first:** give two reasons sending it whole would be a bad idea.

1. **Links have a size limit.** Every link has a **maximum transmission unit (MTU)**: the biggest packet it will carry in one go. On Ethernet and most Wi-Fi, that is 1,500 bytes. (A student suggested bandwidth. Bandwidth is bytes per second: it sets how long the transfer takes, not how big one piece can be. A fast link can still have a small MTU.)
2. **Errors happen.** Bits travel as voltage swings or light pulses, through many devices. A bit can flip anywhere. If the whole 3,100 bytes went as one unit, one flipped bit would mean resending all of it. In small pieces, only the damaged piece is resent.

So the **transport layer** (TCP, run by the operating system) cuts the byte stream into **segments**. It never looks inside. It doesn't know it is carrying HTTP, or that the bytes are JSON. **A segment boundary can fall anywhere, even in the middle of a JSON string, because TCP sees only a stream of bytes, not messages.**

### How big is each piece?

The 1,500-byte MTU must also hold a 20-byte IP header and a 20-byte TCP header (without options). What's left for data is the **maximum segment size (MSS)**:

1,500 − 20 − 20 = **1,460 bytes**

Each side announces its MSS during connection setup. **MSS is a ceiling, not a fixed size:** TCP options or a smaller link on the path shrink it, and TCP may send smaller segments. The arithmetic on this page assumes plain HTTP with no TLS, IPv4, no options, a 1,500-byte MTU, no resends, and a sender that fills every segment except the last.

**Worked example.** 3,100 bytes with MSS 1,460:

| Segment | Data bytes | Sequence number of first byte |
|---|---|---|
| 1 | 1,460 | 51 |
| 2 | 1,460 | 1,511 |
| 3 | 180 | 2,971 |

(The 51 comes from the handshake in a later unit. Sequence numbers start at a random value.)

### What TCP writes on every segment

<Board src="/boards/L01/tcp-segments.jpg" at="1:55:50" caption="Each segment carries its own header: sequence number, checksum, source port xyz and destination port 443, wrapped around a slice of the HTTP request." />

- **Source and destination port.**
- **Sequence number.** Shuffle the pieces of an HTTP request and it becomes nonsense, so the receiver needs to know the order. **TCP numbers bytes, not segments**: the sequence number is the position of the segment's first byte in the stream. The board's 1, 1001, 2001 are byte positions for 1,000-byte segments.
- **Acknowledgement number.** "I have every byte before this one; send me this one next."
- **Checksum.** The sender computes a 16-bit sum over the whole segment plus a pseudo-header (both IP addresses, the protocol number and the TCP length) and writes it in the header. The receiver recomputes it over what arrived; if the two differ, the segment is damaged.
- Also control flags (SYN, ACK, FIN), a receive window (how much more the receiver can take right now) and options.

### What happens when a piece goes missing?

Say segment 2 (bytes 1,511 to 2,970) is lost and segment 3 arrives.

```mermaid
sequenceDiagram
  participant C as Phone
  participant S as Server
  C->>S: Seg 1, seq 51, 1460 bytes
  S-->>C: ACK 1511
  C--xS: Seg 2, seq 1511, lost
  C->>S: Seg 3, seq 2971, 180 bytes
  Note over S: Holds seg 3 in a buffer
  S-->>C: ACK 1511 again
  Note over C: Timer for seg 2 runs out
  C->>S: Seg 2 resent
  Note over S: Bytes 51 to 3150 complete
  S-->>C: ACK 3151
```

The server uses segment 3's sequence number to park it in the right spot, but can't hand those bytes to the application yet: the application must get bytes in order. Its acknowledgement stays at 1,511 (a **cumulative ACK**: "everything before 1,511 is here"). The sender resends only segment 2, when its timer for that segment runs out, or sooner if three duplicate ACKs for the same number arrive (fast retransmit). Here there is only one duplicate, so the timer does it. [Session 2](./02-application-layer) goes deeper into TCP's reliability.

### The byte stream catches people out

Because TCP is a stream, three counts are independent:

- how many times the app called `write()`,
- how many segments went over the wire,
- how many times the server's `read()` returned data.

Two small writes can share one segment; one write can span three segments; three segments can come out of one read. So the *application* must work out where a message ends. HTTP/1.1 usually does it with `Content-Length`: the server keeps reading until it has that many body bytes. (The other way is chunked encoding, where each chunk states its own size.) The same holds when one connection carries several requests back to back: one segment may hold the end of one request and the start of the next, and only HTTP's framing tells them apart.

::: warning The lecture simplified this
The lecture described the checksum as a hash over, say, the first character of each line, and said the receiver asks for a resend. TCP's checksum covers every byte of the segment plus the pseudo-header. A damaged segment is silently dropped; the *sender* notices the missing acknowledgement and resends. Also, "about 1,500 bytes" is the IP packet limit; TCP data per segment is at most 1,460.
:::

::: details Check yourself: a 5,200-byte request, MSS 1,460. How many segments, and how big is the last?
Four: 1,460 + 1,460 + 1,460 + 820.
:::

::: details Check yourself: a rider uploads a delivery photo with Content-Length 48,000. The server's first read returns 2,896 bytes. Should it reject the upload as truncated?
No. A read returns whatever has arrived so far. The server keeps reading until it has all 48,000 body bytes, and treats the upload as short only if the connection closes or a timeout expires first. Read sizes say nothing about segment sizes or message boundaries.
:::

::: details Check yourself: the basics page says latency is fixed by fewer round trips. Why does losing one segment hurt latency so much on a slow link?
The lost bytes block everything after them, since the app needs bytes in order, and recovery needs at least one more round trip (or a timeout, which is longer). On a 250 ms link one loss can add a quarter of a second or more.
:::

<Done id="L01-u5" />

## How does a packet find a server it has never heard of?

Your segments sit ready inside your phone. They have ports but no idea which machine to go to.

**Predict first:** does your phone choose the route to Bitebuddy's server?

No. It only picks the first hop: anything off your Wi-Fi goes to your router (unit 7 shows how it decides). The **network layer** adds a header with the **source IP** and **destination IP**. A segment wrapped in an IP header is a **packet**. Then routers take over: each looks at the destination IP and forwards the packet one step closer. Nobody plans the whole path in advance.

<Board src="/boards/L01/packet-path.jpg" at="2:23:20" caption="Hosts H1 and H2 at either end, routers R1 to R5 between. The green line is one possible path; other packets of the same request may take another." />

**Packets of one request may take different paths.** Routers choose per packet, so in principle packet 1 and packet 2 can cross different routers and arrive out of order. That is one more reason TCP needs sequence numbers. In practice routers usually keep one connection's packets on one path to avoid reordering, but nothing guarantees it, and a link failure reroutes traffic mid-connection.

### What if a link on the way is smaller?

Your phone sized packets for 1,500 bytes. Somewhere on the path, a link (a VPN tunnel, say) only carries 1,000.

IPv4 has two answers, chosen by the **Don't Fragment (DF)** flag in the IP header.

- **DF clear:** the router splits the packet into **fragments**, each with its own IP header. Fragments carry an ID (which original packet), a **fragment offset** (where this piece's data starts) and a "more fragments" flag. Offsets count in **8-byte units**, so every fragment except the last carries a multiple of 8 data bytes. Only the destination puts fragments back together; TCP above never sees them.
- **DF set** (what modern TCP stacks usually do): the router drops the packet and sends back an ICMP "fragmentation needed" message with the smaller MTU. The sender then sends smaller segments. This is **path MTU discovery**.

**Worked example.** A 1,500-byte packet (20-byte header, 1,480 data bytes) meets a 1,000-byte MTU with DF clear.

- Room for data per fragment: 1,000 − 20 = 980, rounded down to a multiple of 8 = **976**.
- Fragment 1: 976 data bytes, offset 0, more-fragments = 1. Size 996.
- Fragment 2: 1,480 − 976 = 504 data bytes, offset 976 ÷ 8 = **122**, more-fragments = 0. Size 524.

Only fragment 1 contains the TCP header. Lose either fragment and the whole packet is lost.

```mermaid
flowchart LR
  P["1500-byte packet"] --> R{"Router: next link MTU 1000"}
  R -->|"DF clear"| F["Split into fragments, destination reassembles"]
  R -->|"DF set"| D["Drop, send ICMP fragmentation needed"]
  D --> S["Sender uses smaller segments"]
```

::: warning The lecture simplified this
The lecture said routers re-split packets and "assign their own sequence numbers". Fragments use the IP ID and offset fields, not TCP sequence numbers, and routers fragment only when DF is clear. IPv6 routers never fragment at all; only the sender can.
:::

::: details Check yourself: your phone sends full 1,500-byte packets with DF set, and a VPN on the path only carries 1,400. What does the first oversized packet cost you?
Time. The router on the VPN's edge drops it and sends back ICMP "fragmentation needed". Your phone's TCP then resends that data in smaller segments, so those bytes arrive at least one round trip late. Routers never re-cut TCP segments themselves.
:::

::: details Check yourself: if a firewall blocks all ICMP, what goes wrong for DF-set traffic over a smaller link?
The "fragmentation needed" messages never arrive. The sender keeps sending big packets that silently vanish: small requests work, large ones hang. This is the classic "path MTU black hole".
:::

<Done id="L01-u6" />

## Why does the MAC address change at every hop but the IP never does?

Your packet has Bitebuddy's IP on it. Your phone still has to physically hand it to *something*: the Wi-Fi router in your room.

**Predict first:** your phone puts a destination hardware address on the outgoing frame. Is it the address of Bitebuddy's server?

No. You can never learn the hardware address of a machine on another network. You only address the next device.

Every network card (NIC) has a **MAC address**, a hardware address set at the factory, like `3c:22:fb:9a:10:4e`. The **data link layer** wraps each packet in a **frame** with a source MAC and a destination MAC. **IP addresses name the two ends of the whole journey; MAC addresses name the two ends of the current hop.**

So at every router:

| Field | Changes at each hop? |
|---|---|
| Source and destination MAC | Yes, rewritten for the next link |
| Frame check sequence (FCS) | Yes, a new 4-byte error check for the new frame |
| IPv4 TTL | Yes, minus 1. At 0 the packet is dropped, so loops can't run forever. |
| IPv4 header checksum | Yes, because TTL changed |
| Source and destination IP | No (unless NAT, next units) |
| TCP ports, sequence numbers, data | No. Forwarding doesn't need them (some routers read ports to spread connections over equal paths, but don't change them). |

<Board src="/boards/L01/mac-per-hop.jpg" at="2:07:20" caption="Cyan boxes are frames. The right one leaves the host: source H1, destination R1. The left one is the same packet after router R1: source R1, destination R2. The IP addresses and TCP fields inside stay the same; the board leaves out the TTL and IP checksum, which do change." />

```mermaid
sequenceDiagram
  participant H as Phone H1
  participant R1 as Wi-Fi router R1
  participant R2 as ISP router R2
  participant S as Server H2
  H->>R1: Frame MAC H1 to R1, IP phone to server
  R1->>R2: Frame MAC R1 to R2, IP phone to server
  R2->>S: Frame MAC R2 to H2, IP phone to server
```

### How does your phone know the router's MAC?

Two steps (the lecture set these as homework):

1. **Is the destination local?** Your phone compares the destination IP with its own using the **subnet mask** (unit 9). Bitebuddy's server is not on your Wi-Fi, so the packet goes to the **default gateway**, your router.
2. **ARP (Address Resolution Protocol).** The phone broadcasts "who has 192.168.1.1?" and the router replies with its MAC. The answer is cached for a while. Had the destination been another phone on the same Wi-Fi, your phone would skip the router and ask ARP for that phone's MAC directly.

### The whole wrapping, start to finish

Adding headers layer by layer is called **encapsulation**. The receiver peels them off in reverse.

```mermaid
flowchart TB
  A["HTTP request: headers and JSON body"] --> B["TCP segment: + ports, seq, ack, checksum"]
  B --> C["IP packet: + source IP, destination IP, TTL"]
  C --> D["Ethernet frame: + source MAC, destination MAC, FCS"]
  D --> E["Bits: voltage on copper, light in fibre, radio in Wi-Fi"]
```

Each header also says what is inside it, so the receiver knows who to hand the contents to: the Ethernet **EtherType** field says "IPv4 inside" (0x0800), the IP **protocol** field says "TCP inside" (6; UDP is 17), and the TCP **destination port** says which program. None of these layers reads the JSON.

**Worked example: frame sizes on Ethernet.** A full segment: 1,460 data + 20 TCP + 20 IP = **1,500-byte IP packet** (exactly the MTU). Add a 14-byte Ethernet header and 4-byte FCS: **1,518-byte frame**. The MTU counts the IP packet only, not the Ethernet header or FCS. A segment carrying 500 data bytes becomes a 540-byte packet and a 558-byte frame. Frames don't need equal sizes.

**HTTPS adds one wrapper.** With TLS, the HTTP request is encrypted into TLS records, and TCP carries those record bytes as its stream. Records don't line up with segments, and the extra record overhead can change how many segments you need. Routers don't care: they forward on the IP header and never decrypt anything.

::: warning The lecture simplified this
The lecture called MAC addresses permanent. They are set at the factory, but the operating system can override them, and modern phones use a random MAC per Wi-Fi network for privacy.
:::

::: details Check yourself: a packet crosses 12 routers from your phone to Bitebuddy. How many times is the destination IP rewritten? The destination MAC?
The IP: never (no NAT assumed). The MAC: at every hop, since each link has its own pair of ends.
:::

::: details Check yourself: what is the IP packet size of a segment carrying 900 data bytes, and the Ethernet frame size?
900 + 20 + 20 = 940-byte packet; 940 + 14 + 4 = 958-byte frame.
:::

::: details Check yourself: a router on a wired Ethernet link gets a frame whose FCS doesn't match its contents. What happens next, and who fixes it?
The router drops the frame; Ethernet has no resend of its own. Your phone's TCP never gets an ACK for those bytes, so it resends the segment (unit 5). Recovery happens end to end, not at the hop.
:::

<Done id="L01-u7" />

## What does "connection established" actually mean?

Bitebuddy's app has an IP from DNS and a request ready. It doesn't send the request yet.

**Predict first:** when a TCP connection is "established", is a path through the internet reserved for it?

No. Nothing in the network changes. Here is the full sequence.

1. **DNS.** The app has only a name, `api.bitebuddy.com`. It asks DNS for the IP. (Session 2 covers DNS.)
2. **Hand-off to the OS.** The app asks the operating system for a TCP connection to that IP and port 443. From here on the **kernel** does the work: the handshake, segmenting, checksums, resends. Your code calls `connect()` and `send()` and never writes any of it. HFT firms are the exception, rewriting this for speed.
3. **The three-way handshake**, before a single byte of the request is cut into segments:

```mermaid
sequenceDiagram
  participant C as Phone
  participant S as Server 198.51.100.10
  C->>S: SYN, seq 50
  S-->>C: SYN plus ACK, seq 81, ack 51
  C->>S: ACK, seq 51, ack 82
  Note over C,S: Both sides now hold connection state
  C->>S: TLS hello, from seq 51
  S-->>C: TLS hello and finished
  C->>S: TLS finished, then the encrypted request
```

Each side picks a random starting sequence number and confirms the other's by acknowledging it plus one. SYN means "synchronise: here is my starting number". After three messages, both sides know the other exists and is ready. On port 443 the first data is the TLS handshake (one more round trip in TLS 1.3); only then does the HTTP request go, encrypted.

<Board src="/boards/L01/handshake-socket.jpg" at="2:36:00" caption="The handshake (SYN 50, ACK 51 with SYN 81, ACK 82) and below it the socket objects on both sides, each holding the other end's IP and port." />

::: warning Reading the board
The board labels the last message "ACK 82, SYN 51". It is a plain ACK: sequence number 51, acknowledgement 82, no SYN flag. Only the first two messages carry SYN. The board's server address, 250.10.7.10, sits in a reserved block no real host uses; the diagram above uses 198.51.100.10, a range set aside for examples.
:::

### So what is a connection?

**A connection is shared state, not a wire: each end remembers the other's IP, port and sequence numbers, and both agree to accept each other's data.** Every packet is still routed independently. Reserving an actual path exists (the dedicated links HFT firms rent), and costs a fortune. You don't pay per TCP connection, so you can't be getting one.

That state lives in a **socket**: an object the OS creates for each connection. It holds:

- the four addresses: your IP and port, the server's IP and port,
- a **send buffer**, where your bytes wait until TCP has sent and had them acknowledged,
- a **receive buffer**, where arriving bytes wait until your app reads them.

A server program **binds** a listening socket to a port (443) and waits. Each accepted client gets its own socket, told apart by the four-part address. That is the real difference between a server and a client: the server listens for strangers; a client only accepts data on connections it opened itself. Send a TCP connection request to your laptop on a port where nothing listens, and the OS refuses it. The class planned to write a small socket client and server in Session 2.

::: warning The lecture simplified this
The lecture used `ping` as the example of traffic your machine ignores. Ping is ICMP, not TCP, and most operating systems answer it from the kernel unless a firewall blocks it. The "nothing listens, so refuse" rule applies to TCP connections to closed ports.
:::

**Worked example: what the handshake costs.** A phone in India opens a fresh connection to a US server, round trip 200 ms.

- TCP handshake: 1 round trip = 200 ms before the request can go.
- Request and response: 1 more = 200 ms.
- Total: about 400 ms. Add HTTPS (TLS 1.3 needs one more round trip) and it's about 600 ms.

Reusing an open connection skips the setup and costs only the 200 ms request. This is why apps keep connections alive.

::: details Check yourself: the server's socket for your connection stores your IP address. Your laptop says 192.168.1.23. Is that what the server stores?
No. That's a private address, meaningless outside your network. The next unit shows what the server sees instead.
:::

::: details Check yourself: a server has 10,000 clients connected to port 443. How does it keep their data apart?
Each connection has its own socket, identified by the four-part address. The server's IP and port are the same for all; the client IP and port differ.
:::

::: details Check yourself: what breaks if the client's final ACK of the handshake is lost?
The server stays waiting (the SYN-RECEIVED state) and resends its SYN plus ACK until a valid ACK arrives. Usually the client's first data segment also carries that ACK, so the connection completes anyway.
:::

<Done id="L01-u8" />

## How do 50 phones in one hostel share one public IP?

Check your phone's Wi-Fi details: your IP probably starts with `192.168.` or `10.`. Now search "what is my IP": a completely different number. Everyone in your hostel gets the *same* number from that search.

**Predict first:** if 50 people share one public IP, how does Bitebuddy's reply to *your* order reach *your* phone and not your roommate's?

### Private and public addresses

An IPv4 address is a 32-bit number written as four 8-bit parts, like `192.168.1.23`.

- **Public IPs** must be unique on the whole internet, or replies would go to the wrong place. Your ISP gives one to your network's router.
- **Private IPs** only mean something inside one local network. Millions of homes reuse `192.168.1.23` at the same time. The private ranges (RFC 1918) are `10.0.0.0/8`, `172.16.0.0/12` and `192.168.0.0/16`.

The `100.x` address a student saw in class was probably from `100.64.0.0/10` (100.64 to 100.127), a range ISPs use when they put many customers behind one shared public IP (carrier-grade NAT). It is normal, not a fault.

### Who hands out the private IP? DHCP

When your phone joins the Wi-Fi, it asks for an address using **DHCP** (Dynamic Host Configuration Protocol). The router, acting as the DHCP server, gives it an IP, the subnet mask, the gateway (router) address and DNS servers. The address is a **lease** with an expiry time. Your phone renews it before it expires, which is why you usually keep the same private IP on the same network. Join a different network and it usually changes. If DHCP fails, most devices give themselves a `169.254.x.x` (link-local) address that works only for talking to nearby devices, not the internet.

### How many devices fit? The subnet mask

The subnet mask says how many leading bits of the IP are the **network part**, the same for every device on that network. The rest is the **host part**.

```text
IP           192.168.1.23    11000000.10101000.00000001.00010111
Mask         255.255.255.0   11111111.11111111.11111111.00000000
Network part 192.168.1       (24 bits, shared)    Host part 23 (8 bits)
```

8 host bits give 2⁸ = 256 addresses. Two are reserved: all-zeros (`192.168.1.0`, the network itself) and all-ones (`192.168.1.255`, broadcast to everyone). That leaves **254 usable addresses**, and the router takes one of them (often `.1`). A mask written `/24` means 24 network bits. Once every address is leased, the next phone that joins gets none from DHCP and can't get online until a lease frees up.

**Worked example.** A campus wants about 1,000 devices on one network. `/24` is too small (254). `/22` (mask `255.255.252.0`) leaves 10 host bits: 2¹⁰ − 2 = **1,022**. Enough.

::: warning The lecture simplified this
The lecture said the two lost addresses go to broadcast and the router. They go to the network address and broadcast; the router uses one of the 254 usable ones. The lecture also said routers always use `192.168.1.1`: that's a common default, not a rule. And it said your ISP sets your subnet's size. The ISP gives you the public address; whoever runs your router picks the private range and mask.
:::

### NAT: the router's lookup table

Back to the puzzle. The lecture framed it as an easy data-structure problem: **the router keeps a map.** For each outgoing connection it records (private IP, source port) and assigns a public port that is unique at that moment.

| Inside: private IP, port | Outside: public IP, port |
|---|---|
| 192.168.1.23, 51514 (you) | 203.0.113.7, 40001 |
| 192.168.1.40, 51514 (roommate) | 203.0.113.7, 40002 |
| 192.168.1.41, 60210 | 203.0.113.7, 40003 |

Note that you and your roommate picked the same source port: your operating systems never coordinate. The router's public ports keep you apart.

```mermaid
sequenceDiagram
  participant P as Your phone 192.168.1.23
  participant R as Hostel router
  participant S as Bitebuddy server
  P->>R: From 192.168.1.23 port 51514
  Note over R: Save mapping, use public port 40001
  R->>S: From 203.0.113.7 port 40001
  S-->>R: Reply to 203.0.113.7 port 40001
  Note over R: Look up 40001, it is 192.168.1.23 port 51514
  R-->>P: Reply to 192.168.1.23 port 51514
```

<Board src="/boards/L01/nat-table.jpg" at="3:03:00" caption="Five hosts (X, Y, Z, T, P) with their own ports on the left. The router's table maps each to public IP A with ports 70 to 74. Follow X: the server sees its request as from A,70, replies there, and the router maps A,70 back to X,51." />

Rewriting the address is **NAT (network address translation)**; rewriting the port too is **PAT (port address translation)**, which is what home routers do. **Bitebuddy's server only ever sees the public IP and the router's port; the router's table is what gets the reply home.** A side effect: nobody outside can start a connection to your phone, because no table entry exists until you go out first (unless someone sets up port forwarding on the router).

**The Q&A at the end:** ports and IPs are assigned by different things. The OS assigns source ports; DHCP assigns the IP. Disconnecting from Wi-Fi doesn't reset the OS's list of used ports.

::: tip Homework set in the lecture
Read up on ARP, NAT and PAT, DHCP and what happens when it fails, why IPv6 exists (IPv4's 32 bits give about 4.3 billion addresses, which ran out, and NAT is the workaround; IPv6 has 128 bits), and how subnetting works.
:::

::: details Check yourself: Bitebuddy blocks any IP that places more than 20 orders a minute. Why does a whole hostel suddenly get blocked at dinner time?
The entire hostel shares one public IP through NAT. Fifty students ordering at once look like one very busy customer. Rate-limit by user account or device token instead.
:::

::: details Check yourself: how many usable addresses does a /23 network have?
32 − 23 = 9 host bits. 2⁹ − 2 = 510.
:::

::: details Check yourself: the router reboots and loses its NAT table while your order request is in flight. What happens to the server's reply?
It arrives at public port 40001, the router has no entry, and it drops the reply. Your app times out and retries, which is exactly when idempotency (unit 1) stops you from ordering twice.
:::

<Done id="L01-u9" />

## Interview angle

The classic opener is "what happens when you type a URL and press enter?". Use it to show you know where time goes: the DNS lookup (often cached), the TCP handshake and the TLS handshake each cost about a round trip, and the request with its response costs one more. With DNS cached, a fresh HTTPS connection takes about three round trips before the first response, plus server time. Then link each step to a design choice: keep connections alive, put servers near users, and design for NAT and lost packets.

::: details "Walk me through what happens when a customer taps Place order."
The app resolves `api.bitebuddy.com` with DNS, opens a TCP connection to port 443 (three-way handshake), does the TLS handshake, then sends the HTTP POST. The OS cuts it into segments, IP routes packets hop by hop with MACs rewritten at each router, and the customer's router NATs the source to a public IP and port. The server's kernel reassembles the byte stream, the web server parses the request by Content-Length and sends the response back over the same connection, though its packets may take a different route.
:::

::: details "Why is a user's first request noticeably slower than later ones?"
A fresh connection pays for setup: one round trip for TCP and one for TLS 1.3 before the request goes. At 200 ms round trip that's 400 ms of overhead. Reusing connections (keep-alive, connection pools) and serving from a region near users are the fixes.
:::

::: details "You rate-limit by IP and a university complains that nobody can order. Why?"
Thousands of students share a few public IPs through NAT, so per-IP limits treat them as one client. Limit per authenticated user or API key, and keep IP limits loose as a last line against abuse.
:::

::: details "Where do L4 and L7 load balancers differ?"
L4 sees only IPs and ports, so it's fast and protocol-agnostic but can't route by URL. L7 reads HTTP, so it can route /payments and /menu differently, but must decrypt TLS to do it. Session 8 covers both.
:::

::: details "Constraints changed: delivery partners on patchy mobile data keep failing to upload proof-of-delivery photos. What do you do?"
Expect lost packets and dropped connections, and changing IPs as phones move between towers. Upload in small resumable chunks, retry with an idempotency key so a resent chunk isn't stored twice, and consider HTTP/3: it runs over QUIC on UDP, avoids one lost packet blocking the whole connection, and can survive the phone's IP changing.
:::

## Exam and assignment prep

The MCQs for this session (select all that apply) test whether you can tell the layers' jobs apart. Expect to need:

- each layer's job, and which protocol belongs where (HTTP, DNS and SMTP at layer 7; IP at 3; MAC at 2);
- segment arithmetic with MSS, and frame arithmetic with IP, TCP and Ethernet headers;
- TCP as a byte stream: app writes, segments and reads don't line up, so HTTP framing (Content-Length) decides where a message ends;
- sequence numbers counting bytes, out-of-order buffering and cumulative ACKs;
- what a router rewrites and what it leaves alone;
- MTU, the DF flag, ICMP and fragmentation offsets;
- the "what's inside" fields: EtherType, IP protocol, ports;
- TLS as an extra layer over TCP that routers never decrypt.

**Common traps**

- Mixing up which layer a size limit belongs to. The MTU limits the IP packet, so Ethernet's own header and trailer sit outside it. Do frame arithmetic from the inside out: data, then TCP, then IP, then Ethernet.
- Forgetting that the fragment offset field is 13 bits wide, which is why it counts 8-byte blocks. Divide the byte position by 8.
- Assuming TCP knows about your messages. It only promises the same bytes in the same order, so anything about where a message starts or ends must come from the application's own framing.
- Thinking a router "readdresses" the packet. It rewrites only what belongs to the link it is about to use (the frame) plus its own bookkeeping (TTL, checksum). End-to-end addresses stay put unless the router also does NAT.
- Expecting routers to look inside. Forwarding uses the IP header; no router needs HTTP or JSON, which is why encrypted traffic routes exactly like plain traffic.
- Expecting an acknowledgement to jump ahead when later data arrives. It names the first byte still missing.

**Practice**

::: details 1. A 4,500-byte request, MSS 1,460. Segment payload sizes?
1,460, 1,460, 1,460 and 120.
:::

::: details 2. A segment carries 1,000 data bytes, no options, over Ethernet II. Sizes of the IP packet and the frame?
IP packet: 1,000 + 20 + 20 = 1,040. Frame: 1,040 + 14 + 4 = 1,058.
:::

::: details 3. A packet carries 2,000 IP data bytes and meets a link with MTU 1,500, DF clear. Fragment data sizes and offsets?
Room per fragment: 1,480 (already a multiple of 8). Fragment 1: 1,480 bytes, offset 0. Fragment 2: 520 bytes, offset 1,480 ÷ 8 = 185.
:::

::: details 4. A packet leaves your phone with TTL 64 and crosses 9 routers to reach the server. What TTL does the server see, and what happens if a routing loop sends it round 70 routers?
64 − 9 = 55. In a loop, the router that brings TTL to 0 drops the packet (and usually reports back with ICMP), so a loop can't keep it alive forever.
:::

::: details 5. A receiver has bytes 1 to 2,000 and 3,001 to 4,000. What acknowledgement number does it send?
2,001. Cumulative ACKs name the first missing byte; 3,001 to 4,000 wait in the buffer.
:::

::: details 6. A network uses mask 255.255.255.192. How many usable host addresses?
192 is 11000000, so 6 host bits: 2⁶ − 2 = 62.
:::

## Go deeper

- [High Performance Browser Networking: Building Blocks of TCP](https://hpbn.co/building-blocks-of-tcp/). Free chapter that turns the handshake, slow start and lost packets into latency numbers. The best next read for design work.
- [What happens when you type google.com](https://github.com/alex/what-happens-when). A community write-up of every step from keypress to page, including ARP and DNS. Good for interview stories.
- [Beej's Guide to Network Programming](https://beej.us/guide/bgnet/). Free, friendly guide to sockets in C. Read it before the socket coding in Session 2.
- [RFC 1918](https://www.rfc-editor.org/rfc/rfc1918). The short original document defining private address ranges and why they exist.

## Cheat sheet

| Layer | Unit of data | Adds | Addresses | Example protocols |
|---|---|---|---|---|
| 7 Application | Message | Request line, headers, body | Hostname, URL | HTTP, DNS, SMTP |
| 4 Transport | Segment (TCP), datagram (UDP) | TCP: ports, seq, ack, checksum, flags, window. UDP: ports, length, checksum only | Port (16-bit) | TCP, UDP |
| 3 Network | Packet | Source and destination IP, TTL, protocol | IP (32-bit IPv4) | IP, ICMP |
| 2 Data link | Frame | Source and destination MAC, EtherType, FCS | MAC (48-bit) | Ethernet, Wi-Fi, ARP |
| 1 Physical | Bits | Signals | None | Copper, fibre, radio |

- **Numbers:** MTU 1,500 · MSS 1,460 = 1,500 − 20 − 20 · full Ethernet frame 1,518 · HTTP 80, HTTPS 443 · ephemeral ports chosen by OS · fragment offset in 8-byte units.
- **TCP:** byte stream, no message boundaries · seq numbers count bytes from a random start · cumulative ACK = next byte wanted · lost segment resent by sender after a timeout or three duplicate ACKs · MSS is a ceiling.
- **Handshake:** SYN (x) → SYN+ACK (y, ack x+1) → ACK (ack y+1). One round trip before data. TLS 1.3 adds one more. The connection is just socket state on each end, not a reserved path.
- **Per hop:** MAC, TTL, IP checksum, FCS change. IPs, ports and data don't (without NAT).
- **DF set + small link:** drop, ICMP "fragmentation needed", sender shrinks. IPv6 routers never fragment.
- **Private ranges:** 10/8, 172.16/12, 192.168/16 · 100.64/10 = carrier-grade NAT · 169.254/16 = link-local, usually DHCP failed.
- **Subnet:** usable hosts = 2^(host bits) − 2. /24 → 254, /23 → 510, /22 → 1,022.
- **NAT/PAT:** router maps (private IP, port) ↔ (public IP, unique port). Server sees only the public pair. Many users share one IP.