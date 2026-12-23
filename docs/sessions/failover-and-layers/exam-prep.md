---
title: "Exam and assignment prep"
order: 2
---

# Exam and assignment prep

## What to practise

This class has no assignment on the dashboard yet. Earlier assignments came as multiple-correct questions and as step-by-step simulations, so this page practises the session's ideas in both forms. The units teach each idea:

- **How Route 53 learns a region is down:** the ALB's health checks and their timing, Evaluate Target Health and its rule for every target group, fail open: [How does Route 53 learn that a whole region is down?](/sessions/failover-and-layers/02-region-down)
- **Timelines after a failover:** when each cached answer expires, which connections stay on the dead region, and what ends them: [Why do shoppers still get errors after Route 53 fails over?](/sessions/failover-and-layers/03-failover-delay)
- **Weights:** the probability of each answer, weight 0, and the lookups against requests arithmetic: [Why doesn't a 90/10 weight split requests 90/10?](/sessions/failover-and-layers/04-weighted-split)
- **Choosing a routing policy,** defaults, and geoproximity's biased distance: [Which Route 53 routing policy fits which job?](/sessions/failover-and-layers/05-routing-policies)
- **What each layer can read:** [What can a balancer see at each layer?](/sessions/failover-and-layers/06-balancer-layers)
- **Flow hashing and what moves when a path fails:** [How do routers share traffic across equal paths?](/sessions/failover-and-layers/07-ecmp-paths)
- **Per-connection picks and the connection table:** [Why does a layer 4 balancer send all 20 searches to one server?](/sessions/failover-and-layers/08-per-connection)
- **Per-request picks and the ALB's two sets of connections:** [How does a layer 7 balancer split one connection's requests?](/sessions/failover-and-layers/09-per-request)
- **The unit each layer balances, and cross-zone shares:** [Why can load still be uneven at every layer?](/sessions/failover-and-layers/10-still-uneven)

## How to read a multiple-correct question

- **Judge each statement on its own.** Any number of them can be true.
- **Name the moment first:** before or after the flip, which resolver's copy, a new connection or an old one. Many wrong statements are true at a different moment.
- **Name the unit:** lookups, flows, connections or requests. "Splits evenly" is true or false only for a given unit.
- **Weigh the strength words.** "Can" is true if it happens sometimes. "Always", "never", "guarantees" and "only" need a rule with no exceptions.

## Common traps

### Failover

- **A cache miss is not a failure.** It only means the resolver has to ask.
- **Route 53 never forwards a request.** It changes the answer it gives the next resolver that asks; searches go straight from the app to an ALB.
- **The ALB sends the health checks;** the servers answer them. With the defaults (every 30 seconds, 5 seconds to answer, two failures in a row), a dead server leaves the list 35 to 65 seconds after it dies.
- **Every target group counts.** With Evaluate Target Health, the ALB is unhealthy for Route 53 if any target group that has targets has no healthy one. An empty group is skipped while another group is healthy; only an ALB whose groups are all empty counts as unhealthy for that. A dead orders group moves searches too.
- **One dead server flips nothing.** Route 53 moves a region only when a whole group is down, or below a minimum you set for DNS failover.
- **Both records unhealthy:** Route 53 answers with the primary, and the primary ALB fails open, sending requests to targets that are all unhealthy.
- **Status codes.** There is no "500 Bad Gateway": Bad Gateway is 502. An ALB with no live servers answers with its own 5xx codes, such as 502 or 504.

### Clocks

- **A TTL counts from when the copy was cached,** not from the flip. A copy cached 1 second before the flip lasts 59 seconds after it.
- **A resolver's copy covers everyone behind it,** not everyone in a region or city.
- **An app needs an address only when it opens a new connection,** and even then a cached copy may answer first. A new DNS answer can't move a connection that is already open.
- **Idle timeout counts silence; keepalive duration counts from when the connection opened.** A busy connection never hits the first, and the second (3,600 seconds by default) ends it however busy it is. A new keepalive value applies only to connections opened after the change.

### Weights and policies

