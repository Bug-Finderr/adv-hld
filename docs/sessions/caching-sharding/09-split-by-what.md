---
title: "How do you split a database that outgrew one machine?"

actors: [app, {id: router, label: "Shard router", icon: lb}, {id: s1, label: "Shard 1", icon: db}, {id: s2, label: "Shard 2", icon: db}, {id: s3, label: "Shard 3", icon: db}]
focus: router
---

:::: beat
A coding practice platform, like the one this course runs on, stores users, problems, submissions, contest entries, modules and assignments. Say every submitted solution adds a row holding the code and its verdict. A few years in, the database no longer fits on the biggest machine the team can afford, so the rows have to be spread over several machines. Something has to decide which machine each row goes to: in these diagrams, the **shard router**.

::: fig
```seq
app -> router: submit, user 77
router -> router: hash(user 77)
router -> s2: insert row
s2 --> router: ok
app -> router: my list, user 77
router -> s2: read user 77's rows
```
:::

::: predict
You pick one column, and its value decides each row's machine. Would the verdict column work (accepted, wrong answer, time limit exceeded and a few more)?
:::
::::

## Copy or split?

:::: beat
The lecturer started with one database holding A, B and C. Copying all of it onto more machines is **replication**: every copy holds everything, so copies help with reads and survive failures, but none of them has more room. Splitting it, A on one machine, B on another, C on a third, is **sharding**, also called horizontal scaling of data. Each machine holds a **shard**, a subset of the rows, and together they hold every row once.

::: fig Copy or split
```strip
[one machine] ABC
[copy: replication] ABC | ABC | ABC
[split: sharding] *A | *B | *C
> copies add read capacity; only splitting adds room for more data
```
:::

Replication is covered in [Replication, CAP and quorums](/sessions/replication-cap-quorums/). This unit and the next are about splitting.
::::

## Real data is many tables

:::: beat
Real data is not one string you can cut in thirds. It is many normalised tables, each storing one kind of thing once and referring to other tables by ID. The lecturer listed the platform's tables: users, problems, submissions, contest submissions, subjects, modules, assignments, and the tables that link them, such as user-module-assignment and user-module-exam. A real platform has hundreds of tables, and one plan has to place them all.

::: fig A slice of the schema
| Table | Columns |
|---|---|
| users | **user_id**, name |
| problems | problem_id, title |
| submissions | submission_id, **user_id**, problem_id, verdict |
| contest_users | contest_id, **user_id**, score |
| user_assignments | **user_id**, assignment_id, status |
:::

The tables that link two things, like `contest_users` (this user in this contest) or `user_assignments`, are **association tables**. They make the choice hard. Each holds two IDs, and whichever you shard by, rows sharing the other ID can end up on different shards.
::::

:::: beat
The rule: **pick one column, or a set of columns, as the shard key** (the lecturer also says sharding key or partitioning key). **Every row with the same key value lands on the same shard. Rows with different values may land on different shards.** In the class's design every table that has the key is placed by it with the same rule, so sharding by `user_id` puts user 77's row in `users`, every submission of user 77 and every contest entry of user 77 together on one shard. On the board the lecturer shaded one column: two rows holding 100 stay together, two rows holding 200 stay together, possibly on another machine.

::: fig Same value, same shard
```strip
[users] *77, Asha | 78, Ravi
[submissions] *s1, user 77 | s2, user 78 | *s3, user 77
[contest_users] *c9, user 77 | c9, user 78
[shard 2] *77, Asha | *s1 | *s3 | *c9, user 77
> if user 78 lands on another shard, contest c9's rows are split
```
:::

