---
title: "Interview angle"
order: 1
---

# Interview angle

Whenever a design sends requests over a network, say these out loud without being asked:

1. **How many round trips the first request costs,** and how you avoid paying them again: reused connections, servers near the users.
2. **What happens when a reply is lost,** which requests are safe to retry, and which need a request ID the server checks.
3. **What the server actually sees of the client:** usually a router's public address, shared by many people.
4. **What each fix breaks.** "Sharding messages by user ID makes the inbox one read, but every one-to-one message becomes two writes on two shards."

::: details "What happens when you type a URL and press Enter?"
**Walk the request out and back, naming who does each step and what it costs in round trips.**

- **Name to address:** the browser asks DNS for the server's IP address, often answered from a cache.
- **Connection:** the browser asks the operating system for a TCP connection. The kernel runs the three-way handshake (one round trip). For HTTPS, the browser's TLS library then runs the TLS 1.3 handshake (one more).
- **Cutting and wrapping:** the kernel cuts the request into segments of at most 1,460 data bytes on a 1,500-byte link, numbers every byte, and wraps each segment in an IP header and then a frame for the first link.
- **Hop by hop:** anything off the local network goes to the default gateway, whose MAC the laptop learns with ARP. Each router picks only the next hop from the destination IP, lowers the TTL and builds a new frame. The home or hostel router also swaps the private source address and port for its public ones (NAT).
- **At the server:** the kernel puts the bytes back in order and the web server finds the end of the request by HTTP's framing, from Content-Length when there is a body. The reply comes back as a separate journey, possibly by another route, through the same NAT row.
- **The numbers:** with a 250 ms round trip and 20 ms of server work, a fresh HTTPS connection takes about 770 ms to the response, a reused one about 270 ms.
:::

::: details "Why is a user's first request noticeably slower than the next ones?"
**The first request pays for setting up the connection; later ones reuse it.**

- **Setup:** one round trip for TCP and one for TLS 1.3 before the request can even leave. At 250 ms per round trip that is 500 ms of waiting no server code can touch.
- **Compare:** fresh HTTPS about 770 ms, a reused connection about 270 ms. Halving the server's 20 ms of work saves 10 ms.
- **Fixes:** keep connections open and pool them, serve from a region or CDN edge near the users, and merge chatty sequences of calls into one. HTTP/3 merges the transport and TLS handshakes; see [Application layer protocols](/sessions/application-layer/).
:::

::: details "A payment request times out. Should the client retry?"
**Only if the server can recognise the retry as the same payment.**

- **Why it's ambiguous:** a timeout looks the same whether the request never arrived or the server debited and the reply was lost. Retrying blindly can charge twice; giving up can lose a payment.
- **Why TCP doesn't help:** TCP's acknowledgements say the server's kernel got the bytes, not that the payment happened, and TCP never delivers duplicates. The duplicate comes from the app sending a second request.
- **The fix:** the app creates one request ID per payment, not per attempt, and sends it on every retry and every extra tap. In one transaction the server inserts the ID into a unique column, debits, and stores the result; a repeat with the same details gets the stored result back, and a reused ID with different details is rejected. Stripe keeps such keys for at least 24 hours.
- **Scale it to the cost:** a duplicate comment is a nuisance, a duplicate payment is a loss. Decide per feature how strong the protection must be.
:::

::: details "We replicate the database to three servers. Do we still need backups?"
**Yes. Replication copies mistakes as fast as it copies good writes.**

- **What replication buys:** more read capacity, and survival when a machine or a whole site is lost.
- **What it doesn't:** a wrong `DELETE` reaches every follower within moments. Only a backup taken before the mistake brings the data back.
- **What it can still lose:** if the leader confirms a write before any follower has it and then dies, that write is gone, whichever follower takes over.
- **What it adds:** choosing a new leader safely is a consensus problem, separate from quorums, which only say how many copies must confirm. [Replication, CAP and quorums](/sessions/replication-cap-quorums/) covers both.
:::

::: details "How would you shard a chat app's messages?"
**Start from the screens, then name what each key makes hard.**

- **By conversation:** opening a chat is one shard, but the home screen, which lists all of a user's chats, must ask every shard and merge.
- **By user:** the home screen is one read, but each one-to-one message must land on the sender's shard and the receiver's, two writes that can half-fail. Fix it with two-phase commit, or write once with a note that the other copy is owed and retry it until it lands, safely repeatable.
- **Say which you'd pick and why,** for the app's most frequent request. [Replication, CAP and quorums](/sessions/replication-cap-quorums/) works this choice through in full.
:::

::: details "Where do L4 and L7 load balancers differ?"
**Whether the choice of server depends on what the application said.**

- **L7** reads the request: path, headers, cookies. To do that it ends the client's TCP connection, decrypts TLS, and sends the request on over its own connection. That is how it sends `/payments` and `/search` to different servers.
- **L4** picks a server for each connection without reading the request inside. It is not limited to IP addresses and ports: AWS's Network Load Balancer hashes the protocol, both addresses, both ports and the TCP sequence number.
- **The trade:** L7 can route by content and retry per request, but holds the certificates and does more work per request. L4 is cheaper, works for any protocol, and can leave TLS to the servers.
:::

::: details "What does your server know about where a request came from?"
**The address and port of the last translating router, not the device.**

- **Why:** a home, hostel or office router rewrites each connection's private source to its public address and a port it picks. The server's socket holds that public pair.
- **Many users, one address:** a whole hostel, office or campus can arrive as one IP. Mobile carriers often add their own NAT, so many customers share an address too.
- **One user, many addresses:** a phone moving from Wi-Fi to mobile data changes address mid-session.
- **So:** don't identify users, sessions or abuse by IP alone. Limit by account or API key, and keep per-IP limits loose, as a backstop against floods.
:::

::: details "Users on one network say small requests work but large uploads hang. What do you suspect?"
**A path MTU black hole: a smaller link drops full-size packets, and the warning never arrives.**

- **The pattern:** the handshake and small requests travel in small packets and get through. Full-size segments go out with Don't Fragment set; a router before a smaller link, often a VPN or tunnel, drops them and sends an ICMP "fragmentation needed" that a firewall throws away. The sender keeps resending the same size.
- **Test it:** ping with Don't Fragment set and a payload that makes exactly 1,500 bytes (1,472 + 8 + 20): `ping -M do -s 1472 host` on Linux, `ping -f -l 1472 host` on Windows, `ping -D -s 1472 host` on macOS. Shrink the size until it passes.
- **Fix it:** let that ICMP message through, clamp the MSS at the tunnel so segments start small enough, or turn on probing (`tcp_mtu_probing` on Linux).
:::

::: details Twist: "Now the uploads come from phones that switch between Wi-Fi and mobile data mid-upload."
**Expect the connection to die, and make the upload resumable and its retries harmless.**

- **Why it dies:** a new network means a new address, and usually a new NAT row. A TCP connection is named by its four values, so packets from the new address match nothing at the server.
- **Resume, don't restart:** split the file into chunks under one upload ID. The client asks which chunks the server already has, then sends the rest on a new connection.
- **Make chunks idempotent:** a chunk resent after a lost reply must be stored once, keyed by upload ID and chunk number.
- **Pick the chunk size by cost:** smaller chunks lose less work on a drop but cost more requests.
- **Or move the connection:** HTTP/3 runs over QUIC, whose connections can survive an address change; see [Application layer protocols](/sessions/application-layer/).
:::
