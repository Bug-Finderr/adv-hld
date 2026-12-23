---
title: "Why does dig show a different TTL every time you run it?"

actors: [{id: laptop, label: "Laptop", icon: laptop}, {id: res1, label: "Resolver 1", icon: dns}, {id: res2, label: "Resolver 2", icon: dns}, {id: auth, label: "Authoritative server", icon: dns}]
focus: laptop
---

:::: beat
After class, the lecturer asked for `vimeo.com`'s address five times in about a minute with `dig vimeo.com +noall +answer`. The TTL, the seconds a copy of the answer may be kept, came back as 597, then 48, then 522, then 508, and a little later 11. "No one configures a TTL like 597," he said.

::: fig
<Board src="/boards/L08/vimeo-countdown.jpg" at="2:23:00" caption="Four runs of dig vimeo.com, with the terminal's clock on the right: TTLs of 597, 48, 522 and 508 seconds. The fifth run, at 11, came later." />
:::

::: predict
Did Vimeo change its TTL between runs? What would you run to find out?
:::
::::

## Reading one line of dig

:::: beat
`dig` (on macOS and Linux) sends one DNS question and prints the reply. `+noall +answer` hides everything but a short header and the answer: one record per line, five fields each.

::: fig One line: vimeo.com.  597  IN  A  162.159.138.60
| Field | Here | Means |
|---|---|---|
| Name | `vimeo.com.` | The name this record belongs to, usually the one you asked about (in a CNAME chain, each step's own name); the final dot stands for the root |
| TTL | `597` | Seconds this copy may still be kept |
| Class | `IN` | Internet, the only class in everyday use ("IN means internet", as the lecturer put it) |
| Type | `A` | An IPv4 address; `NS` lists name servers, `CNAME` says "ask about that other name" |
| Value | `162.159.138.60` | The answer itself |
:::
::::

Without `+noall`, dig also prints who answered. Read that first. A normal query shows a line such as `;; SERVER: 8.8.8.8#53(8.8.8.8)`, and a trace prints `;; Received … bytes from …` after each block.

- If a **resolver** answered (the server that looks names up for you and caches the results), the TTL may belong to a cached copy.
- If one of the domain's own servers answered (an **authoritative server**, which holds the domain's records), the flags line includes `aa` (authoritative answer), and for an ordinary record the TTL is the owner's full setting.

