---
title: "What is the journey of a request from your laptop to a server?"

actors: [{id: laptop, label: "Laptop", icon: laptop}, {id: r1, label: "Router 1", icon: router}, {id: r2, label: "Router 2", icon: router}, {id: r3, label: "Router 3", icon: router}, app]
---

:::: beat
You are on hostel Wi-Fi. Your laptop sends a request to api.example.com, a server in the US, and about a quarter of a second later the answer is back. The lecturer drew the internet on the board and asked the room one question: "What is the journey of this request?" Four students said they could answer it.

::: fig
<Board src="/boards/L01/edge-and-core.jpg" at="1:12:20" caption="The class's internet. Yellow is the edge: hosts hanging off local routers. White is the core: a mesh of routers. The client on the left has to cross the core to reach Amazon's server on the right." />
:::

::: predict
Before reading on, write down every step you think happens between pressing Enter and the answer appearing. Who touches the request, and in what order? Keep the list: the rest of this session fills it in, one step per unit.
:::
::::

## Edge and core

:::: beat
Start with the three words the class pinned down.

- A **computer network** is any set of machines connected to each other. The laptops in a hostel, joined through one router, are a network even when the internet connection is down.
- The **internet** is a network of networks, joined so that a machine on one can reach machines on the others.
- A **host** is a device at either end of a conversation, sending or receiving data for itself: your laptop, a phone, Amazon's servers, even a washing machine. Whether it plays client or server doesn't matter. The lecturer called any device connected to the internet a host; routers, whose job is passing other machines' data along, normally don't count.

The internet has two zones. The **edge** is where hosts live, in small local networks: a home, a hostel floor, an office. Each local network joins the rest through a **router**, a device that passes data from one network to another.

The **core** is a mesh of routers run by **internet service providers (ISPs)**, the companies that carry traffic. Two neighbouring routers may belong to the same ISP or to different ISPs that agree to carry each other's traffic. Fast copper or optical cables join them, and hosts almost never sit there.

This session follows one request all the way, its **running example**. Router 1 is the hostel's router, Router 2 the first router at the ISP, and Router 3 the next one. The drawings stop at three routers to keep them short; a real path to the US crosses many more.

::: fig
```seq
laptop -> r1: request
r1 -> r2: out to the ISP
r2 -> r3: across the core
r3 -> app: to the server
app -> app: 20 ms of work
app --> laptop: reply, via its own routers
```
:::

::: fold Inside a local network | subnets, gateway, switches
A big building may split its machines into several smaller networks called **subnets**, each behind its own router, with one more router linking them all to the outside. The router a local network uses as its way out is its **gateway**; in the class's drawing, that was the one joining the whole building to the internet.

The class also named **switches** and **bridges** among the devices the internet is built from. They connect devices within one network, where routers connect separate networks.
:::
::::

## Where the time goes

:::: beat
The lecturer's point about this picture: almost all of the wait comes from the network, not from your code or your database. Put numbers on the running example.

