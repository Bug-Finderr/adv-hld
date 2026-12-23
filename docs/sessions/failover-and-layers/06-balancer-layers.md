---
title: "What can a balancer see at each layer?"

actors: [phone, {id: home, label: "Home router", icon: router}, {id: r1, label: "Router 1", icon: router}, {id: nlb, label: "NLB", icon: lb}, {id: alb, label: "ALB", icon: lb}, {id: ba, label: "Backend A", icon: app}]
---

:::: beat
A shopper at home searches the store for a jacket. Her phone sends `GET /search` over HTTPS to `api.example.com`, which DNS has already turned into the address 198.51.100.10. On the way, the bytes cross her home Wi-Fi router, her ISP's routers, AWS's edge routers and, inside the AWS region, one or two load balancers, before Backend A, one of the search servers, answers. The two AWS balancers that matter here are the Network Load Balancer (NLB) and the Application Load Balancer (ALB). Several of those boxes could spread traffic, and each sees a different amount of the request.

::: fig
```seq
phone -> home: encrypted bytes to 198.51.100.10:443
home -> r1: the one cable to the ISP
r1 -> r1: pick one of several fibre paths
r1 -> nlb: arrive in the AWS region
note nlb: only if you add one
nlb -> alb: same bytes, same connection
alb -> ba: GET /search
```
:::

::: predict
Of the home router, the ISP's and AWS's routers, an NLB and an ALB, which could send `/search` to the search servers and `/orders` to the orders servers? What would each of the others need to see first?
:::
::::

## Only three layers matter here

The **OSI model** splits networking into seven layers, each with one job; [What is the journey of a request from your laptop to a server?](/sessions/network-fundamentals/03-request-journey) walks all seven. The lecturer called it a theoretical model, since practice is messier, and said only three matter for load balancing:

- **Layer 3 (L3)**, the network layer: IP addresses, and routers moving **packets**. A packet is one of the small pieces a request is cut into: a header saying where it comes from and where it's going, plus a payload carrying a slice of the data.
- **Layer 4 (L4)**, the transport layer: TCP and UDP, with port numbers. TCP also sets up connections; UDP just sends.
- **Layer 7 (L7)**, the application layer: HTTP requests, with their paths, headers and cookies.

Layer 7 balancers are the ones software engineers deal with most, the lecturer said. Layer 3 is the one they almost never touch.

## The sealed envelope

:::: beat
The class's picture is a sealed courier envelope, the kind a passport arrives in.

