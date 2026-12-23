---
title: "What address should a partner's firewall allow?"

actors: [{id: dns, label: "Resolver", icon: dns}, {id: p1, label: "Partner 1", icon: user}, {id: fw, label: "Firewall", icon: router}, {id: nlb, label: "NLB", icon: lb}, {id: alb, label: "ALB", icon: lb}, {id: o1, label: "Orders 1", icon: app}]
focus: nlb
---

:::: beat
A delivery company wants to call the shop's API, `api.example.com/orders`, to fetch the orders it should deliver. A bank integrating a payment API would be in the same spot. Its servers sit behind a strict corporate firewall that allows outbound connections only to IP addresses on a pre-approved list. There are a lot of bad actors on the internet, and this is how its security team keeps its servers from talking to them.

The company's engineer runs `dig api.example.com`, a command that asks DNS for a name's addresses, gets the two addresses of the shop's ALB, 203.0.113.11 and 203.0.113.12, and adds both to the list. Every call works. The integration ships.

::: fig
```seq
p1 -> dns: api.example.com?
dns --> p1: 203.0.113.11, 203.0.113.12
note fw: allow list: .11 and .12
p1 -> fw: connect 203.0.113.11:443
ok fw: on the list
fw -> alb: connection passes
alb -> o1: GET /orders
```
:::

::: predict
Nothing changes on either side, yet one night during a big sale some of the partner's calls start failing. What broke?
:::
::::

## The ALB's addresses move

