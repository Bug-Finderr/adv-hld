---
title: "Why check two random servers instead of all of them?"

actors: [{id: users, label: "Users", icon: user}, lb, {id: a, label: "Backend A", icon: app}, {id: b, label: "Backend B", icon: app}, {id: c, label: "Backend C", icon: app}]
focus: lb
---

:::: beat
The supermarket from [Why does one server drown when round robin is fair?](/sessions/dns-load-balancing/01-fair-but-slow) is back, and it has grown to 100 checkout lanes. A staff member at the entrance sends each arriving shopper to a lane. Shoppers keep coming, and every line changes length all the time.

The staff member has two ways to choose. Walk past all 100 lanes, count the people in each, and send the shopper to the shortest. Or glance at two lanes picked at random and send the shopper to the shorter of those two.

A load balancer makes the same choice on every request. Least requests, from [Which backend should get the next request?](/sessions/uneven-load-lab/06-next-turn), is the walk past every lane: compare every backend's in-flight count (requests sent and not yet answered) and take the smallest. With three backends that is easy. The lecturer's scale is different: 200 or thousands of search servers behind 20 load balancers.

::: fig
```strip
[8 of 100 lanes] 6 | 4 | 9 | 3 | 7 | 5 | 8 | 4
[walk past all] ~6 | ~4 | ~9 | *3 | ~7 | ~5 | ~8 | ~4
[glance at two] ~6 | *4 | ~9 | ~3 | 7 | ~5 | ~8 | ~4
> people in each line; the walk finds the 3, the glance compares the 4 and the 7
```
:::

::: predict
Which way would you send shoppers? And what goes wrong with the other way when the shop is busy and several staff members are choosing at once?
:::
::::

## What least requests costs at scale

Each balancer counts only its own requests and asks no one. It adds one to a backend's count when it sends a request there and takes one away when the reply comes back. The lecturer said as much a minute earlier: "the load balancer can maintain a counter because it is sending the request". Then, picturing thousands of servers behind 20 balancers, he described least requests as having to ask every balancer for its counts. No balancer does that.

The real costs are two.

**Scanning.** A simple least requests reads every backend's count on every pick: 200 counts per request with 200 servers, thousands with thousands. A computer does that quickly, but the work grows with the pool and is paid on every single request. (Some balancers keep the counts in a heap, a structure that keeps the smallest on top, and pay a little on every count change instead.)

**Herding.** This is the cost that matters. Each balancer's counts cover only the requests it sent, so its view is partial: Backend B may hold 5 of balancer 1's searches and 80 from the other 19, and balancer 1 sees 5. Views also lag, since a reply already on its way back still counts as in flight.

:::: beat
Partial views mostly even out while the balancers' choices differ. Trouble starts when something makes one backend look emptiest to every balancer at the same moment: a new server joins with nothing in flight, or a server that froze for a moment (a garbage-collection pause, say) answers its whole backlog at once. Every balancer then sends its next searches to that server together, and a server that had nothing gets a burst from 20 directions.

Ties make it worse. The class's visualization broke ties alphabetically. Start 20 balancers with every count at 0 and all 20 send their first search to Backend A.

::: fig Twenty balancers, one tie
```strip
[balancer 1 sees] A 0 | B 0 | C 0
[balancer 2 sees] A 0 | B 0 | C 0
[balancer 20 sees] A 0 | B 0 | C 0
[first searches land] *A 20 | ~B 0 | ~C 0
> every balancer breaks the same tie the same way
```
:::

This is the lecturer's own lane story: by the time you have found the shortest line, other shoppers have joined it. With older information, such as load figures reported every few seconds, the herd overshoots and the emptiest server becomes the busiest. Michael Mitzenmacher studied exactly this in [How useful is old information?](https://www.eecs.harvard.edu/~michaelm/abstracts/tpds2000.html): sending every task to the server that looks least loaded can hurt badly when the information is old, while picking the less loaded of two random servers holds up well.
::::

## Two random draws, then the shorter line

