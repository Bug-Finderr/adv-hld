---
title: "Exam and assignment prep"
order: 2
---

# Exam and assignment prep

## What to practise

No dashboard assignment came with this class yet, and its graded lab belongs to [Uneven load and the L7 proxy lab](/sessions/uneven-load-lab/). Earlier assignments took two forms: multiple-correct questions, where you pick every true statement, and small simulations you work through step by step. The questions below practise this session's ideas in both forms. Each idea's unit:

- **Rates against counts, and what counts as in flight:** [Why does one server drown when round robin is fair?](/sessions/dns-load-balancing/01-fair-but-slow)
- **Percentiles by hand, requests against users, merging servers' numbers, and the signals to check before changing an algorithm:** [What does P99 latency show that the average hides?](/sessions/dns-load-balancing/02-p99-latency)
- **The choices before the balancer, and what Route 53 is:** [What decides where a search goes before the load balancer?](/sessions/dns-load-balancing/03-before-the-balancer)
- **Four name servers, referrals and TLD outages:** [Why does Route 53 give every zone four name servers?](/sessions/dns-load-balancing/04-four-name-servers)
- **Anycast and its limits:** [How can one IP address answer from a hundred cities?](/sessions/dns-load-balancing/05-anycast-routing)
- **A, CNAME and alias records, and an ALB's changing nodes:** [How do you point a name at a balancer whose IPs keep changing?](/sessions/dns-load-balancing/06-alias-records)
- **Registrar against DNS host:** [Why keep GoDaddy and move only your DNS to Route 53?](/sessions/dns-load-balancing/07-move-only-dns)
- **Choosing a TTL and planning a move:** [How long should resolvers keep your DNS answers?](/sessions/dns-load-balancing/08-choose-a-ttl)
- **Reading `dig` and telling a countdown from a setting:** [Why does dig show a different TTL every time you run it?](/sessions/dns-load-balancing/09-ttl-countdown)

## How to read a multiple-correct question

- **Judge each statement on its own.** Any number of them can be true, and one true statement says nothing about its neighbours.
- **Weigh the strength words.** "Can" and "may" are true if it happens at least sometimes. "Always", "never", "guarantees" and "only" need a rule with no exceptions.
- **Name the situation first:** which record type, which server answered (a resolver's cache or the domain's own server), and what is already cached.
- **Check the units:** per second or right now, a TTL's full value or what is left of it.

## Common traps

### Rates, counts and percentiles

- **A rate is not a count.** 100 new searches a second is measured over time; 20 in flight is a snapshot. Equal rates with unequal counts that hold over time mean unequal time per request, not extra traffic.
- **In flight includes the queue.** A request waiting at the backend, not yet started, still counts. One that came back with an error, or that the balancer gave up on, doesn't.
- **Nearest rank:** sort, then take position p% of the count, rounded up. With fewer than 100 requests, P99 is simply the slowest one.
- **P99 counts requests, not users.** One user's n requests meet the slowest 1% with probability 1 − 0.99^n, if slow ones strike independently.
- **Percentiles don't average.** The mean of two servers' P99s is not the pool's P99. Add histograms bucket by bucket, then read the percentile from the total.
- **Fast errors flatter the tail.** Read P99 beside the error rate.

### Records and Route 53

- **A means address,** not alias. An alias record is Route 53's own extension, and `dig` shows it as plain A.
- **No CNAME at the bare domain.** It must hold NS and SOA records, and a CNAME can't share its name with any other record. An alias can sit there.
- **An alias takes its target's TTL.** For a load balancer that is 60 seconds, and you can't change it.
- **Route 53 answers only for zones hosted on it.** It hosts MX records but doesn't deliver mail. Latency routing compares AWS regions, not availability zones.
- **A hosted zone is a zone,** a file of records. It is neither a server nor an availability zone.

### Name servers and anycast

- **Four names, not four machines.** Each name's addresses are served from a worldwide fleet.
- **Four TLDs protect your name servers' names,** not your own domain's TLD: the referral to your zone still comes from its parent.
- **Routing chooses the anycast site,** not the server, and it doesn't see load.
- **1.1.1.1 and 8.8.8.8 are resolvers,** not root servers, and each address is many machines with separate caches.
- **An identity answer** such as `hostname.bind` names the site that answered one question from one place.

### Registrar and DNS host