:::: beat
An ALB (AWS's Application Load Balancer, which picks a server for every request) is not one machine with one address. It is a set of nodes, and AWS adds and replaces them as traffic changes, then updates the DNS answer for the ALB's name, which carries a 60-second TTL (resolvers may reuse an answer for 60 seconds before asking again). [How do you point a name at a balancer whose IPs keep changing?](/sessions/dns-load-balancing/06-alias-records) covers how your own DNS name follows those changes.

Your DNS follows. The partner's firewall doesn't. On sale night, traffic surges and AWS grows the ALB from two nodes to four; the class's board drew LB1 and LB2 becoming LB1 to LB4. The new nodes come with new addresses. The next time the partner's app looks up `api.example.com`, the answer may hold 203.0.113.13, and the firewall drops the connection.

::: fig
```seq
note alb: sale night: 2 nodes become 4
p1 -> dns: api.example.com?
dns --> p1: 203.0.113.13, 203.0.113.14
p1 -x fw: connect 203.0.113.13:443
bad fw: not on the list
```
:::

The failures come and go, which makes them miserable to debug. Some lookups still return the old addresses, so some calls work. The partner sees their own firewall blocking traffic, and, as the lecturer warned, it tends to break in the middle of the night. Nothing on your side looks wrong: your ALB is healthy and serving everyone else.
::::

## Why the firewall can't just allow the name

The obvious fix is to allow `api.example.com` instead of addresses. A classic firewall can't, because of what a packet carries.

:::: beat
The partner's app looks the name up once. After that, the IP and TCP headers of every packet it sends name the destination only by its IP address and port 443. The string `api.example.com` appears in neither header ([How does a packet find a server it has never heard of?](/sessions/network-fundamentals/06-hop-by-hop) shows what an IP header holds).

::: fig What a classic firewall reads
```strip
[IP header] from 192.0.2.50 | to 203.0.113.13
[TCP header] from port 51834 | to port 443
[payload] ~TLS data
> the name api.example.com is in none of the fields a layer 3 or 4 rule checks
```
:::
::::

Firewalls that work at layers 3 and 4, such as Linux iptables, classic hardware firewalls and AWS security groups, match on those headers. A rule names an address or a **CIDR** block: an address prefix written with its length, such as 198.51.100.0/24, where the first 24 bits are fixed, covering the 256 addresses 198.51.100.0 to 198.51.100.255. An AWS security group rule takes an address range, a prefix list or another security group, never a domain name. iptables accepts a name, but looks it up once when the rule is added and stores the addresses, so the rule never follows a change. These firewalls check millions of packets a second; stopping each one to run a DNS lookup would make the firewall the bottleneck, as the lecturer put it.

Some newer firewalls can match the name itself; the fold at the end of this unit shows how. The partner's firewall uses classic rules with a fixed list, and it is their security team's choice, not yours.

> A fixed list of allowed addresses needs addresses that never change, and an ALB doesn't have them.

## An NLB keeps its addresses

:::: beat
An NLB (AWS's Network Load Balancer, which picks a server per connection and never reads requests) has what the ALB lacks. One NLB has a node in each **availability zone** it uses (an availability zone is one or more data centres in an AWS region with their own power and network), and each node keeps one fixed IPv4 address for as long as that zone stays enabled. An internet-facing NLB can also use **Elastic IP addresses**, public addresses you allocate in your own AWS account, so you keep them even if you remove a zone or rebuild the NLB.

So the class put an NLB in front of the ALB:

1. Route 53, AWS's DNS service, points `api.example.com` at the NLB, so lookups return the NLB's two addresses: 198.51.100.10 in one availability zone and 198.51.100.20 in the other.
2. The ALB is registered as the NLB's target by its ARN, the ALB's permanent AWS resource name, not by its addresses. It sits in a **target group** (the set of servers a balancer forwards to) of type `alb`. The NLB's **listener**, the port and protocol it accepts connections on, is TCP on port 443, the same port as the ALB's HTTPS listener. AWS [allows only a TCP listener](https://docs.aws.amazon.com/elasticloadbalancing/latest/network/application-load-balancer-target.html) here, so the NLB passes the encrypted bytes through untouched.
3. The ALB still ends TLS, so it holds the certificate that proves to the partner it really is `api.example.com`. It reads each request and routes `/orders` and `/search` as before.
4. AWS keeps the NLB pointed at the ALB's current nodes. The ALB can grow, shrink and replace nodes all sale night; the partner never sees it.

::: fig
```seq
p1 -> dns: api.example.com?
dns --> p1: 198.51.100.10, 198.51.100.20
p1 -> fw: connect 198.51.100.10:443
ok fw: on the list
fw -> nlb: TCP connection
nlb -> alb: same bytes, untouched
note alb: ends TLS, reads /orders
alb -> o1: GET /orders
```
:::
::::

:::: beat
The partner allow-lists two addresses, once. (Both come from 198.51.100.0/24, a block RFC 5737 reserves for examples.) Your servers still see the partner's address: the NLB keeps it as the source, and the ALB adds it to the `X-Forwarded-For` header. An address alone doesn't prove who is calling, so still check the partner's credentials on every call.

::: fig
<Board src="/boards/L10/partner-firewall.jpg" at="0:37:20" caption="The delivery company's strict firewall and its pre-approved list; the ALB's nodes LB1 and LB2, with a new node cut off above them; api.example.com now pointing at an NLB in each availability zone, in front of the ALB." />
:::

One thing still changes the addresses: you. Enabling a third availability zone on the NLB adds a third node with a third address, and once that zone is serving, DNS answers start including it. The lecturer's advice: this is rare, but tell the partner first, and wait until the new address is on their list before traffic can use it. With Elastic IPs that is easy to plan: allocate the address, send it, and enable the zone with it once the partner confirms. Otherwise the intermittent failures are back, this time caused by you.
::::

## Add a balancer only when you need it

:::: beat
The lecturer's rule of thumb: this setup is uncommon, and you shouldn't add an NLB unless you need one of its features. Chaining the two means:

- **Two bills.** Each balancer charges by the hour and for the traffic it handles.
- **An extra hop.** Every connection passes through one more machine on its way in.
- **Two sets of health checks and timeouts to debug.** When a call fails, either balancer may be the one that gave up.

If the partner's firewall can allow a domain, skip all of it and keep the ALB alone.

The class mentioned other fixes and skipped them. Two worth knowing:

- **AWS Global Accelerator** gives you [two static IPv4 addresses](https://docs.aws.amazon.com/global-accelerator/latest/dg/introduction-how-it-works.html) in front of an ALB, an NLB or servers, in one region or several. They are anycast: AWS announces the same two addresses from its edge locations, and each partner's traffic enters at the nearest one ([How can one IP address answer from a hundred cities?](/sessions/dns-load-balancing/05-anycast-routing) explains anycast). The partner allows two addresses that never change.
- **An ALB with its own address pool.** Since March 2025 an ALB can draw its public addresses from a pool you manage in Amazon VPC IPAM, such as one contiguous block, so the partner allows a single CIDR. AWS's [announcement](https://aws.amazon.com/about-aws/whats-new/2025/03/application-load-balancer-integration-vpc-ipam) says the ALB switches to AWS-managed addresses when the pool runs out, so a pool that is too small breaks the allow list during the very scale-up you planned for.

::: fig Four ways to answer the partner
| Option | Partner allows | Catch |
|---|---|---|
| ALB alone | Its current addresses | Breaks when nodes change |
| NLB in front of the ALB | One address per availability zone | Two balancers, a new address per new zone |
| Global Accelerator in front | Two anycast addresses | Another service to run and pay for |
| ALB with an IPAM pool | One CIDR block | Falls back to AWS addresses if the pool runs dry |
:::
::::

::: fold If the partner can allow a domain | SNI, Host, ALB alone
Some firewalls read the name the client states in the traffic itself. For HTTPS that is the TLS **SNI** (Server Name Indication): the server name a client usually sends unencrypted at the very start of the TLS handshake, before any encryption begins. For plain HTTP it is the `Host` header. AWS Network Firewall's [domain lists](https://docs.aws.amazon.com/network-firewall/latest/developerguide/stateful-rule-groups-domain-names.html) work this way. Other firewalls resolve the name on a schedule and update their address rules, which lags behind a fast change: for a while after each change, the app gets an address the firewall doesn't know yet.

With a firewall that reads the SNI, the partner allows `api.example.com` and you keep the ALB alone; its nodes can change freely, as the lecturer said. One caveat for the partner's side: the SNI is whatever the client claims, so a careful firewall also checks that the destination address really was resolved for that name. AWS Network Firewall can combine both checks.
:::

::: check A partner allows 198.51.100.10 and 198.51.100.20. On Monday you enable a third availability zone on the NLB without telling them. What do they see, and what should the order of steps have been?
Some of their connections start failing and others keep working: DNS answers now include the third address, and connections to it are dropped by their firewall. It looks random to them. The right order: allocate an Elastic IP for the new zone, send it to the partner, wait until it is on their list, then enable the zone with that address.
:::

::: check The partner's engineer asks why they can't put `api.example.com` in their firewall rule instead of addresses. What do you tell them?
Their firewall decides per packet, and a packet's IP and TCP headers name the destination only by address and port 443; the name was used once, in the DNS lookup before the connection. A firewall that reads the TLS SNI could match the name, and if theirs can, the ALB alone is enough. One that re-resolves names on a schedule follows the changes late, so calls can still fail for a while after each change. A classic firewall with a fixed list needs addresses that don't change.
:::

::: check In the NLB-in-front-of-ALB setup, which balancer holds the TLS certificate, and which one can see that the call is for `/orders`?
The ALB holds the certificate and ends TLS, so only the ALB can read the path and route `/orders`. The NLB's listener is plain TCP: it sees addresses and ports and passes the encrypted bytes through without reading them. That is why the setup keeps per-request routing while giving the partner fixed addresses.
:::
