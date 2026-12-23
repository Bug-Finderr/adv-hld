---
title: "How do you stop one partner's bug from starving the others?"

actors: [{id: p1, label: "Partner 1", icon: user}, {id: p2, label: "Partner 2", icon: user}, {id: gw, label: "API gateway", icon: app}, {id: rc, label: "Rate counter", icon: cache}, {id: alb, label: "ALB", icon: lb}, {id: o1, label: "Orders 1", icon: app}]
focus: gw
---

:::: beat
An online shop works with three logistics partners. When a customer places an order, it doesn't deliver itself: each partner's app calls the shop's `GET /orders` a few times a second to find new deliveries to pick up. Each partner sends about 5 calls a second.

Then Partner 1 ships an update with a bug. When a call fails, it retries 500 times a second instead of 5; someone typed two extra zeros. The shop's ALB forwards every one of those calls to the orders servers. Partner 2 and Partner 3 call as politely as ever, and their calls stop getting answers.

::: fig
```seq
p1 -> alb: GET /orders, 500 a second
alb -> o1: all 500 a second
bad o1: swamped
p2 -> alb: GET /orders
alb -> o1: waits behind the flood
bad p2: no answer in time
```
:::

::: predict
Where would you stop Partner 1's flood, and what should Partner 1 get back instead of an answer?
:::
::::

## An ALB forwards whatever arrives

