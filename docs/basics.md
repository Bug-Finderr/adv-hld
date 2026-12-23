---
title: Basics you need first
description: A 15-minute visual primer on clients, servers, processes, databases, latency, throughput, memory speed and quick capacity estimates.
outline: [2, 2]
---

# Basics you need first

Bridge page, read before Network fundamentals · about 15 minutes

**You'll be able to**

- Trace what happens between tapping a button in an app and seeing the result.
- Explain why app servers can crash freely but databases must not lose data.
- Tell latency, throughput and bandwidth apart, and say which one a fix improves.
- Quote rough speeds for RAM, SSD, disk and network, and use them to explain design choices.
- Estimate requests per second and storage for an app from nothing but a user count.

**Where this fits.** The course assumes a handful of words that nobody stops to define. This page defines them with one running example, a food delivery app, so that [Network fundamentals](/sessions/network-fundamentals/), the first session, reads smoothly.

## What happens when you tap "Place order"?

You open a food delivery app, pick two chicken biryanis from Paradise Kitchen and tap **Place order**. Two seconds later the app says "Order confirmed", and a tablet in the restaurant's kitchen beeps.

**Predict first:** did your phone send the order straight to the restaurant's tablet?

No. Your phone has never heard of that tablet. Both of them talk only to the app's **server**.

- A **client** is a program that asks for something. The delivery app on your phone is a client. So is a web browser.
- A **server** is a program that waits for questions and answers them. The word also means the computer it runs on. The app's server knows the menus, the prices, and every order.
- A **request** is the message a client sends: "create an order: 2 chicken biryanis from restaurant 42".
- A **response** is the server's answer: "order 9817 confirmed, arriving in 35 minutes", or an error.

**A client asks and a server answers: in plain HTTP, every exchange starts with a request from the client and ends with a response from the server.** The server never starts the conversation.

```mermaid
sequenceDiagram
  participant P as Your phone
  participant S as App server
  participant T as Restaurant tablet
  P->>S: Request: create order, 2 biryanis, restaurant 42
  S->>S: Check menu, price, availability
  S-->>P: Response: order 9817 confirmed
  T->>S: Request: any new orders for me?
  S-->>T: Response: yes, order 9817
```

Notice that the restaurant tablet is a client too. It asks the server for new orders; the server does not push to it in this simple picture. (Later sessions show how servers can push updates, which is how live order tracking works.)

Here is roughly what the request and response look like on the wire, in HTTP, the language apps and servers use on the web:

```text
POST /orders
{"restaurant": 42, "items": [{"dish": "chicken biryani", "qty": 2}]}

201 Created
{"orderId": 9817, "eta": "35 min"}
```

`POST /orders` means "create something in the orders collection". `201` is a status code meaning "created". You'll also see `200` (OK), `404` (not found) and `500` (the server broke). [Application layer protocols](/sessions/application-layer/) covers HTTP properly.

::: details Check yourself: the app's server asks a payment company to charge your card. Is the server a client or a server in that exchange?
A client. Roles belong to the exchange, not the machine. Whoever sends the request is the client for that exchange.
:::

::: details Check yourself: what happens if the app's server is down?
Nothing works. Phones and tablets never talk to each other directly, so no order can go anywhere, even though every phone and tablet is fine.
:::

## What is actually running on that server?

At 8 pm, peak dinner time, an engineer restarts the app's server to ship a bug fix. The restart takes 10 seconds. Suppose the server program kept the evening's orders in a list in its own memory.

**Predict first:** after the restart, how many of tonight's orders does the server still know about?

Zero. To see why, you need two more words.

**A process is a running program.** When the operating system starts a program, it loads the code into RAM, gives the process its own private chunk of memory, and hands it slices of CPU time. One machine runs many processes at once: the delivery app's code, a database, a log collector. Each process's memory is private to it, and **when a process stops, its memory is wiped.** A crash, a restart or a power cut all count.

**A database is a program whose job is to not forget.** It writes data to disk so it survives restarts, and answers questions about it: "save this order", "give me every order for restaurant 42 today". A relational database (PostgreSQL, MySQL) stores data in tables, like a spreadsheet with strict columns:

| order_id | restaurant_id | customer_id | total_rs | status |
|---|---|---|---|---|
| 9816 | 17 | 5521 | 340 | delivered |
| 9817 | 42 | 8830 | 580 | preparing |

So the app process holds nothing it can't afford to lose. It receives the request, asks the database to save the order, waits for "saved", and only then tells the phone "confirmed".

```mermaid
flowchart LR
  P["Phone"] -->|request| A
  subgraph M["Server machine"]
    A["App process: business logic, holds nothing precious"] -->|save order| D["Database process"]
    D --> K[("Disk: survives restarts")]
  end
```

