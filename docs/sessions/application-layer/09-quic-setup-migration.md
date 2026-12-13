---
title: "How does QUIC start faster and survive a network switch?"

actors: [phone, app]
focus: phone
---

:::: beat
You start a YouTube video at home and walk out of the door. Two things cost you time. Before the phone can ask for anything, it has to set up a connection and agree on encryption keys, and every step of that is a round trip. Then, at the gate, the phone loses your Wi-Fi and switches to mobile data, which gives it a new IP address.

Here is the start over HTTP/2 on TCP with a full TLS 1.3 handshake, using the 100 ms round trip (50 ms each way) of the HTTP units.

::: fig
```seq
phone -> app: SYN
app --> phone: SYN-ACK
phone -> app: ACK + TLS ClientHello
app --> phone: TLS ServerHello ... Finished
phone -> app: TLS Finished + first request
app --> phone: first bytes of the response
note phone,app: 300 ms before the first byte
```
:::

::: predict
Count the round trips before the first byte. The request and its answer need one whatever you do. If you designed a new protocol, which of the setup round trips could you remove, and what would the phone need to know in advance to remove them all?
:::
::::

## Where the round trips go

TCP and TLS were designed separately, so they run one after the other. TCP's handshake costs one round trip and a full TLS 1.3 handshake one more to agree on keys and check the server's certificate ([What does "connection established" actually mean?](/sessions/network-fundamentals/08-connection-state) covers both). Only then does the request leave, and its answer takes a third. A full TLS 1.2 handshake needs two of its own, so it costs a fourth.

:::: beat
QUIC, the transport protocol under HTTP/3 from [How does HTTP/3 stop one lost packet from stalling every stream?](/sessions/application-layer/08-http3-streams), owns both jobs. The phone's first packets, called Initial packets, already carry the TLS ClientHello. The server's reply carries its TLS messages and QUIC's own settings together. QUIC does not wrap these in TLS records: it carries the handshake messages in its own frames and encrypts its packets itself ([RFC 9001 §4](https://www.rfc-editor.org/rfc/rfc9001.html#section-4)). One round trip sets up the transport and the encryption at once ([RFC 9000 §7](https://www.rfc-editor.org/rfc/rfc9000.html#section-7)).

::: fig First response byte, 100 ms round trip, no loss, no server time
| Setup | Round trips before the request leaves | First byte |
|---|---|---|
| TCP + TLS 1.2 | 3 | 400 ms |
| TCP + TLS 1.3 | 2 | 300 ms |
| QUIC, new connection | 1 | 200 ms |
| QUIC, 0-RTT accepted | 0 | 100 ms |
:::
::::

> QUIC builds its connection itself instead of sitting on TCP, so it can merge the two handshakes and find the connection by an ID instead of by addresses.

