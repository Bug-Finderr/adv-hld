---
title: "Why do shoppers still get errors after Route 53 fails over?"

actors: [{id: p1, label: "Phone 1", icon: phone}, {id: p2, label: "Phone 2", icon: phone}, {id: resolver, label: "Resolver", icon: dns}, {id: r53, label: "Route 53", icon: dns}, {id: alb1, label: "Primary ALB", icon: lb}, {id: alb2, label: "Secondary ALB", icon: lb}]
focus: alb1
---

:::: beat
At t = 30 s Route 53 flips: ask one of the zone's own name servers directly, and for `api.example.com` it now answers with the Oregon ALB. Failover worked. Yet ten seconds later shoppers are still reporting errors, and the primary ALB in us-east-1 is still answering searches with 5xx codes (server errors).

The bill so far: the search servers died at t = 20 s, Route 53 flipped at t = 30 s, and at 1,000 searches a second those ten seconds alone cost about 10,000 failed searches.

::: fig
<Board src="/boards/L09/outage-errors.jpg" at="0:31:40" caption="The outage board later: t = 30 s minus t = 20 s is 10 s; at 1K requests a second that is 10K requests; 5XX is happening; the secondary's search pool circled." />
:::

::: predict
The failing searches were all sent after the flip. Which shoppers still reach the dead region, and for how long?
:::
::::

## Fresh searches, old answers

:::: beat
The lecturer called this "the trap that catches almost every engineer during their first real outage". Are these old requests still finishing? No, he said: look at when each request was made. A search normally takes milliseconds, and the failing ones arrived after the flip; the ALB's access logs record the moment each request arrived (`request_creation_time`, [AWS](https://docs.aws.amazon.com/elasticloadbalancing/latest/application/load-balancer-access-logs.html#access-log-entry-syntax)). Something is still pointing new searches at us-east-1, and it isn't Route 53.

