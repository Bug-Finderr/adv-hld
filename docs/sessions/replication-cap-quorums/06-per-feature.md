---
title: "Which features can live with a stale answer?"

actors: [phone, app, {id: leader, label: "Leader", icon: db}, {id: f1, label: "Follower 1", icon: db}]
focus: leader
---

:::: beat
The lecturer put a poll to the class: during a network partition, should an e-commerce site choose consistency or availability? That is, should a replica that can't reach the others refuse to answer, or answer with what it has? The vote came out 88 to 12 for availability. He said both answers were wrong, and then asked the same question about IRCTC.

::: fig
<Board src="/boards/L06/cap-per-feature.jpg" at="1:22:30" caption="The lecturer's list. Banking transactions and BookMyShow's book-ticket feature get a C, for consistency. E-commerce and IRCTC get no letter." />
:::

::: predict
Why would both answers be wrong? Name one e-commerce feature that can safely show a stale answer and one that can't.
:::
::::

The choice itself comes from [Why can't replicas be fresh, fast and always answering?](/sessions/replication-cap-quorums/05-fresh-fast-available). In this session's model a **leader** takes every write and **followers** copy it and serve reads, so a follower can return a **stale** value, one a newer write has already replaced. During a partition you pick **C**, refuse on the cut-off side, or **A**, answer from it, called CP and AP. With no partition you still pick **L**, confirm writes fast, or **C**, make them wait until the copies have them.

## First ask: is the stale value a problem?

Before any of that, the lecturer asked the question he called probably the most important of the session: is the stale value actually a problem? "You should not start solving the problem the moment you see it." The leader has 20 and a follower still says 10. Whether that matters depends entirely on what the 10 is.

- **Counts nobody checks exactly.** Instagram likes, reel views, live viewers on a cricket stream. Nobody can tell 17.5K from 17,500 or 17,512; the lecturer wrote 17.5K on the board. A count a few seconds behind is fine.
- **Money.** A bank balance after a transfer, a stock trade. A wrong value here can cost someone money, so these need care, and the next sections show exactly where.
- **Trend data.** Events stored to watch a trend: you can sample them, batch the writes, even lose some, and the trend still shows.

::: fold The Hotstar estimate | a hypothetical
The lecturer went further for live viewers: a streaming site could show a number estimated from previous matches and correct it later, and nobody would complain. That is his hypothetical, not something Hotstar is known to do, and it is not a stale copy at all: an estimate was never the real count. It shows how little exactness a viewer counter needs.
:::

:::: beat
The lecturer listed three outcomes: immediate consistency, eventual consistency, or sometimes "no consistency at all". They are three separate decisions, not three settings of one dial.

::: fig Three decisions
| Decision | What it promises | Example |
|---|---|---|
| Immediate consistency | Every read after a confirmed write sees it | A bank transfer |
| Eventual consistency | Copies lag, but once writes stop they all agree | Likes read from a follower |
| Dropping events on purpose | Some writes are never counted at all | Sampled trend data |
:::

Eventual consistency delays writes reaching the copies; it never decides to drop one. Sampling drops events on purpose, and a counter kept only in a cache's RAM loses everything since its last save when the cache crashes ([How do you count views without drowning the database?](/sessions/caching-sharding/08-write-back)). Whether an acknowledged write survives a crash is **durability**, a separate guarantee from either.
::::

## Requirements first, then one answer per API

The poll failed because the question was too big. The lecturer's method for any design:

1. **Functional requirements:** the features and APIs, and for each one, whether it reads data or changes it.
2. **Non-functional requirements,** per API: how fast, how available, how consistent.

A whole e-commerce site or IRCTC has dozens of APIs, and each gets its own answer. That is why the board marks "banking transactions", not banks: "I'm not saying read the balance. I'm not saying do other hundred things which banks provide. Only a banking transaction." Eric Brewer, who first stated CAP, makes the same point: the choice between C and A "can occur many times within the same system at very fine granularity" ([CAP Twelve Years Later](https://sites.cs.ucsb.edu/~rich/class/cs293b-cloud/papers/brewer-cap.pdf)).

> There is no consistent or available company, only APIs that can or can't live with a stale answer.

:::: beat
Here are the class's examples, one row per API, with both of the choices from the previous unit: first during a partition, then with none.

::: fig One answer per API
| API | Partition / normal | Why |
|---|---|---|
| Likes, views, live viewers | A / L | Nobody can tell 17.5K from 17,512 |
| Trend events | A / L | Sampled anyway |
| Bank: show balance | A or C / L or C | A product call: a stale screen misleads but moves no money |
| Bank transfer, stock trade | C / C | Money moves on this answer |
| BookMyShow: book a ticket | C / C | No seat sold twice |
| E-commerce: search | A / L | A separate search store lags anyway |
| E-commerce: buy limited stock | C / C | One designer piece, one buyer |
| IRCTC: search trains | A / L | Planned changes are known well ahead |
| IRCTC: seat count | A / L | It changes while you look |
| IRCTC: confirm a seat | C / C | Conflicting bookings can't both commit |
:::
::::

## A bank is many features

:::: beat
The lecturer's example: you have ₹1,00,000 and transfer ₹50,000. The transfer lands on the leader, then a partition cuts a follower off, and it still says ₹1,00,000. Read your balance there, the lecturer said, and you might make a wrong decision or buy what you can no longer afford; a student added that the balance could go negative.

Showing and spending are different APIs. A stale screen can mislead you. You overspend only if the debit doesn't check the current balance as it subtracts, for example because it trusts a stale copy. Make the debit one conditional statement on the leader and it can't:

```sql
UPDATE accounts
SET balance = balance - 60000
WHERE id = 7 AND balance >= 60000;
```

The row changes only if the money is there now, on the copy that takes writes; zero rows changed means the payment is refused. If two debits race, PostgreSQL at its default isolation level makes the second wait for the first and re-checks its condition against the new balance. At stricter levels the second fails with an error, and the app must retry it ([transaction isolation](https://www.postgresql.org/docs/current/transaction-iso.html)).

::: fig
```seq
phone -> app: show balance
app -> f1: read balance
f1 --> app: ₹1,00,000, stale
phone -> app: pay ₹60,000
app -> leader: debit if balance covers it
leader --> app: refused, ₹50,000 left
ok leader: no overspend
```
:::
::::

So the transfer and the debit need C. The balance screen is a product call: read it from the leader for the owner's own account right after a transfer, or show a follower's copy with the time it was last updated.

::: fold The bank vs Google comparison | an analogy
The lecturer: even well-run private banks sometimes refuse transactions while Google seems always up, because banks choose consistency during a partition and let you transact again once the network is back. Treat that as an analogy, not evidence. A bank outage can come from maintenance, overload or a bug, and Google's services go down too, as in its [June 2025 incident](https://status.cloud.google.com/incidents/ow5i3PPK96RduMcb1SsW). What holds is the principle: when money moves, refusing beats answering from a copy that may be behind.
:::

## Search can lag; booking can't

**BookMyShow.** Booking a ticket must never sell a seat twice, sell a seat already booked, or sell a seat in a show that was cancelled. That is C.

**E-commerce.** In the lecturer's description, e-commerce search doesn't run on the main database but on a separate store built for search, which can list items no longer in stock. For search and browse, availability and speed matter more: A and L. Buying and paying are where two people can race for the same item: C. A student objected that during a Big Billion Day sale, extra orders can be filled by restocking later. True for ordinary goods, and then overselling is a business choice. But some designer pieces are made only once, and two buyers can't both have one.

**IRCTC search.** Searching trains between two stations on a date can lag. The lecturer's reasoning: a new or discontinued train is decided long before it runs, from the railway budget to the first run, so search copies have time to catch up. That covers planned changes. A train cancelled after a flood or an accident can change at short notice, so search may show a train that won't run, and the booking step has to check the live record. The design that lets one shard decide each seat is in [Why would IRCTC sell the same seat twice?](/sessions/replication-cap-quorums/03-double-booked-seat)

:::: beat
**The seat count.** The lecturer called keeping it consistent impossible: while you look at the number, others are booking. More exactly, a count can be correct at the moment it is read, but it is not a promise. His walkthrough: you see 153 seats, pick the train, fill a long form with every passenger's details, choose a payment method, pay, and the seats are gone.

::: fig 153 seats at search, none at payment
```strip
[search] *153 available
[pick a train] long form -> names | ages | preferences
[payment page] choose a method
[pay] !153 available | sold out
> looking at the count reserved nothing; only the booking step decides
```
:::

During Tatkal, IRCTC's quota that opens the day before the train leaves its starting station, seats go even faster. Some booking sites show "filling fast" or "only a few left" instead of a number. The lecturer gave two reasons: to nudge you to book now, and because an exact count would be wrong by the time you pay. Both are plausible; they are his explanations, not reasons IRCTC has stated.
::::

**Confirming a seat** is where C is required, but exactly what is required matters. A confirmed booking means no conflicting booking for that seat can also commit. It does not mean every replica holds it the moment you are told. Two rules get you there:

1. Every booking runs one atomic check-and-reserve on the same authoritative record, such as the leader for that seat, so two buyers can't both pass the check.
2. "Confirmed" waits until enough copies hold the booking to survive a crash. That can be a majority while one copy still lags.

The lecturer put it as the seat being allocated "in all the replicas". Which bookings conflict (same train run, same seat, overlapping stretches of the route) is worked out in [Why would IRCTC sell the same seat twice?](/sessions/replication-cap-quorums/03-double-booked-seat)

## When both sides keep taking writes

:::: beat
So far the cut-off side only had to decide about reads. Writes are where a partition does lasting damage. Take one train's seats, kept as five copies: the leader and two followers in Hyderabad, two followers in Pune. The link between the cities breaks, and Pune's users can still reach Pune.

::: fig One train's seats, the link between the cities cut
| | Hyderabad: leader, Followers 1 and 2 | Pune: Followers 3 and 4 |
|---|---|---|
| Copies | 3 of 5, a majority | 2 of 5 |
| Booking a seat | Goes on, if the leader waits for a majority | C: refuse or wait. A: take it locally |
| Reads that must be fresh | Served | C: refused |
| Reads that may lag | Served | A: answered from Pune's copy |
:::

Which side can still confirm writes depends on where the leader sits and what it waits for. Hyderabad holds the leader and a majority, so if the leader waits for a majority, Hyderabad keeps booking; if it waited for every copy, nobody could book. Pune can't book either way: in leader-follower a follower never accepts a write, so for writes Pune has chosen C whether anyone planned it or not.
::::

Choosing A for writes needs servers that all accept them: a leader in each city, called **multi-leader**, or a store with no leader that writes to whichever replicas it can reach. Then both sides keep booking, and neither knows what the other accepted. Nothing looks wrong until the link heals and the copies compare notes. Unrelated writes combine cleanly. A **conflict** is a record changed differently on each side, or two writes that break one rule together, such as two bookings for the same berth. There are three ways to make the copies agree.

1. **Merge,** when the changes combine. A counter that records each side's increments separately can add them up, and items added to a set can all be kept. Amazon's Dynamo ran shopping carts this way: "Add to Cart" is never rejected, divergent versions of a cart are merged later, and the paper admits the price, "deleted items can resurface" ([Dynamo paper](https://www.allthingsdistributed.com/files/amazon-dynamo-sosp2007.pdf), section 4.4).
2. **Last write wins.** Keep the version with the later timestamp. The other write vanishes without an error, and drifting clocks can even pick the older one ([How many replicas must a read ask to see the latest write?](/sessions/replication-cap-quorums/08-read-quorums)).
3. **Hand it to the business.** Flag both, keep one, and make the other right outside the database: cancel the booking, refund it and apologise.

Which one fits depends on the data. Carts, counters and lists merge. A seat can't: two passengers holding one berth has no merged answer, only a refund. Data like that needs C for writes: the side without the majority refuses or waits, and its users see an error instead of a booking that may be undone later.

## Four ways an answer goes wrong

:::: beat
Wrong answers in this session come from four different places. Name which one you are facing before choosing a fix.

::: fig Four situations
| Situation | Example | The design question |
|---|---|---|
| Healthy network, copying still in progress | The leader has 20, a follower still 10 | How much latency will you pay for freshness? |
| Network partition | A cut-off follower still has 10 | Should it answer or refuse? |
| Partition, both sides taking writes | Each city booked the same berth | Can these writes merge, or must one side refuse? |
| The world changes while you look | 153 seats at search, none at payment | Did looking reserve anything? |
:::

Only the first three are about replicas. The fourth happens even with a single database: a perfectly fresh read describes the moment it was taken, and only the step that commits the booking can decide.
::::

::: check An e-commerce product page shows the price, the stock left and the reviews, and its Buy button reserves stock. During a partition, which of these get A and which get C?
Reviews and the stock-left label get A: a stale review or a slightly wrong "5 left" misleads no one badly. During a partition the label can lag, and even a fresh one is right only at the moment it's read, like the seat count. The reservation gets C if stock is truly limited, done as one conditional update on the leader so two buyers can't both take the last item. The price is a product call: browse can show a stale copy, but checkout should charge a price the customer saw and the leader confirms.
:::

::: check A follower cut off by a partition shows a customer ₹1,00,000, though a ₹50,000 transfer already left the account. Can the customer spend the missing ₹50,000?
Not if the debit is checked on the leader. The stale screen can mislead them into trying, but a debit that runs as one conditional update on the leader ("subtract only if the balance covers it") sees ₹50,000 and refuses anything more. Overspending needs a debit that doesn't check the current balance as it subtracts, such as one that trusts the stale copy.
:::

::: check IRCTC confirms your seat while one replica of the train's shard hasn't received the booking yet. Is the confirmation wrong?
Not by itself. A confirmation promises that no conflicting booking for that seat can also commit. That holds if every booking runs one atomic check-and-reserve on the same authoritative record, such as the leader, and the confirmation waits until enough copies hold the booking to survive a crash, even while one replica catches up. It would be wrong only if two conflicting bookings could both pass their checks, for example because one was checked against the lagging replica, or because checking and reserving were separate steps.
:::