- **The registrar is never asked during a lookup.** The registry's `.com` servers and the domain's DNS host are.
- **Changing name servers moves the answering,** not the ownership or the bill.
- **A lapsed registration breaks resolution** however healthy the hosted zone is.
- **The `.com` referral's two days aren't yours to change,** so a move between DNS hosts needs an overlap.

### TTLs

- **A resolver keeps each answer for that answer's TTL,** not a fixed 60 seconds.
- **Through a resolver, the TTL is a countdown.** The domain's own server shows the full value, with the `aa` flag.
- **A TTL that rises, but not to the full value,** came from a different copy. A fresh fetch shows the full value.
- **Lower a TTL at least one old TTL before a change;** a copy fetched before you lowered it keeps the old TTL.
- **Expiry is not eviction,** and it is DNS's only invalidation: an answer handed out can't be recalled and stays until its TTL ends.
- **In a trace, only the block from your resolver can be a countdown.**

## Practice questions

**1. Percentiles by hand.** Twenty searches in one window took, in ms: 12, 14, 15, 15, 16, 17, 18, 18, 19, 20, 21, 22, 22, 24, 26, 30, 35, 48, 90 and 640. Using nearest rank, give P50, P90, P95 and P99, and the average. Which of those five change if the 640 becomes 6,400?

::: details Answer
- P50: position 10 of 20, so 20 ms.
- P90: position 18, so 48 ms.
- P95: position 19, so 90 ms.
- P99: 99% of 20 is 19.8, rounded up to position 20, so 640 ms.
- Average: the times add up to 1,122 ms, so 56.1 ms, slower than 18 of the 20 searches.

With 6,400 in place of 640, only P99 and the average change: P99 becomes 6,400 ms and the average 344.1 ms. With 20 searches, P99 is simply the slowest one, so one unlucky search decides it.
:::

**2. Requests, not shoppers.** Every search independently has a 1 in 100 chance of landing in the slowest 1%. What is the chance that (i) a shopper who makes 10 searches meets at least one of them, and (ii) a shopper who makes 50 does? (iii) A page calls 8 services, and each call independently has a 1 in 100 chance of being slower than that service's P99. What is the chance the page waits on at least one such call? Why might real numbers differ?

::: details Answer
- (i) 1 − 0.99^10 ≈ 9.6%.
- (ii) 1 − 0.99^50 ≈ 39.5%.
- (iii) 1 − 0.99^8 ≈ 7.7%.

All three assume slow searches strike independently. Real ones cluster on one server, one client or one kind of query, so the true share can be higher or lower. Only per-shopper or per-page numbers tell you which.
:::

**3. Merging two servers. Pick every correct statement.** Backend A and Backend C each handled 2,000 searches in the same minute. A's P99 is 30 ms; C's is 900 ms.

(a) The pool's P99 is 465 ms, the average of the two.\
(b) The pool's P99 lies somewhere from 30 to 900 ms.\
(c) If both servers count their searches into histograms with the same buckets, adding the buckets gives the pool's P99, as precisely as the buckets allow.\
(d) Averaging the 60 per-minute P99s of an hour gives the hour's P99.\
(e) C's P99 of 900 ms means 1% of the shoppers who used C waited 900 ms or more.

::: details Answer
(b) and (c).

- (a) No. The average of two percentiles doesn't determine the pooled percentile; it can only match it by chance.
- (b) Yes. A pooled percentile can't be faster than the faster server's or slower than the slower server's. Where it falls depends on how many of C's searches are slow, which two P99s don't tell you.
- (c) Yes. Counts add up across servers; percentiles don't.
- (d) No. Same mistake across time instead of across servers.
- (e) No. P99 counts searches, not shoppers. One shopper may have made many of C's slow searches, or every shopper may have met one.
:::

**4. Who is in flight?** Backend C works on one search at a time; others wait in its queue. The balancer gives up on a search 300 ms after sending it. Times in ms:

- t = 0: the balancer sends S1, and C starts it.
- t = 10: S2 sent. t = 20: S3 sent.
- t = 60: C answers S1 and starts S2.
- t = 70: S4 sent.
- t = 90: C answers S2 with an error and starts S3.
- t = 320: the balancer gives up on S3. C is still working on it at t = 330, with S4 still queued.

How many searches does the balancer count in flight on C at t = 15, 65, 95 and 330? At t = 330, how many is C itself holding?