The lecturer's laptop sent its questions to Google's public resolver; `scutil --dns`, the command the class ran on macOS, shows which resolver your machine uses (`ipconfig /all` on Windows). [Where does the browser look for amazon.com's address first?](/sessions/application-layer/03-dns-caches) has the full how-to in its last fold.

## A countdown, not a setting

:::: beat
The TTL a resolver returns is how long *its copy* has left. A copy fetched a moment ago shows the owner's full value. Every second it sits in the cache, the number drops by one. At zero the copy expires, and the next question makes the resolver fetch again, so the number jumps back up, normally to the full value.

`hotstar.com` showed both halves. Its full value is 60, and in about two seconds the class saw 60, then 46, then 47. A personal blog the lecturer tried showed its full 1,800 on a fresh fetch, and lower numbers such as 1,783 and 1,773 when cached copies answered.

::: fig
<Board src="/boards/L08/hotstar-countdown.jpg" at="2:23:50" caption="hotstar.com asked three times in about two seconds: TTLs of 60 (a fresh fetch), 46, then 47." />
:::
::::

> A TTL in a resolver's answer is how long that one cache may still keep its copy; only the domain's own servers show what the owner set.

Look at 46 and then 47. A copy only counts down, and a copy the resolver had just refreshed would start again at 60, so a 47 one second after a 46 came from a different copy.

Vimeo's runs say the same. Between the 597 and the 522, the terminal's clock moved by 22 seconds at most, so the same copy would have shown 575 or more, and a fresh one its full value. At least three copies answered: one near 600, one near 520 (the 522 and 508 fit one copy aging), and one near the end of its life (48, later 11).

:::: beat
Why would one resolver hold several copies? Because one resolver address is many machines. The lecturer's laptop was set to Google's public resolver, 8.8.4.4 and 8.8.8.8. Each address is answered from data centers worldwide by anycast, one address announced from many places ([How can one IP address answer from a hundred cities?](./05-anycast-routing)), and inside each data center the machines that first meet a question keep small caches of their own ([Google](https://developers.google.com/speed/public-dns/docs/performance)), filled at different moments. Two questions a second apart can land on different ones. When checked on 23 December 2026, two questions to 8.8.8.8 a moment apart answered 306 for `vimeo.com`, then 691.

Vimeo has no say in which resolver answers; what differs is the copies behind Google's addresses. The lecturer put the jumps down to "Vimeo keeps on changing the resolvers".

::: fig
```seq
laptop -> res1: vimeo.com?
res1 --> laptop: 597 s left
laptop -> res2: vimeo.com?
res2 --> laptop: 48 s left
note res1,res2: Google's resolver, separate caches
```
:::
::::

## Ask the owner for the real number

:::: beat
To see the configured TTL, skip the caches and ask one of the domain's own name servers. Find them with `dig vimeo.com NS +short`, then ask one directly: `dig @ns-1463.awsdns-54.org vimeo.com +noall +answer`. An authoritative server holds the zone itself, not a copy with a clock, so it always answers with the full value.

On 23 December 2026, Vimeo's own Route 53 server answered 900. If it was 900 in class too, every number the class saw was a countdown: the copy showing 597 had been fetched about five minutes earlier, the one showing 48 about 14 minutes earlier. A question to 1.1.1.1 that day happened to arrive just after a fetch and showed 900, the full value.

::: fig
```seq
laptop -> auth: vimeo.com?
auth --> laptop: 900, flag aa
note auth: holds the zone, no countdown
```
:::
::::

## Reading a trace for TTLs

:::: beat
`dig +trace` makes your laptop ask the servers itself, from a root server down to the domain's own; [How does a resolver find amazon.com's address?](/sessions/application-layer/04-dns-hierarchy) walks through it in its last fold. It uses your resolver only at the start, for the list of root servers, and for any name server address a referral leaves out. The class ran `dig +trace +nodnssec @1.1.1.1 stripe.com`, so that first block came from Cloudflare's resolver. The lecturer called 1.1.1.1 a root server; it is a resolver, and that is exactly why its block can be a countdown.

Read each block's TTL together with who answered it:

::: fig
<Board src="/boards/L08/stripe-trace.jpg" at="2:18:00" caption="The end of dig +trace stripe.com: the .com server's referral to Stripe's four Route 53 servers at 172,800 seconds, then Stripe's own server answering three addresses at 60 and its own NS records at 43,200." />
:::

| Block | TTL | Answered by, so the TTL is |
|---|---|---|
| `.` NS, the 13 root servers | 513,248 | 1.1.1.1, a resolver: a countdown from 518,400 |
| `com.` NS | 172,800 | A root server: the root zone's setting |
| `stripe.com.` NS | 172,800 | A `.com` server: Verisign's setting |
| `stripe.com.` A, three addresses | 60 | Stripe's Route 53 server: Stripe's setting |
| `stripe.com.` NS | 43,200 | Stripe's Route 53 server: Stripe's setting |
::::

The lecturer ran the trace more than once: the first row comes from his first run, the rest from a later one, which the board shows. The rule: in a trace, only the block from your resolver can be a countdown; every later block comes straight from the servers that hold the data. The four name servers are the same four from [Why does Route 53 give every zone four name servers?](./04-four-name-servers)

::: fold Two TTLs for one name server list | RFC 2181, parent vs child
Stripe's name server list appears twice, with two TTLs: the `.com` server's referral says 172,800, and Stripe's own server says 43,200. Which does a resolver keep? [RFC 2181 §5.4.1](https://www.rfc-editor.org/rfc/rfc2181.html#section-5.4.1) ranks data by where it came from: records from the zone's own server in an authoritative answer outrank the referral's, which sits near the bottom. So a resolver that has seen both should use Stripe's 43,200. Resolvers differ in practice, and AWS's [guide to moving DNS](https://docs.aws.amazon.com/Route53/latest/DeveloperGuide/migrate-dns-domain-in-use.html) warns that some keep the parent's TTL.
:::

## Same name, different answer by place

:::: beat
Students in India asked for `stripe.com` and got two addresses with a TTL of 30; the lecturer, in Europe, got three at 60 every time he tried. A 30 might just be a 60 counting down, so ask the owner. On 23 December 2026, Stripe's own server `ns-423.awsdns-52.com`, asked directly from India six times, answered two addresses at 30 every time, though not always the same two.

So the 30 is configured, not a countdown. Two students got 30 in the same few minutes that the lecturer kept getting 60, so Stripe's DNS host is most likely choosing by where the question comes from, a Route 53 **routing policy** (a rule that picks the answer by location, latency or weight). The changing pairs from one place suggest weights or rotation on top. Which policies Stripe uses can't be seen from outside ([Which Route 53 routing policy fits which job?](/sessions/failover-and-layers/05-routing-policies)). By default Route 53 sees the resolver's address, not yours, a limit [What do you control when you buy a domain?](/sessions/application-layer/05-buying-a-domain) explains.

::: fig
```seq
laptop -> auth: stripe.com? asked from India
auth --> laptop: 2 addresses, TTL 30
laptop -> auth: stripe.com? again
auth --> laptop: 2 other addresses, TTL 30
note auth: Europe, in class: 3 addresses, TTL 60
```
:::
::::

The lecturer guessed in class that Stripe configures 30 for that region, and the check is consistent with that. His other guess, that three addresses mean one balancer node per availability zone, stays a guess ([How do you point a name at a balancer whose IPs keep changing?](./06-alias-records)).

::: fold Try it yourself | dig, Resolve-DnsName, live values
**macOS and Linux.** Run `dig @8.8.8.8 vimeo.com +noall +answer` three times and watch the TTL; naming the resolver keeps your machine's other settings out of it. Then `dig vimeo.com NS +short` for its name servers, and `dig @ns-1463.awsdns-54.org vimeo.com +noall +answer +norecurse` for the owner's setting.

**Windows PowerShell.** `Resolve-DnsName vimeo.com -Server 8.8.8.8 -DnsOnly` shows a TTL column; run it a few times. For the owner's view: `Resolve-DnsName stripe.com -Server ns-423.awsdns-52.com -NoRecursion -TcpOnly` (keep `-TcpOnly`, as [How does a resolver find amazon.com's address?](/sessions/application-layer/04-dns-hierarchy) notes).

