---
title: "Go deeper"
order: 4
---

# Go deeper

## Tail latency

- [The Tail at Scale (Google)](https://research.google/pubs/the-tail-at-scale/): why a page that waits on many servers is slow far more often than any one server, and the techniques Google uses to cut the tail, such as hedged requests.
- [Histograms and summaries (Prometheus)](https://prometheus.io/docs/practices/histograms/): why percentiles from separate servers can't be averaged, and how latency buckets let you add them up instead.
- [Access logs for your Application Load Balancer (AWS)](https://docs.aws.amazon.com/elasticloadbalancing/latest/application/load-balancer-access-logs.html): what each log line records per request, including which server handled it and how long it took, the per-server view the ALB's metrics don't give.

## Route 53 and load balancers

- [How Elastic Load Balancing works (AWS)](https://docs.aws.amazon.com/elasticloadbalancing/latest/userguide/how-elastic-load-balancing-works.html): nodes per availability zone, the 60-second DNS record that follows them, and the cross-zone example where an even split across nodes is uneven across servers.
- [Choosing between alias and non-alias records (AWS)](https://docs.aws.amazon.com/Route53/latest/DeveloperGuide/resource-record-sets-choosing-alias-non-alias.html): the full comparison of alias records and CNAMEs, from the bare domain to query charges.
- [A case study in global fault isolation (AWS)](https://aws.amazon.com/blogs/architecture/a-case-study-in-global-fault-isolation/): why Route 53's four name servers sit under four TLDs, how stripes keep one failure from reaching all four, and what resolvers do with them.
- [Workload isolation using shuffle-sharding (AWS Builders' Library)](https://aws.amazon.com/builders-library/workload-isolation-using-shuffle-sharding/): how giving every zone its own four of 2,048 virtual name servers contains an attack on one customer.
- [Making Route 53 the DNS service for a domain that's in use (AWS)](https://docs.aws.amazon.com/Route53/latest/DeveloperGuide/migrate-dns-domain-in-use.html): the order of steps for moving live DNS to Route 53, built around the two-day `.com` referral.

## Anycast

- [Operation of anycast services, RFC 4786](https://www.rfc-editor.org/rfc/rfc4786.html): how operators run one address from many sites, and why balancing load between them is hard.
- [Architectural considerations of IP anycast, RFC 7094](https://www.rfc-editor.org/rfc/rfc7094.html): what route changes do to long connections, and when anycast fits.
- [root-servers.org](https://root-servers.org/): a live map of every root server instance and its operator.

## DNS caches and TTLs

- [Serving stale data, RFC 8767](https://www.rfc-editor.org/rfc/rfc8767.html): when a resolver may hand out an expired answer because the name servers don't reply.
- [Performance benefits (Google Public DNS)](https://developers.google.com/speed/public-dns/docs/performance): how one resolver address is many machines with separate caches, which is why `dig` shows different countdowns.
- [Selection and operation of secondary DNS servers, RFC 2182](https://www.rfc-editor.org/rfc/rfc2182.html): how many name servers a zone needs and why they belong on different networks.
- [Transfer Policy (ICANN)](https://www.icann.org/resources/pages/transfer-policy-2024-02-21-en): the rules for moving a domain between registrars, including the 60-day windows; check the current version before planning around a number.
