---
title: "Exam and assignment prep"
order: 2
---

# Exam and assignment prep

## What the assignment tests

The assignment is one coding problem: route keys to machines with consistent hashing and virtual nodes while machines join and leave. Its spec sets its own ring size and its own formulas for placing machines and keys. This page uses the class's ring, 0 to 1023, instead, apart from one overflow example.

- A machine owns several positions, and a lookup returns the machine, not the position: [What stops one dead shard from taking down the next?](/sessions/scaling-consistent-hashing/09-virtual-nodes)
- The lookup rule: the first position at or after the key's hash, an exact match included, wrapping past the largest position to the smallest: [How does a hash ring keep most users in place?](/sessions/scaling-consistent-hashing/08-hash-ring)
- Machines and keys can be placed by different functions, as long as both land in the same fixed, circular range.
- A join inserts all of a machine's positions and a leave deletes all of them, so the same key can route somewhere else afterwards: [What can virtual nodes still get wrong?](/sessions/scaling-consistent-hashing/10-vnode-limits)
- The data structure, the empty ring and the arithmetic: the "Keeping the ring in code" fold in the same unit.

## Common traps

### The lookup

- **At or after, not after.** A key whose hash equals a position belongs to that position's machine. Code that searches for a strictly greater position passes most tests and fails only on exact matches.
- **The wrap.** Past the largest position, the owner is the smallest one. Library searches report "nothing found" there: `ceilingEntry` returns null in Java, `lower_bound` returns `end()` in C++, `bisect_left` returns the list's length in Python. Your code has to wrap.
- **Machine, not position.** Store each position with its owner and return the owner. Returning the position, or which of the machine's positions it was, is a different answer.
- **Use each formula as written.** If machines and keys have separate formulas, apply each one exactly and keep both in the same range.

### Joins and leaves

- **All positions at once.** A join inserts every position of the machine; a leave deletes every one. A leftover position keeps attracting keys for a machine that is gone.
- **Order matters.** Apply operations in the order given. A key can have one owner before a join and another after it.
- **The empty ring.** Before the first join, or after the last machine leaves, nothing owns anything. Check for it before searching and return whatever the spec defines. Wrapping to "the first entry" of an empty map crashes in Java and is undefined behaviour in C++.
- **Colliding positions.** Two positions could hash to the same value. If the spec rules that out, rely on it; if not, decide which owner wins.

### Speed and arithmetic

- **Sorted array or ordered map.** Both find an owner in O(log V), where V is the number of positions on the ring. Inserting into or deleting from a sorted array shifts every later entry, O(V) each, and re-sorting after every insert is O(V log V). A balanced ordered map, such as Java's `TreeMap` or C++'s `std::map`, does lookup, insert and delete in O(log V) each.
- **Overflow.** The largest 32-bit signed integer is 2,147,483,647. A formula that multiplies a large key by a constant can pass it before the mod brings the value back into range. Java's `int` silently wraps, possibly to a negative number, and signed overflow in C++ is undefined behaviour. Use 64-bit integers (`long`, `long long`), or reduce first, since (x × y) mod M = ((x mod M) × (y mod M)) mod M.
- **Negative remainders.** In Java and C++, `%` on a negative number can give a negative result, which is not a valid position. Python's `%` with a positive divisor never goes negative, and Python integers never overflow, so code that works there can break when ported.

## Practice questions

Except in question 6, the rings are the class's, in the range 0 to 1023. The plain ring has S2 at 110, S0 at 330, S3 at 651 and S1 at 890. The twelve-position ring from [What stops one dead shard from taking down the next?](/sessions/scaling-consistent-hashing/09-virtual-nodes) gives each machine three positions: S0 at 190, 330 and 590; S1 at 250, 710 and 890; S2 at 110, 412 and 789; S3 at 50, 510 and 651. Hashes are given directly.

**1. Plain ring lookups.** Which shard owns hashes 0, 111, 651 and 1000?

::: details Answer
- 0: the first position at or after 0 is 110, so S2.
- 111: 330, so S0.
- 651: an exact match counts, so S3.
- 1000: nothing is at or after 1000, so wrap to 110: S2.
:::

**2. Off by one.** Someone codes the lookup as "the first position strictly greater than the hash". Which of the four answers above changes?

::: details Answer
Only 651. It skips its own position and goes to 890, S1 instead of S3. The other three hashes don't sit on a position, so both rules agree. That is why this bug survives casual testing.
:::

**3. A membership sequence.** The twelve-position ring starts empty. Find the owner at each step.

| Step | Change | Look up |
|---|---|---|
| a | none, the ring is empty | 300 |
| b | S2 joins | 300 and 900 |
| c | S0 joins | 300 and 900 |
| d | S3 joins | 400 and 900 |
| e | S2 leaves | 400 and 900 |
| f | S0 leaves, then S3 leaves | 400 |

