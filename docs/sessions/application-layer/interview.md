---
title: "Interview angle"
order: 1
---

# Interview angle

This session comes up in two kinds of interview question: the warm-up "what happens when you open the site?", and any design with something live in it, such as chat, a live score or shared location. Say these out loud without being asked:

1. **How the client finds the server.** DNS caches and their TTLs, the resolver's walk, and DNS as the first split of traffic between regions.
2. **Which transport, and why.** TCP when every byte matters (pages, payments, chat), UDP when late data is useless (calls, games), QUIC under HTTP/3.
3. **Where a wait comes from.** HTTP's response order, TCP's byte order after a loss, or the server's own work. Only the first two are the network's.
4. **How the server reaches the client, and what happens when that connection drops.** Polling, server-sent events, a WebSocket or a push notification, plus reconnecting and catching up.

::: details "Walk me through what happens when you type amazon.com and press Enter."
**Find the address, open a secure connection, fetch the page, then fetch everything the page names. Say which steps a cache can skip.**

- **The address.** The browser checks its own cache and usually the operating system's, then asks a resolver: the home router passing questions to the ISP's resolver, or a public one such as `8.8.8.8`. With secure DNS on, the browser may skip the OS and router and ask a resolver over HTTPS. Browser, OS, router, resolver is one common setup, not a fixed order.
- **On a resolver miss.** It asks a root server, which refers it to the `.com` servers, which refer it to Amazon's authoritative servers, which answer. Cached referrals usually skip the first two trips. An alias into a CDN's domain can add another lookup.
- **The connection.** TCP's handshake plus TLS 1.3 cost two round trips before the request leaves. Over HTTP/3, QUIC does both in one round trip, or none with 0-RTT on a return visit, for requests that are safe to repeat.
- **The page.** The HTML arrives, and the browser reads it to find the CSS, JS and images. Over HTTP/2 or HTTP/3, files from the same server share one connection, while files from other domains may need their own lookups and connections. Scripts then fire API and tracking calls on load.
- **Then go where the interviewer points.** In a design interview that is usually DNS as traffic steering, or what the servers do with the request.
:::

::: details "Video calls use UDP because TCP's handshake is slow, right?"
**No. The handshake is one round trip, once. TCP's real cost is the wait after every loss.**

- The handshake runs before the call starts: about 100 ms against a 45-minute call.
- On TCP, one lost packet holds every later packet until the resend arrives, which takes at least a round trip, and longer if the retransmission timer has to fire: 200 ms or more on Linux, a second or more under the RFC's recommended floor. The picture freezes, then jumps.
- A faster connection doesn't shorten that wait.
- UDP hands the app whatever arrives. The call app hides the gap or asks for a fresh full frame, and it has to pace its own sending, because UDP has no congestion control.
:::

::: details "HTTP/2 already multiplexes. Why did anyone need HTTP/3?"
**HTTP/2 removed HTTP's response queue but kept TCP's byte order, so one lost segment holds up every stream behind it.**

- **HTTP/1.1:** on one connection, responses leave in request order, so one slow response holds up the rest (application-layer head-of-line blocking).
- **HTTP/2:** frames of many streams interleave on one connection, and a ready response goes first. But TCP sees one byte stream, so a lost segment traps the later bytes of every stream (transport-layer head-of-line blocking). On a lossy mobile link, six HTTP/1.1 connections can beat it.
- **HTTP/3:** runs on QUIC over UDP. QUIC keeps order within each stream only, so a loss delays just the streams that had bytes in the lost packet.
- **Still shared:** congestion control slows the whole connection after a loss, and compressed headers can wait for a table update. Bonuses: one round trip to set up instead of two, and a connection that can survive a network switch. Keep HTTP/2 over TCP as the fallback where UDP is blocked.
:::

::: details "Users say the app is slow. Will moving to HTTP/3 fix it?"
**Only if the wait is the network's. Find out which kind of wait it is before choosing a protocol.**

- **Measure first.** DevTools' Network panel shows each request's waterfall: time spent setting up the connection, waiting for the first byte, and downloading.
- **A wait for the first byte well beyond one round trip, on a clean network,** is usually the server's own work, such as a slow query or a slow service it calls. No protocol speeds that up. A cache, a faster query, or a page that shows its frame first and loads the slow part separately does.
- **What HTTP/3 does help:** fewer setup round trips, most on short or repeated visits; losses on mobile networks; and connections that survive a network switch.
- **Say which you would expect here.** "Slow" on a phone in a train and "slow" on office Wi-Fi usually have different causes.
:::

::: details "A chat app should use UDP because it's faster. Agree?"
**No. Chat needs every byte in order, and its delivery target leaves plenty of room for TCP's repairs.**

- **The budget.** The class's target was 3 to 5 seconds. A message goes up to the server and down to the other phone, two trips of tens to hundreds of milliseconds each, and a resend usually adds about one round trip.
- **What UDP would break.** A lost datagram is a lost message or a missing word, and two swapped messages can say something else. You would end up rebuilding TCP's reliability yourself.
- **Not peer to peer.** Each phone keeps its own connection to the server, which stores and relays every message. Peer to peer is BitTorrent's model; calls that send media straight between phones use WebRTC.
- **The connection.** The server must be able to speak first, so each phone opens a WebSocket over TLS (`wss`).
:::