:::: beat
**Power of two choices** (P2C) works like the glance. For each request, draw two backends at random from the healthy ones, compare their in-flight counts, and send the request to the one with fewer. Ignore everyone else. Break a tie at random (the class's visualization broke ties alphabetically).

The class's third game shows it. In flight: A 3, B 1, C 2. The draw picks A and C, and B sits out. C has fewer, so search #1 goes to C, even though B was the emptiest of all three. The class played four more draws the same way.

::: fig
<Board src="/boards/L10/turn-two-choices.jpg" at="1:23:40" caption="The class's third game: the draw picks A and C, B sits out, and C wins with 2 in flight to A's 3 (the cards show the counts after it)." />
:::

Missing B is the price. What you get for it:

- **Constant work.** Each pick reads two counts, whatever the size of the pool. Envoy's docs call its version an O(1) algorithm: the same small work for 3 backends or 3,000.
- **The busiest almost never wins.** It loses every comparison against another backend, and busy backends in general lose to most partners.
- **Much less herding.** Different balancers mostly draw different pairs. A server that looks empty to everyone is picked only by the balancers whose draw includes it, not by all 20 at once, while the comparison still steers traffic away from busy servers.

All of this assumes the backends are interchangeable: any of them can serve any search. The lecturer put it as "all of them are stateless", the property [Why is adding app servers easy but splitting a database hard?](/sessions/scaling-consistent-hashing/06-stateless-or-stateful) explains.

With only three backends, least requests is cheap and exact, so two choices buys little: it misses the emptiest backend whenever that one sits out the draw. Its case is the lecturer's: hundreds of servers behind many balancers.
::::

## Why two is enough

A mathematical proof does stand behind this, and it measures how busy the busiest server gets, not a success rate. The lecturer summed it up as "around 6% of issue", working "96, 97% of the times"; the proof gives no such percentage.

The classic model is **balls into bins**. Throw n requests at n servers, each to a server chosen at random. The average server gets one request, but the busiest gets about ln n ÷ ln ln n. (ln is the natural logarithm, which grows very slowly: ln of a million is about 14.)

Now send each request to the less loaded of d random servers instead. Azar, Broder, Karlin and Upfal proved the busiest then gets about ln ln n ÷ ln d, plus a small constant. Going from one pick to two shrinks the busiest server's load exponentially. A third pick only swaps ln 2 for ln 3, a gain of a constant factor ([Mitzenmacher, Richa and Sitaraman's survey](https://www.eecs.harvard.edu/~michaelm/postscripts/handbook2001.pdf)). In numbers, from the simulation in the fold below: with a million servers, the busiest got 8 or 9 requests with one pick, 4 with two and 3 with three.

> Two random choices give nearly all of least requests' benefit without anyone scanning every server.

Real requests finish, so backends behave like checkout lines, not bins. Mitzenmacher studied that case too and called it the **supermarket model**, the lecturer's picture exactly: shoppers arrive at random, each looks at d random lines and joins the shortest. When the lines run close to full capacity, going from one look to two cuts the expected time a shopper spends in the shop exponentially, and a third look is only a constant factor better ([The power of two choices in randomized load balancing](https://www.eecs.harvard.edu/~michaelm/abstracts/tpds2001.html)).

::: fold The busiest server, simulated | balls into bins, simulation
A quick simulation run on 23 Dec 2026, when this page was written: n requests thrown at n servers, each going to the least loaded of its d random picks, repeated 30 to 2,000 times per row. The average server always gets exactly 1. The table shows what the busiest server got in most runs.

| Servers and requests | One random pick | Two picks | Three picks |
|---|---|---|---|
| 200 | 4 to 5 | 3 | 2 |
| 1,000 | 5 to 6 | 3 | 2 to 3 |
| 100,000 | 7 to 8 | 3 to 4 | 3 |
| 1,000,000 | 8 to 9 | 4 | 3 |

Read the last row. With a million servers and one random pick each, some server ends up with 8 or 9 times the average. One extra look brought it down to 4 in every run. A third look saves one more request, and more looks help less and less.
:::

## What NGINX, HAProxy, Envoy and the ALB use

:::: beat
The three common self-run balancers are NGINX, HAProxy and Envoy. The lecturer called three balancers the industry standards, though the recording names Envoy twice and HAProxy once. He also said power of two choices is Envoy's default "for equally weighted least request", which is right, though Envoy's default policy overall is round robin.

::: fig Defaults, checked 23 Dec 2026
| Balancer | Default | Fewest in flight, and two choices |
|---|---|---|
| NGINX | Weighted round robin | `least_conn` picks the fewest active connections. `random two` is two choices, compared by `least_conn` unless told otherwise |
| HAProxy | `random` since 3.3, which is two choices (2 draws); `roundrobin` in 3.2 and earlier | `leastconn` picks the fewest connections, queued ones included |
| Envoy | Round robin | Least request: two choices when all weights are equal, or a scan of every host as an option |
| AWS ALB | Round robin | Least outstanding requests picks the fewest in flight. No two choices: its weighted random picks one target at random |
:::

Sources: [NGINX's upstream module](https://nginx.org/en/docs/http/ngx_http_upstream_module.html), [HAProxy 3.3's configuration manual](https://docs.haproxy.org/3.3/configuration.html#4.2-balance), [Envoy's load balancers](https://www.envoyproxy.io/docs/envoy/latest/intro/arch_overview/upstream/load_balancing/load_balancers) and [cluster settings](https://www.envoyproxy.io/docs/envoy/latest/api-v3/config/cluster/v3/cluster.proto), and the [ALB's routing algorithms](https://docs.aws.amazon.com/elasticloadbalancing/latest/application/edit-target-group-attributes.html#modify-routing-algorithm).
::::

::: fold What those pages add | HAProxy, Envoy, connections
- **Connections are not requests.** NGINX's `least_conn` and HAProxy's `leastconn` count connections, the least connections idea from [Which backend should get the next request?](/sessions/uneven-load-lab/06-next-turn), which also says why HAProxy's manual keeps `leastconn` for long sessions.
- **HAProxy's manual cites the same survey** for `random`. It says more draws take away more of the busiest servers and converge toward `leastconn`, at the expense of performance.
- **Envoy can draw the same host twice.** Its two draws are independent, so both can land on the busiest host, which then wins; with 200 hosts that happens once in 40,000 picks. With only two hosts, its [docs](https://www.envoyproxy.io/docs/envoy/latest/api-v3/extensions/load_balancing_policies/least_request/v3/least_request.proto) note, the busier one wins 25% of the time.
- **Envoy's least request changes with unequal weights.** It switches to weighted round robin and divides each host's weight by its active requests plus one (raised to a bias that defaults to 1), so a busy host's turns shrink.
:::

::: check Four backends hold A 6, B 2, C 4 and D 9 in flight. Power of two choices draws two different backends at random. Which backend can never get the request, and which gets it most often?
D never: it is the busiest, so it loses every pair it is drawn into. B wins every pair it is in, and it is in 3 of the 6 possible pairs, so it gets the request half the time. C wins against A or D (2 pairs in 6, a third of the time) and A only against D (1 in 6). The emptiest backend gets the most and the busiest none, and nobody compared all four.
:::

::: check Your pool has three backends behind one balancer. Should you switch from least requests to two choices?
No. With three backends, least requests compares three numbers, which costs nothing, and one balancer that picks and counts in a single step (see [What does an L7 proxy do with every request?](/sessions/uneven-load-lab/08-inside-the-proxy)) has no herd to break up. Two choices would only add misses: whenever the emptiest backend sits out the draw, the request goes to a busier one. Envoy's docs make the same point about misses: with only two hosts, its two-choice default picks the busier one 25% of the time, which is why it offers a full scan for few hosts at low request rates. Two choices earns its keep with large pools and many balancers.
:::

::: check A teammate says: "If two choices beat one, let's draw all 200 backends every time and take the best." What do they end up with?
Least requests again: exact, but it scans all 200 counts on every pick, and every balancer that sees the same emptiest backend picks it together, so herding returns. The theory says the step from one pick to two is the big one; a third pick gains only a constant factor (4 down to 3 at a million servers in the simulation), and each extra draw costs a little more work. HAProxy's manual says the same: more draws converge toward `leastconn`, more slowly.
:::
