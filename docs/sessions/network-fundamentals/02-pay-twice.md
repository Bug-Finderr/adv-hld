---
title: "Why can one tap on Pay charge you twice?"

actors: [phone, app, db, queue, worker]
focus: app
---

:::: beat
You are paying ₹5,000 through a UPI app. You tap Pay, the screen lags, nothing seems to happen, and you tap again. Two requests leave the phone. If the server takes each one at face value, it takes ₹5,000 for each.

::: fig
```seq
phone -> app: pay ₹5,000
phone -> app: pay ₹5,000
app -> db: debit ₹5,000
app -> db: debit ₹5,000
bad db: ₹10,000 gone
```
:::

::: predict
The two requests look exactly alike. How could the server tell a double tap from you really paying ₹5,000 twice?
:::
::::

## Clean code does not make the split easy

The class reached this problem through microservices. A **monolith** is one program, built and deployed as one unit. **Microservices** split it into separate services that run on their own and talk over the network. The lecturer first asked the class to recall, from the earlier HLD course: when does splitting a monolith help, and what does it cost? Try to answer before reading on.

In short, splitting helps when parts need to scale, ship or fail separately, or when teams keep getting in each other's way, and it costs you network calls between the parts. The new question is where to draw the lines.

:::: beat
The lecturer's warning: a monolith can already be well built, modular and extensible, following the SOLID principles, with clean classes and interfaces, and choosing service boundaries is still hard. Textbook examples make it look easy because they are picked to look easy: an online shop splits neatly into search, product, payment and customer support. A real system can be split by business area, by technology, by database or by the events each part emits, and those options pull in different directions.

::: fig One shop, two ways to split it
| Split by | Services | What gets harder |
|---|---|---|
| Business area | Search, Product, Payment, Support | Placing an order needs Product's stock and Payment's money: one click, two services |
| Database | Catalogue (read-heavy), Orders and payments (one database) | An order stays in one database, but that one service now owns several business areas |
:::
::::

Here is why clean code does not settle it. Inside a monolith, placing an order might call `reserve_stock()`, `debit_wallet()` and `save_order()` within one database transaction. They commit together or not at all. Each is an ordinary function call inside one program: it returns a result or an error, or crashes the program along with its caller. The caller is never left guessing whether the call ran.

Now put each behind its own service, with its own database. Those calls become network requests. Each one can fail on its own, and a lost reply leaves the caller not knowing whether the work happened. A module boundary cost nothing. A service boundary splits one transaction into several and turns a call that always settles into a request whose reply can vanish. The rest of this unit is that bill. Two later classes go further: first the patterns for splitting, then how services talk, through queues and remote procedure calls (RPC).

## Wait for the reply, or drop an event in a queue

:::: beat
Services talk in two ways. In **synchronous** communication the caller sends a request and waits until the reply comes back, as with a typical HTTP or REST API call that waits for the finished result. In **asynchronous** communication the caller moves on without waiting for the result. In the class's version, the caller drops an **event**, a message saying something happened, into a **queue**, and a **worker** takes events off the queue and handles them later.

Async keeps slow work off the user's path: the payment reply does not wait for the receipt email. The price is order. With several workers taking events, they can be handled in a different order from the one they were sent in, and a different order can change the result. Say you place an order, then cancel it at once. The app emits "paid", then "cancelled". If one worker handles "cancelled" first and another handles "paid" a moment later, the order's status ends up as paid. The order goes ahead though you cancelled it.

::: fig
```seq
phone -> app: pay ₹5,000
app -> db: debit ₹5,000
db --> app: committed
app -> queue: event: paid
app --> phone: paid
queue -> worker: paid
worker -> worker: send receipt email
```
:::
::::

## Outcomes nobody can see

:::: beat
The hardest failures are quiet ones: one step succeeds and another fails, though both were meant to happen. The lecturer called this **ambiguous output** and gave two payment cases:

- The database commits the debit, but the reply to the phone is lost. The money moved, and the phone does not know it.
- The confirmation email was to go out through a queued event, and that event failed. The payment is fine, and the user never hears.

From the phone, "committed, reply lost" looks exactly like "never arrived": silence either way.

::: fig
```seq
phone -> app: pay ₹5,000
app -> db: debit ₹5,000
db --> app: committed
app -x phone: paid
note phone,app: paid or not?
```
:::
::::

In the email case, no error reaches the payment flow or the user. You learn about such a failure only if monitoring watches for it, for example a count of payments with no matching receipt. Even then you must work out which service, queue or event went wrong, across services that each look healthy on their own. Detect first, then diagnose.

## Retries turn a lost reply into a second charge

:::: beat
Now tap only once. The app sends the payment and waits for the server's reply. The server debits ₹5,000, but the reply is lost on the way back. The app's retry logic cannot tell this apart from a request that never arrived, so it sends the same request again. You tapped once and paid twice.