So the key must be a column in most of your tables, ideally all of them. It can sit in a different position in each: `user_id` is the **primary key** of `users` (the column that identifies each row) and a **foreign key** in `submissions` (a column holding another table's ID). Neither is required. A good key does not have to be the primary key of anything.
::::

A table without the key, like `problems`, needs its own plan. A small table that every shard reads is often copied whole to every machine; Citus, a sharding extension for PostgreSQL, calls these [reference tables](https://docs.citusdata.com/en/stable/develop/reference_ddl.html).

::: fold Is one key for every table the only way? | other designs
No. Real sharded databases also let tables use different keys, or keep a lookup table from an ID to its shard. One shared key is the simplest design and the one this course uses: everything about one user sits together, so most requests touch one shard.
:::

A student said most systems shard by user ID. The lecturer's answer: maybe statistically, but never a rule. [Replication, CAP and quorums](/sessions/replication-cap-quorums/) has cases where it is the wrong key.

> Choose a shard key by trying to break each candidate, and compare only the ones that survive.

The lecturer gave four tests a key must pass:

1. Even data and even load.
2. High cardinality.
3. Present in almost every read and write.
4. Never changes; the lecturer's word is **immutable**.

A key that fails one is out, however natural it looks. This unit covers the first two; the next covers the last two.

## 1. Even data and even load

:::: beat
With three shards you want about a third of the rows on each, and about a third of the requests. Those are two different things.

Split users by ID range: 1 to 1000 on shard 1, 1001 to 2000 on shard 2, 2001 and up on shard 3. With 3,000 users today, each shard holds 1,000. But IDs grow with signup time, so every new signup lands on the last shard, and the lecturer's point was that recent users tend to be the busiest. MongoDB documents the same trap for any key that only goes up and is placed by range: all new inserts go to one shard, and that shard becomes the [write bottleneck](https://www.mongodb.com/docs/manual/core/sharding-choose-a-shard-key/). Its fix is to hash the key.

::: fig
```seq
note s1: users 1 to 1000
note s2: users 1001 to 2000
note s3: users 2001+
app -> router: 100 requests
router -> s1: 8
router -> s2: 12
router -> s3: 80
bad s3: hot shard
```
:::
::::

:::: beat
The lecturer's fix was to place users at random, with no pattern, so the busy ones spread across all shards too. Hashing the user ID gives you that. A hash scatters neighbouring IDs, so this week's thousand new signups land roughly a third on each shard instead of all on the last one.

::: fig
<Board src="/boards/L05/even-load-hot-shard.jpg" at="2:40:20" caption="Each shard is marked about 33% of the data, yet the pink request arrows bunch on one of them. ID ranges are written beside the shards, and the green box marks the shard that gets the newest IDs." />
:::

A hash cannot split a single key, though. If one key gets most of the traffic, a celebrity account or one viral problem, all of it still lands on that key's one shard. That is a **hot shard**, and [Replication, CAP and quorums](/sessions/replication-cap-quorums/) opens with it.
::::

## 2. High cardinality

**Cardinality** is the number of distinct values a key takes in your data. Every row with the same value lands on the same shard, so cardinality caps how many shards can hold any data.

- Day of the week: 7 values, so at most 7 shards.
- Month: 12 values, at most 12.
- The class's example schema stored gender as one of three codes, F, M and T: at most 3.

At terabytes or petabytes you may need hundreds or thousands of machines. MongoDB puts it plainly: a key with [7 distinct values allows at most 7 chunks](https://www.mongodb.com/docs/manual/core/sharding-choose-a-shard-key/), so an eighth shard adds nothing.

:::: beat
A student objected that the three groups might be uneven in size. The lecturer agreed that could happen, then assumed the opposite on purpose. Suppose each code has exactly a third of the rows and a third of the requests, and the busy users are spread evenly across all three. Test 1 passes perfectly.

::: predict
Everything is balanced. What still goes wrong as the platform grows?
:::

::: fig
<Board src="/boards/L05/cardinality-equal-thirds.jpg" at="2:50:20" caption="h(M), h(F) and h(T) each marked 33%: the groups made perfectly even on purpose. Hashing gender sends row 1 (F), row 2 (M) and rows 3 and 4 (T) to three different shards." />
:::
::::

:::: beat
The data grows; the number of shards does not. Say you have 6 TB today, 2 TB per shard. In a few years you have 60 TB, 20 TB per shard. If the biggest machine in your budget holds 8 TB, every shard is now too big, and buying a fourth machine is pointless because no code maps to it. Three balanced groups outgrow their machines together.

::: fig Balanced, and still stuck
```strip
[today, 6 TB] F: 2 TB | M: 2 TB | T: 2 TB
[later, 60 TB] F: 20 TB, too big | M: 20 TB, too big | T: 20 TB, too big | ~new machine: empty
> made-up numbers; the largest machine you can afford holds 8 TB
```
:::

So low cardinality is its own problem, separate from uneven load. Perfect balance does not save a key with too few values.
::::

### Can't hashing fix it?

:::: beat
The lecturer's trap question. Consistent hashing, from [WebRTC, scaling and consistent hashing](/sessions/scaling-consistent-hashing/), passes the key through a hash function before placing it, and a hash function can output a huge range, 0 to 10⁹ on the board. So use a hash with range 0 to 4, put five physical servers behind it, and all five get data. Right?

No. **A hash function is a function: the same input always gives the same output.** Every F hashes to one number, every M to one, every T to one. Three distinct inputs give at most three distinct outputs, whatever the range, so at most three of the five servers hold data, fewer if two codes land on the same server. Each code's rows sit whole on one server. A hash can shrink the number of distinct values; it can never grow it.

::: fig
<Board src="/boards/L05/hash-five-servers.jpg" at="2:56:50" caption="Five physical servers, numbered 0 to 4, behind a hash with range 0 to 4. Only three are circled: three codes can reach at most three servers." />
:::

A student asked whether these were virtual nodes. The lecturer said no, five real servers. Virtual nodes would not help either: they give each server more points on the ring, not more distinct keys to place.

What does help is a different key. A student asked whether the ID goes into the hash too. Only if the key includes it, the lecturer said, and gender plus ID is a different key: it has as many distinct values as there are users. MongoDB suggests exactly this, a compound key, when a field's [cardinality is too low](https://www.mongodb.com/docs/manual/core/sharding-choose-a-shard-key/). Adding a column can raise cardinality; hashing the same column cannot.
::::

### How high is high enough?

There is no target number. Use cardinality as a **negative filter** against your scale estimate: there are many wrong numbers and no single right one. If you expect to need 100 servers and the key has 75 distinct values, reject it.

High cardinality is also not enough on its own. A `country` column in an app whose users are mostly in India has around 200 values, yet one value holds most of the rows. MongoDB calls this a key's **frequency**: if most rows share a few values, the shards holding them can become the bottleneck. Test 2 never replaces test 1.

::: check Back to the opening: would the verdict column work as the shard key?
No. It fails cardinality first: a handful of verdicts means at most a handful of shards, and hashing cannot add more. It likely fails test 1 too, since a couple of verdicts, such as accepted and wrong answer, probably hold most of the rows.
:::

::: check A photo app shards users by the month they signed up (January 2024, February 2024 and so on). Which test does it fail?
Even load, however old the app is: every signup this month writes to one shard, and recent users are often the most active, so one shard takes most of the traffic. A young app fails cardinality too, since it gains only one value a month; two years in, it has 24, too few if it needs 50 shards. Hashing the user ID fixes both. (It also fails a test from the next unit: a profile request carries the user ID, not the signup month.)
:::

::: check Why must the shard key appear in most tables, and what happens to a table like `problems` that has no user ID?
Because rows are placed by the key's value: a table without the key cannot follow that rule, so nothing places its rows or keeps them next to the rows they belong with. It needs its own plan. A small table every shard reads, like `problems`, is usually copied whole to every machine.
:::
