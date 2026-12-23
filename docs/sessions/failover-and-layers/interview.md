---
title: "Interview angle"
order: 1
---

# Interview angle

When a design has to survive failures or serve users in many countries, say these out loud without being asked:

1. **What can fail, and what takes over.** One server: the balancer's health checks and spare room on the others. One availability zone: servers spread over several. A whole region: a standby region with its own copy of the data, behind the same name.
2. **How fast traffic really moves.** "Route 53 answers with the standby soon after the health checks fail, but shoppers move only as their cached answers expire and their open connections close, so the app opens a new connection after repeated errors."
3. **Which routing policy, and why.** Latency for speed, geolocation with a default for rules by country, weights for shifting traffic between regions, failover underneath.
4. **What each balancer can see,** and the unit it splits: lookups, flows, connections or requests.

::: details "How would you keep search running if a whole AWS region goes down?"
**A second region with its own copy of everything, and one name that can point at either.**

- **Inside the region:** servers spread over availability zones behind an ALB, each with enough headroom to absorb one loss. That covers a crashed server or a lost data centre, not a bad configuration the whole region shares.
- **The standby:** a copy of the search stack in a second region, with its own ALB, its own servers and its own copy of the search data, kept current. Size it for all the traffic, because every shopper ends up there.
- **The switch:** two failover alias records for `api.example.com` in Route 53, a primary and a secondary, with Evaluate Target Health. Route 53 answers with the secondary once any target group on the primary ALB has no healthy target.
- **Say the trade-offs:** a smaller warm standby is cheaper but must scale up under load; a full-size one doubles the bill. Automatic failover can fire on a false alarm, so many teams start a regional failover by hand. And a release shipped to both regions at once breaks both, so release to one region at a time.
:::

::: details "Route 53 shows the failover happened, but users still see errors. What's going on?"
**DNS failover is never an instant switch. Check three clocks.**

- **Health check:** from the crash until Route 53 answers with the secondary. With the ALB's default settings, a dead server leaves the list 35 to 65 seconds after it dies.
- **Resolver TTL:** resolvers, operating systems and browsers keep the old answer until its TTL runs out, 60 seconds for an alias to an ALB, counted from when each cached it. A resolver hands that answer to everyone behind it.
- **Connection reuse:** an app with an open keep-alive or HTTP/2 connection doesn't need the address again, and a new DNS answer can't move that connection. With the ALB's default HTTP client keepalive duration of an hour, a busy connection can stay on the dead region that long unless the app reconnects.
- **What helps:** apps that open a new connection after repeated 5xx errors, and a shorter keepalive duration set before any outage, since a new value applies only to new connections.
:::

::: details "You set Route 53 weights to 90/10, but the 10% side serves 30% of requests. Is Route 53 broken?"
**No. Route 53 weights the answers it gives, not the requests that follow them.**

- **One answer, many users:** most lookups come from resolvers that hand one answer to everyone behind them for the TTL, so a big ISP's lookup counts the same as a five-person office's.
- **One lookup, many requests:** after a lookup, an app can send one search or a hundred over a connection it keeps open.
- **More caches:** browsers and operating systems keep their own copies too.
- **If you need requests split by weight:** put weighted target groups on an ALB listener rule, where the balancer sees every request. That can't choose which region's ALB a shopper reaches, though.
:::

::: details "How would you release a risky new search index to 10% of users first?"
**First ask: 10% of users, or 10% of searches? They need different tools.**

- **10% of users:** pick a stable group. Hash each user ID into 100 buckets and give 10 of them the new index, through a feature flag in the app or a cookie or header that an ALB listener rule matches. The same shoppers see it every time, and nobody else does.
- **10% of searches:** a listener rule that sends 10% of requests to a target group running the new index. Each search has a 10% chance, so a shopper who searches seven times or more is more likely than not to meet it. A rollback is one rule change that applies to the next request.
- **DNS weight:** only when the unit of release is a whole region. The 10% is of lookups, everyone behind one resolver cache lands on the same side, a shopper can switch sides on a later lookup, and a rollback waits for cached answers and open connections.
- **Either way:** watch error rates and latency on the canary, widen it step by step, and keep the old version running until the new one has proved itself, as in a blue-green move.
:::

::: details "Your users are in India, Europe and the US. Which Route 53 routing policy do you use?"
**First ask what matters most: speed, or rules about where users go.**

