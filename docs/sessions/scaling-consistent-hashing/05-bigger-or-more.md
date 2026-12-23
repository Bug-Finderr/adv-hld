---
title: "Should you buy a bigger server or add more servers?"

actors: [{id: users, label: "Users", icon: user}, lb, {id: a1, label: "App 1", icon: app}, {id: a2, label: "App 2", icon: app}, db]
---

:::: beat
After WebRTC, the class turned to the basics of high level design, starting with scaling. The lecturer first drew the simplest web app he could: a **client** (a browser or phone app) sends requests to an **application server**, which runs the code you wrote. When that code needs data, the app server queries a **database server** and returns the result in whatever format the client wants. That is a web app; the lecturer set AI systems aside as built differently. A real app may have several databases, even of different kinds. On your own laptop, all of it runs on one machine.

Now the app gets popular. At peak hours the one app server's CPU sits near 100% and some requests time out.

::: fig
```seq
users -> a1: requests, peak hour
a1 -> db: query
db --> a1: rows
bad a1: CPU near 100%
a1 --> users: some time out
```
:::

::: predict
The lecturer asked whether app servers should always scale by adding machines. Answers from the class: only if there are many users, and always if the app is read-heavy. What would you check before adding a second app server?
:::
::::

## Two different pressures

Scaling answers one of two problems, and they can arrive separately.

- **Too many requests.** One app server can't answer them all without delays, failures and timeouts. You scale the app servers, and the database too if their queries overload it.
- **Too much data.** Some apps generate data fast even with few users, say a service that logs a sensor reading every few seconds. One database server runs out of storage. You scale the database.

You may need one, the other, or both. Neither pressure is "many users". A few users can create a flood of data, and a million idle users create almost no load. The question is always whether one machine can still do the work.

## A bigger machine or more machines

:::: beat
**Vertical scaling**, or scaling up, replaces the machine with a stronger one. For an app server that means a faster CPU (higher clock speed, more cores) and more RAM. For a database, the lecturer's example was moving from a server with 500 GB of storage to one with 1 TB, plus more RAM if it runs MySQL. Usually nothing in your code changes; only the hardware does.

**Horizontal scaling**, or scaling out, adds machines and spreads the work across them. The new machines can be the same size as the old one, stronger or weaker; what changes is the count. Something now has to decide which machine gets each request: a **load balancer**, software whose job is to spread requests across servers, usually running on machines of its own. The lecturer uses that name for anything that routes requests, including to database machines; [Why is adding app servers easy but splitting a database hard?](/sessions/scaling-consistent-hashing/06-stateless-or-stateful) separates the two jobs and explains how routing works.

::: fig
<Board src="/boards/L04/vertical-horizontal.jpg" at="1:16:40" caption="Bottom: vertical, one small box replaced by a tall one. Top: horizontal, many clients spread across a stack of app servers and a stack of databases." />
:::
::::

:::: beat
With two equal app servers behind a load balancer, and requests that cost about the same, each server takes about half the work. Both still read from the same database, so this only helps while the database keeps up.

A separate load balancer is the usual choice for app servers, not the only one. Some clients pick a server themselves, and a sharded database often does its own routing inside its software.

::: fig
```seq
users -> lb: requests
lb -> a1: about half
lb -> a2: about half
a1 -> db: query
a2 -> db: query
ok a1,a2: load split in two
```
:::
::::

## Scale up first, while it works

Now back to the two answers. "Few users, so no scaling" counts the wrong thing: users don't decide it, load does. "Read-heavy, so add machines" names where the load comes from but not whether a bigger machine would carry it.

Another student flipped the question: why take on the burden of a load balancer when you can scale vertically? The lecturer called it the perfect answer. A single bigger server needs no load balancer, no extra machines to watch and no change to how requests flow. In his words, it's a few clicks on your AWS portal and a few extra dollars. Knowing what horizontal scaling is doesn't mean you should use it every time.

> Scale up while a bigger machine fits the budget and removes the bottleneck; scale out when none does.

:::: beat
Both halves matter. "Fits the budget" is about price. "Removes the bottleneck" means you have estimated that the bigger machine actually fixes what is slow. Say your app server handles 400 requests a second at 90% CPU and the peak is heading for 600. That is 1.5 times the work, about 135% of this machine. One with twice the cores would run near 68%, if your code uses every core and nothing else gets in the way. But if the database is the one at 100%, a bigger app server changes nothing: the requests just wait somewhere else.

::: fig When to scale which way
```mermaid
flowchart TD
  P["Server overloaded"] --> Q["Would a bigger machine<br/>fit the budget and<br/>fix the bottleneck?"]
  Q -- yes --> V["Scale up"]
  Q -- no --> H["Scale out"]
  V -. "growth continues" .-> P
```
:::

One thing no single machine gives you, however big, is surviving its own failure. That is a separate reason to run more than one, and it belongs with replication in [Replication, CAP and quorums](/sessions/replication-cap-quorums/).
::::

## Where scaling up runs out

:::: beat
It runs out in two ways.

