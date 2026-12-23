---
title: "Cheat sheet"
order: 3
---

# Cheat sheet

## One region, then two

| Topic | Remember |
|---|---|
| Region, AZ | A region is an AWS area such as us-east-1 (N. Virginia). An availability zone is one or more data centres in it with their own power and network, such as us-east-1a. Zones survive a power cut; a bad configuration the whole region shares takes every zone down |
| Target group, listener rule | A target group is the servers behind one service (search: A, B, C). The ALB's listener rule matches the path and picks the group; the group's algorithm picks the server: round robin by default, least outstanding requests or weighted random |
| Headroom | To survive one loss, n servers run at most at (n − 1) ÷ n each: 67% for three, 75% for four |
| Standby region | Its own ALB, servers and copy of the data, sized for every shopper. Active-passive: one region serves, one waits. Active-active: both serve |
| Disaster recovery | Backup and restore, pilot light, warm standby, multi-site active/active: cheapest and slowest to fastest and costliest |
| Failover alias records | One name, a primary and a secondary. Route 53 answers with one record's addresses, the primary's while it is healthy. An alias follows the ALB's changing addresses and carries its 60-second TTL |

## How Route 53 learns

| Topic | Remember |
|---|---|
| ALB health checks | The ALB sends them; servers answer. Defaults: every 30 s, 5 s to answer, two failures: a dead server leaves the list 35 to 65 s after it dies. Shortest interval 5 s |
| Evaluate Target Health | Route 53 uses the ALB's view of its targets. Every target group that has targets needs at least one healthy one; an empty group is skipped unless every group is empty. Required on failover alias records |
| Every group counts | A dead orders group flips searches too. Separate ALBs per service avoid that. A minimum healthy count for DNS failover flips sooner |
| Never forwards | Route 53 changes the answer for the next lookup that reaches it; searches go straight to an ALB |
| Fail open | An ALB with no healthy targets sends to all of them anyway; with crashed targets, whoever still reaches it gets 5xx errors such as 502 or 504 |
| Both unhealthy | Route 53 answers with the primary |
| Route 53's own checks | Endpoint checks from many locations (healthy while over 18% of checkers agree), calculated checks, CloudWatch alarm checks. Not for servers behind an ALB |

## Why failover takes time

| Topic | Remember |
|---|---|
| Health check clock | From the crash until Route 53 answers with the secondary. Shows as the healthy target count at 0, then the zone's own name servers answering with the secondary |
| Resolver TTL clock | From the flip until the last cached old answer expires, each copy counted from when it was cached and covering everyone behind that resolver. Shows as new connections still opening at the primary |
| Connection reuse clock | From the flip until the last old connection closes; an app needs an address only for a new connection, and a new DNS answer can't move an open one. Shows as 5xx on the primary after new connections stop |
| What ends a connection | The app reconnecting after errors (fastest); the ALB's idle timeout, 60 s of silence; the HTTP client keepalive duration, 3,600 s from opening by default, then `Connection: close` or GOAWAY. A new value applies only to new connections |
| TTL's cost | Short TTL: quicker failover, more lookups. A static site can keep hours |
| Global Accelerator | Two fixed anycast addresses in front of the regions: removes the resolver TTL clock, not the other two |

## Weights and routing policies

| Topic | Remember |
|---|---|
| Routing policy | The rule Route 53 uses to pick which record's value to return (the lecturer's "smart DNS") |
| Weighted | Each lookup: weight ÷ sum. Weights 0 to 255, only the ratio matters. Weight 0 answers only when every nonzero record is unhealthy; all weights 0 means equal shares. If every side is unhealthy, Route 53 answers as if all were healthy |
| Lookups, not requests | One answer covers a resolver's users for the TTL; one lookup can lead to 1 search or 100; browsers and OSes cache too. 10 lookups × 100 searches beat 90 × 1: 92% of searches on a 10% weight |
| Requests split by weight | Weighted target groups on an ALB listener rule (0 to 999): only for traffic already at that ALB, so it can't choose a shopper's region |
| Canary by weight | A share of lookups, not of shoppers: whole resolvers move together, shoppers switch sides, and a shopper with n lookups meets a 10% side with chance 1 − 0.9ⁿ. Rollback waits on the clocks |
| Blue-green | Two full environments; move the weights from 100/0 to 0/100 and keep the old one for rollback |
| Simple | One record, every address in random order, no checks |
| Latency | Lowest measured network latency from the user's network to an AWS Region. Not distance, not server speed. With health checks, the next fastest healthy region |
| Geolocation | Rules by continent, country or US state; the smallest area wins while its record is healthy, else the next larger area, then the default. No default record: no answer |
| Geoproximity | Biased distance = distance × (1 − bias ÷ 100), bias −99 to 99. Moves borders a few cities at a time |
| Blind spot | Location policies see the resolver, not the user, unless EDNS Client Subnet is sent |
| Data residency | DNS steers, it doesn't enforce. RBI: payment data stored only in India, cross-border payments excepted. GDPR restricts transfers of personal data out of the EEA |
| Combining | Latency aliases that each point at a failover or weighted pair, with Evaluate Target Health on the aliases |

## Balancers at every layer

| Topic | Remember |
|---|---|
| DNS (Route 53) | You configure it in the hosted zone. Reads the name asked for and the resolver's address. Balances fresh lookups. Uneven because a resolver's users share one answer, lookups lead to different request counts, and with cross-zone off an even split across nodes turns uneven across servers |
| Layer 3 (routers) | Network engineers configure it. Reads IP addresses, plus ports to hash. Balances flows. Uneven because flows differ in size and a few heavy ones can hash onto one path |
| Layer 4 (NLB) | You configure it. Reads addresses and ports; with a TCP listener, TLS stays sealed. Balances connections. Uneven because connections differ in length and traffic, few connections hash unevenly, and new servers get only new connections |
| Layer 7 (ALB) | You configure it. Reads the whole decrypted HTTP request. Balances requests. Uneven because requests differ in cost and round robin keeps giving a slow server its turn |
| Sealed envelope | L3 reads the street address (IPs), L4 adds the extension (port) with the letter sealed, L7 opens it (ends TLS, reads path, headers, cookies). A balancer decides only with what its layer reads |
| ECMP | Equal-cost paths used together. Hash the flow's values per packet (often all five: protocol, both IPs, both ports): a flow keeps one path, no table kept. Spraying packets reorders them; repeated ACKs can make TCP resend and slow down |
| Path fails | Flows rehash onto the rest; the connection survives unless paths end at different balancer machines or rerouting outlasts TCP's patience. Hash mod N moves (N − 1) ÷ N of flows, highest random weight only the 1 ÷ N on the lost path |
| Layer 4 balancer | Picks per connection (AWS: a flow hash including the TCP sequence number), keeps a connection table, rewrites the destination (a home router rewrites the source). IPVS: NAT, direct routing or tunnelling. NLB idle timeout 350 s for TCP |
| Layer 7 balancer | A reverse proxy: ends TLS, reads each request, listener rule then algorithm, its own reused connections to servers. Client address in `X-Forwarded-For`. HTTP/2 replies can overtake; HTTP/1.1 replies keep request order |
| Self-run | L4: Linux IPVS, HAProxy in TCP mode, NGINX's stream module, Envoy. L7: Envoy, HAProxy in HTTP mode, NGINX. AWS's Network Load Balancer works at layer 4, the transport layer, despite its name |
