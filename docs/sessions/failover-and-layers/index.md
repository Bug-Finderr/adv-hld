---
title: "Region failover and balancers at every layer"
date: "2026-12-17"
part: "dc"
summary: "Route 53 failover when a whole region dies and why shoppers keep failing after the flip, weights that split lookups but not requests, choosing a routing policy, then what balancers at layers 3, 4 and 7 can see and why load stays uneven."
---

## You'll be able to

- Say why one dead server is routine but a bad configuration can take down a whole region, and what a standby region needs: its own copy of the data, room for every shopper, and one name with two failover alias records.
- Trace how Route 53 learns that a region is down, through the ALB's health checks and Evaluate Target Health, and why it never forwards a single request.
- Explain why shoppers still get errors after Route 53 flips, and check the three clocks: health check, resolver TTL and connection reuse.
- Work out why a 90/10 weight doesn't split requests 90/10, and use weights for what they are good at: canary releases, blue-green moves and keeping a standby warm.
- Pick a routing policy (simple, failover, weighted, latency, geolocation with a default, geoproximity with a bias) by the question it answers, and say why DNS steers users but can't enforce where their data lives.
- Say what a balancer can read at layers 3, 4 and 7 and which unit each one splits: flows across equal paths with ECMP, connections through a connection table, requests by reading each one.
- Fill in the class's last table: why load can still be uneven at every layer.

## The story so far

[DNS as a load balancer](/sessions/dns-load-balancing/) set up a sale night. A store's searches for `api.example.com` reach one AWS region through Route 53 and a load balancer, round robin gives three search servers the same turns, and one of them still drowns. Along the way it showed how DNS hands an app a balancer's address before any connection opens.

This session asks two questions about that path. First, what happens when the whole region fails? A standby region behind one name, how Route 53 notices, the clocks that keep shoppers on the dead region after it flips, then weighted, latency and location rules for spreading users across regions. Second, which balancers does a search meet on the way, and what can each one see? Routers spreading flows, a layer 4 balancer pinning connections and a layer 7 balancer reading every request. The class's own examples run through it: the store's search and orders servers, us-east-1 and us-west-2, Stripe's DNS answers, a startup whose users spread across the world, and India's payment-data rule. It leans on DNS caching from [Application layer protocols](/sessions/application-layer/) and on connections from [Network fundamentals](/sessions/network-fundamentals/).

[Uneven load and the L7 proxy lab](/sessions/uneven-load-lab/) picks up where this ends: why the slow server piles up unfinished searches, which balancing rule sends it less, and a graded lab where you build a layer 7 proxy yourself.
