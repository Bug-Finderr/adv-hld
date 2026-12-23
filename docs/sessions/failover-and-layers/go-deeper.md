---
title: "Go deeper"
order: 4
---

# Go deeper

## Failover and routing policies

- [Summary of the Amazon S3 service disruption in us-east-1 (AWS, 2017)](https://aws.amazon.com/message/41926/): how one mistyped input in a routine command took S3 down across a whole region for hours, and the services that fell with it.
- [Disaster recovery options in the cloud (AWS)](https://docs.aws.amazon.com/whitepapers/latest/disaster-recovery-workloads-on-aws/disaster-recovery-options-in-the-cloud.html): backup and restore, pilot light, warm standby and multi-site active/active, with what each costs and how fast it recovers.
- [Static stability using Availability Zones (Amazon Builders' Library)](https://builder.aws.com/content/3K9SiqiJ369TGkkGzqPM95BuYWI/static-stability-using-availability-zones): why Amazon pays for spare capacity in every zone in advance, so losing one zone needs no new servers.
- [Implementing health checks (Amazon Builders' Library)](https://builder.aws.com/content/3Ev53O39izHCtWLzp4XU6t8PC1O/implementing-health-checks): shallow and deep checks, why balancers fail open, and how a health check can itself take down a whole fleet.
- [Values for failover alias records (Route 53)](https://docs.aws.amazon.com/Route53/latest/DeveloperGuide/resource-record-sets-values-failover-alias.html): the exact Evaluate Target Health rule for an ALB's target groups.
- [How health checks work in complex configurations (Route 53)](https://docs.aws.amazon.com/Route53/latest/DeveloperGuide/dns-failover-complex-configs.html): trees of latency, failover and weighted records, and how Route 53 backs out of a branch with nothing healthy.
- [Choosing a routing policy (Route 53)](https://docs.aws.amazon.com/Route53/latest/DeveloperGuide/routing-policy.html): every policy, including the multivalue, IP-based and AZ-affinity ones the class skipped.
- [Load balancer attributes (ALB)](https://docs.aws.amazon.com/elasticloadbalancing/latest/application/edit-load-balancer-attributes.html): the idle timeout and the HTTP client keepalive duration that decide how long old connections stay on a region.
- [Route 53 request routing for DynamoDB global tables (AWS)](https://docs.aws.amazon.com/prescriptive-guidance/latest/dynamodb-global-tables/route-53-request-routing.html): a short, practical warning that DNS caches at many levels, and not all of them let go on time.
- [Blue/green deployments with Route 53 (AWS)](https://docs.aws.amazon.com/whitepapers/latest/blue-green-deployments/update-dns-routing-with-amazon-route-53.html): moving traffic between environments by DNS weights, and why the rollback waits for caches.
- [How AWS Global Accelerator works](https://docs.aws.amazon.com/global-accelerator/latest/dg/introduction-how-it-works.html): two fixed anycast addresses in front of several regions, so a failover needs no new DNS answer.

## Balancers at every layer

- [How Elastic Load Balancing works (AWS)](https://docs.aws.amazon.com/elasticloadbalancing/latest/userguide/how-elastic-load-balancing-works.html): balancer nodes per zone, cross-zone load balancing with worked percentages, and how ALBs and NLBs pick a target.
- [NLB target groups (AWS)](https://docs.aws.amazon.com/elasticloadbalancing/latest/network/load-balancer-target-groups.html): how an NLB rewrites addresses, and when targets see the client's own address.
- [RFC 2991: Multipath issues in unicast and multicast next-hop selection](https://www.rfc-editor.org/rfc/rfc2991.html): why routers hash flows instead of spraying packets, and how many flows each method moves when a path comes or goes.
- [RFC 2992: Analysis of an equal-cost multi-path algorithm](https://www.rfc-editor.org/rfc/rfc2992.html): the hash-threshold method in detail.
- [Maglev: a fast and reliable software network load balancer (Google, NSDI 2016)](https://www.usenix.org/conference/nsdi16/technical-sessions/presentation/eisenbud): ECMP in front of a fleet of layer 4 balancers, connection tables, and the consistent hash that keeps connections alive when the fleet changes.
- [gRPC load balancing on Kubernetes without tears (Kubernetes blog)](https://kubernetes.io/blog/2018/11/07/grpc-load-balancing-on-kubernetes-without-tears/): what per-connection balancing does to long-lived HTTP/2 connections, and the layer 7 fix.
- [What is Envoy](https://www.envoyproxy.io/docs/envoy/latest/intro/what_is_envoy): one self-run proxy that works at layer 4 and layer 7.