- **Speed first:** latency-based routing, one record per region. Route 53 answers with the region that has the lowest measured network latency from the user's network, which is not always the nearest on a map. With health checks, it skips a failed region for the next fastest.
- **Rules by place:** geolocation by continent or country, and always a default record. Without one, a user who matches no rule gets no answer at all.
- **Moving a border gradually:** geoproximity, with a bias from -99 to 99 on each region.
- **Combine them:** an alias record can point at other records, so you can build a tree, such as geolocation first where a rule applies, latency among the regions that rule allows, and a failover pair under each region. Health checks let Route 53 back out of a branch with nothing healthy, so give each rule a fallback that is also allowed.
- **Name the blind spot:** Route 53 sees the resolver that asks, not the user, unless the resolver passes on part of the user's address with EDNS Client Subnet.
:::

::: details "Payment data must stay in India. Can geolocation routing guarantee that?"
**No. DNS steers; it doesn't enforce.**

- **Who gets which answer:** Route 53 places the resolver, not the person. A traveller, a VPN user or anyone using a resolver abroad gets another answer.
- **Where the rule lives:** residency is about where data is stored and processed, so it is enforced by which database holds each record and where the servers that read it run. RBI requires payment system operators to store payment data only on systems in India, with exceptions for cross-border payments.
- **A trap in the DNS itself:** with health checks, an unhealthy India record steps aside for a larger area or the default, so a failover can send Indian users abroad.
- **What geolocation still does:** it sends Indian users to ap-south-1 for speed, as a first step on top of the data design, not instead of it.
:::

::: details "What's the difference between a layer 4 and a layer 7 load balancer?"
**What each can read, and so how often it can choose.**

- **Layer 4, such as AWS's NLB:** reads addresses and ports. It picks a server when a connection opens and keeps every byte of that connection there. It adds little delay and carries any TCP or UDP protocol, but it can't route by path or split one connection's requests, even when it ends TLS itself.
- **Layer 7, such as AWS's ALB:** ends the client's TLS connection, reads each HTTP request and picks a server per request: a listener rule on the path or headers picks the group, then the group's algorithm picks the server. It pays for decrypting and parsing every request, and keeps its own connections to the servers.
- **What follows:** behind layer 4, a long-lived HTTP/2 or gRPC connection pins all its requests to one server, and a newly added server gets only new connections. Behind layer 7, servers see the balancer's address, with the client's in `X-Forwarded-For`.
- **Choosing a setup,** ALB alone, NLB alone or both, is the subject of [Does your API need a layer 4 or a layer 7 balancer?](/sessions/uneven-load-lab/01-layer-4-or-7)
:::

::: details "There's a balancer at every layer. Why can one server still be overloaded?"
**Each layer evens out only the unit it can see.**

- **DNS** splits fresh lookups. One answer covers a whole resolver's users, and one lookup can lead to one request or a thousand.
- **Layer 3 routers** split flows with ECMP. A big flow stays on one path, and a few heavy flows can hash onto the same one.
- **Layer 4** splits connections. One long connection can carry 2,000 requests, and new servers get only new connections.
- **Layer 7** splits requests. Requests differ in cost, and round robin keeps giving a slow server its turn.
- **What fixes the last row:** a rule that watches the work itself, such as each server's unfinished requests: [Which backend should get the next request?](/sessions/uneven-load-lab/06-next-turn)
:::

::: details Twist: "Now the business wants regional failover in under 10 seconds."
**Go through the three clocks, and say which one DNS can't get under 10 seconds.**

- **Health check clock:** check every 5 seconds, the ALB's shortest interval, and mark a server unhealthy after two failures. Detection still takes several seconds, Route 53 needs its own moment to act, and a server that is slow for a moment now looks dead more often.
- **Resolver TTL clock:** an alias to an ALB carries the balancer's 60-second TTL, and not every cache lets go on time. To take this clock out, stop waiting for DNS: anycast addresses in front of both regions, such as AWS Global Accelerator, send each new connection to a healthy region with no new DNS answer. It still learns of the failure from the ALB's own health checks, so measure the whole failover before promising 10 seconds.
- **Connection reuse clock:** only the apps can end it quickly, by opening a new connection after the first errors and retrying there.
- **Shrink who has to move:** with active-active, both regions serve all the time, so a failure moves only the failed region's users, onto a region that is already warm. It doesn't make them move faster, and both regions now need current data.
- **Ask first:** under 10 seconds for whom? New visitors, or every search already in progress? The answer decides how much of this you need.
:::
