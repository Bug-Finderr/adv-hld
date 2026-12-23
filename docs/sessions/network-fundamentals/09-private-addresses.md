---
title: "Why is your laptop's IP not the one websites see?"

actors: [{id: laptop, label: "Laptop", icon: laptop}, {id: r1, label: "Router 1", icon: router}, app]
focus: r1
---

:::: beat
Try this on the device you are reading on. Find three numbers it was given when it joined the network: its IPv4 address, its subnet mask and its default gateway, the router it hands everything off-network to. Note too whether DHCP set them and when the lease expires, if shown. Skip any line full of colons; that is IPv6, covered at the end.

- **Windows:** run `ipconfig /all`. Read IPv4 Address, Subnet Mask and Default Gateway. The same block shows DHCP Enabled, DHCP Server, Lease Obtained and Lease Expires.
- **macOS:** System Settings, Wi-Fi, Details next to your network, then TCP/IP.
- **Linux:** `ip -4 addr` shows the address with the mask written as a length after it, such as `/24`; `ip route` shows the gateway on the `default via` line.
- **Phone:** Wi-Fi settings, then tap the network you are on.

Then search "what is my IP" in a browser and take the IPv4 result; if the site shows an address with colons, that is your IPv6 one. Keep what you find to yourself; nothing here needs it posted anywhere.

::: fig What the laptop in this session finds
| Where you look | What it shows |
|---|---|
| IPv4 address | 192.168.1.8 |
| Subnet mask | 255.255.255.0 |
| Default gateway | 192.168.1.1 (Router 1) |
| "What is my IP" search | 203.0.113.7 |
:::

::: predict
The laptop says one address and the website says another. Which one is wrong? And would a friend in your hostel, searching at the same moment, see a different public address from yours?
:::
::::

## Two kinds of address

:::: beat
Neither number is wrong. They answer different questions.

An IPv4 address is one 32-bit number, written as four 8-bit parts (octets) like 192.168.1.8. A **public address** is one that routers across the internet can reach. Public addresses are handed out in coordinated blocks, through regional registries to ISPs and organisations, so that no two networks are given the same one. If they were, as the lecturer put it, your request meant for Amazon could land on some other server.