The database often runs on its own machine, and the app talks to it over the network. The idea is the same.

This split is what lets the app grow. **Because the app process keeps no data, you can run ten identical copies of it** and send each request to any of them. The database is harder to copy, because every copy must agree on what the data is. Most of this course is about that difficulty.

::: details Check yourself: can one process read another process's variables directly?
No. The operating system keeps each process's memory private. Processes cooperate by sending each other messages, often over the network, even on the same machine.
:::

::: details Check yourself: when the app process asks the database to save an order, which one is the client?
The app process. It sends the request; the database answers. Same rule as the payment example in the previous unit.
:::

::: details Check yourself: why is it fine to run 10 copies of the app but risky to run 10 databases?
Copies of the app hold no data, so any copy can handle any request. Copies of a database each hold data, and if one accepts an order the others haven't seen, they disagree about what's true.
:::

## Why does a fast server still feel slow?

The app's servers sit in a datacenter (a building full of servers) in the US and handle 5,000 requests a second without trouble. Yet a customer in Chennai complains that the menu takes a full second to load.

**Predict first:** the team goes from one server to four. Does the Chennai customer's menu load faster?

No. "Fast" means three different things, and adding servers improves only one of them.

- **Latency** is how long one request takes, from sending it to getting the answer back. One customer's wait. Measured in milliseconds (ms).
- **Throughput** is how many requests the system finishes per second. How many customers you serve. Measured in requests per second (req/s).
- **Bandwidth** is the most data a network link can carry per second. Measured in bits per second (Mbps, Gbps). For data on a link, throughput is what you actually get and bandwidth is the ceiling.

Think of a highway. Latency is how long one car takes from city A to city B. Bandwidth is the number of lanes. Throughput is how many cars actually arrive each hour. Adding lanes lets more cars arrive per hour, but no single car gets there sooner.

**Latency is how long one request waits; throughput is how many requests finish per second. Improving one does not automatically improve the other.**

```mermaid
flowchart LR
  C1["Phone in Chennai"] -->|"~250 ms round trip"| S1["1 server in the US"]
```

```mermaid
flowchart LR
  C2["Phone in Chennai"] -->|"~250 ms round trip"| G["4 servers in the US"]
```

Four servers serve four times as many customers. The trip to the US still takes about 250 ms there and back. Chennai is about 13,800 km from the US East Coast, and signals in fibre travel at roughly 200,000 km per second, so physics alone sets a floor of about 140 ms for the round trip. Real cable routes are longer and pass through many routers, so about 200 to 250 ms in practice. If the menu screen needs four requests one after another, that's about a second, however many servers you add. The fix for latency is to cut the distance (put servers or copies of the data in India) or cut the number of round trips.

**Worked example.** One worker inside a server handles one request at a time, and each request takes 50 ms.

- Throughput of one worker: 1,000 ms ÷ 50 ms = 20 req/s.
- With 100 workers side by side: 100 × 20 = 2,000 req/s. Latency is still 50 ms.
- Now 3,000 req/s arrive. The extra 1,000 a second wait in a queue, the queue grows every second, and latency climbs until requests time out. **Overload turns a throughput problem into a latency problem.** [What happens when requests arrive faster than a server finishes?](/sessions/uneven-load-lab/05-queues-grow) works this through second by second.

**Bandwidth and bits.** Network speeds are quoted in bits; file sizes in bytes. One byte is 8 bits, so divide by 8. A 100 Mbps home connection moves at most 12.5 MB per second. A 2 MB set of menu photos over a 10 Mbps mobile connection takes 2 × 8 ÷ 10 = 1.6 seconds, before counting latency. Bandwidth dominates for big downloads; latency dominates for many small requests.

::: details Check yourself: how many megabytes per second can a 1 Gbps link carry at most?
1,000 Mb ÷ 8 = 125 MB per second.
:::

::: details Check yourself: each request takes 200 ms and a server has 50 workers. What is its maximum throughput?
Each worker does 1,000 ÷ 200 = 5 req/s, so 50 × 5 = 250 req/s. Send it 400 req/s and the queue grows until requests time out.
:::

## Why keep the menu in RAM?

Paradise Kitchen's menu is viewed 1,000 times a minute at dinner. Every view, the database reads the same menu from disk.

**Predict first:** reading a piece of data from RAM versus from an SSD: how many times faster is RAM? 2 times, 10 times, or 1,000 times?

About 1,000 times. A computer has two kinds of storage:

- **RAM (memory)**: very fast, small (tens to hundreds of GB on a server), many times more expensive per GB, and **volatile**: it is wiped when the process stops or the power goes.
- **Disk**: slow, large (many TB), cheap and **persistent**: data survives restarts. An SSD is flash chips with no moving parts. A hard disk (HDD) is a spinning platter with a moving arm, so finding a spot on it, a "seek", takes milliseconds.

