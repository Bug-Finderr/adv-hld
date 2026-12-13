---
title: "Which key avoids asking every shard?"

actors: [app, {id: router, label: "Shard router", icon: lb}, {id: s1, label: "Shard 1", icon: db}, {id: s2, label: "Shard 2", icon: db}, {id: s3, label: "Shard 3", icon: db}]
focus: router
---

:::: beat
The coding platform shards its submissions by hashing `submission_id`. Data is even, load is even, and there are as many distinct values as rows, so both tests from the last unit pass. Then a student opens "my submissions for problem 12". The request knows user 77 and problem 12. It does not know a single submission ID, so the router cannot tell where those rows live. It asks every shard, and each shard the team adds is one more reply to wait for.

::: fig
```seq
app -> router: user 77, prob 12
router -> s1: any rows?
router -> s2: any rows?
router -> s3: any rows?
s1 --> router: 2 rows
s2 --> router: none
s3 --> router: 1 row
router --> app: merged, sorted
```
:::

::: predict
What does this request carry that could send it to one shard? What would the key have to be?
:::
::::

## 3. Present in almost every read and write

:::: beat
The shard router turns a key value into a shard. The lecturer called it the load balancer; MongoDB calls its router mongos. A request that carries one exact key value goes to exactly one shard. A request for a range of key values may need a few shards, or [all of them if the key was hashed](https://www.mongodb.com/docs/manual/core/hashed-sharding/), since hashing scatters neighbouring values. A request without the key gives the router nothing to compute with, so it must ask every shard. MongoDB names the two cases [targeted and broadcast operations](https://www.mongodb.com/docs/manual/core/sharded-cluster-query-router/).

A request that has to touch more than one shard is a **fan-out**. The lecturer defined it as going to all servers, but the cost starts at two: he drew a request whose rows sat on two of three shards, and it must wait for both.

::: fig
```seq
app -> router: users 77 and 91
router -> s2: user 77
router -> s3: user 91
s2 --> router: rows
s3 --> router: rows, later
note router: waits for the slower
```
:::
::::

:::: beat
The more shards a request touches, the more network calls it makes, and when it needs every reply, it is only as fast as the slowest one. Google's paper [The Tail at Scale](https://research.google/pubs/the-tail-at-scale/) gives the arithmetic. Take a server that answers in 10 ms but takes a full second one time in 100. A request served by one such server is slow 1% of the time. A request that waits on 100 of them is slow 63% of the time, because if each server's slow moments are independent of the others', the chance that all 100 are fast is 0.99¹⁰⁰, about 37%. And if any one shard is down, the request fails or comes back incomplete.

Writes need the key too. An insert's key value is what picks its shard, and an update or delete by some other column has to search every shard for the row.

::: fig
<Board src="/boards/L05/fan-out-almost.jpg" at="3:03:10" caption="Part of every read and write request: 'every' boxed and 'almost' added beneath, because some requests will always need several shards." />
:::

"Almost", because some queries genuinely need every shard, such as "the 10 fastest accepted solutions to problem 12, from all users". These are **scatter-gather** queries. The router sends the query to every shard, each returns its own 10 fastest, and the router merges them and keeps the overall 10. Accept scatter-gather for rare or background queries, and keep it off the path every user hits.
::::

::: fold Why merging top 10s works | ties, totals
Each solution lives whole on one shard, so any solution in the overall top 10 is also in its own shard's top 10. Break ties the same way everywhere, say by submission ID. MongoDB does the same with a limit: it [passes the limit to each shard](https://www.mongodb.com/docs/manual/core/sharded-cluster-query-router/) and applies it again to the merged result.

A total split across shards is different. "Problems with the most accepted solutions" needs counts, and one problem's accepted solutions sit on many shards. A shard's own top 10 can miss a problem that is only middling everywhere but first overall, so each shard sends its count for every problem it holds, and the router adds them up before ranking.
:::

Back to the opening: shard submissions by `user_id` instead. "My submissions for problem 12" carries user 77, so it goes to the one shard that holds all of user 77's submissions.

::: fold When a common request lacks the key | lookup table, shard in ID
- **Lookup table.** Keep a map from a field the request does carry to the key, such as email to `user_id`. It costs an extra hop, and the map must change whenever that field changes.
- **Put the shard in the ID.** Instagram's 2012 design packed a 13-bit logical shard number into every 64-bit ID it generated, so any request carrying an ID already says which shard holds it ([talk slides](https://media.postgresql.org/sfpug/instagram_sfpug.pdf)).
:::

## 4. Immutable: never changes

If a row's key value changes, the row may now belong on another shard. Then you have to **migrate** it: copy it to the new shard, delete the old copy, and keep both correct while requests keep arriving mid-move. So pick a key whose value never changes, an **immutable** key. MongoDB does let you update a shard key value, but warns that regularly moving documents between shards [can hurt cluster performance](https://www.mongodb.com/docs/manual/core/sharding-choose-a-shard-key/).

## The age test: improve it, then break it

:::: beat
The lecturer ran one candidate through all four tests: shard users by age range. Seven shards: 0 to 12, 13 to 17, 18 to 21, 22 to 23, 24 to 29, 30 to 39, and 40 and over. (The board's ranges shared their edges, 18 to 22 then 22 to 24; real ranges must not overlap.)

Before rejecting it, the lecturer made it better. Use analytics on the user base: draw narrow ranges where most of the audience is and wide ranges where few are, so each shard holds about the same number of users.

::: predict
Every shard now holds the same number of users. Is age a good key?
:::
::::

:::: beat
| Test | Age, even after tuning the ranges |
|---|---|
| Even data and load | Equal users is not equal requests. The wide 40-and-over range may hold as many users as 18 to 21 and send far fewer requests. And when the audience shifts, the ranges need redrawing, which means migrating users. |
| Cardinality | People's ages run to about 120; the lecturer allowed 150 at most. Even one shard per age caps you near 150 shards, and the ranges as drawn cap you at 7, a fail as soon as your scale estimate needs more. |
| In every request | A profile request carries the user ID, not the age. The first lookup for a user asks all seven shards; only once you know the age can later requests go straight to one. |
| Never changes | A birthday that crosses an edge, 17 to 18, moves the user to another shard. |

The lecturer's verdict: it fails all four. Making the data even did not touch the other three problems.

::: fig
<Board src="/boards/L05/age-fan-out.jpg" at="3:08:00" caption="Seven age-range shards. A profile request carries no age, so the first lookup for a user goes to all seven." />
:::
::::

> You cannot test a key against requests you have not listed, so list the requests before you name a key.

## The banking test: requests first

:::: beat
The class's last exercise: shard a bank's data. Candidates include `account_id`, `user_id`, `transaction_id`, sender ID and receiver ID. A student named a field right away. The lecturer: factually right, but zero points. Test 3 is about requests, so the right first move is to ask which requests the system serves. The lecturer listed four and treated them as the frequent ones:

- **Transfer money**: sender, receiver, amount. Sender and receiver are users.
- **Check balance**: user ID, account ID.
- **List all my accounts**: user ID.
- **Transaction history**: user ID, and possibly a date range and one account ID.

::: fig
<Board src="/boards/L05/banking-requests.jpg" at="3:14:00" caption="The four requests as written in class. account_id is underlined in check balance and in transaction history, and nowhere else." />
:::

::: predict
Which candidate appears in all four requests?
:::
::::

:::: beat
**`account_id`?** The lecturer floated it as appearing in almost every request, but the board shows it in only two of the four, and he said it "may" be in the history one. It also breaks on the third request. One user can hold several accounts, so sharding by account can put user 1's accounts A1, A2 and A3 on three different shards. "List all my accounts" carries only the user ID, so it asks every shard. Rejected.

::: fig
<Board src="/boards/L05/account-fan-out.jpg" at="3:16:00" caption="Sharded by account: U1's accounts A1, A2 and A3 sit on three shards, so listing U1's accounts asks all three." />
:::

Branch ID, date range and amount came up for a moment and fall at once: each is in one of the four requests at most. `transaction_id` is in none: a transfer creates one, and the other three never carry it.

**`user_id`** is in all four, because a transfer's sender and receiver are users too. Choose it. That answer rests on the class's request list and its guess at which requests are frequent. With real traffic numbers, or a transfer request that names accounts and not users, run the test again.
::::

## Where does a transfer live?

:::: beat
A, C and D each send B ₹100. Store each transfer only on the sender's shard, and B's transaction history must find every transfer *to* B, spread over the shards of everyone who has ever paid B. Every history request becomes a fan-out.

The fix the class reached: **store the transfer on the sender's shard and also on the receiver's shard.** Sender, receiver and amount stay the same; only the row is copied. B's history now reads one shard. The lecturer compared it to the messaging case study from the earlier HLD course, where each message is stored for both people.

::: fig
<Board src="/boards/L05/banking-both-shards.jpg" at="3:18:30" caption="Transfers from A, C and D are stored on each sender's shard and also copied to B's shard, so getTransHist(B) reads only B's shard." />
:::

The board stops there. To build it, each copy also needs an owner, the user whose shard it lives on, and a shared transfer ID that marks both rows as one transfer.
::::

:::: beat
So one transfer now touches two shards, and its two parts need different guarantees: the balance changes and the history rows.

- **The money must move all or nothing.** Debiting A's balance and crediting B's touch two shards when A and B live apart. One database can make its own changes all or nothing; two shards need a protocol across machines, classically the two-phase commit from [Why did the app show the old price?](/sessions/caching-sharding/05-stale-price). [Replication, CAP and quorums](/sessions/replication-cap-quorums/) covers cross-shard transactions and what they cost.
- **The history rows are a view of that transfer.** They can be written after the transfer commits, from a record of the transfer saved in the same transaction as the balance changes, so after a crash the missing history rows can still be written from it. Make each row unique on owner plus transfer ID and write it only if it is absent, so a retried write still leaves one row. B may see the entry a moment late, which is fine if the product allows it.

::: fig One transfer, two shards
```strip
[must be atomic] *debit A | *credit B
[written after] A's shard: t1, owner A | B's shard: t1, owner B
> unique on owner plus t1, so a retry cannot add a second row
```
:::
::::

::: fold Asides from the class | interviews, gRPC, case studies
- **AI tools in interviews.** Ask the interviewer whether you may use an AI assistant. If yes, use it like a software developer, not a layman: they will judge how you use it.
- **RPC and gRPC** come in the course's two microservices classes. The first covers patterns for carving services out of a monolith; the second covers communication between processes, including RPC and gRPC.
- **Revise one full case study** from your earlier HLD course before the advanced material. It rehearses scale estimation, trade-offs, choosing a database system and schema design.
- **Scaling AI systems**: for inference servers, training infrastructure, GPU estimates and key-value cache sizing, the lecturer pointed to the ML system design and LLMOps course.
- **Next class:** more shard key examples, including ones where `user_id` is wrong, then replication, CAP, PACELC and quorums: [Replication, CAP and quorums](/sessions/replication-cap-quorums/). The full case study the lecturer weighed, IRCTC or Netflix, became [Case study: video streaming](/sessions/video-streaming/).
:::

::: check Contest submissions are sharded by `user_id`. The contest leaderboard needs every participant's score. Is that a problem?
It is a scatter-gather query across every shard. That is fine here because it does not run on every page view: a scheduled job builds the leaderboard and a cache serves it, as in [What happens when a thousand requests miss at once?](/sessions/caching-sharding/07-stampede). If every leaderboard view queried all shards, it would be.
:::

::: check Why is `email` a risky shard key for users, even though it is unique and present in every login request?
Users change their email. With many shards the new value usually maps to a different shard, and then the change means migrating all of that user's rows. Shard by `user_id` and keep a lookup from email to user ID for logins.
:::

::: check A request fans out to 20 shards. Each shard is slow one time in 100. Roughly how often is the request slow?
About 18% of the time, if the shards are slow independently. The request is fast only if all 20 are fast: 0.99²⁰ is about 0.82, so roughly 1 in 5 requests waits on a slow shard, against 1 in 100 for a single-shard request.
:::