- **L3 is the postman.** He reads only the street address on the outside, the source and destination IP addresses, and moves the envelope on.
- **L4 adds the phone extension.** It reads the address plus the port: 443 for HTTPS. It can tell which envelopes belong to one ongoing TCP connection, but the letter stays sealed: the HTTP request inside is encrypted by **TLS**, the encryption behind HTTPS. It can't tell a search from an order.
- **L7 opens the envelope.** It ends the TLS connection itself, which is called **TLS termination** (the balancer holds the site's certificate and decrypts), then reads the letter: method, path, headers, cookies. It can send `GET /search` and `GET /orders` to different servers, and do work such as checking who the user is.

::: fig What each layer reads
```strip
[L3] *source IP | *destination IP | ~port | ~sealed letter
[L4] *source IP | *destination IP | *port 443 | ~sealed letter
[L7] *IP | *port | *GET /search | *headers | *cookies
> lit: what the layer reads; faded: what it can't. Only L7 opens the letter
```
:::
::::

> A balancer can only decide with what its layer lets it read.

The lecturer's version: "they are limited by the information they have at that layer". So of the boxes in the opening, only the ALB can split `/search` from `/orders`.

Two refinements keep the picture honest.

- **Decrypting is not reading.** The **NLB** is AWS's layer 4 balancer, named "network" though layer 4 is the transport layer. With a TCP listener it passes encrypted bytes straight through. With a TLS listener it ends TLS itself, yet it still never reads HTTP. So the line between L4 and L7 is whether the choice uses the request, not whether the bytes are encrypted. The class's "stays sealed" at L4 is the TCP-listener case; the fold in [What is the journey of a request from your laptop to a server?](/sessions/network-fundamentals/03-request-journey) has the details.
- **Routers peek at ports.** To spread traffic, routers read port numbers too, which bends the L3 rule. [How do routers share traffic across equal paths?](/sessions/failover-and-layers/07-ecmp-paths) explains why.

## Where each layer lives

:::: beat
The lecturer then followed the packets from left to right across one board.

**At home, there is nothing to balance.** The home Wi-Fi router has one line out to the ISP, a JioFiber or Airtel connection. With one path, there is no choice to make.

**In the ISP and at AWS's edge, layer 3.** In the ISP's core network, and at the routers where traffic enters AWS's data centres, several parallel high-speed fibre paths lead toward the same address. Routers spread connections across equally good paths with **ECMP**, equal-cost multipath, keeping each connection on one path so its packets stay in order. ISP and AWS network engineers run this; you never configure it. The lecturer: treat the whole layer as a black box. [How do routers share traffic across equal paths?](/sessions/failover-and-layers/07-ecmp-paths) opens it.

**Inside your region, your choice.** Packets then reach your **VPC** (virtual private cloud: your own private network inside an AWS region). There you pick an NLB at layer 4, an ALB at layer 7, or both, and set them up yourself in the AWS console or with infrastructure-as-code tools such as Terraform or CDK.

::: fig
<Board src="/boards/L09/layers-map.jpg" at="1:24:10" caption="Where L3, L4 and L7 live: the user's network with one cable out; the layer 3 black box of ISP and AWS edge routers running ECMP over fibre paths A and B; inside the region, an NLB, an ALB or both in front of Backends A, B and C. The bottom line is the sealed envelope rule. Open the image full size to read it." />
:::
::::

:::: beat
Zoom into the region. Behind the balancer sits the search **target group**, the set of servers behind one service: Backends A, B and C at 10.0.1.11, 10.0.2.12 and 10.0.3.13, each on port 8443. An ALB **listener rule** matches the request's path and picks the group; the orders service has its own.

The two balancers pick at different moments. An NLB picks a backend when a connection opens, and every byte on that connection goes there: [Why does a layer 4 balancer send all 20 searches to one server?](/sessions/failover-and-layers/08-per-connection) An ALB picks for every request, even when several share one connection: [How does a layer 7 balancer split one connection's requests?](/sessions/failover-and-layers/09-per-request)

The board's default holds: for an HTTPS API, start with an ALB alone. An NLB earns its place for protocols other than HTTP, or for fixed addresses a partner's firewall can allow; the next session weighs that choice in [Does your API need a layer 4 or a layer 7 balancer?](/sessions/uneven-load-lab/01-layer-4-or-7)

::: fig
<Board src="/boards/L09/region-balancers.jpg" at="1:29:20" caption="Inside the region: the NLB picks one backend for a whole TCP connection; the ALB opens the envelope and picks a backend per HTTP request. Backends A, B and C on port 8443. The default: an ALB alone for HTTPS APIs; add an NLB only for raw TCP or UDP, or fixed static IPs." />
:::
::::

## Who configures what

:::: beat
The class ended with a table of who runs each layer and what it can read. Here is its start; [Why can load still be uneven at every layer?](/sessions/failover-and-layers/10-still-uneven) adds the unit each layer balances and why load can still be uneven.

DNS sits in the table too, because Route 53 chooses which balancer's address a shopper gets before her first packet heads for a balancer.

::: fig Who configures each layer
| Layer | Who configures it | What it can read |
|---|---|---|
| DNS (Route&nbsp;53) | You, in your hosted zone | The name asked for, and the resolver's address |
| Home router | Whoever installed it | Nothing to balance: one cable |
| Layer 3 (ISP and AWS edge routers, ECMP) | Network engineers | IP addresses, plus ports to hash |
| Layer 4 (NLB) | You | Addresses, ports, connections |
| Layer 7 (ALB) | You | The whole HTTP request |
:::
::::

## Running your own balancer

:::: beat
Off AWS, or when you want full control, you run the same layers yourself. Each of these is a **reverse proxy** or works like one: a server that takes clients' traffic and passes it on to one of the servers behind it.

::: fig Self-run equivalents
| Layer | On AWS | Run it yourself |
|---|---|---|
| L4 | NLB | Linux IPVS, HAProxy in TCP mode, NGINX's stream module, Envoy |
| L7 | ALB | Envoy, HAProxy in HTTP mode, NGINX as an HTTP reverse proxy |
:::

IPVS does "transport-layer load balancing inside the Linux kernel" ([LVS project](http://www.linuxvirtualserver.org/software/ipvs.html)). NGINX's [stream module](https://nginx.org/en/docs/stream/ngx_stream_proxy_module.html) proxies TCP and UDP, while its usual HTTP proxying reads each request. Envoy appears in both rows: at its core it is an L3/L4 proxy, with HTTP routing built on top ([Envoy](https://www.envoyproxy.io/docs/envoy/latest/intro/what_is_envoy)).

The course's lab repo builds an L7 reverse proxy in Go; the lecturer said layer 4 is optional in this module. [What does an L7 proxy do with every request?](/sessions/uneven-load-lab/08-inside-the-proxy) covers what such a proxy does.
::::

::: fold Is there a layer 3 balancer you can buy? | AWS Gateway Load Balancer
Yes, but not for this job. AWS's [Gateway Load Balancer](https://docs.aws.amazon.com/elasticloadbalancing/latest/gateway/introduction.html) works at layer 3: it takes every IP packet on every port and spreads flows across a fleet of virtual appliances such as firewalls and intrusion detection systems, keeping each flow on one appliance. It sits in front of security appliances, not web servers, so for spreading searches across backends the choice stays between layer 4 and layer 7.
:::

::: check A teammate wants an NLB with a TLS listener to send `/orders` to the orders servers and `/search` to the search servers. It decrypts the traffic, so why can't it?
Routing by path needs reading each HTTP request, and an NLB never does, even after it ends TLS: it picks a target per connection and forwards the bytes. Several requests can also share one connection, so a per-connection choice can't split them anyway. An ALB's listener rules do this job.
:::

::: check Your home has two broadband lines from different ISPs, and a router that can use both. Does that put a balancer at the home layer, and what can it spread?
It can, if the router is set to balance rather than only to fail over. It spreads connections, not packets: each line gives your home a different public address, so an ordinary TCP connection that switched lines mid-way would arrive from a new address and break. (Paid bonding services get around this by tunnelling both lines to one server elsewhere, and QUIC, the transport under HTTP/3, can move a connection between addresses, but an ordinary router can't count on either.) The class's point holds for the usual home with one cable.
:::

::: check The shopper's app talks HTTPS to an ALB alone. Which of these can read the path `/search`: the home router, the ISP's ECMP routers, the ALB, Backend A?
Only the ALB and Backend A. The home router and the ISP's routers see addresses and ports, but the request inside stays encrypted. The ALB ends TLS and reads the request, then sends it on over its own connection, so Backend A receives the request too.
:::