A **private address** comes from three ranges that [RFC 1918](https://www.rfc-editor.org/rfc/rfc1918.html) sets aside: 10.0.0.0/8, 172.16.0.0/12 and 192.168.0.0/16. Any network may use them, so they repeat: the class's board put 192.168.1.8 on two separate networks at once. ISPs filter out routes to these ranges, so a private address means nothing on the public internet.

::: fig
<Board src="/boards/L01/same-private-ip.jpg" at="2:44:10" caption="Two separate networks, each with a device at 192.168.1.8. They never clash, because each address only means something behind its own router. DHCP, written beside the left network's router, is what handed them out." />
:::
::::

:::: beat
When the laptop talks to a website, Router 1 replaces the private source address with its own public one, 203.0.113.7, on the way out, and puts it back on the replies. So over IPv4, every website sees 203.0.113.7, for you and for everyone else in the hostel: your friend's search shows the same number. How Router 1 keeps everyone's replies apart is [How does a whole hostel share one public IP?](/sessions/network-fundamentals/10-sharing-one-ip)

::: fig
```seq
laptop -> r1: from 192.168.1.8
r1 -> app: from 203.0.113.7
app --> r1: you are 203.0.113.7
r1 --> laptop: you are 203.0.113.7
note laptop,r1: laptop still says 192.168.1.8
```
:::

Private ranges exist for two reasons RFC 1918 gives. IPv4 has about 4.3 billion addresses, fewer than the devices that want one. And many machines, like an airport's departure screens, never need to be reached from outside.
::::

> A private address only has to be unique inside its own network; everything outside sees the router's public address instead.

::: fold Is a public address always one machine? | anycast
No. Public addresses are coordinated, but not one per machine. One public address can stand for a whole hostel behind Router 1, or for many sites at once: with **anycast**, a service announces one address from many cities and routing delivers each packet to one of them ([RFC 4786](https://www.rfc-editor.org/rfc/rfc4786.html#section-2)). The lecturer said public addresses have to be unique, which is true of how they are assigned, not of how many machines answer to one. [How can one IP address answer from a hundred cities?](/sessions/dns-load-balancing/05-anycast-routing) covers anycast in full.
:::

## Reading an address you didn't expect

:::: beat
When the class tried this, most students read 192.168, one read 10.57 and one read an address starting with 100. The lecturer's first question was the right one: are you on your own hotspot or on the Wi-Fi? An address belongs to one interface on one device, so first be sure which one you read. A laptop on a phone's hotspot sits on the phone's small network, not the hostel's, and a VPN app usually adds an interface with its own address.

Then compare the address with the ranges, not with its first number.

::: fig Which range is it in?
| Range | What it is | What it tells you |
|---|---|---|
| 10.0.0.0/8, 172.16.0.0/12, 192.168.0.0/16 | Private | Normal behind a home, hostel or office router |
| 100.64.0.0 to 100.127.255.255 (100.64.0.0/10) | Shared address space | Set aside for ISPs that put customers behind their own NAT; some VPNs use it too |
| 169.254.0.0/16 | Link-local | Usually no DHCP server answered, so the device picked its own; routers never forward it |
| Most others | Public | Routable on the internet; compare it with your "what is my IP" result |
:::
::::

A first number of 100 does not settle it. 100.20.5.9 is ordinary public space; only a second number from 64 to 127 puts it in the shared block ([RFC 6598](https://www.rfc-editor.org/rfc/rfc6598.html)). That block exists for **carrier-grade NAT**, where the ISP puts many customers behind one more translating router of its own, so a home router's outside address or a phone's mobile-data address can fall in it. On a laptop, a VPN is a common cause: [Tailscale](https://tailscale.com/kb/1015/100.x-addresses) numbers devices from 100.64.0.0/10 by default. The lecturer called the student's address shared space and then suspected a DHCP fault; from "starts with 100" alone, neither can be confirmed.

## Who hands out the address: DHCP

:::: beat
Nobody typed 192.168.1.8 into the laptop. When it joined the Wi-Fi it asked for an address with **DHCP**, the Dynamic Host Configuration Protocol. In a home or hostel the router usually runs the DHCP server; a campus often runs a separate one. The class left DHCP's details as reading. Four messages get the laptop going, and the answer carries more than an address.

::: fig
```seq
laptop -> r1: anyone? (broadcast)
r1 --> laptop: offer 192.168.1.8
laptop -> r1: request 192.168.1.8
r1 --> laptop: yes: 24 h, mask, gateway, DNS
gap
laptop -> r1: at 12 h: renew?
r1 --> laptop: another 24 h
```
:::

- **What it hands out:** the address, the subnet mask, the default gateway (Router 1 at 192.168.1.1), DNS servers, and a **lease**, the time the address stays the laptop's. The 24 hours here is an example; each network sets its own.
- **Renewal:** by default the laptop asks the same server to extend the lease halfway through and, if that fails, asks any server at seven-eighths ([RFC 2131 §4.4.5](https://www.rfc-editor.org/rfc/rfc2131.html#section-4.4.5)). That is why a device usually keeps the same private address on the same network. Rejoin later and the server tries to hand back the old address if it is still free. Join another network and you usually get a different one, though nothing stops both networks from giving out .8.
- **If the server stops answering:** the lease stays valid until it expires, so nothing breaks at first. At expiry the device must stop using the address. (A server that answers no ends the lease at once.)
- **If nobody answers at all:** many devices then give themselves a 169.254 address, which reaches only devices on the same link and has no gateway, so no IPv4 internet. Behaviour varies by system ([RFC 3927](https://www.rfc-editor.org/rfc/rfc3927.html)).
- **If the pool is full:** a /24 has 254 usable addresses (counted below) and Router 1 keeps one, so at most 253 are left to lease; many routers lease fewer. Once every one is leased, the next phone that joins gets no offer and no IPv4 address until a lease frees up, as the lecturer said.
::::

::: fold Who picks the range and the mask? | router settings, ISP
Whoever runs the router picks the private range and the mask. Home routers ship with a default such as 192.168.1.0/24, with themselves at .1, and their settings page can change it. The ISP usually sets only the router's outside address. The lecturer said the ISP sets the mask and every router sits at 192.168.1.1. Neither is a rule: 192.168.1.1 is a common default, and the student on 10.57 was on a network whose router can't have that address.
:::

## Network part and host part

:::: beat
An address holds two things, as the lecturer wrote on the board: which network, and which device on it. The **subnet mask** says where the split falls. In binary a mask is a run of ones, then zeros. The ones mark the **network part**, shared by every device on the network; the zeros mark the **host part**, which differs per device. 255.255.255.0 is 24 ones then 8 zeros, so it is also written **/24**.

To get the network from an address, AND it with the mask bit by bit: a 1 in the mask keeps the address bit, a 0 clears it. Here is 192.168.1.8 AND 255.255.255.0:

```text
IP    11000000.10101000.00000001.00001000
mask  11111111.11111111.11111111.00000000
AND   11000000.10101000.00000001.00000000
```

So the laptop is on network 192.168.1.0/24. Bring a phone onto the same Wi-Fi, as the lecturer suggested, and it gets 192.168.1.something: the first three octets stay, the last one changes.

Two addresses are on the same network when they AND to the same result. Router 1's 192.168.1.1 does, so the laptop reaches it directly. The server's 198.51.100.10 gives 198.51.100.0, so the laptop hands those packets to its gateway. How it then finds the gateway's hardware address is in [Why does the MAC address change at every hop?](/sessions/network-fundamentals/07-mac-per-hop)

::: fig
<Board src="/boards/L01/mask-bits.jpg" at="2:51:40" caption="An address is the device's own part plus the network's part. The mask 255.255.255.0 is 24 ones (highlighted) and 8 zeros; the router sits at 192.168.1.1; 256 - 2 = 254. The two reserved addresses are the network and broadcast addresses, not the router and broadcast." />
:::

Eight host bits give 2⁸ = 256 addresses, 192.168.1.0 to 192.168.1.255. Two are reserved. The all-zeros one, 192.168.1.0, names the network itself. The all-ones one, 192.168.1.255, is the **broadcast address**, which reaches every device on the network. That leaves **254** for devices, and Router 1 uses one of them. The lecturer reached 254 by setting aside the broadcast address and the router; the count is right, but the second reserved address is the network address. Links between exactly two routers can use a /31, with no reserved addresses ([RFC 3021](https://www.rfc-editor.org/rfc/rfc3021.html#section-2.1)); the count here is for ordinary networks.
::::

## Sizing a home and a campus

:::: beat
The lecturer compared a home with 10 to 12 devices to a university with 1,000 to 10,000. Usable addresses are 2^h - 2, where h is the number of host bits, so pick the smallest h that fits every device plus the router. A home needs at most 13: 2⁴ - 2 = 14 fits, so 4 bits. 2⁹ - 2 = 510 is too few for 1,000, so 10 bits. 2¹³ - 2 = 8,190 is too few for 10,000, so 14 bits. The mask is then 32 - h ones.

::: fig The smallest network that fits
```strip
[Home, 10 to 12] 4 host bits | /28 | 255.255.255.240 | *14 usable
[Campus, 1,000] 10 host bits | /22 | 255.255.252.0 | *1,022 usable
[Campus, 10,000] 14 host bits | /18 | 255.255.192.0 | *16,382 usable
```
:::

Homes rarely bother with the smallest fit. Private addresses cost nothing, so home routers ship with a /24 and its 254 addresses, room for every guest's phone. For the campus, a /22 such as 10.20.0.0/22 runs from 10.20.0.0 to 10.20.3.255. The host part now spills into the third octet, so only the block's first and last addresses are reserved: 10.20.1.0 and 10.20.2.255 are ordinary device addresses.

In practice a campus rarely puts 10,000 devices on one network, since every broadcast would reach all of them. It cuts its range into smaller networks, per building or floor, each with its own mask and gateway. That cutting is **subnetting**, which the class set as homework. The arithmetic is the same AND and the same count, done once per piece.
::::

**Back to your own numbers.** AND your address with your mask: that is your network, and your gateway normally sits inside it. Would a classmate's phone on the same Wi-Fi be local to you? Would the server this page came from? Then read your lease times: when will your device first ask to renew, and what changes for you if the router is off at that moment?

::: fold Why IPv6 exists, and the class's homework | 128 bits, no NAT, homework
The class set this as homework: ARP (in [Why does the MAC address change at every hop?](/sessions/network-fundamentals/07-mac-per-hop)), NAT and PAT (in [How does a whole hostel share one public IP?](/sessions/network-fundamentals/10-sharing-one-ip)), DHCP and what happens when it fails, subnetting, and why IPv6 exists. The lecturer said class would not cover them again. The first four are in these units; IPv6 is here.

IPv4's 32 bits give about 4.3 billion addresses. IANA, which hands blocks to the regional registries, gave out its last free ones on [3 February 2011](https://www.nro.net/ipv4-free-pool-depleted/). Private addresses and NAT have stretched IPv4 since; IPv6 is the long-term fix.

- **Addresses:** 128 bits, written as eight groups of hex digits with a run of zero groups shortened to `::`, like `2001:db8::8` (2001:db8:: is set aside for examples). Each local network usually gets a /64: 64 bits of host part.
- **Getting one:** devices usually build their own address from the prefix the router advertises ([RFC 4862](https://www.rfc-editor.org/rfc/rfc4862.html)); DHCPv6 exists too.
- **No NAT needed:** with this many addresses every device can have a public one. A firewall on the router still decides what may come in.
- **Other changes:** Neighbor Discovery replaces ARP ([RFC 4861](https://www.rfc-editor.org/rfc/rfc4861.html)), multicast replaces broadcast, and routers never fragment packets ([RFC 8200](https://www.rfc-editor.org/rfc/rfc8200.html)).
- **Both at once:** many networks run IPv4 and IPv6 side by side, one reason your settings may list both, and why the lecturer asked for the IPv4 one.
:::

::: check Your laptop shows 169.254.37.10, mask 255.255.0.0 and no default gateway. What happened, and what would you try?
Most likely no DHCP server answered, so the laptop gave itself a link-local address. That reaches devices on the same link only, and with no gateway nothing reaches the internet over IPv4. Ask for a fresh lease: `ipconfig /renew` on Windows, Renew DHCP Lease in macOS's TCP/IP settings, or leave and rejoin the network. If others on the same Wi-Fi get addresses and you don't, the router's pool may be full or your device blocked.
:::

::: check A campus network is 172.16.16.0 with mask 255.255.240.0. Are 172.16.31.200 and 172.16.32.5 on it, and how many usable addresses does it have?
240 is 11110000, so the AND keeps the top 4 bits of the third octet. 31 is 00011111, which becomes 00010000, or 16: 172.16.31.200 ANDs to 172.16.16.0 and is on the network. 32 is 00100000 and stays 32: 172.16.32.5 ANDs to 172.16.32.0, a different network. The mask has 20 ones, leaving 12 host bits: 2¹² - 2 = 4,094 usable addresses, from 172.16.16.1 to 172.16.31.254. The router takes one, so 4,093 are left for other devices.
:::

::: check A friend's laptop is 192.168.1.20 on her hostel's Wi-Fi, across town. You send a packet to 192.168.1.20 from yours. Where does it go?
It never leaves your hostel. Your laptop ANDs 192.168.1.20 with its mask, gets 192.168.1.0, its own network, and looks for .20 on the hostel Wi-Fi. If a device in your hostel has .20, such as the printer in [Why does the MAC address change at every hop?](/sessions/network-fundamentals/07-mac-per-hop), it gets the packet; if not, the packet goes nowhere. Even a packet handed to a router would stop at the ISP, which carries no routes to private ranges. Reaching her laptop takes her router's public address and a rule on her router that lets the connection in.
:::