- **A weight's share is weight ÷ sum of weights,** per lookup. Only the ratio matters: 9 and 1 equal 90 and 10.
- **Weight 0 isn't off for good.** It gets answers if every record with a weight above 0 is unhealthy, and if every record has weight 0, all get equal shares.
- **Health checks skip a side, unless every side is unhealthy.** Then Route 53 answers as if all were healthy.
- **10% of lookups is not a cap on shoppers.** One shopper with n fresh lookups meets a 10% side at least once with probability 1 − 0.9ⁿ.
- **Latency means measured network latency** to AWS Regions: not distance on a map, not how fast your servers work.
- **Geolocation:** the smallest matching area wins while its record is healthy; an unhealthy one steps aside for the next larger area, then the default. With no default record, an unmatched lookup gets no answer.
- **Geoproximity:** biased distance = distance × (1 − bias ÷ 100). A positive bias makes a region count as nearer and grows its area.
- **Every location policy sees the resolver,** unless the resolver sends EDNS Client Subnet.

### Layers

- **ECMP routes on the destination address but usually hashes the ports too.** Many routers use all five values (protocol, both addresses, both ports), the example this session uses; some use only the addresses. TLS doesn't hide ports.
- **A hash is not a rota.** Three connections over three backends land one on each only 6 times in 27.
- **An NLB with a TLS listener ends TLS but still never reads HTTP,** so it can't route by path.
- **Destination rewriting is not the home router's NAT.** A home router rewrites the source of outgoing packets; a layer 4 balancer in NAT mode rewrites the destination of incoming ones. Both keep a table.
- **Backends behind an ALB see the ALB's address.** The client's is in `X-Forwarded-For`; trust only the last entry, the one your ALB added.
- **HTTP/1.1 replies come back in request order;** HTTP/2 replies can overtake each other.

## Practice questions

**1. Who still fails?** The search servers in us-east-1 all crash at t = 0 s. The primary ALB marks the search group unhealthy at t = 15 s, and from then on Route 53 answers lookups with the secondary. Every answer carries a TTL of 60 s. Phones have no DNS cache of their own, and an app looks the name up only when it opens a new connection. The traffic is 1,000 searches a second.

| Shopper | Resolver | What the app does |
|---|---|---|
| P | R1, which cached the primary's answer at t = −50 s | opens a new connection at t = 5 s and sends one search |
| Q | R1 | opens a new connection at t = 20 s and sends one search |
| R | R2, which cached the primary's answer at t = 10 s | opens a new connection at t = 40 s and sends one search |
| S | R3, which has nothing cached | opens a new connection at t = 40 s and sends one search |
| T | none needed | has had a connection open to the primary ALB since t = −200 s and searches every 10 s; it never reconnects on errors; the ALB's HTTP client keepalive duration is 3,600 s |

Whose search fails, and which clock is it? Until when can T keep failing? How many failed searches does the health-check clock cost on its own?

::: details Answer
- **P fails** (health-check clock). At t = 5 s Route 53 still answers with the primary anyway, and R1's copy is valid until t = 10 s.
- **Q succeeds.** R1's copy expired at t = 10 s, so R1 asks Route 53 at t = 20 s, after the flip, and gets the secondary.
- **R fails** (resolver TTL clock). R2 cached the primary at t = 10 s, before the flip, so the copy is valid until t = 70 s.
- **S succeeds.** R3 asks Route 53 and gets the secondary.
- **T fails** (connection-reuse clock), and goes on failing until the keepalive duration runs out 3,600 s after the connection opened, at t = 3,400 s. The ALB then answers T's next search, another 5xx, and closes the connection with it; only T's next connection needs a fresh lookup. Searching every 10 s keeps the 60 s idle timeout from ever firing.
- **The health-check clock:** 15 s × 1,000 searches a second ≈ 15,000 failed searches, before any resolver or connection is counted.
:::

**2. Evaluate Target Health. Pick every correct statement.** The primary ALB has a search group (A, B, C), an orders group (Orders 1, Orders 2) and a new reports group whose servers haven't been registered yet. Both failover alias records have Evaluate Target Health on. Assume default health settings, a healthy secondary, and that every registered server not mentioned passes its checks.