Here are the numbers worth remembering, for one small random read. The right column scales everything so that one RAM read takes one second.

| Action | Roughly | If a RAM read took 1 second |
|---|---|---|
| Read from RAM | 100 ns | 1 second |
| Random read from SSD | 100 µs | 17 minutes |
| Round trip to another machine in the same datacenter | 0.5 ms | 1.4 hours |
| Hard disk seek | 10 ms | 1 day |
| Round trip to another continent | 150 to 250 ms | 2 to 4 weeks |

(1 ms = 1,000 µs = 1,000,000 ns.) For reading big files in one long run, rough speeds are: RAM over 10 GB/s, a fast SSD a few GB/s, a hard disk 100 to 200 MB/s, and a 1 Gbps network link 125 MB/s.

```mermaid
flowchart LR
  R["RAM ~100 ns"] --> S["SSD ~100 µs"]
  S --> N["Same-datacenter hop ~0.5 ms"]
  N --> H["Hard disk seek ~10 ms"]
  H --> W["Other continent ~150 ms"]
```

Each step to the right is roughly 5 to 1,000 times slower than the one before.

**RAM is roughly 1,000 times faster than an SSD for a random read and roughly 100,000 times faster than a hard disk seek, so systems keep hot data in memory and use disk to keep it safe.**

**Worked example.** Building the menu page needs 20 small random reads.

- From RAM: 20 × 100 ns = 2 µs.
- From SSD: 20 × 100 µs = 2 ms.
- From a hard disk: 20 × 10 ms = 200 ms, which the customer can feel.

That gap is why databases keep recently used data in RAM, and why apps add a **cache**: a fast copy of data that is read often, usually kept in memory. [Caching and sharding](/sessions/caching-sharding/) is about caches.

::: warning These are orders of magnitude, not exact figures
The classic table these come from dates from around 2012. Hardware has improved since (a fast NVMe SSD can read in tens of µs), but the gaps between the tiers have stayed huge. Memorise the power of ten, not the digits.
:::

::: details Check yourself: which is slower, a random read from this machine's SSD or a request to another machine's RAM in the same datacenter?
The other machine. The network round trip alone is about 0.5 ms, roughly five times an SSD read. Crossing the network is never free.
:::

::: details Check yourself: why not keep everything in RAM and skip the disk?
RAM is wiped on a crash or power cut, it is much smaller, and it costs many times more per GB. Disk is the safety net; RAM is the speed.
:::

::: details Check yourself: the app process keeps a copy of menus in its own memory, then restarts. What is lost?
Only the copy. The app rebuilds it from the database, which still has the real data on disk. That's the process rule from earlier: process memory is temporary, so only put things there you can rebuild.
:::

## How many servers does a delivery app need?

A delivery app is launching across India. Your manager asks: how many servers, and how much storage? You have no data and five minutes.

**Predict first:** 10 million people use the app each day. On average, how many requests per second reach the servers? 100, 3,000, or 100,000?

You can get close with a **back-of-the-envelope estimate**: round every number hard, work in powers of ten, and write each assumption down. The goal is the right order of magnitude, not the exact figure.

Two facts make the arithmetic easy:

- A day has 86,400 seconds. Call it **100,000 (10⁵)**. This rounds up, so your per-second answers come out about 15% low. That's fine for an estimate.
- Thousand = 10³ (KB), million = 10⁶ (MB), billion = 10⁹ (GB), trillion = 10¹² (TB).

**Traffic**

1. Users: 10 million daily active users = 10⁷.
2. Each user opens the app, browses menus and tracks an order: say 30 requests a day. Total: 10⁷ × 30 = 300 million requests a day.
3. Average: 3 × 10⁸ ÷ 10⁵ = **3,000 req/s**.
4. Peak: food orders bunch up at lunch and dinner. Assume the peak is 3 times the average: about **10,000 req/s**. Always plan for the peak.
5. Servers: assume one app server handles about 1,000 simple req/s (this varies tenfold with how much work each request does). That's 10 servers at peak. Add spares for crashes and deploys: **about 15**.

```mermaid
flowchart LR
  U["10M users a day"] --> R["300M requests a day"]
  R --> A["~3,000 req/s average"]
  A --> P["~10,000 req/s at dinner"]
  P --> S["~10 servers plus spares"]
```

**Storage**