::: details "How does a message reach a phone that is offline, or whose connection just dropped?"
**Store first, then deliver over whichever path is open, and let the phone catch up by message number.**

- **Store.** The server saves each message under the next number in its conversation and tells the sender "stored" (one grey tick on WhatsApp). The sender's app tags every message with its own ID, so a retry after a lost reply is stored once.
- **App connected:** push the message down its WebSocket; the recipient's app confirms ("delivered", two ticks).
- **App not connected:** ask Apple's or Google's push service to notify the phone. That travels over the phone's own connection to the push service, not the app's WebSocket, and it is best effort.
- **Reconnect:** the app opens a new WebSocket and says "I have everything up to message 8". The server sends everything after it, and the app skips any number it already shows.
- **Read** is a third fact, reported later by the recipient's app when the person opens the chat.
:::

::: details "Now scale that chat to tens of millions of connected phones."
**Many servers each hold a slice of the open WebSockets, so you need to know which server holds each phone, and a way to pass messages between servers.**

- **Holding connections.** Each classic WebSocket is a long-lived TCP connection with buffers on the server, so one server holds a large but limited number. WhatsApp reported over 2 million on one server in 2012 ([WhatsApp blog](https://blog.whatsapp.com/1-million-is-so-2011)). A load balancer, the machine that spreads new connections across healthy servers, places each phone; the connection then stays on that server until it drops, even through a balancer that splits ordinary HTTP requests ([How does a layer 7 balancer split one connection's requests?](/sessions/failover-and-layers/09-per-request)).
- **Finding the recipient.** Keep a registry of which server holds each user's connection. A server writes the entry when a phone connects and keeps it fresh with heartbeats, so entries for dead connections expire.
- **Passing the message.** The server that receives "hi" stores it, looks up Phone 2's server and forwards the message there, directly or through a publish-subscribe channel, and that server writes it to Phone 2's WebSocket. No entry means no connection: send a push.
- **Reconnects land anywhere.** A dropped phone reconnects to whichever server the load balancer picks, updates the registry and catches up from its last message number, so no server has to remember it.
- **Storage grows too.** Messages have to be split across database machines as well; whether to split by user or by conversation is worked through in [Replication, CAP and quorums](/sessions/replication-cap-quorums/).
- **A real design to cite:** Slack's gateway servers hold the WebSockets, and channel servers, found with a consistent hash ring, send each message to every gateway with subscribers ([Slack engineering](https://slack.engineering/real-time-messaging/)).
:::

::: details "How would you send users to their nearest region? Do you still need load balancers?"
**DNS can pick a region for each lookup. It can't balance connections inside a region.**

- **What DNS can do.** A DNS host such as Route 53 answers each resolver with a chosen region: the nearest with geoproximity routing, the lowest-latency AWS Region with latency routing. Health checks stop it handing out a failed region while a healthy one remains.
- **Its limits.** It sees the resolver's location unless the resolver passes on the user's subnet (EDNS Client Subnet). Answers are cached for their TTL, so a failover reaches users only as copies expire, and some clients keep answers longer. Everyone who shares a cached answer reuses it until its TTL runs out.
- **So each region still needs load balancers** to spread connections across its servers and drop a dead one once its health checks fail, about a minute with AWS's defaults, without waiting on anyone's cache. A short TTL such as 60 seconds trades more lookups for faster failover.
- **Going deeper:** [Which Route 53 routing policy fits which job?](/sessions/failover-and-layers/05-routing-policies) picks the policy, and [Why do shoppers still get errors after Route 53 fails over?](/sessions/failover-and-layers/03-failover-delay) shows why a failover is never instant.
:::

::: details Twist: "Now your users are commuters: their phones switch between Wi-Fi and mobile data and lose signal in tunnels."
**Assume every connection will drop, and make reconnecting cheap and safe.**

- **What breaks.** A network switch gives the phone a new address, so its TCP connections end, the chat WebSocket included. In a tunnel, push notifications can be dropped: Apple keeps at most one pending notification per app, usually the latest.
- **Catch-up does the real work.** Reconnect with backoff, send the highest message number held with none missing, receive the gap. Tag every send with the client's own ID so a retry after a lost "stored" reply is stored once.
- **QUIC for request traffic.** An HTTP/3 connection can follow the phone to its new address, because the server finds it by connection ID. Make the load balancer route by connection ID, not by IP address and port, or moved packets can land on a server that doesn't know them. UDP can be blocked and a long tunnel can outlast the idle timeout, so keep TCP as the fallback.
- **0-RTT on reconnect** saves a round trip, but only for requests that are safe to repeat: fetching new messages, yes; sending one, no, because early data can be replayed.
- **The classic WebSocket still runs on TCP,** so the reconnect path is not optional, whatever else you change.
:::