(a) While the reports group stays empty, Route 53 treats the primary ALB as unhealthy.\
(b) With every group populated, if A and B fail but C passes its checks, Route 53 keeps answering with the primary.\
(c) With every group populated, if both orders servers fail while search is fine, searches move to the secondary.\
(d) After the flip, Route 53 forwards searches to the secondary ALB.\
(e) When every search target is unhealthy, the primary ALB stops sending searches to them.

::: details Answer
(b) and (c).

- (a) No. An empty group is skipped while the search and orders groups have healthy targets; only an ALB whose groups are all empty counts as unhealthy for that reason ([AWS](https://repost.aws/knowledge-center/load-balancer-marked-unhealthy)).
- (b) Yes. The search group still has a healthy target. C now takes every search, which is why a minimum healthy count for DNS failover can be worth setting.
- (c) Yes. The rule covers every target group on the ALB, so a dead orders group makes the whole balancer unhealthy for Route 53.
- (d) No. Route 53 only changes its answer; apps send searches straight to an ALB.
- (e) No. It fails open and sends requests to all of them, which with crashed servers means 5xx errors.
:::

**3. Lookups and searches.** Route 53 answers 400 lookups in an hour for two weighted records with weights 3 and 1, exactly on the odds. Each client that gets the weight-3 side sends 2 searches; each that gets the weight-1 side sends 20. What share of lookups and of searches does each side get?

::: details Answer
- Lookups: 3 ÷ 4 of 400 is 300 for the weight-3 side, 100 for the weight-1 side: 75% and 25%.
- Searches: 300 × 2 = 600 and 100 × 20 = 2,000, so the weight-1 side serves 2,000 ÷ 2,600 ≈ 77% of searches.

Route 53 split the lookups exactly as weighted; what the clients did with each answer decided the rest.
:::

**4. Weights. Pick every correct statement.**

(a) Weights of 90 and 10 send the same share of lookups as weights of 9 and 1.\
(b) A record with weight 0 can never be returned.\
(c) A 10% canary by DNS weight means at most 10% of shoppers ever see the new version.\
(d) Until a resolver's copy expires, every lookup it answers from that copy gets the same side.\
(e) Weighted records can carry health checks, so an unhealthy side is skipped while another side is healthy.

::: details Answer
(a), (d) and (e).

- (a) Yes. Only the ratio matters.
- (b) No. It is returned if every record with a weight above 0 is unhealthy.
- (c) No. Every fresh lookup is a new draw, so over many visits far more than a tenth meet it once. 10% is the share of lookups, over time.
- (d) Yes. That is why whole networks land on one side together.
- (e) Yes. With health checks, or Evaluate Target Health on an alias, the other side gets every answer.
:::

**5. Exposure.** A canary region has weight 10 out of 100. A shopper's app makes 5 fresh lookups over a week. What is the chance the shopper meets the canary at least once? With 20 lookups?

::: details Answer
- 5 lookups: 1 − 0.9⁵ ≈ 1 − 0.59 = 0.41, about 41%.
- 20 lookups: 1 − 0.9²⁰ ≈ 1 − 0.12 = 0.88, about 88%.

The share of lookups stays near 10%; the share of shoppers who have met the canary keeps growing.
:::

**6. Routing policies. Pick every correct statement.**

(a) Latency-based routing sends each user to the region nearest them on a map.\
(b) Geolocation records with no default return no answer for a lookup that matches no rule.\
(c) When a rule for India and a rule for Asia both match and both records are healthy, the India rule wins.\
(d) A geoproximity bias of +50 makes a region's distance count as half.\
(e) Geolocation routing guarantees that EU users' personal data stays in the EU.\
(f) A simple record with three addresses returns only the healthy ones.

::: details Answer
(b), (c) and (d).

- (a) No. It uses measured network latency, and cables don't follow the map.
- (b) Yes. Add a default record.
- (c) Yes. The smallest matching area wins. If the India record were unhealthy, the Asia record would answer.
- (d) Yes. Distance × (1 − 50 ÷ 100) = half.
- (e) No. DNS steers by the resolver's location; residency is enforced where data is stored and processed.
- (f) No. A simple record returns all three, in random order, and checks none.
:::

**7. Moving a border.** City X is 3,000 km from region P and 2,400 km from region Q, and both biases start at 0. What whole-number bias on P alone moves X's lookups to P? What bias on Q alone would do the same?

::: details Answer
- Bias on P: X goes to P once 3,000 × (1 − b ÷ 100) < 2,400, so 1 − b ÷ 100 < 0.8 and b > 20. A bias of +21 does it: 3,000 × 0.79 = 2,370 km.
- Bias on Q: X leaves Q once 2,400 × (1 − b ÷ 100) > 3,000, so 1 − b ÷ 100 > 1.25 and b < −25. A bias of −26 does it: 2,400 × 1.26 = 3,024 km.

Either change moves every other city near that border too, which is why the bias goes up in small steps.
:::

**8. A path fails.** A router has four equal paths, numbered 0 to 3, and sends each flow down path (hash mod 4). Eight flows have hashes 3, 6, 8, 11, 13, 14, 17 and 22. Path 3 fails, and the router renumbers the three left as 0, 1 and 2 and uses hash mod 3. How many flows change path? About how many would with highest random weight? Do the moved connections break?

::: details Answer
- Mod 4: 3 → 3, 6 → 2, 8 → 0, 11 → 3, 13 → 1, 14 → 2, 17 → 1, 22 → 2. Flows 3 and 11 were on path 3.
- Mod 3: 3 → 0, 6 → 0, 8 → 2, 11 → 2, 13 → 1, 14 → 2, 17 → 2, 22 → 1.
- The two flows from the dead path must move. Of the six on healthy paths, 6, 8, 17 and 22 move, and only 13 and 14 stay. 6 of 8 move, the (N − 1) ÷ N = 3 ÷ 4 that mod N predicts.
- Highest random weight hashes each flow once per path, so these hash values don't say which flows it put on path 3. It moves only the flows that were there: on average a quarter, 2 of 8.
- Usually no break. If every path ends at the same balancer, a moved flow costs a few reordered or resent packets. It can break when paths end at different machines that each keep their own connection table, and does when rerouting takes longer than TCP will wait.
:::

**9. Pinned connections.** An NLB sits in front of Backends A, B and C. Each connection stays on the backend the NLB's hash picked when it opened.

- At t = 0 s three connections open: 1 to Backend A at 10 searches a second, 2 to Backend B at 10 a second, 3 to Backend B at 30 a second.
- At t = 60 s Backend D is registered and passes its health checks.
- At t = 90 s connection 4 opens and gets Backend D, at 20 searches a second.
- At t = 120 s connection 3 closes; its app reconnects at once, and the new connection gets Backend C, still at 30 a second.

How many searches a second does each backend handle at t = 30, 100 and 130 s? At t = 100 s, what would an ALB with round robin over the same four backends have done?

::: details Answer
| Time | A | B | C | D |
|---|---|---|---|---|
| 30 s | 10 | 40 | 0 | not yet registered |
| 100 s | 10 | 40 | 0 | 20 |
| 130 s | 10 | 10 | 30 | 20 |

D got nothing until a new connection opened, and B's load fell only when connection 3 reconnected. An ALB picks per request: at t = 100 s the same 70 searches a second would take turns over four backends, about 17.5 each, whatever connection they came on.
:::

**10. The mailroom. Pick every correct statement.** An L4 balancer in NAT mode sits at 198.51.100.10:443 in front of Backend B at 10.0.2.12:8443.

(a) It rewrites the destination of incoming packets to 10.0.2.12:8443.\
(b) Backend B can send its replies straight to the phone, skipping the balancer.\
(c) Each later packet of the connection is matched against the connection table, not picked afresh.\
(d) A home router rewrites the destination of the packets its laptops send out.\
(e) AWS's NLB always hides the client's address from its targets.

::: details Answer
(a) and (c).

- (a) Yes. That is destination rewriting.
- (b) No. The phone's connection is with 198.51.100.10:443, and a reply from 10.0.2.12 matches nothing on the phone. In NAT mode, replies must pass back through the balancer to have their sender rewritten.
- (c) Yes. The table is what keeps a connection on one backend.
- (d) No. A home router rewrites the source, so many laptops can share one public address.
- (e) No. Client IP preservation is on by default for targets registered by instance ID; with it off, targets see the NLB's own address.
:::

**11. Inside an ALB. Pick every correct statement.** A phone sends 20 searches and one `GET /orders` over one HTTPS connection to an ALB.

(a) The phone's TLS handshake is with the ALB, not with a backend.\
(b) On HTTP/1.1, the replies come back in the order the requests were sent.\
(c) The search servers see the phone's address as the sender of each request's connection.\
(d) The ALB keeps exactly one connection to each backend.\
(e) With stickiness on in the search group, a client's later searches go to the same search server, skipping the routing algorithm.\
(f) The 21 requests can reach four different servers.

::: details Answer
(a), (b), (e) and (f).

- (a) Yes. The ALB holds the certificate and ends TLS.
- (b) Yes. HTTP/2 lets a fast reply overtake a slow one.
- (c) No. Their peer is the ALB; the phone's address is in `X-Forwarded-For`.
- (d) No. It opens as many as load needs and shares them across clients.
- (e) Yes, until the stickiness cookie expires or that server turns unhealthy or leaves the group. The `/orders` request still follows its own rule to the orders group.
- (f) Yes. The searches spread over A, B and C, and the listener rule sends `/orders` to an orders server.
:::

**12. Cross-zone shares.** An NLB has cross-zone load balancing off. Zone A has 1 healthy target and zone B has 4. 1,000 new connections a second arrive, 500 at each zone's node, and the NLB's hash spreads each node's connections evenly over the targets it may use. On average, how many connections a second does each target get? And with cross-zone on?

::: details Answer
- Off: each zone's node uses only its own zone's targets. Zone A's target takes all 500; each of zone B's four takes about 125.
- On: each node spreads over all five targets, about 200 each.

An even split across nodes became a four-to-one split across servers. Balance the target count per zone, or turn cross-zone on.
:::

**13. Units. Pick every correct statement.**

(a) Route 53's weights apply to fresh lookups.\
(b) ECMP splits bytes evenly across equal paths.\
(c) An ECMP router keeps a table of every connection it has seen.\
(d) An NLB picks a target once per TCP connection.\
(e) Because an ALB picks per request, every server ends up with the same amount of work.

::: details Answer
(a) and (d).

- (a) Yes, and one lookup can lead to one request or a thousand.
- (b) No. It keeps each flow on one path, so it balances flows; their sizes differ.
- (c) No. It recomputes the hash for every packet and remembers nothing. A layer 4 balancer keeps the table.
- (d) Yes, and every byte on that connection follows the pick.
- (e) No. Requests differ in cost, and round robin keeps giving a slow server its turn.
:::

**14. Who can read what? Pick every correct statement.** A phone sends `GET /search` over HTTPS through a home router, ISP routers running ECMP, and an ALB to Backend A.

(a) The ISP's routers can read the path `/search`.\
(b) The ISP's routers can read the TCP port numbers.\
(c) An NLB with a TLS listener in place of the ALB could send `/orders` to a different target group.\
(d) The ALB can route by path because it ends TLS and reads each request.\
(e) A home router with one line to the ISP has nothing to balance.

::: details Answer
(b), (d) and (e).

- (a) No. The request is encrypted inside TLS.
- (b) Yes. TLS encrypts what TCP carries, not TCP's own header, and ECMP routers often hash the ports.
- (c) No. Even after ending TLS, an NLB picks per connection and never reads HTTP.
- (d) Yes. That is what layer 7 means.
- (e) Yes. With one path there is no choice to make.
:::

## Exercise from the class: the homework column

The lecturer filled in who configures each layer, what it can read and the unit it balances, then left the last column, "why can load still be uneven?", as homework. Try one reason per row for DNS, layer 3, layer 4 and layer 7 before reading [Why can load still be uneven at every layer?](/sessions/failover-and-layers/10-still-uneven), which fills it in.
