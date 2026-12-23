---
title: "Go deeper"
order: 4
---

# Go deeper

## Choosing a setup

- [Application Load Balancer target for an NLB (AWS)](https://docs.aws.amazon.com/elasticloadbalancing/latest/network/application-load-balancer-target.html): how to register an ALB behind an NLB for fixed addresses, and the TCP-listener rule that comes with it.
- [What is a Network Load Balancer? (AWS)](https://docs.aws.amazon.com/elasticloadbalancing/latest/network/introduction.html): how an NLB picks a target per connection or flow, and its static and Elastic IP addresses.
- [API usage plans and keys (Amazon API Gateway)](https://docs.aws.amazon.com/apigateway/latest/developerguide/api-gateway-api-usage-plans.html) and [request throttling](https://docs.aws.amazon.com/apigateway/latest/developerguide/api-gateway-request-throttling.html): plans, quotas and a token bucket's rate and burst in a real gateway, with why API keys alone don't prove who is calling.
- [RFC 6585, section 4: 429 Too Many Requests](https://www.rfc-editor.org/rfc/rfc6585.html#section-4): the status code a rate limit answers with, in half a page.
- [Global rate limiting (Envoy)](https://www.envoyproxy.io/docs/envoy/latest/intro/arch_overview/other_features/global_rate_limiting): per-process buckets against one shared rate limit service, and why Envoy suggests using both.

## Queues and balancing algorithms

- [Little's Law as viewed on its 50th anniversary (John Little)](https://doi.org/10.1287/opre.1110.0940): the author on what L = λ × W says, why it holds so widely, and where people misuse it.
- [The power of two random choices: a survey of techniques and results (Mitzenmacher, Richa and Sitaraman)](https://www.eecs.harvard.edu/~michaelm/postscripts/handbook2001.pdf): balls into bins, the supermarket model, and why a second random pick changes so much.
- [How useful is old information? (Mitzenmacher)](https://www.eecs.harvard.edu/~michaelm/abstracts/tpds2000.html): why sending every task to the server that looks least loaded backfires when load figures are stale.
- [Supported load balancers (Envoy)](https://www.envoyproxy.io/docs/envoy/latest/intro/arch_overview/upstream/load_balancing/load_balancers): round robin, least request with two choices, and how weights change least request.
- [ngx_http_upstream_module (NGINX)](https://nginx.org/en/docs/http/ngx_http_upstream_module.html): weighted round robin, `least_conn`, `random two`, and passive checks with `max_fails` and `fail_timeout`.
- [The `balance` keyword (HAProxy 3.3 configuration manual)](https://docs.haproxy.org/3.3/configuration.html#4.2-balance): every HAProxy algorithm, including `random` with its draws and its citation of the survey above.
- [Routing algorithms for target groups (ALB)](https://docs.aws.amazon.com/elasticloadbalancing/latest/application/edit-target-group-attributes.html#modify-routing-algorithm): round robin, least outstanding requests and weighted random, and when AWS suggests each.

## Proxies, health and benchmarks

- [httputil.ReverseProxy (Go)](https://pkg.go.dev/net/http/httputil#ReverseProxy): the standard library's forwarding piece for a reverse proxy in Go.
- [RFC 9110, section 15.6: server error 5xx](https://www.rfc-editor.org/rfc/rfc9110.html#name-server-error-5xx): the exact meanings of 502, 503 and 504.
- [Timeouts, retries, and backoff with jitter (Amazon Builders' Library)](https://builder.aws.com/content/3EumjoZascWd1oZiEgL8ORlv3qE/timeouts-retries-and-backoff-with-jitter): how Amazon picks a timeout from latency percentiles, and how retries turn a slowdown into an outage.
- [Liveness, readiness and startup probes (Kubernetes)](https://kubernetes.io/docs/concepts/configuration/liveness-readiness-startup-probes/): the three questions a health check can ask, and what each failure triggers.
- [Outlier detection (Envoy)](https://www.envoyproxy.io/docs/envoy/latest/intro/arch_overview/upstream/outlier) and its [settings reference](https://www.envoyproxy.io/docs/envoy/latest/api-v3/config/cluster/v3/outlier_detection.proto): consecutive failures, success-rate and failure-percentage detection, ejection times and the cap on ejected hosts.
- [Slow start mode (Envoy)](https://www.envoyproxy.io/docs/envoy/latest/intro/arch_overview/upstream/load_balancing/slow_start): ramping a new host's share over a window, and when it doesn't help.
- [Open and closed models (k6)](https://grafana.com/docs/k6/latest/using-k6/scenarios/concepts/open-vs-closed/): why a test that waits for replies hides the slow moments.
- [Constant arrival rate (k6)](https://grafana.com/docs/k6/latest/using-k6/scenarios/executors/constant-arrival-rate/) and [dropped iterations (k6)](https://grafana.com/docs/k6/latest/using-k6/scenarios/concepts/dropped-iterations/): sending at a fixed rate, and what it means when the generator can't keep up.
- [Built-in metrics (k6)](https://grafana.com/docs/k6/latest/using-k6/metrics/reference/): what `http_req_duration` and `http_req_failed` measure, failed requests included.