::: fig
```seq
phone -> app: pay ₹5,000
app -> db: debit ₹5,000
app -x phone: paid
phone -> app: retry: pay ₹5,000
app -> db: debit ₹5,000
bad db: charged twice
```
:::

The lecturer called the missing reply an acknowledgement. It is the app server's response, not TCP's acknowledgement. TCP, the protocol that carries the bytes, resends its own lost pieces and never hands the server the same bytes twice ([How does the receiver know which bytes went missing?](/sessions/application-layer/01-missing-bytes) shows how). A TCP acknowledgement says only that bytes arrived, not that the payment went through. The duplicate comes from the app sending a whole new request.
::::

> The phone cannot tell a lost request from a lost reply, so the server has to make repeats harmless.

## Idempotency, defined properly

:::: beat
A request is **idempotent** if sending it twice has the same effect as sending it once.

Asked for a definition, one student offered "whatever the input, output is same". The lecturer's reply: that's hard coding. Defining idempotency as always giving the same output is far too narrow: that describes a constant, a function that ignores its input. The real definition comes from maths: f is idempotent if f(f(x)) = f(x), so applying it again changes nothing. Absolute value is idempotent: |−3| = 3, and applying it again, |3| = 3. Squaring is not: (−3)² = 9, then 9² = 81. A constant passes this test too, but so does absolute value, whose output does depend on its input.

::: fig
<Board src="/boards/L01/pay-twice.jpg" at="0:49:50" caption="f(−3) = f(f(−3)) = 3 for absolute value; f(x) = x² crossed out. Below, one ₹5,000 Pay button sending two requests." />
:::
::::

:::: beat
Requests work the same way. "Set this payment's status to PAID" is idempotent: doing it twice leaves the same state. "Debit ₹5,000" is not: doing it twice takes ₹10,000. A plain debit is the second kind, so you make repeats of it safe. Say the app's own server keeps the balance, as a wallet does:

1. When you open the payment, the app creates a unique **request ID**, also called an idempotency key, for that one payment. Every retry, and a second tap on the same screen, carries the same ID. A genuinely new payment gets a new one.
2. The server stores the ID in the same database transaction as the debit, in a column that allows each ID only once per payer. The ID and the debit commit together or not at all.
3. A request whose ID is already stored gets the stored result back instead of a second debit.

That answers the opening question. The server cannot tell the two requests apart from the payment details alone; the app has to tell it, with an ID that stays the same for one payment. If the app made the ID at the moment of each tap, the double tap would carry two IDs and still charge twice. Disabling the button after the first tap helps too, but only on that one screen: it does nothing for the app's own retries.

::: fig
```seq
phone -> app: pay ₹5,000, id 7f3a
app -> db: claim 7f3a, debit
app -x phone: paid
phone -> app: retry, id 7f3a
app -> db: 7f3a stored?
db --> app: yes, result: paid
app --> phone: paid, once
```
:::
::::

::: fold What a real server also handles | two copies at once, reused IDs, Stripe
Two copies can arrive at the same moment. The second copy's insert of the ID waits until the first transaction finishes. If the first committed, the insert fails: the server rolls the second copy back and returns the stored result. If the first rolled back, the second goes ahead as the only payment.

The server looks an ID up together with the signed-in payer, so another user who happens to send the same ID can never pull back your result. If a stored ID arrives with a different amount or payee, the app has reused it by mistake, and the server rejects the request instead of guessing.

Stripe's payments API (version 1) offers its callers the same contract. A retry with the same key and the same parameters returns the saved response; one with different parameters is rejected; a copy that arrives while the first is still running gets an error it can retry later. Stripe removes keys once they are at least 24 hours old, after which the same key counts as a new request ([Stripe](https://docs.stripe.com/api/idempotent_requests)).
:::

How much protection is worth building depends on what a duplicate costs. An Instagram comment posted twice by a retry is a bad experience. A payment taken twice is a financial loss. The lecturer's point was to decide, per system, how strong its idempotency must be and how to build it.

::: check Which of these can be retried safely as they stand: mark chat 41 as read up to message 87, post a comment, set your profile photo to photo 7, send ₹500?
Marking the chat read up to message 87 and setting the photo: doing either twice leaves the same state. Posting a comment twice posts two comments, and sending ₹500 twice sends ₹1,000. Those two need a request ID the server checks. A plain "mark chat 41 as read" is not quite safe: retried after message 88 arrives, it would mark a message you never saw as read.
:::

::: check The app creates a fresh request ID every time it retries. What breaks?
The server sees each retry as a new payment, so a lost reply still leads to a second charge. The ID must belong to the payment, not to each attempt to send it.
:::

::: check The phone's TCP got acknowledgements for every byte of the payment request, then the connection dropped before any reply came. Was the payment made?
You can't tell. TCP's acknowledgements mean the server's TCP received the bytes, not that the app server debited anything; it may have crashed before the debit or after it. Retry with the same request ID, or ask the server for that ID's status.
:::