::: details Answer
- **a:** no owner. The lookup must report that, not crash.
- **b:** the ring holds 110, 412 and 789, all S2. 300 goes to 412 and 900 wraps to 110: S2 both times. With one machine, every key goes to it.
- **c:** S0 adds 190, 330 and 590. 300 now goes to 330: S0. 900 still wraps to 110: S2.
- **d:** S3 adds 50, 510 and 651. 400 goes to 412: S2. 900 now wraps to 50: S3, because the smallest position changed.
- **e:** S2's three positions go. 400 moves on to 510: S3. 900 still wraps to 50: S3.
- **f:** the ring is empty again: no owner.
:::

**4. A crash on each ring.** On the twelve-position ring, S2 crashes. Where does each of its arcs go, and how many positions does each survivor gain? Where would S2's range go on the plain ring?

::: details Answer
- 51 to 110 goes to S0 at 190: +60.
- 331 to 412 goes to S3 at 510: +82.
- 711 to 789 goes to S1 at 890: +79.

Afterwards S0 owns 300 positions, S1 299 and S3 425. On the plain ring all 244 of S2's positions would go to S0 at 330, which would jump from 220 to 464.
:::

**5. One new position.** In the class, the new shard S4 hashed to 50. Suppose instead it had hashed to 500 on the plain ring. Which shard loses users, which hashes move, and what share of the ring is that?

::: details Answer
500 falls inside S3's arc, 331 to 651. S4 takes 331 to 500, 170 positions, about 17% of the ring; S3 keeps 501 to 651. Nobody else changes, and every key that moves goes to S4.
:::

**6. Overflow.** A different ring has positions 0 to 359. A key's position is (37 × key) mod 360, computed with Java `int`s. Keys go up to 600,000,000. What happens to key 600,000,000, and how do you fix it?

::: details Answer
37 × 600,000,000 = 22,200,000,000, far past 2,147,483,647. The `int` product wraps to 725,163,520, which gives position 40. The true position is 22,200,000,000 mod 360 = 240. Nothing crashes; the key just lands in the wrong place.

Fix it with a `long`, or reduce first: 600,000,000 mod 360 = 240, and 37 × 240 = 8,880, which mod 360 is 240. With 32-bit arithmetic, only keys up to about 58 million are safe to multiply by 37.
:::

**7. MCQ: The ring keeps its V positions in a sorted array. Which operation costs O(V)?**

(a) finding a key's owner\
(b) inserting a joining machine's positions\
(c) checking whether the ring is empty\
(d) wrapping from the largest position to the smallest

::: details Answer
(b). Each insert shifts every later entry. Finding the owner is a binary search, O(log V); the other two are O(1). A balanced ordered map makes inserts O(log V) too.
:::

**8. Moving off mod N.** Users 12, 25, 33 and 48 sit on `user_id mod 4`. After the switch to `mod 5`, which stay on the same shard?

::: details Answer
Under `mod 4` they land on 0, 1, 1 and 0. Under `mod 5`, on 2, 0, 3 and 3. None stay. About 1 in 5 stay on average, but a small sample promises nothing.
:::

**9. Headroom.** Five shards each run at 70%, and their virtual nodes are well spread. One dies and its load spreads perfectly evenly. How loaded are the survivors? What is the highest load at which five machines can lose one safely?

::: details Answer
70% × 5/4 = 87.5%. To stay at or under 100% after losing one of five, each must run at 80% or less, since 80% × 5/4 = 100%. In practice you want margin below that.
:::

**10. MCQ: Which component exists only to tell a WebRTC client its own public address and port, without relaying media?**

(a) signalling server\
(b) STUN server\
(c) TURN server\
(d) SFU

::: details Answer
(b) STUN. Signalling carries that address to the other peer. A TURN server also reports the client's public address, but its job is relaying media. An SFU forwards group-call streams.
:::

**11. Mesh.** An 8-person call runs as a mesh with 1.5 Mbps per camera. How many connections are there, and how much does each phone upload? What does each phone upload with an SFU?

::: details Answer
8 × 7 / 2 = 28 connections. Each phone uploads 7 copies: 7 × 1.5 = 10.5 Mbps. With an SFU it uploads one stream, 1.5 Mbps, a little more with simulcast.
:::

**12. MCQ: Which app server is stateful?**

(a) one that reads every profile from a shared database\
(b) one that keeps each user's cart in its own memory\
(c) one that checks a token sent with every request\
(d) one that runs the same code as every other copy

::: details Answer
(b). The next request must reach the server holding the cart, so the tier needs session affinity, or the carts must move to a shared store. Reading shared data, checking tokens and running identical code all leave a server stateless.
:::