The errors come from the primary ALB, which is still up but has no live server behind it, so it answers with its own 5xx codes, such as 502 Bad Gateway or 504 Gateway Timeout ([AWS](https://docs.aws.amazon.com/elasticloadbalancing/latest/application/load-balancer-troubleshooting.html#load-balancer-http-error-codes)). Which code a balancer returns for which failure is part of [What does an L7 proxy do with every request?](/sessions/uneven-load-lab/08-inside-the-proxy) The lecturer said "500 bad gateway"; Bad Gateway is 502 ([RFC 9110](https://www.rfc-editor.org/rfc/rfc9110.html#section-15.6.3)).

Route 53 only changes the answer for lookups that reach it. After the flip, a search can reach a region in three ways, the three branches of the class's diagram.

::: fig
<Board src="/boards/L10/three-clocks.jpg" at="0:01:00" caption="Shown again at the start of the next class: primary unhealthy, secondary healthy, and the three branches (lookup reaches Route 53, the happy case; resolver has a cached answer, the cache TTL; client reuses a connection), then the three clocks to watch." />
:::
::::

## Three ways to reach a region after the flip

:::: beat
In cases 1 and 2, Phone 2 stands for a different shopper each time, on a different network.

**A lookup that reaches Route 53.** This shopper is on a network whose resolver (the server that looks names up for that network and caches the answers) has no copy: nobody there has opened the store in the last minute. The resolver asks Route 53, gets the secondary ALB's addresses, and the app connects to us-west-2. The search works. This is the happy case, and the only one Route 53 controls.

::: fig 1. Nothing cached
```seq
p2 -> resolver: api.example.com? (t = 30 s)
resolver -> r53: nothing cached, ask
r53 --> resolver: secondary ALB, TTL 60 s
resolver --> p2: secondary ALB's addresses
p2 -> alb2: GET /search
ok alb2: results from Oregon
```
:::
::::

:::: beat
**A resolver holding the old answer.** This shopper is behind a resolver where someone else looked the store up at t = 22 s, just before the flip. Route 53 answered with the primary, and the resolver may keep that answer for its **TTL** (time to live), 60 seconds. At t = 30 s it hands this shopper the primary's addresses with 52 seconds left and never asks Route 53. Every new connection from every shopper behind that resolver goes to us-east-1 and fails until the copy expires at t = 82 s. Shopper 2 from the previous unit is in the same spot: their resolver's copy, from shopper 1's lookup at t = 0 s, lasts until t = 60 s.

The lecturer said everyone "in that region" would be sent to the primary; it is everyone behind that resolver, which for a big ISP can be a whole city's customers. The phone's own operating system and browser keep a copy for the TTL as well ([Where does the browser look for amazon.com's address first?](/sessions/application-layer/03-dns-caches)). This timeline assumes every cache lets go on time; AWS warns that not all software does, and that copies sit at several levels: the operating system, the app, a virtual machine ([AWS](https://docs.aws.amazon.com/prescriptive-guidance/latest/dynamodb-global-tables/route-53-request-routing.html)).

::: fig 2. Old answer in the cache
```seq
note resolver: cached primary at t = 22 s
p2 -> resolver: api.example.com? (t = 30 s)
resolver --> p2: primary ALB, 52 s left
note r53: never asked
p2 -> alb1: GET /search
bad alb1: 5xx until t = 82 s
```
:::
::::

:::: beat
**A connection that is already open.** Shopper 1 has had the app open since t = 0 s and has been searching every few seconds, all on one connection, failing since t = 20 s. Opening a connection costs a TCP handshake (SYN, SYN-ACK, ACK) and a TLS handshake before the first request ([What does "connection established" actually mean?](/sessions/network-fundamentals/08-connection-state)), so apps keep it open and send request after request over it. That is a **keep-alive connection**, which the lecturer called a persistent HTTP connection; HTTP/2 goes further and carries many requests on it at once ([How does HTTP/2 send a whole page over one connection?](/sessions/application-layer/07-http2-one-connection)). The lecturer recalled the handshake as "sync acknowledgement, then another sync acknowledgement"; the three steps are SYN, SYN-ACK, ACK.

At t = 75 s shopper 1 searches again. Their own copy of the answer, from t = 0 s, expired at t = 60 s, yet the app doesn't look the name up: it already has a connection. An app needs an address only when it opens a new connection, and even then a cached copy may answer first. A new DNS answer can't move a connection that is already open. In the lecturer's words, "you only query DNS when the connection is not there". The connection ends at the primary ALB, which is up and answering, so every search on it comes back as a 5xx.

::: fig 3. Connection still open
```seq
note p1,alb1: open since t = 0 s
p1 -> alb1: GET /search (t = 75 s)
bad alb1: 5xx
note resolver,r53: never asked
```
:::
::::

## What ends a reused connection

Case 3 lasts until the connection closes. The lecturer's list: the socket closes, times out, or the client's retry logic reconnects. In practice three things end it:

- **The app.** A client that closes the connection after repeated errors and opens a new one looks the name up again and can land in Oregon. This is the fastest way out, and it lives in the app's code, not in AWS.
- **The ALB's idle timeout:** 60 seconds by default, counted only while no data flows ([AWS](https://docs.aws.amazon.com/elasticloadbalancing/latest/application/edit-load-balancer-attributes.html#connection-idle-timeout)). A shopper who searches every few seconds never reaches it.
- **The ALB's HTTP client keepalive duration:** 3,600 seconds by default, at least 60 and at most 7 days, counted from when the connection opened, however busy it is. When it runs out, the ALB answers one more request and closes gracefully: a `Connection: close` header on HTTP/1.1, a GOAWAY frame on HTTP/2 ([AWS](https://docs.aws.amazon.com/elasticloadbalancing/latest/application/edit-load-balancer-attributes.html#http-client-keep-alive-duration)). An HTTP/2 connection is also closed once it has carried more than 10,000 requests ([AWS](https://docs.aws.amazon.com/elasticloadbalancing/latest/application/load-balancer-troubleshooting.html#response-code-000)).

So with default settings, a busy shopper whose app doesn't reconnect on errors can stay pinned to the dead region for up to an hour. AWS itself suggests a lower keepalive duration so clients move sooner when traffic is shifted away. A new value applies only to connections opened after the change, so it has to be set before the outage, not during it.

## Three clocks to check

:::: beat
The lecturer's advice, for an on-call shift or an interview: "DNS failover is never an instant traffic switch." When Route 53 says it flipped and users still see errors, don't conclude that failover is broken. Check three clocks.

::: fig Three clocks after a regional failover
| Clock | Runs | What shows it |
|---|---|---|
| Health check | from the crash until the flip | healthy search targets hit 0; Route 53's own servers, asked with `dig`, give the secondary |
| Resolver TTL | from the flip until cached old answers expire, about one TTL (60 s) | new connections still opening at the primary ALB |
| Connection reuse | from the flip until the last old connection closes | 5xx errors at the primary ALB after new connections stop |
:::

Read them together. If new connections to the primary have stopped but its errors haven't, you are most likely on the third clock, and only the apps, or a working primary, can end it sooner. The ALB's CloudWatch metrics for the three are `HealthyHostCount`, `NewConnectionCount` (a rough sign, since it also counts the ALB's own connections to servers) and `HTTPCode_ELB_5XX_Count`; they are clues, not proof ([AWS](https://docs.aws.amazon.com/elasticloadbalancing/latest/application/load-balancer-cloudwatch-metrics.html)). Access logs give each failing request the ID of the connection it came on (`conn_trace_id`); if the same ID also carried requests from before the flip, that connection is an old one.
::::

> Route 53 changes its answer at once, but a shopper moves only on their next lookup: after their cached copy expires and their open connection closes.

The resolver TTL clock is why a balancer's records carry a short TTL. With 60 seconds, the old answer is gone from caches that respect the TTL within a minute of the flip; with a day, some shoppers could wait a day. The price is more lookups, since a busy resolver has to ask again about once a minute. Stripe goes shorter still: students in India saw its own name servers answer with a TTL of 30 seconds ([Why does dig show a different TTL every time you run it?](/sessions/dns-load-balancing/09-ttl-countdown)). A static site that never moves can keep its answers for hours, as the lecturer noted. For an alias to an ALB you don't choose: the answer carries the balancer's own 60 seconds ([AWS](https://docs.aws.amazon.com/Route53/latest/DeveloperGuide/resource-record-sets-choosing-alias-non-alias.html)). Choosing a TTL for other records is the subject of [How long should resolvers keep your DNS answers?](/sessions/dns-load-balancing/08-choose-a-ttl).

::: fold Failover that doesn't wait for DNS | anycast, Global Accelerator
The resolver TTL clock exists because DNS answers are cached. AWS Global Accelerator removes it: it gives the store two fixed anycast addresses, announced from AWS's edge locations, and sends each new connection to a healthy regional endpoint, so a failover needs no new DNS answer ([AWS](https://docs.aws.amazon.com/global-accelerator/latest/dg/introduction-how-it-works.html)). The other two clocks remain: it still has to detect the failure, and for an ALB it uses the ALB's own target health, so the health-check clock still runs ([AWS](https://docs.aws.amazon.com/global-accelerator/latest/dg/about-endpoint-groups-health-check-options.html)); and connections already open stay on their old endpoint until they close or sit idle. How one address can be served from many places is in [How can one IP address answer from a hundred cities?](/sessions/dns-load-balancing/05-anycast-routing).
:::

::: check Route 53 flips at t = 30 s. A resolver cached the primary's answer at t = 29 s, with a TTL of 60 s. Until when can shoppers behind it be sent to us-east-1?
Until t = 89 s for new connections: the copy expires 60 seconds after it was cached, not 60 seconds after the flip. And a shopper who connected at t = 88 s with that answer can keep sending searches over that connection long after, until the app reconnects or the ALB closes it.
:::

::: check Five minutes after a failover, the primary ALB shows almost no new connections, but its request count and 5xx count are still high. Which clock is running, and what can you do now and next time?
Most likely the connection-reuse clock: apps are still sending on connections they opened while the old answer was live, and caches that respect the 60-second TTL dropped that answer minutes ago. Access logs can confirm it by showing the failing requests arriving on connections that also carried requests before the flip. Right now a lower keepalive duration won't help, because it only affects new connections; what helps is fixing the primary side, by bringing its servers back or pointing its listener rule at servers that work. Next time, set a shorter HTTP client keepalive duration in advance and make the app open a new connection after repeated 5xx errors.
:::

::: check Suppose every app reconnects at its first error. Which clocks still cost failed searches, at 1,000 searches a second with the class's numbers?
The health-check clock: the 10 seconds from crash to flip cost about 10,000 searches. The resolver TTL clock: a reconnecting app looks the name up again, but a resolver or phone holding the old answer still returns the primary, for up to 60 seconds after the flip. If a third of traffic sits behind such caches, that is up to about 20,000 more. Only the connection-reuse clock shrinks, to one failed search per connection, or on HTTP/2 to however many were already in flight when the first error came back.
:::
