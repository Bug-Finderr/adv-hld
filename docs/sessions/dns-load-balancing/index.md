---
title: "DNS as a load balancer"
date: "2026-12-15"
part: "cdn"
summary: "Round robin is fair, yet one server drowns, and P99 shows it. Then the balancing DNS does first: anycast, Route 53's four name servers, alias records for a balancer whose addresses change, and choosing and reading TTLs."
---

## You'll be able to

- Explain how round robin can send three identical servers the same 100 searches a second while one holds four times the unfinished work, and say exactly what counts as in flight.
- Work out P50 and P99 by hand, show why a shopper who makes many requests meets the slow tail far more often than 1% of the time, and never average two percentiles.
- List the signals that prove what is wrong with one slow server before anyone changes the balancing algorithm.
- Name the choices a search meets before the load balancer sees it, and say what Route 53 is and what it isn't.
- Explain why Route 53 gives every zone four name servers under four top-level domains, and how anycast lets one address answer from many cities, with what it can't do.
- Point a name at a balancer whose addresses keep changing, choosing between an A record, a CNAME and a Route 53 alias.
- Say why a team keeps its domain at GoDaddy and moves only the DNS hosting, and what that one change does to every later lookup.
- Choose a TTL for a record that steers traffic, plan a move around it, and tell a resolver's countdown from the owner's setting in `dig` output.

## The story so far

[WebRTC, scaling and consistent hashing](/sessions/scaling-consistent-hashing/) put a load balancer in front of interchangeable app servers. [Application layer protocols](/sessions/application-layer/) showed how a browser finds an address: caches, resolvers, the walk from the root to a domain's own servers, and buying a domain. [Case study: video streaming](/sessions/video-streaming/) used DNS to move viewers between CDNs.

This class opens three on load balancing that follow one search from the shopper's browser to a server. It starts with a puzzle on a big sale night: round robin gives Backend A, B and C exactly the same traffic, yet C drowns. The first two units state the puzzle and teach P99 latency, the number that exposed it. The rest look at the first balancer a search meets, DNS: how Route 53 answers from everywhere, how a name follows a balancer whose addresses change, and how long resolvers keep each answer.

More than an hour of the class rebuilt DNS from the ground up. Application layer protocols already teaches that, so here each idea gets two sentences and a link, and the words go to what it leaves out. The class's own examples run throughout: a sale like Flipkart's Big Billion Days, supermarket checkout lanes, dialling 100 for the police, GoDaddy's two hats, and live `dig` runs on Stripe, Vimeo, JioHotstar, Airbnb and Hacker News.

No dashboard assignment came with this class. Its graded lab, a layer 7 proxy you build in front of A, B and C, belongs to [Uneven load and the L7 proxy lab](/sessions/uneven-load-lab/). [Exam and assignment prep](/sessions/dns-load-balancing/exam-prep) practises this session's ideas in the forms earlier assignments took.

[Region failover and balancers at every layer](/sessions/failover-and-layers/) picks up where this ends: what happens when a whole region fails, and what the balancers at layers 3, 4 and 7 can see.