1. Orders: say 1 in 10 users orders each day, so 1 million orders a day.
2. Each order record (items, address, prices, times) is about 1 KB. That's 10⁶ × 1 KB = 1 GB a day, about 365 GB a year. One database server holds that easily.
3. Live tracking: say 200,000 delivery partners, each sending a GPS location every 5 seconds through an 8-hour shift. 8 hours is 28,800 seconds, so about 6,000 pings each, and 200,000 × 6,000 = 1.2 billion pings a day.
4. At about 100 bytes a ping, that's 120 GB a day, about 44 TB a year, and 1.2 × 10⁹ ÷ 10⁵ = 12,000 writes a second on average.

**Bandwidth:** 10,000 req/s at peak × about 10 KB per response = 100 MB/s = 800 Mbps leaving the servers (menu photos not included; they're usually served separately).

The estimate just told you something you didn't know. **Aim for the right power of ten, not the exact number, and let the estimate show you where the real load is.** Here it's not orders, which fit on one machine; it's the location pings, which out-write every customer combined.

::: details Check yourself: 50 million requests a day is how many requests per second on average?
5 × 10⁷ ÷ 10⁵ = 500 req/s. Then multiply by a peak factor before sizing servers.
:::

::: details Check yourself: a service stores 2 TB of new data a day. Roughly how much after 3 years?
3 years is about 1,000 days, so about 2,000 TB = 2 PB (petabytes).
:::

::: details Check yourself: at the 10,000 req/s peak, each request occupies a worker for 100 ms. How many workers must be busy at once?
Each worker handles 1,000 ÷ 100 = 10 req/s, so you need 10,000 ÷ 10 = 1,000 workers busy at the same time, about 100 per server across 10 servers. Same arithmetic as the 50 ms worker in the latency unit.
:::

## Interview angle

Most system design interviews expect a two-minute estimate right after you clarify the requirements: users, then requests per second, then peak, then storage and bandwidth. Say each assumption out loud, round hard, and then use the result to justify a choice ("orders fit on one database; location pings need something built for heavy writes").

::: details "Walk me through how you got 10,000 requests per second."
10 million daily users times about 30 requests each is 300 million a day. Divided by roughly 100,000 seconds that's 3,000 a second on average. Food delivery peaks at meal times, so I assumed 3 times that for the peak.
:::

::: details "Is this system read-heavy or write-heavy?"
Both, in different parts. Customers browsing menus are read-heavy: many menu views per order placed, which suits caching. Live tracking is write-heavy: about 12,000 location writes a second. They may deserve different storage.
:::

::: details "The constraints changed: a cricket final ends and traffic jumps tenfold for an hour. What breaks first?"
Peak goes from 10,000 to 100,000 req/s. App servers are easy: they hold no data, so add about ten times as many copies. The single database breaks first, since every copy of the app now sends it ten times the queries. Fixes are caching hot menus, read copies of the database, and splitting data across machines, which later sessions cover.
:::

## Go deeper

- [How the web works (MDN)](https://developer.mozilla.org/en-US/docs/Learn_web_development/Getting_started/Web_standards/How_the_web_works): a short, plain walk through clients, servers, DNS and HTTP. Good before Network fundamentals.
- [Latency numbers every programmer should know](https://gist.github.com/jboner/2841832): the classic table behind the RAM and disk unit, with the original sources.
- [Interactive latency numbers](https://colin-scott.github.io/personal_website/research/interactive_latency.html): the same numbers with a year slider, so you can see which ones improved since 1990 and which didn't.
- [The System Design Primer](https://github.com/donnemartin/system-design-primer): free and widely used; its sections on back-of-the-envelope calculations and the powers of two table extend the last unit.

## Cheat sheet

| Term | One line |
|---|---|
| Client | The program that sends a request. A role in one exchange, not a kind of machine. |
| Server | The program (and machine) that waits for requests and answers them. |
| Request / response | One question from a client, one answer from the server. In plain HTTP the client always starts. |
| Process | A running program with private memory. Its memory is wiped when it stops. |
| Database | The process whose job is to keep data safe on disk and answer queries about it. |
| Latency | How long one request takes. Fixed by shorter distance and fewer round trips. |
| Throughput | Requests finished per second. Fixed by more workers and servers. |
| Bandwidth | Most data per second a link can carry. Bits, so divide by 8 for bytes. |

| Speed to remember | Roughly |
|---|---|
| RAM read | 100 ns |
| SSD random read | 100 µs (1,000 × RAM) |
| Same-datacenter round trip | 0.5 ms |
| Hard disk seek | 10 ms (100,000 × RAM) |
| Other-continent round trip | 150 to 250 ms |

**Estimating in four lines**

- 1 day ≈ 10⁵ seconds.
- Average req/s = daily users × requests per user ÷ 10⁵.
- Peak ≈ 2 to 5 × average, with a reason (meal times, match nights).
- Storage per year = items a day × size of one item × 365.