The ALB (AWS's Application Load Balancer, which picks a server for every request) does exactly its job here. Its listener rule matches `/orders` and picks an orders server. Nothing in that rule knows which partner sent a call, or how many that partner has sent this second. In the lecturer's words, it "will happily forward" all 500.

Put numbers on it. Say the orders servers can answer 300 calls a second in total: plenty for three partners at 5 each. Partner 1 alone now sends 500. Calls arrive faster than the servers finish them, so a line forms and grows every second, and Partner 2's calls wait in the same line until they time out. [What happens when requests arrive faster than a server finishes?](/sessions/uneven-load-lab/05-queues-grow) works out how fast that line grows.

The bug isn't even yours. You need something that stops one caller's mistake at your front door.

## A gateway that knows who is calling

:::: beat
The class's fix is an **API gateway** in front of the ALB: a service that checks every call against who sent it before any server sees it. Amazon API Gateway and Kong are two examples. Say each partner's plan allows 100 calls a second, far above the normal 5 and far below the bug's 500. For each call the gateway does four things:

1. **Identify the caller.** Each partner gets an **API key**, a string sent with every call that says which partner and plan the call counts against. To prove who is calling, gateways also check a credential such as a **JWT**, a signed token that says who the caller is and that the gateway can verify on its own. AWS warns [not to rely on API keys alone](https://docs.aws.amazon.com/apigateway/latest/developerguide/api-gateway-api-usage-plans.html) for that.
2. **Look up the caller's plan:** how many calls a second, and how many a month, this partner may make.
3. **Count the call.**
4. **Refuse the extras** with **429 Too Many Requests**, the status code [RFC 6585](https://www.rfc-editor.org/rfc/rfc6585.html#section-4) defines for "too many requests in a given amount of time". The reply may carry a **Retry-After** header saying how long to wait, as a number of seconds or a date.

Refused calls never reach the ALB, so the orders servers keep their capacity for Partner 2 and Partner 3. The 429 also tells Partner 1 that they passed their own limit, a strong hint to look at their code. A timeout would have looked like your outage.

::: fig
```seq
p1 -> gw: GET /orders, key P1
gw -> rc: count P1's call
rc --> gw: 101 this second
gw --> p1: 429 Too Many Requests
p2 -> gw: GET /orders, key P2
gw -> rc: count P2's call
rc --> gw: 3 this second
gw -> alb: forward
alb -> o1: GET /orders
```
:::
::::

:::: beat
The lecturer compared it to the AI assistants: pay for a higher plan on Claude, ChatGPT or Gemini and you can send more. Two different limits hide in that comparison. The chat apps show a usage cap, "usage limit reached, resets in five hours". Their APIs set per-minute rate limits on your organization or project, higher on higher tiers, and answer 429 when you pass them; Anthropic's [rate limit docs](https://platform.claude.com/docs/en/api/rate-limits), for example, say a 429 may carry a `retry-after` header and that the limits use a token bucket, the method below.

::: fig
<Board src="/boards/L10/api-gateway.jpg" at="0:37:00" caption="Logistics partner 1 at 500 a second; partners 2 and 3 checking for new deliveries; 429 Too Many Requests; a counter per partner ID that blocks call 101." />
:::
::::

## A counter needs a time window

:::: beat
A rate limit needs a time window: "100 calls a second" means the count must go back to zero, or start draining, as time passes. The lecturer's design keeps a counter per partner ID in Redis, a fast in-memory store that every gateway node can reach, adds one for every call, and drops the 101st with a 429. He gave the limit per second but didn't say how the counter resets, and a counter that never resets is a lifetime cap: after 100 calls, the partner is blocked forever.

The simplest is a **fixed window**: one counter per partner per second, starting from zero when the second changes. It has a gap at the edges. A partner can send 100 calls at 10:00:05.99 and 100 more at 10:00:06.01. Each second's counter sees 100, so all 200 pass within 20 ms.

A **token bucket** has no edges. Each partner has a bucket that holds at most B tokens and is refilled at r tokens a second, continuously. Each call takes one token; a call that finds the bucket empty gets a 429. Over any long stretch at most r calls a second get through, and after a quiet spell up to B can go at once.

Work it on Partner 1 with a limit of r = 100 a second and a bucket of B = 100. The bucket is full when the bug starts sending 500 a second. It drains 400 tokens a second faster than it refills, so it is empty after 0.25 s; from then on only the refill gets through. The table treats the calls as a smooth stream, so its counts are rounded by a call or so.

::: fig Token bucket, r = 100 a second, B = 100
| Time after the bug starts | Calls sent | Got through | Refused with 429 |
|---|---|---|---|
| 0 to 0.25 s | 125 | 125 (100 saved tokens + 25 refilled) | 0 |
| 0.25 to 1 s | 375 | 75 (refill only) | 300 |
| Every later second | 500 | 100 | 400 |
:::

The class's plans fit the same shape: a free plan refills at 5 a second, an enterprise plan at 500. Amazon API Gateway describes its own throttling this way: a "rate" that refills the bucket and a "burst" that is its size, set per API key in a usage plan for its REST APIs. AWS calls both [best-effort targets](https://docs.aws.amazon.com/apigateway/latest/developerguide/api-gateway-request-throttling.html), not exact ceilings.
::::

A **quota** is a second, slower counter: calls per month, reset at the start of each month. The class's board had "partner A, key 123, 10 a second", and the lecturer gave that partner 500 calls a month. The two limits do different jobs. At 10 a second, 500 calls last under a minute. The rate limit protects your servers from bursts; the quota enforces what the partner paid for. The gateway checks both and answers 429 when either runs out.

## Why not let the ALB count?

The lecturer put the obvious question to the class: an ALB is already a layer 7 device. It decrypts HTTPS and reads every header. Why can't it count calls per partner itself?

The lecturer's answer was about jobs. The balancer's job is traffic distribution and availability: this call is for orders, take server A or B, avoid the broken one. It treats every caller identically, and it must be fast and cheap, where "cheap" meant time and upkeep, not money. The gateway is a concierge: who are you, what did you pay for, how much have you used. That is why the lecturer kept the two apart: a system may need a balancer, a gateway, or both.

:::: beat
The deeper reason is shared state. The shop's ALB is several nodes spread across availability zones, separate data centres within one AWS region. Routing `/orders` needs only rules each node keeps in its own memory, so nodes don't need to ask each other anything to route a call ([Why is adding app servers easy but splitting a database hard?](/sessions/scaling-consistent-hashing/06-stateless-or-stateful)). The lecturer tied this to consistent hashing: a good routing rule doesn't need balancers to talk ([How does a hash ring keep most users in place?](/sessions/scaling-consistent-hashing/08-hash-ring)).

A per-partner limit is different. Partner 1's calls land on every node, and each node sees only its own share. To enforce 100 a second in total, the nodes need one count between them. In the class's design, every node looks the key up in a credential store (usually cached) and updates one shared counter in Redis, a network round trip on every call ([Can another server see what this server cached?](/sessions/caching-sharding/03-shared-or-local)). Designs that hand each node a share of the budget save that round trip but hold the limit less exactly; the fold "Per-node limits or one shared counter?" below compares them.

::: fig Local rules vs a shared count
```strip
[ALB node 1] /search -> search group | /orders -> orders group
[ALB node 2] /search -> search group | /orders -> orders group
> routing: the same rules in each node's memory, no questions asked
[gateway node 1] P1: 60 calls this second
[gateway node 2] P1: 55 calls this second
[shared counter] *P1: 115, over 100
> a per-partner limit is about the total, which no single node sees
```
:::

That counter has to be updated safely: if two nodes both read 99, both decide "under the limit" and both write 100, two calls pass and only one is counted. Redis's [`INCR`](https://redis.io/docs/latest/commands/incr/) does the read, the add and the write as one step and returns the new value, so one node sees 100 and the other 101. That suits a fixed-window counter. A shared token bucket has more steps to keep together: work out the refill since the last call, cap it at B, then take a token. Those run as one step too, for example in a short script that Redis runs without interruption.
::::

> Routing needs only rules each balancer node holds alone; an exact limit per caller needs a count all the nodes share, which is why the class put it in a gateway in front.

That doesn't mean a balancer node keeps no state. It keeps plenty of its own, such as its open connections and its own count of unanswered requests per server. What it avoids is state shared between nodes, which would make every pick wait on the network. The lecturer put this as "a load balancer has to be stateless".

::: fold What balancers can do after all | identity, limits, cost
The lecturer drew a sharp line between the two. In practice the line is blurrier:

- **Balancers can check identity.** An ALB can match the caller's IP address, sign users in through an identity provider, and [verify JWTs](https://docs.aws.amazon.com/elasticloadbalancing/latest/application/listener-verify-jwt.html) itself. What it doesn't do is per-caller plans and quotas.
- **Balancers can do simple limits.** NGINX has [`limit_req`](https://nginx.org/en/docs/http/ngx_http_limit_req_module.html) (per NGINX instance; it rejects with 503 unless told to use 429). Envoy has [local](https://www.envoyproxy.io/docs/envoy/latest/configuration/http/http_filters/local_rate_limit_filter) and [global](https://www.envoyproxy.io/docs/envoy/latest/intro/arch_overview/other_features/global_rate_limiting) rate limiting. AWS WAF can attach [rate-based rules](https://docs.aws.amazon.com/waf/latest/developerguide/waf-rule-statement-type-rate-based-high-level-settings.html) to an ALB, counting by IP address or header over 1 to 10 minutes. The lecturer's point holds for keys, plans and quotas, which need a credential store and shared counters.
- **The cost figures are estimates.** "Sub-millisecond" and "three to five times cheaper per million requests" were the lecturer's. The two bill differently. In US East in December 2026, API Gateway's REST APIs, the kind with API keys and usage plans, start at $3.50 per million calls (its cheaper HTTP APIs, $1.00 per million, have no usage plans). An ALB charges by the hour plus capacity units, so for the same kind of traffic its cost per million falls as traffic grows. Compare them on your own traffic with the [API Gateway](https://aws.amazon.com/api-gateway/pricing/) and [ELB](https://aws.amazon.com/elasticloadbalancing/pricing/) pricing pages.
:::

::: fold Per-node limits or one shared counter? | Envoy, local, global
A gateway with N nodes can skip the shared counter and give each node r ÷ N. With 4 nodes and a 100-a-second limit, each node allows 25. That holds only if the partner's calls spread evenly. A partner that keeps one connection open lands on one node and gets 25 a second, not 100. Add a fifth node and every limit is wrong until you change it.

Envoy offers both. Its local rate limit is a token bucket in each Envoy process, cheap and approximate. Its global rate limit asks a separate rate limit service, which keeps the counts in one place (the reference service is written in Go and stores counts in Redis). Envoy's docs suggest using both: the local bucket absorbs big bursts so the global service sees less load.
:::

::: fold Retrying without making it worse | backoff, jitter, Retry-After
Partner 1's bug is a retry storm, and well-behaved clients avoid it in three ways. Wait longer after each failure, for example 0.1 s, then 0.2 s, then 0.4 s (exponential backoff). Add randomness to each wait (jitter), so a thousand clients that failed together don't retry together. Cap the attempts, and when a 429 carries Retry-After, wait at least that long ([RFC 9110](https://www.rfc-editor.org/rfc/rfc9110.html#name-retry-after) defines the header). AWS's [Timeouts, retries, and backoff with jitter](https://builder.aws.com/content/3EumjoZascWd1oZiEgL8ORlv3qE/timeouts-retries-and-backoff-with-jitter) explains backoff, jitter and capped attempts. A retry can also repeat work the server already did; [Why can one tap on Pay charge you twice?](/sessions/network-fundamentals/02-pay-twice) shows when that hurts.
:::

::: check Partner 2 has a token bucket of 50 tokens refilled at 50 a second. After a quiet minute, it sends 80 calls in the same instant. How many get a 429? If it then keeps sending 80 a second, what happens?
The bucket is full at 50, so the first 50 calls pass and 30 get a 429. Sending 80 a second after that, only the refill gets through: about 50 a second pass and 30 a second are refused. The bucket allows a burst up to its size, then holds the average to its refill rate.
:::

::: check A partner's limit is 100 calls per fixed one-second window. It sends 100 calls in the last 10 ms of one second and 100 in the first 10 ms of the next. How many pass? What would a full token bucket with r = 100 and B = 100 do?
All 200 pass the fixed window, because each second's counter sees only 100. The token bucket lets the first 100 through on saved tokens. Between the two bursts, 20 ms at most, it refills at most 2 tokens, so at most 2 of the second 100 pass and the rest get a 429.
:::

::: check Your gateway runs on 3 nodes, each counting in its own memory and allowing 100 calls a second per partner. A partner's calls spread evenly across the nodes. How many a second can it really make, and what are your two fixes?
Up to 300 a second, because each node lets 100 through and none knows about the others. Either give each node a third of the limit, about 33 a second, which breaks when calls don't spread evenly, or keep one shared counter that every node updates atomically, such as a Redis `INCR`, at the cost of a round trip on every call.
:::