::: details Answer
- t = 15: 2. S1 is being worked on and S2 waits in the queue; queued searches count.
- t = 65: 2. S1 ended at 60; S2 is being worked on and S3 waits. S4 hasn't been sent yet.
- t = 95: 2. S2 ended at 90: an error is still an answer. S3 is being worked on and S4 waits.
- t = 330: 1. The balancer gave up on S3 at 320, so it left the count. S4, sent at 70, has 40 ms left before the balancer gives up on it.

C itself still holds 2 at t = 330: S3, which it is still working on although nobody waits for the answer, and S4 in its queue. The balancer's count and the server's own can differ, which is why C's own metrics are worth reading too.
:::

**5. Finding the cause. Pick every correct statement.** On sale night, C's P50 matches A's and B's, but its P99 is eight times theirs. All three receive the same searches a second, and all three show 35% average CPU.

(a) The first step is to switch the balancer to a smarter algorithm.\
(b) Pulling C's slowest searches from the access logs and grouping them by client and kind of query is a good next step.\
(c) Averaging C's per-minute P99s over the hour gives a steadier number to compare.\
(d) Comparing how fast C's database replica and cache answer C with how fast they answer A is worth doing.\
(e) Checking whether C got a deploy or config change the others didn't is worth doing.\
(f) 35% average CPU proves C has processing power to spare.

::: details Answer
(b), (d) and (e).

- (a) No. Changing the algorithm before finding the cause can hide it, spread it or miss it.
- (b) Yes. A normal P50 with a bad P99 means some of C's searches are slow; find what they share.
- (c) No. Percentiles can't be averaged across time.
- (d) Yes. A slow dependency behind C fits slow searches that wait rather than compute.
- (e) Yes. A and B are identical machines, so a difference in what runs on C is a prime suspect.
- (f) No. One busy core can be the limit while the average reads 35%. Check per-core numbers.
:::

**6. Records. Pick every correct statement.** `example.com`'s DNS is on Route 53, and its search API runs behind an ALB.

(a) An A record holding the ALB's current addresses keeps working as AWS scales the ALB.\
(b) A CNAME from `api.example.com` to the ALB's AWS name follows the ALB's changes.\
(c) A CNAME at `example.com` itself is allowed as long as no other record uses that name.\
(d) An alias record at `example.com`, type A, answers with the ALB's current node addresses.\
(e) You can set that alias record's TTL to 10 seconds.\
(f) `dig` shows an alias record with type ALIAS.\
(g) Route 53 charges for each query answered by an alias that points at the ALB.

::: details Answer
(b) and (d).

- (a) No. It keeps the addresses you typed, and AWS replaces nodes.
- (b) Yes. Resolvers look the ALB's name up again each time their copy expires.
- (c) No. The bare domain always holds the zone's NS and SOA records, so a CNAME can't sit there.
- (d) Yes. Route 53 looks the ALB up itself and answers with plain A records.
- (e) No. An alias takes its target's TTL, 60 seconds for a load balancer.
- (f) No. `dig` shows type A; only the Route 53 console or API shows the alias.
- (g) No. Alias queries to AWS resources are free.
:::

**7. Copied addresses, month by month.** In April someone copies the ALB's two node addresses, 203.0.113.31 and 203.0.113.32, into A records at a DNS host that can't make aliases, with a TTL of 300. Then AWS replaces .31 with .41 in May, adds .42 and .43 for a traffic spike in July, and replaces .32 with .44 in August. At the end of April, May, July and August, which recorded addresses still reach the ALB, and which nodes get no traffic through the name? Would a TTL of 30 have helped?

::: details Answer
| End of | Recorded addresses that reach a node | Nodes the name never sends anyone to |
|---|---|---|
| April | .31 and .32 | none |
| May | .32 | .41 |
| July | .32 | .41, .42, .43 |
| August | none | all four: .41, .42, .43, .44 |

By August every lookup leads to addresses with no node behind them, and a released address can later belong to someone else's server. A TTL of 30 wouldn't help: resolvers would refresh a wrong record more often. The fix is to store the ALB's name, with a CNAME or, at the bare domain, a Route 53 alias.
:::

**8. Four names, failing TLDs. Pick every correct statement.** The zone `example.org` is on Route 53 with the class's four name servers, under `.com`, `.net`, `.org` and `.co.uk`. A resolver has nothing cached unless a statement says so.

(a) If the `.com` and `.net` servers stop answering, the resolver can still find `shop.example.org`.\
(b) If the `.org` servers stop answering, the resolver can still find `shop.example.org`, because three of its name servers sit under other TLDs.\
(c) If `ns-705.awsdns-24.net` stops answering everywhere, lookups that try it first take longer but still succeed.\
(d) The four names are four machines, one per continent.\
(e) A resolver holding an unexpired copy of the `.org` referral for `example.org` can keep finding `shop.example.org` during a `.org` outage.

