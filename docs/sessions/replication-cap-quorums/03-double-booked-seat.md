---
title: "Why would IRCTC sell the same seat twice?"

actors: [{id: u1, label: "User 1", icon: user}, {id: u2, label: "User 2", icon: user}, app, {id: router, label: "Shard router", icon: lb}, {id: s1, label: "Shard 1", icon: db}, {id: s2, label: "Shard 2", icon: db}]
focus: router
---

:::: beat
IRCTC, Indian Railways' booking site, lets you search trains, book a ticket, cancel it and see your booking history. The lecturer put forward sharding by user ID, so that your booking history sits on one shard, built the plan on the board and asked what could go wrong.

The train table, with each train's route, stops and timings, is small and rarely changes, so copy it whole onto every shard. Users A and B live on the first shard, T and P on the second, C and L on the third. Search reads the local train copy, a booking is written to the user's own shard, and history reads that same shard. Every request touches one shard.

::: fig
<Board src="/boards/L06/irctc-user-shards.jpg" at="0:35:10" caption="Three shards, each with its own copy of the train database (green) and its own users: A and B, T and P, C and L. A request from user B goes to the first shard." />
:::

::: predict
Every request touches one shard, and each shard runs proper transactions. What still goes wrong when thousands of people book at once?
:::
::::

## Four requests, four candidate keys

Run the method from [Should chat messages be sharded by user or by conversation?](/sessions/replication-cap-quorums/02-chat-shard-key). The requests: **search** carries a from station, a to station and a date. **Book** carries the user, the train, the date, a seat and the two stations. **Cancel** carries a booking. **History** carries the user. Three keys came up in class, and the fix adds a fourth.

| Candidate | Who decides a seat? | Requests on one shard |
|---|---|---|
| Trip or booking ID | No single shard | Only cancel; a new booking has no ID yet, and search and history ask every shard |
| Pickup or drop city | Every city the train stops at | Search, book and cancel; history asks every shard |
| User ID, trains copied | Every shard, from its own copy | All four |
| Train run | Exactly one shard | Book and cancel; search reads a copied timetable; history asks every shard or a second store |

**Trip or booking ID** fails the way the banking transaction ID did in [Which key avoids asking every shard?](/sessions/caching-sharding/10-avoid-fan-out). It assumes the ID is created when you book, so a search or a new booking has nothing to route by. An app could create the ID before booking, but that still routes no search, and two bookings for the same seat get two different IDs that may land on two shards.

**Pickup or drop city**, say the city where the journey starts, makes a search from that city local. But one train run picks up passengers at many cities, so bookings for the same seat made from different starting cities land on different shards. Shard by the drop city and journeys ending at different stations split the same way. Either way one seat's bookings end up on several shards, which is the same failure as the next plan.

## Why the user ID plan looks right

The plan had a strong defence. A student pointed out that history is rarer than search and booking, so it should not drive the key. True, the lecturer said, but with the train table copied, search and booking are one-shard requests too. Nothing fans out.

The copy is cheap because the table is small: the lecturer put it at 25,000 to 30,000 trains, changed only by the railway budget adding or removing trains, or by emergencies. That is thousands of rows, small enough to copy everywhere.

::: fold The official count | Year Book 2024-25
The lecturer's figure is his estimate. The [Indian Railways Year Book 2024-25](https://rb.indianrailways.gov.in/public/cms/pdf/reports/Indian_Railways_Annual_Statistical_Statements%2C_2024-25_%28Bilingual%29/Indian_Railways_Year_Book%2C_2024-25_%28English%29/2026/06/1782386987161INDIAN_RAILWAYS_YEAR_BOOK%2C_2024-25_ENGLISH.pdf#page=28) reports 13,940 passenger trains run daily, 6,089 of them suburban EMUs. That counts daily services, a different measure, but either way the table stays in the thousands of rows.
:::

## "It would be inconsistent." "What would be inconsistent?"

:::: beat
A student said the design would be inconsistent. The lecturer pushed back: what exactly? Each user's data sits on one shard, so a transaction there is easy. "Inconsistent" is not an answer until you name the rule that breaks. A student then named it: two people booking the same seat. That is the concurrency problem from BookMyShow in the low-level design course. In the diagrams here, User 1 and User 2 are the board's B and T.

The seat map is part of the copied train table, so every shard holds its own copy of every seat. User 1 books seat 23 through Shard 1, which checks its copy: free. User 2 books the same seat on the same train, route and day through Shard 2, which checks its own copy: also free. Both local transactions commit. Every shard did its job, and the seat is sold twice. With three shards it can be sold up to three times, once per shard.

::: fig
```seq
u1 -> app: book seat 23
u2 -> app: book seat 23
app -> router: route by user
router -> s1: B: is 23 free?
router -> s2: T: is 23 free?
ok s1: booked
ok s2: booked
bad s1,s2: sold twice
```
:::
::::

:::: beat
Now state the broken rule precisely, because the fix depends on it: **two bookings that are still valid must never hold the same seat on the same train run for overlapping parts of the route.** The class treated a seat as simply free or taken, which is the same rule with the route left out.