1. **There is a ceiling.** Machines stop getting bigger. In December 2026 the largest machine in AWS's [U7i family](https://aws.amazon.com/ec2/instance-types/u7i/) has 1,920 vCPUs (virtual CPUs, each one hardware thread) and 32 TiB of RAM, and most budgets give out long before that. A product that keeps growing will someday need more than any one machine can do.
2. **The price can climb.** The lecturer said each step up the ladder costs more than the last. Real price lists are lumpier: cloud providers often price a family of machines roughly in proportion to size, with a premium at some steps and none at others, as the first check below shows.

::: fig
<Board src="/boards/L04/vertical-ladder.jpg" at="1:34:00" caption="One server grown through four sizes. The first upgrades cost a little more each; the lecturer's point was that the last ones cost a lot." />
:::

So compare what matters: the cost of enough usable capacity (CPU for the request load, RAM for the data you read often, storage, network), plus what running several machines costs you, such as the load balancer, more machines to monitor and, for a database, splitting the data.

Even within budget, scaling up only delays the problem. The lecturer's example: you have 100 GB and buy 200 GB. If data keeps growing, 200 GB runs out too, then 1 TB. Each upgrade buys time, not a permanent fix.
::::

## A bigger database needs more than a bigger disk

:::: beat
Scaling a database up is not just buying a bigger disk. MySQL does a lot of work to make queries fast. Its storage engine, InnoDB, keeps a [buffer pool](https://dev.mysql.com/doc/refman/8.4/en/innodb-buffer-pool.html): an area of RAM that caches table and index data as it is read. On a dedicated database server, up to 80% of the RAM often goes to it.

Queries are fastest when the index and table pages they touch are already in memory; each one that isn't may cost a disk read. Writes cost work too: the lecturer pointed to the extra work MySQL does on every update. PostgreSQL works on the same ideas.

::: fold What a write costs | redo log, indexes
Changed pages wait in the buffer pool and go to disk later in batches. Each change is first written to a [redo log](https://dev.mysql.com/doc/refman/8.4/en/innodb-redo-log.html) so it survives a crash, and every index that covers a changed column must be updated as well. So a busy database needs RAM to hold changed pages, and CPU and disk for the extra writes, not only space for the rows.
:::

So more disk alone lets the data fit, but not stay fast. What should fit in RAM is the **working set**: the rows and indexes your queries read often. CPU follows the query load: how many queries arrive and how heavy each one is. The lecturer said RAM and CPU must grow in the same proportion as the data. That holds only when the working set and the query load grow with the data, which in a growing app they usually do, and that pushes a big database up the expensive end of the ladder.

::: fig What each resource follows
| Resource | Grows with |
|---|---|
| Disk | All the data you keep |
| RAM | The working set: rows and indexes read often |
| CPU | Queries per second and the work in each |
:::
::::

::: check A student challenged the cost argument: if you only buy the capacity you need either way, why should one big machine cost more than two small ones? On Amazon Lightsail's price list in December 2026, a general-purpose Linux server with a public IPv4 address, 16 GB and 4 vCPUs costs $84 a month, 32 GB and 8 vCPUs $164, 64 GB and 16 vCPUs $384, 128 GB and 32 vCPUs $884, and 256 GB and 64 vCPUs $1,764. What do these numbers say?
At 32 GB the student is right: one server ($164) costs about the same as two 16 GB servers ($168) with the same RAM and vCPUs in total. At 128 GB the big machine carries a premium: $884, against $768 for two 64 GB ones. At 256 GB the premium is gone again: $1,764, against $1,768 for two 128 GB ones. So "bigger costs more" holds at some sizes and not others, and only the price list tells you which. The honest comparison is the price of the resource that limits you, plus what two machines cost to run: a load balancer, more machines to watch and, for a database, splitting the data. Read what you actually get, too. The lecturer brought CPU clock speed into his answer because RAM is not the only thing you buy, and many cloud plans guarantee only a share of each vCPU: Lightsail's 16 GB and 32 GB plans sustain [40% of each](https://docs.aws.amazon.com/lightsail/latest/userguide/baseline-cpu-performance.html) before they draw on burst credit.
:::

::: check A MySQL server is nearly out of disk. You double the disk and change nothing else. What happens over the next year if the app keeps growing?
The data fits, but queries can slow down once the often-read rows and indexes outgrow RAM. MySQL serves fast queries from table and index data cached in memory; past that point more queries wait on disk reads. If the often-read part keeps growing with the app, you end up upgrading RAM as well, and CPU too if the query load grew. If only old, rarely read data grows, the disk alone may be enough.
:::

::: check DNS can return several IP addresses for one name, one per server. Is that horizontal scaling, and what does it lack next to a load balancer?
It spreads clients across several servers, so it's a crude form of horizontal scaling. But plain DNS doesn't know when a server dies. A managed DNS service such as Amazon Route 53 can health-check servers and stop handing out a dead one's address, yet resolvers and phones keep cached answers until their TTL (time to live) runs out, so some clients keep going to the dead server for a while. A load balancer sits in the path of every connection and stops sending new work to a server once its health checks fail, as long as healthy servers remain, usually within about a minute, as [Why is adding app servers easy but splitting a database hard?](/sessions/scaling-consistent-hashing/06-stateless-or-stateful#how-does-the-load-balancer-know-who-is-alive) explains. DNS itself is covered in [Application layer protocols](/sessions/application-layer/), and why a DNS failover is never instant in [Why do shoppers still get errors after Route 53 fails over?](/sessions/failover-and-layers/03-failover-delay).
:::