::: details Answer
(a), (c) and (e).

- (a) Yes. The `.org` servers still refer it to all four names, and the names under `.org` and `.co.uk` can still be looked up.
- (b) No. The referral to `example.org` itself comes from the `.org` servers. Four TLDs protect the name servers' names, not the domain's own TLD.
- (c) Yes. The resolver times out and asks another of the four, and every one of them holds the whole zone.
- (d) No. Each name's addresses are served from Route 53 locations around the world.
- (e) Yes. It already knows which servers to ask and can reach at least the ones under `.com`, `.net` and `.co.uk`, until its copy expires.
:::

**9. Anycast. Pick every correct statement.**

(a) With anycast, the server decides which site answers each packet.\
(b) Two users in the same city can reach different sites of one anycast address.\
(c) When one site gets busy, anycast moves some of its users to a quieter site.\
(d) A route change during a long TCP connection can send its packets to a site with no record of the connection.\
(e) 1.1.1.1 is a root server.\
(f) A `hostname.bind` answer of `BOM` proves that your resolver's root queries go to Mumbai too.\
(g) Route 53's name servers use anycast, and Route 53 can still give different answers to different resolvers.

::: details Answer
(b), (d) and (g).

- (a) No. Routers choose, each keeping its best route to the address.
- (b) Yes. Users on different ISPs follow different routes.
- (c) No. Routing doesn't see load; users move only when routes change.
- (d) Yes. That site resets the connection, which is why long connections suit anycast badly.
- (e) No. It is Cloudflare's public resolver.
- (f) No. It names the site that got your laptop's packet; your resolver sends from its own network.
- (g) Yes. Anycast carries the question to a nearby location, and a routing policy picks the answer.
:::

**10. Two caches behind one address.** A public resolver's address is answered by two machines, R1 and R2, each with its own cache. A name's owner set its TTL to 300 seconds, neither machine has it cached at t = 0, and each keeps a copy for exactly its TTL, never dropping it early. Questions arrive at these seconds and land on these machines: 0 on R1, 40 on R2, 100 on R1, 130 on R2, 310 on R1, 345 on R2, 350 on R1. What TTL does each answer show? Which consecutive pair proves to an outsider that two caches are answering? What would the domain's own name server show each time?

::: details Answer
| Time | Machine | TTL shown | Why |
|---|---|---|---|
| 0 | R1 | 300 | Fetched; R1's copy expires at 300 |
| 40 | R2 | 300 | Fetched; R2's copy expires at 340 |
| 100 | R1 | 200 | 300 − 100 |
| 130 | R2 | 210 | 340 − 130 |
| 310 | R1 | 300 | R1's copy expired at 300, so it fetched again; expires at 610 |
| 345 | R2 | 300 | R2's copy expired at 340; fetched again, expires at 645 |
| 350 | R1 | 260 | 610 − 350 |