- The server spends **20 ms** building the answer.
- One round trip between the hostel and the US server takes about **250 ms**. That is an assumption for the example, but a realistic one: Azure measures a median of about [220 ms](https://learn.microsoft.com/en-us/azure/networking/azure-network-latency) between its South India and East US data centres, over its own private network, and a hostel connection crossing public ISPs is usually slower.

So one request, sent on a connection that is already open, takes about 270 ms, and 250 of them are network. Halve the server's work and the user saves 10 ms.

Where do 250 ms go? Distance sets a floor. Light in optical fibre covers about 200 km per millisecond. Chennai to the US east coast is about 13,800 km by the shortest path over the globe, so even a cable laid along that path needs about 70 ms each way: some 140 ms per round trip before anything else happens. Real cables bend around coasts and under oceans, and every router on the way adds a little time to read each packet, plus time waiting in a queue when its outgoing link is busy. No faster algorithm on the server touches any of this.

::: fig Where 270 ms go
| Part | Time |
|---|---|
| Light in fibre, shortest path, there and back | about 140 ms |
| Longer cable routes, router queues, Wi-Fi, the ISP | about 110 ms |
| Server work | 20 ms |
| One request on an open connection | about 270 ms |
:::
::::

> For a request that crosses the world, most of the wait is the trip across the network and back, not the work your server does.

:::: beat
That changes what you optimise. Say a screen makes four calls to that server, one after another: 4 × 270 = about 1,080 ms. Halving the server's work saves 40 ms. Merging the four calls into one call that does all four jobs takes 250 + 80 = 330 ms, saving 750 ms.

Running the server in India would likely save the most: Azure measures about 20 ms between its Pune and Chennai regions. Opening a fresh connection costs extra round trips before the first request even leaves; [What does "connection established" actually mean?](/sessions/network-fundamentals/08-connection-state) counts them.

A round trip is also **two journeys**, not one. The request travels as its own packets from the laptop to the server. The reply is a new set of packets the server sends back, and the routers choose its path afresh, so it need not retrace the request's route ([RFC 2681](https://www.rfc-editor.org/rfc/rfc2681.html) calls these asymmetric paths). The sequence drawing under "Edge and core" shows the reply that way.
::::

## The same trip in layers

:::: beat
To study a system this tangled, the lecturer took one more view of it. Two models split the trip into **layers**, each with one job: the **OSI model** with seven, and the **TCP/IP model**, which merges OSI's top layers into one application layer. The lecturer walked OSI from the top, starting with the part you know: the browser.

TCP/IP is the model the internet actually runs on. The class drew it with five layers: application (OSI's 5 to 7), transport, network, data link and physical, a version many textbooks use. The standard that describes internet hosts, [RFC 1122](https://www.rfc-editor.org/rfc/rfc1122.html#section-1.1.3), names four: application, transport, internet and link, with no separate physical layer.

::: fig Each layer's job, and the address it uses
| OSI layer | Job | Examples |
|---|---|---|
| 7 Application | What the program says, using server **names** | HTTP, DNS, SMTP (email) |
| 6 Presentation | How data is encoded | ASCII, UTF-8, JPEG, PNG, video formats, encryption |
| 5 Session | Managing a dialogue | |
| 4 Transport | Carrying data between two programs, reliably or not, using **port numbers** | TCP, UDP |
| 3 Network | Moving data across networks to the right machine, using **IP addresses** | IP, routers |
| 2 Data link | Moving data to the next device on the same link, using **MAC addresses** | Ethernet, Wi-Fi, switches |
| 1 Physical | Turning bits into signals | Voltage on copper, light in fibre, radio |
:::
::::

:::: beat
The layers have no hard walls. Encoding, which OSI gives its own presentation layer, happens inside the application in TCP/IP. HTTPS encryption (TLS) is the usual example: OSI would file it under presentation, and in practice, for HTTP/1.1 and HTTP/2, it is a library the program uses, sitting between HTTP and TCP. A layer is a separation of concerns, not a separate program.

::: fig
<Board src="/boards/L01/osi-vs-tcpip.jpg" at="2:11:50" caption="OSI on the left. TCP/IP on the right, ticked as the model used in practice: OSI's 5 to 7 collapse into one application layer, still called layer 7. The pink star marks where the lecturer said the two models might differ slightly, and asked students to check." />
:::
::::

:::: beat
A model is a lens, not the machine. The lecturer compared it to describing Amazon: as a frontend, a backend and a database; as one application plus a database; or as a load balancer, app servers, a cache and databases. The load balancer here is a **reverse proxy**: the server that receives every client's request and passes it to one of the servers behind it. Same system, three descriptions. The internet's wires don't change when you switch models either.

::: fig
<Board src="/boards/L01/three-views.jpg" at="2:00:40" caption="Three views of one system: frontend, backend, database; one app plus a database; load balancer, app servers, cache, database." />
:::
::::

## Why everyone says layer 7

:::: beat
Calling the application layer "layer 7" is a convention borrowed from OSI, not a rule of every model: RFC 1122 names its four layers without numbering them at all. The lecturer put it more firmly: whichever model you use, the application layer is layer 7, never layer 5. In practice that is how people talk, so learn the OSI numbers.

You'll hear the numbers most about **load balancers**, servers that spread incoming requests over several app servers. The real difference between the two kinds is whether the choice depends on what the application said.

- An **L7 load balancer** reads the request: the HTTP path, a header, a cookie. To send `/payments` to one group of servers and `/search` to another, it has to read each request's path, so it ends your connection itself (decrypting TLS for HTTPS) and passes the request on over its own connection to the server it picks.
- An **L4 load balancer** picks a server for each connection from details such as addresses and ports, without reading the requests inside it.

::: fold What an L4 balancer actually looks at | AWS NLB
More than addresses and ports. For TCP traffic, AWS's [Network Load Balancer](https://docs.aws.amazon.com/elasticloadbalancing/latest/network/introduction.html) hashes the protocol, both addresses, both ports and the TCP sequence number to choose a target. It can even decrypt TLS, yet it never routes by what a request asks for. That, not encryption, is the line between L4 and L7.
:::
::::

::: fold Why TCP/IP won | ARPANET, Cerf and Kahn, 1983
ARPANET, funded by the US Defense Department's research agency, linked its first computers in 1969. Its first aim was **resource sharing**: letting research sites use each other's expensive computers instead of each buying its own ([Internet Society](https://www.internetsociety.org/internet/history-internet/brief-history-internet/), [DARPA](https://www.darpa.mil/about/innovation-timeline/arpanet)). Joining many separate networks reliably came after: Vint Cerf and Bob Kahn drafted the design that became TCP/IP in 1973 and published it in 1974, and ARPANET switched over to TCP/IP on 1 January 1983. The OSI reference model became a standard in 1984, when the working internet already ran on TCP/IP. So TCP/IP is what runs, and OSI's names stayed on as vocabulary.

The lecturer told it as the US military moving critical data between army bases, with reliability first and speed second. Reliability is real enough: [How does the server know where your request ends?](/sessions/network-fundamentals/05-where-requests-end) shows what it costs. A popular version, that ARPANET was built to survive a nuclear war, is a myth the Internet Society's history corrects.
:::

::: fold How trading firms cut network time | HFT, custom transport
The lecturer opened the course with high-frequency trading (HFT), where microseconds decide who gets a trade. There, he said, you skip the network's defaults and design your own transport protocols and routing.

One real example: Nasdaq sends market data with [MoldUDP64](https://www.nasdaqtrader.com/content/technicalsupport/specifications/dataproducts/moldudp64.pdf), its own protocol on top of UDP. Each packet is sent once to all listeners together (multicast), and a listener that notices a gap in the message numbers asks a re-request server for the missing messages, which come back to that listener alone. Nobody waits for TCP's ordered, acknowledged delivery, which is what an ordinary app gets by default. Ordinary products don't need this; for the rest of the course, the default internet is the setting.
:::

::: check A page makes three calls to the US server, one after another: 250 ms round trip and 20 ms of server work each. A teammate wants to rewrite the server code to cut each call's work to 5 ms. Merging the three calls into one would make that one call do 60 ms of work. Which saves more?
Merging, by far. Today: 3 × 270 = 810 ms. The rewrite: 3 × 255 = 765 ms, saving 45 ms. Merging: one round trip plus 60 ms of work, 310 ms, saving 500 ms. The network trip dominates, so cut trips first.
:::

::: check A load balancer sends every request whose path starts with `/admin` to a separate pool of servers. Is it L4 or L7, and what must it read that the other kind never does?
L7: it must read each HTTP request's path. To get at it, the balancer ends the client's connection itself (decrypting TLS if the request is HTTPS), reads the request, and passes it to the chosen server over its own connection. An L4 balancer picks a server for the whole connection from details like addresses and ports, and never reads a request.
:::

::: check You trace your request's route to the server, then the reply's route back, and they pass through different routers. Is something misconfigured?
No. The request and the reply are separate journeys. Each router picks the next step for each packet from its destination address, and the networks on the way back can choose differently. The round trip is still the time of both journeys added together.
:::