::: fold When QUIC's setup takes longer | Retry, amplification limit, TCP early data
- A busy or attacked server can answer the first Initial packet with a **Retry** packet holding a token, asking the client to prove it really receives packets at its address. That costs one more round trip ([RFC 9000 §8.1.2](https://www.rfc-editor.org/rfc/rfc9000.html#section-8.1.2)).
- Until the client's address is proven, a server may send at most three times the bytes it has received from it ([§8](https://www.rfc-editor.org/rfc/rfc9000.html#section-8)). The client makes every UDP datagram carrying an Initial packet at least 1,200 bytes, padding it if needed ([§14.1](https://www.rfc-editor.org/rfc/rfc9000.html#section-14.1)), partly for this reason. A long certificate chain that doesn't fit has to wait for the client's next packet.
- TLS 1.3 also offers early data over TCP, but TCP's own handshake still costs its round trip, so with ordinary TCP the best case there is 200 ms on our numbers.
:::

## A request in the very first flight

A returning phone can do better. During an earlier connection the server can hand it a **session ticket**: an opaque blob that lets the server recover the secret and settings they agreed last time. If the ticket says the server is willing to take early data, the phone's next connection can send its request in **0-RTT** packets right beside its Initial packet, encrypted with keys derived from that earlier secret.

:::: beat
Everything the phone needs comes from that same earlier connection ([RFC 9001 §4.6](https://www.rfc-editor.org/rfc/rfc9001.html#section-4.6)):

- a ticket in which the server said it is willing to accept early data, and the secret that goes with it;
- the server's QUIC settings (such as how much data it will accept at first) and HTTP/3's settings, or HTTP/3's defaults if it didn't keep them, because they shape how the early request is sent and read;
- a ticket still within the lifetime the server gave it, which TLS 1.3 caps at seven days.

So a first-ever connection cannot use 0-RTT, and a past visit alone is not enough: the server must have issued such a ticket, and the phone must still hold it.

::: fig
```seq
phone -> app: Initial: ClientHello + ticket
phone -> app: 0-RTT: first request
app --> phone: handshake reply + response bytes
note phone,app: 100 ms before the first byte
```
:::
::::

0-RTT comes with four catches.

- **The server may refuse.** The ticket may have expired, the server may have changed its keys or settings, or it may simply not take early data. It then ignores the early packets and finishes a normal handshake, and the phone sends those requests again with full protection ([§4.6.2](https://www.rfc-editor.org/rfc/rfc9001.html#section-4.6.2)). The phone loses its head start, usually one extra round trip.
- **The response still takes a round trip.** 0-RTT removes the wait for the handshake, not the journey: the request still needs 50 ms to arrive and the answer 50 ms to come back.
- **Early data can be replayed.** Anyone who records the phone's first flight can send copies to the server or to other servers of the same site, so the same request may run twice. Defences such as single-use tickets are imperfect ([RFC 9001 §9.2](https://www.rfc-editor.org/rfc/rfc9001.html#section-9.2)), so only requests that are safe to repeat belong there (idempotency, from [Why can one tap on Pay charge you twice?](/sessions/network-fundamentals/02-pay-twice)). HTTP is stricter: unless they know more, clients send only safe methods such as GET early ([RFC 8470 §4](https://www.rfc-editor.org/rfc/rfc8470.html#section-4)), and a server can hold a risky request until the handshake ends, or answer 425 Too Early so the client resends it without early data ([§5.2](https://www.rfc-editor.org/rfc/rfc8470.html#section-5.2)).
- **No forward secrecy for early data.** Forward secrecy means keys stolen later, such as a server's long-term keys, cannot unlock traffic recorded today. Data sent after the handshake normally has it, because both sides mix in fresh one-time key material. Early data uses only keys derived from the earlier secret, and TLS 1.3 promises it no forward secrecy ([RFC 9846 §2.3](https://www.rfc-editor.org/rfc/rfc9846.html#section-2.3)), so if that secret leaks, recorded early data can be read. Where servers seal the secret inside the ticket, a leaked sealing key is enough.

## Why a network switch kills a TCP connection

:::: beat
TCP knows a connection only by four numbers: source IP, source port, destination IP and destination port. Every packet carries them, the addresses in its IP header and the ports in its TCP header, and the server finds the connection by them.

::: fig
```seq
phone -> app: video bytes, over Wi-Fi
bad phone: Wi-Fi gone, new IP
phone -> app: SYN, from the new IP
app --> phone: SYN-ACK
note phone,app: then TLS and the request again
```
:::

At the gate the phone gets a new IP address, and usually a new port from the carrier's NAT ([How does a whole hostel share one public IP?](/sessions/network-fundamentals/10-sharing-one-ip) covers NAT). To the server, packets from the new address belong to no connection it knows, so the old connection is dead. The app must start over: new TCP and TLS handshakes, then ask again for whatever was in flight, such as the rest of the video from the byte where it stopped. On our numbers that is at least another 300 ms.

Staying on Wi-Fi is no guarantee either. If your home router's NAT forgets an idle mapping and gives your traffic a new public port, called **NAT rebinding**, the server sees a new set of four numbers.
::::

## How QUIC keeps the connection

In a normal QUIC connection every packet carries a destination **connection ID**, a label chosen by the side that receives the packet so it can find the connection ([RFC 9000 §5.1](https://www.rfc-editor.org/rfc/rfc9000.html#section-5.1)). Apart from a random one the phone uses until the server first replies, the server picks the IDs the phone writes on packets to it, and hands the phone spare ones during the connection. The server finds the connection by that ID, not by the address the packet came from.

:::: beat
1. **The phone keeps sending** from its new address. It switches to one of its spare IDs, so someone watching both networks cannot link the old path to the new one by matching IDs ([§9.5](https://www.rfc-editor.org/rfc/rfc9000.html#section-9.5)).
2. **The server checks the new path** before trusting it. It sends a PATH_CHALLENGE frame with 8 unpredictable bytes to the new address, and only something that receives packets there and holds the connection's keys can send them back in a PATH_RESPONSE ([§8.2](https://www.rfc-editor.org/rfc/rfc9000.html#section-8.2)). Until then the server sends at most three times what it has received from that address. Together these stop an attacker from forging packets "from" a victim's address to aim a full video stream at the victim.
3. **Streams carry on.** Streams and their byte offsets belong to the connection, not to the path, so the video stream continues from where it was. Bytes lost on the old path go out again in new packets with their original stream offsets, like any other loss.
4. **There may be a brief slowdown.** The new path may be slower, so once it is checked the server resets its congestion control (how fast it dares to send) and its round-trip estimate to their starting values and ramps up again. If only the port changed, as in NAT rebinding, it may keep them ([§9.4](https://www.rfc-editor.org/rfc/rfc9000.html#section-9.4)).

::: fig
```seq
phone -> app: packets with ID A, over Wi-Fi
bad phone: Wi-Fi gone, new IP
phone -> app: next packet with ID B, over mobile data
app -> phone: PATH_CHALLENGE (8 random bytes)
phone --> app: PATH_RESPONSE (same bytes)
ok app: new path checked
app -> phone: video stream continues
```
:::
::::

NAT rebinding is handled the same way. The phone didn't move and doesn't even know its port changed; the server sees a known ID from a new address and checks the path.

Migration is not automatic, and the fold below lists what has to hold. When any of it fails, the app starts over.

::: fold When a phone may move its connection | conditions, load balancers
All of these must hold for a deliberate move ([RFC 9000 §9](https://www.rfc-editor.org/rfc/rfc9000.html#section-9)). NAT rebinding happens to the phone rather than being its choice, so the first two rules don't apply to it: the server simply checks the new path.

- **The server allows it.** A server can send `disable_active_migration` in its settings, and then the client must not move on purpose while it uses the server address of the handshake (moving to a preferred address the server offered is still allowed).
- **The client moves, after the handshake.** QUIC lets only the client change address (a server can only offer a preferred address during the handshake), and not before the handshake is confirmed.
- **The new network lets UDP through.** Otherwise the app starts over on TCP.
- **The connection hasn't timed out.** Each side announces an idle timeout and the shorter one applies (a side that announces none sets no limit). A phone offline for longer finds the connection gone.
- **Both sides have spare IDs.** Each needs an unused ID from the other to send on the new path. QUIC also allows empty IDs, for servers that tell connections apart by address alone, and a client should not migrate to such a server.
- **Whatever sits in front of the server keeps up.** A big site's load balancer (the machine that spreads incoming traffic across many servers) must send a migrated packet to the server that holds the connection, usually by routing on the connection ID.
:::

## Finding HTTP/3, and falling back

A browser cannot assume a site speaks HTTP/3. Two common ways tell it.

- **The Alt-Svc header.** The first visit goes over TCP, and a response carries `alt-svc: h3=":443"; ma=86400`, meaning "this site also speaks HTTP/3 on UDP port 443; remember that for a day". Later connections try QUIC ([RFC 9114 §3.1.1](https://www.rfc-editor.org/rfc/rfc9114.html#section-3.1.1)).
- **An HTTPS record in DNS.** The DNS answer for the name says `alpn=h2,h3` ([RFC 9460](https://www.rfc-editor.org/rfc/rfc9460.html)), so even the first connection can try QUIC. It usually comes from the same resolver as the address, as in [Where does the browser look for amazon.com's address first?](/sessions/application-layer/03-dns-caches)

Some company and campus networks block UDP. [RFC 9114 §3.1](https://www.rfc-editor.org/rfc/rfc9114.html#section-3.1) says a client should then fall back to HTTP over TCP, and browsers do. So sites that offer HTTP/3 normally keep HTTP/2 or HTTP/1.1 over TCP running too.

How much traffic uses HTTP/3? Cloudflare, which serves a large slice of the web, saw 21% of requests over HTTP/3 in 2025; the other 79% used HTTP/2 or HTTP/1.x over TCP ([Cloudflare Radar 2025](https://blog.cloudflare.com/radar-2025-year-in-review/)). The lecturer said that with HTTP/3 "TCP is rarely used": an HTTP/3 connection uses no TCP at all, but at Cloudflare about four in five requests still travel over TCP.

::: check Your phone has a 60 ms round trip to a server and holds a ticket from yesterday that allows early data. Ignoring server time, when does the first response byte arrive over HTTP/2 with TCP and a full TLS 1.3 handshake, over HTTP/3 on a new connection without the ticket, and over HTTP/3 with 0-RTT accepted? What if the server refuses the early data?
180 ms, 120 ms and 60 ms. TCP and TLS 1.3 spend two round trips before the request leaves, QUIC one, 0-RTT none, and every case still needs one round trip for the request and its answer. If the server refuses, the phone sends the request again once the normal handshake finishes, so the answer arrives at 120 ms, like a new connection: one round trip later than if the early data had been accepted.
:::

::: check A shopping app wants to save a round trip by sending three requests as 0-RTT data: load the product page, "add one more of this item to the cart", and "place order". Which belong there?
Only the product page. Early data can be replayed, so a request in it may run twice. Loading a page is a read that should change nothing, so a second run is harmless, but "add one more" twice adds two items and "place order" twice could charge twice. Even a cart call rewritten as "set the quantity to 2" stays out. A copy replayed later could undo a newer change, and unless they know more, HTTP clients send only safe methods such as GET in early data, because only the server knows whether a request is really safe to repeat.
:::

::: check A site runs eight QUIC servers behind a load balancer that picks a server by hashing the client's IP address and port. Users say videos restart whenever their phones switch from Wi-Fi to mobile data. What is going wrong, and what should the load balancer use instead?
After the switch the phone's address and port are new, so the hash usually picks a different server. That server has never seen the connection ID and holds none of its keys, so it cannot continue the connection, and the app starts over. The load balancer should route by connection ID: for example, the servers put their own identity into the IDs they hand out, in a form only the load balancer can read, so every packet of a connection reaches the same server from any address.
:::