The 200 followed 30 seconds later by 210 proves it: one copy only counts down, and a fresh fetch would show 300. (The 300 at t = 40 proves it too under this question's rule that copies are never dropped early. A real resolver can drop a copy and fetch it again, so a jump back to the full value proves less than a rise to some other number.) The domain's own name server answers 300 every time, because it holds the zone, not a copy with a clock.
:::

**11. Plan a move.** A record's TTL is 3,600 seconds. You will move its server at 21:00. Assume each change reaches all the name servers at once, and resolvers respect TTLs. (i) By when must you lower the TTL to 60 so that every copy carrying the old one-hour TTL has expired by 21:00? (ii) You lower it at 20:30 instead. Until when can a resolver that fetched the record at 20:29 still send users to the old server? (iii) You lowered it in time. By when has every resolver moved to the new address? (iv) Why keep the old server running after that?

::: details Answer
- (i) 20:00, one old TTL before the move. A copy fetched at 19:59:59 with the old hour expires just before 21:00.
- (ii) Until 21:29. That copy carries the old TTL of an hour, whatever you set afterwards.
- (iii) By about 21:01. A copy fetched just before 21:00 now lasts 60 seconds.
- (iv) Some apps and devices keep answers longer than the TTL allows, and connections opened before the move stay on the old server until they close.
:::

**12. Read a trace.** A `dig +trace +nodnssec @1.1.1.1 api.example.com`, during a move of `example.com` to Route 53, shows these blocks:

| Block | TTL | Received from |
|---|---|---|
| `.` NS, the 13 root servers | 430,000 | 1.1.1.1 |
| `com.` NS | 172,800 | `l.root-servers.net` |
| `example.com.` NS, four Route 53 names | 172,800 | `l.gtld-servers.net` |
| `api.example.com.` A | 60 | `ns-423.awsdns-52.com` |
| `example.com.` NS, the same four | 900 | `ns-423.awsdns-52.com` |

(i) Which TTLs could be countdowns, and when was that copy fetched? (ii) Who set each of the others? (iii) A resolver sees both lists of `example.com`'s name servers. Which TTL should it use, and why might the team have set 900? (iv) Is `api.example.com` an alias?

::: details Answer
- (i) Only the root list, the one block that came from a resolver's cache. The root zone sets 518,400, so 518,400 − 430,000 = 88,400 seconds had passed: the copy was fetched about 24.6 hours earlier.
- (ii) The `com.` delegation's 172,800 is the root zone's; the `example.com.` referral's 172,800 is Verisign's for `.com`; the 60 and the 900 come from `example.com`'s own zone on Route 53.
- (iii) RFC 2181 ranks records from the zone's own server in an authoritative answer above a referral's, so 900, though some resolvers keep the parent's. A team lowers the NS TTL during a move, as AWS's guide for a domain in use suggests (60 to 900 seconds), so a mistake can be undone quickly.
- (iv) The trace can't say. An alias shows as type A, and its 60 would match a load balancer's, but a typed A record with TTL 60 looks the same. Check the record in the Route 53 console.
:::

**13. What a TTL costs.** 20,000 busy resolvers each ask about a name again the moment their copy expires. Route 53 charges USD 0.40 per million standard queries (ignore volume discounts). How many queries a day, and what daily cost, at a TTL of 300, 60 and 1 second? What if the name is an alias to an ALB?

::: details Answer
| TTL | Queries per resolver per day | Total per day | Cost per day |
|---|---|---|---|
| 300 | 288 | 5.76 million | USD 2.30 |
| 60 | 1,440 | 28.8 million | USD 11.52 |
| 1 | 86,400 | 1,728 million | USD 691.20 |

An alias to an ALB costs nothing per query, and its TTL is the ALB's fixed 60 seconds. Money is only one cost of a tiny TTL: users behind quieter resolvers wait on a fresh lookup far more often.
:::

**14. Who chooses?** For each choice, name what makes it and how often: (a) which region's ALB a shopper's lookup returns; (b) which of several ALB node addresses in one answer the browser connects to; (c) which path the packets take; (d) which of A, B and C handles one HTTP request; (e) which anycast site answers a resolver's question to Route 53.

::: details Answer
- (a) Route 53, by the record's routing policy, once per lookup that misses the caches.
- (b) The client, once per connection it opens; it may move to the next address if the first fails.
- (c) The routers along the way, hop by hop.
- (d) The ALB, a layer 7 balancer, once per request, by round robin in the class's setup.
- (e) The routers between the resolver and Route 53, following BGP routes, per packet.
:::

**15. Registrar and DNS host. Pick every correct statement.** `example.com` is registered at GoDaddy, and the `.com` registry lists Route 53's four name servers for it.

(a) During a lookup, the resolver asks GoDaddy which servers answer for `example.com`.\
(b) A month after the switch, if GoDaddy's own DNS servers go down, `example.com` keeps resolving.\
(c) If nobody renews the registration, `example.com` can stop resolving even though the hosted zone is untouched.\
(d) Transferring the registration to Route 53 would make lookups faster.\
(e) Route 53's weighted routing needs AWS to be the registrar.\
(f) Right after the name servers were changed, some resolvers could keep asking GoDaddy's servers for up to two days.

::: details Answer
(b), (c) and (f).

- (a) No. It asks the `.com` servers, which the registry runs. The registrar is never on the lookup path.
- (b) Yes. Nothing sends resolvers to GoDaddy's DNS servers any more.
- (c) Yes. A lapsed name can be parked or dropped from the `.com` zone, and then resolvers are no longer sent to Route 53.
- (d) No. The registrar doesn't answer lookups.
- (e) No. It needs Route 53 to be the DNS host, which the name server change already did.
- (f) Yes. The `.com` referral carries a two-day TTL, and a resolver that cached the old one keeps it.
:::