What this proves: how long each cache that answered had left, and the owner's setting. What it can't: which machine behind the resolver's address answered, or what users elsewhere get.

Checked from India on 23 December 2026; live values change, so expect different numbers:

| Name | Owner's own server | Public resolver |
|---|---|---|
| `vimeo.com` | 900 | 8.8.8.8: 306, then 691; 1.1.1.1: 900 |
| `hotstar.com` | 60 | 60 |
| `stripe.com` | 30, 2 IPs | 30 |
| `www.airbnb.com` | 3,600 | 2,361 |
| `news.ycombinator.com` | 1 | 1 |
:::

::: check You run `dig` for a name twice, ten seconds apart, and see a TTL of 200, then 250. What can you conclude?
They can't be one copy aging, because a copy only counts down. Most likely a different cache answered, such as another machine behind the same resolver address. Either way, unless the resolver overrides TTLs with its own minimum, the owner's setting was at least 250 when that copy was fetched. To learn the setting itself, ask one of the domain's own name servers directly; it answers with the full value every time.
:::

::: check In a `dig +trace`, the root list shows a TTL of 400,000 and the `com.` NS records show 172,800. Which is a countdown, and how long ago was it fetched?
The root list. It came from your resolver's cache, and 518,400 minus 400,000 is 118,400 seconds, so if that cache kept the full six days, it fetched the list about 33 hours earlier. The `com.` records came straight from a root server, which holds the root zone, so 172,800 is the setting.
:::

::: check A colleague in Europe and you in India look up the same name through public resolvers and see TTLs of 60 and 30. How do you tell a countdown from a different configured answer?
Ask one of the domain's own name servers from each place. Its answer is never a countdown, so if yours says 30 and your colleague's says 60 every time you ask, the owner's DNS host gives different places different records. If both say 60, your 30 was most likely a cached copy counting down. Watching your resolver's number fall doesn't settle it, because a configured 30 counts down too. One catch: the host could still answer your resolver differently from your laptop, because it sees the resolver's address, not yours.
:::
