---
title: "Cheat sheet"
order: 3
---

# Cheat sheet

## The uneven-load puzzle

| Topic | Remember |
|---|---|
| The puzzle | Round robin (A, B, C, A, B, C; the ALB's default) sends A, B and C 100 searches a second each, yet 5, 5 and 20 are in flight. Equal arrivals, unequal work: C is about four times slower per search |
| In flight | Sent by the balancer and not yet seen to end: answered, failed, or given up on. Requests queued at the backend count. AWS calls it outstanding requests |
| Rate vs count | Per second is measured over time; in flight is a snapshot. More in flight at the same rate, held over time, means each request stays longer, not more traffic |
| Don't touch the algorithm yet | A new algorithm can hide the cause (a bad build that rolls on to A and B), spread a shared one (a slow database) or miss it (sticky sessions keep a heavy client on C) |
| Signals | Per backend: P50, P99, in flight, received, errors and timeouts. On C: CPU, memory, GC pauses, disk, network, queue wait vs work time. Also what reaches C, what C depends on, what changed on C. A and B are the control group |

## Percentiles

| Topic | Remember |
|---|---|
| P50, P99 | Sort a window's requests by time. P50: half finish within it. P99: 99% do; the slowest 1% take that long or longer. Tail latency: P99, P99.9 and the maximum |
| Nearest rank | Position = p% of the count, rounded up. Under 100 requests, P99 is the slowest one |
| Average | A few slow requests among many barely move it; one huge outlier drags it. It can describe no request at all |
| Requests, not users | One user's n requests meet the slowest 1% with chance 1 − 0.99^n: 18% for 20, 63% for 100 (if independent) |
| Can't average percentiles | Not across servers, not across minutes. Add histograms bucket by bucket, then read the percentile |
| Read with errors | Fast errors pull percentiles down; read P99 beside the error rate |

## Before the balancer

| Topic | Remember |
|---|---|
| Choices on the way | DNS picks the balancer's addresses (per lookup), routers the path (per hop), a layer 4 balancer a server (per connection), a layer 7 balancer a server (per request). Uneven load can start at any of them |
| DNS is the first balancer | Before TCP, the browser needs an address; whoever answers the lookup decides where the shopper can connect |
| Route 53 | AWS's authoritative DNS host. Answers only for zones hosted on it, for servers anywhere. Policies use location, latency to AWS regions, health checks and weights |
| Hosted zone | AWS's name for a zone: one domain's records, "a file, not a server". Not an availability zone. Private hosted zones answer only inside your VPCs |
| MX | Route 53 hosts the record that tells mail servers where to deliver; it doesn't deliver mail |

## Name servers and anycast

| Topic | Remember |
|---|---|
| Four names | Every public hosted zone gets four, under `.com`, `.net`, `.org`, `.co.uk`. Each is a name whose IPv4 and IPv6 addresses are served by a global fleet, and all four hold the whole zone. AWS calls them a delegation set |
| Using them | The TLD's referral lists all four; most resolvers pick the fastest so far and try another on a timeout |
| Why four TLDs | One TLD's outage leaves the names under the others reachable (three operators: Verisign runs `.com` and `.net`). It doesn't protect your own domain's TLD |
| Stripes, shards | Each Route 53 location mostly serves one TLD's names. Every zone gets its own four of 2,048 virtual name servers, sharing at most two with any other |
| Anycast | One address announced from many sites over BGP; each router keeps its best route. Routing, not the server, picks the site: usually nearby, not always |
| Where | 13 root server names (2,058 instances in December 2026), TLD servers, Route 53 and Cloudflare DNS, 1.1.1.1 and 8.8.8.8, CDNs, AWS Global Accelerator |
| Limits | Doesn't see load. A route change mid-connection can reset TCP. A dead site still announcing swallows traffic. Who answered is hidden unless you ask `hostname.bind` or `id.server` |
| Anycast vs DNS steering | Anycast: one address, routers choose per packet. DNS steering: different addresses per resolver, chosen per lookup. Route 53 does both |

## Pointing a name at a balancer

| Topic | Remember |
|---|---|
| ALB addresses | A set of nodes, at least one per enabled AZ (two AZs minimum), behind a name in `elb.amazonaws.com` with a 60 s TTL. AWS adds and replaces nodes, so addresses change. Ports have nothing to do with it |
| A record | Address record (IPv4; AAAA for IPv6), not "alias". Holds what you typed |
| CNAME | Points one name at another; follows the ALB, but never at the bare domain |
| Alias | Route 53 only. Stores the target; answers with its current addresses as plain A. Works at the bare domain, free for AWS targets, takes the target's TTL (60 s for a balancer), looks like A in `dig` |
| Several addresses | The client picks one; good clients retry the next quickly, others hang. Resolvers may shuffle the order. Three addresses don't prove one node per AZ |
| Even nodes, uneven servers | With cross-zone balancing off, servers in a small AZ get a bigger share |

## Registrar and DNS host

| Topic | Remember |
|---|---|
| Two hats | Registrar: ownership, billing, renewal. DNS host: authoritative servers that answer lookups. GoDaddy is both by default (`domaincontrol.com`) |
| NS delegation | Create the hosted zone, put Route 53's four names at the registrar; the registry now refers resolvers to Route 53 and GoDaddy's DNS table is ignored |
| Why not transfer | The registrar is never on the lookup path. Names often sit with founders, legal or a corporate registrar with a registry lock. A transfer takes days and can be refused within 60 days of registration or the last transfer (ICANN, December 2026) |
| Moving live | Copy every record (MX, TXT too), lower the NS TTL, keep both hosts identical: resolvers may keep the old `.com` referral for two days |
| Keep paying | A lapsed registration stops resolution, whatever the hosted zone holds |

## TTLs

| Topic | Remember |
|---|---|
| Who sets it | The zone's owner for its records; the parent for its referrals (`.com` 172,800 s, two days; the root list 518,400 s, six days). Resolvers keep each answer for its own TTL |
| Short vs long | Short: once a change reaches the name servers, the last old copy expires within one TTL at every resolver that respects it; more queries and bills, more lookup waits, failures sooner if DNS is down. Long: the reverse |
| Typical | ALB alias 60 (fixed); JioHotstar 60; a blog 1,800; Airbnb's CNAME 3,600 with 20 on the CDN's records; Stripe's NS 43,200; Hacker News 1 |
| Expiry | A copy's time runs out. Not eviction (full cache). DNS's only invalidation: no answer can be recalled early |
| Planned change | Lower the TTL one old TTL ahead, switch, raise it again, keep the old server for stragglers |
| Countdown | A resolver's answer shows what its copy has left; a full value means just fetched. A rise to less than the full value means another copy answered. One resolver address is many caches |
| The owner's value | Ask the domain's own name server (`dig @ns-… name`); its answer carries `aa` and the configured TTL |
| `dig` line | Name, TTL, class (IN), type, value. Read who answered first |
| `+trace` | Only the first block, from your resolver, can be a countdown. The parent's NS TTL and the zone's own NS TTL differ; RFC 2181 ranks the zone's own higher |