::: fig
<Board src="/boards/L06/irctc-double-booking.jpg" at="0:38:10" caption="Users B and T land on different shards, each with its own copy of the train data. The same seat is circled in both copies of the seat map, joined by the red arrow: a double booking." />
:::

> A local transaction protects only the rows on its own shard, so keep the rows one rule guards together, or pay for a cross-shard transaction on every sale.

::::

## The fix: shard by train run

:::: beat
Coordinating every booking across shards would be slow and hard, the lecturer said. Instead, put everything one rule guards on one shard: shard by **train run**, a train ID plus the date it leaves its first station. Use that date, not each passenger's boarding date: on an overnight run, someone boarding after midnight is still on the same run. The board wrote `train-id`; the lecturer said train ID or route ID, meaning a specific train going from here to there on a specific day. Every seat and every booking of that run now live on one shard.

One shard can then decide with an ordinary local transaction: lock the seat's row, or claim it with a conditional update that only succeeds if the seat is still free. The first booking changes one row; the second finds the seat taken and changes none.

```sql
UPDATE seats SET booking_id = 'B1'
WHERE run_id = 'R1' AND seat = 23 AND booking_id IS NULL;
-- 1 row: yours. 0 rows: someone got there first.
```

::: fold What a real railway adds | berth allotment, legs
The class's version leaves out two things. On IRCTC you don't pick a seat: you give a berth preference, and the [allotment depends on availability](https://contents.irctc.co.in/en/bookEticket.html). That changes nothing here, since a shard allotting seats from its own copy of the seat map double-sells just the same.

And a berth can be sold for separate legs that don't overlap. IRCTC's [Tatkal FAQ](https://contents.irctc.co.in/en/TatkalFaq.html) says "the same Tatkal berth/seat may be booked in multiple legs till preparation of charts". So a real booking checks for an overlapping booking instead of a free-or-taken flag. A database can enforce that too, for example with PostgreSQL's [exclusion constraints on ranges](https://www.postgresql.org/docs/current/rangetypes.html#RANGETYPES-CONSTRAINT), as long as all of a run's bookings sit on one shard.
:::

::: fig
```seq
u1 -> app: book seat 23
u2 -> app: book seat 23
app -> router: run R1
router -> s1: claim 23 if free
router -> s1: claim 23 if free
s1 --> router: 1 row: booked
s1 --> router: 0 rows: taken
```
:::
::::

:::: beat
This is the case [How do you split a database that outgrew one machine?](/sessions/caching-sharding/09-split-by-what) promised, where user ID is the wrong key. The new key changes where each request goes:

- **Book** goes to the run's shard, as above.
- **Cancel** must free the seat, so it goes to the run's shard too. The cancel request carries a booking ID; build the run into that ID, or look the run up from the booking, and the cancel and the freed seat become one local transaction.
- **History** now fans out, because one user's bookings sit on many runs' shards. It is rarer than search and booking, so pay there, or keep a second store keyed by user, updated after each booking and each cancellation, like the chat sidebar.
- **Search** carries stations and a date, not a run. It reads a copy of the timetable. Any seat counts it shows may be a moment old, which [Which features can live with a stale answer?](/sessions/replication-cap-quorums/06-per-feature) takes up.

::: fig
<Board src="/boards/L06/irctc-train-id.jpg" at="0:41:00" caption="The three requests as listed in class, with train-id written as the key. The user-ID plan below is crossed out." />
:::
::::

## What is safe to copy

The timetable (train numbers, routes, stops and timings) can still be copied to every shard or into a separate search store, because it changes rarely. It is not harmless when stale, though: floods and accidents cancel or divert trains, and an old copy can show a train that is not running. So the copy is only for finding trains.

Seat inventory is different. It changes every second, and every sale must be decided in one authoritative place, the run's shard. Read-only copies that only show availability are fine, because a booking always checks the live record there before it sells anything.

::: note Homework from the class: e-commerce products
How would you shard product data for an e-commerce site? Its frequent requests: search products, add to cart, buy (the stock count goes down) and a seller adding stock (the count goes up). Can every request avoid fan-out, or will one always need it? Two more questions of our own help: which of these must be strictly correct, and does search have to use the same store as buying? Run the method; there is no answer here.
:::

::: check Why is booking ID a poor shard key for IRCTC, even if the app creates the ID before the booking?
A search carries no booking ID, so it still has nothing to route by. And a booking ID does not own a seat: two bookings for the same seat get different IDs, may land on different shards, and no single shard sees both. The banking transaction ID failed the same way.
:::

::: check Bookings are sharded by train run. One traveller books seat 23 from Delhi to Kanpur, another books seat 23 from Kanpur to Howrah on the same run. Should the second booking fail?
Not if the legs don't overlap: the rule forbids two valid bookings holding the same seat on the same run for overlapping parts of the route, and these two only meet at Kanpur. Both bookings are on the same shard, so it can check the overlap inside one transaction. With the class's free-or-taken seat the second would fail, which is stricter than a real railway needs.
:::

::: check Search reads a copied timetable that is an hour old, and shows a train that was cancelled after a flood. Is this the double-booking bug again?
No. Nothing was sold twice; a stale copy showed something that is no longer true. The booking checks the live record on the run's shard and refuses. It still misleads people, so a cancellation should reach the copies quickly.
:::
