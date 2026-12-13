---
title: "Should chat messages be sharded by user or by conversation?"

actors: [phone, app, {id: router, label: "Shard router", icon: lb}, {id: s1, label: "Shard 1", icon: db}, {id: s2, label: "Shard 2", icon: db}, {id: side, label: "Sidebar store", icon: db}]
focus: router
---

:::: beat
The lecturer asked for the shard key of a messaging app, and a student asked back: Slack or WhatsApp? Start with a limited WhatsApp: one-to-one chats only, no groups. It has two screens. The **conversation list** shows everyone you talk to, each with the latest message. Tap one and the **open chat** shows every message in that conversation.

Shard the messages by conversation ID, and opening a chat reads one shard. Loading the list is another story.

::: fig
```seq
phone -> app: open my chat list
app -> router: A's chats
router -> s1: chats A-B, A-D
router -> s2: chat A-C
s1 --> router: latest messages
s2 --> router: latest message
note router: one screen, many shards
```
:::

::: predict
Which key keeps both screens on one shard: user ID or conversation ID? What does each one make you copy?
:::
::::

## Requests first, copies second

Students proposed both user ID and conversation ID, and part of the debate was whether messages would have to be stored twice. The lecturer turned that around: "You don't first decide whether you are going to store copies or not." Choose the key from the requests, then work out what you must copy to make that key work. Starting from the copies leads you to the design that is cheapest to store, not the one that serves the screens people open all day.

That turns the four shard-key tests from [How do you split a database that outgrew one machine?](/sessions/caching-sharding/09-split-by-what) into a procedure you can run on a workload you have never seen:

1. List the frequent reads and writes.
2. For each request, note which keys it carries when it starts.
3. For each candidate key, count the shards each request touches.
4. Name the rules that must hold when many requests run at once.
5. Price what the candidate forces you to copy, or the second store it needs.
6. Pick the simplest design that keeps the common requests on one shard.

> Pick the key from the requests first, then decide what you have to copy to make that key work.

## One-to-one chat: try both keys

:::: beat
Run steps 1 to 3. Loading the list carries your user ID. Opening a chat carries a conversation ID and your user ID. Sending carries the sender, the recipient and the conversation.

- **Conversation ID**: opening a chat and sending touch one shard each. The list fans out over every shard that holds one of your conversations, and the list is the screen you see every time you open the app.
- **User ID**: both screens read one shard, but only if the schema keeps, on each user's shard, that user's own copy of every message they sent or received and of their conversation list. The key alone does not put B's messages on A's shard; the copies do.

With user ID, then, sending a message from A to B writes it twice, once on A's shard and once on B's, which may be different machines. The lecturer called this the design from the earlier HLD course, and for one-to-one chat it wins: two writes per message buys a one-shard read for both screens.

::: fig
<Board src="/boards/L06/chat-two-screens.jpg" at="0:22:20" caption="The two WhatsApp screens: the conversation list and one open chat. Key: user-id. On the right, one message goes to two shards, A's and B's." />
:::
::::

:::: beat
Those two copies are two writes, often to two machines, and either can fail on its own, as [Why did the app show the old price?](/sessions/caching-sharding/05-stale-price) showed for a cache and a database. The usual answer is to save a note that B's copy is still owed in the same write as A's copy, then retry it until it lands. B's shard skips a message ID it already has, so a retry cannot store the message twice. For a pair of people, the lecturer said, that is manageable.

::: fig
```seq
phone -> app: A to B: hi
app -> router: store for A and B
router -> s1: A's copy
router -> s2: B's copy
s1 --> router: ok
s2 --> router: ok
```
:::
::::

## Large groups: compare the candidates first

Now change the product: a Slack-like app whose main use is large groups with hundreds of members. Same method, same requests, but a message now has 300 readers instead of one.

:::: beat
Guess each row's main cost before you read the last column.

| Candidate | Load the channel list | Open one chat | Send a message | Main cost |
|---|---|---|---|---|
| Conversation ID | Many shards | One shard | One shard | The list fans out |
| User ID, one-to-one copies | One shard | One shard | Up to two shards | Keeping two copies in step |
| User ID, copy to all 300 members | One shard | One shard | Up to 300 shards | Write amplification |
| User ID, stored once under the sender | Many shards | Every member's shard | One shard | Read fan-out |
| Group ID plus a sidebar store | One lookup | One shard | One shard, plus sidebar updates | Keeping the sidebar current |

With user ID, a group message either goes to every member's shard, up to 300 writes, or is stored once with its sender, and then opening the group gathers from every member's shard. One of the two common actions fans out either way.

So **shard group messages by conversation ID**, the group's ID. Each message is stored once, on its group's shard, and both sending and opening touch that one shard. Discord, which has published its design, stores messages [partitioned by channel ID](https://discord.com/blog/how-discord-stores-billions-of-messages), with a time bucket added so one busy channel's partition cannot grow forever; scrolling far back can then read a few more partitions.

::: fig
```seq
phone -> app: open #general
app -> router: group 7
router -> s2: group 7's messages
s2 --> router: messages
phone -> app: load sidebar
app -> side: A's channels
side --> app: names, latest
```
:::
::::

### "Still, it would become a fan-out"

:::: beat
A student objected, and the objection is half right. It helps to separate two requests.

- **Opening one channel** reads one group's messages: one shard. The lecturer's point was that you never read every group's full history at once; Slack shows one channel at a time.
- **Loading the sidebar**, every channel you belong to with its latest activity, touches every shard that holds one of your groups. That request does fan out.

So the fan-out does not disappear; it is pushed onto one screen that needs only a little from each group. The lecturer's way out is a **second store** built for the sidebar. The class left its design open; one way is a store keyed by user, holding each user's channels and their latest activity. Sending a message then writes it once to the group's shard and updates up to 300 members' sidebar entries. That is still one write per member, but each entry is tiny and can be updated just after the message is stored, so a slow update makes the sidebar lag instead of the send.

::: fig
<Board src="/boards/L06/slack-two-panes.jpg" at="0:25:40" caption="Slack's two panes: the sidebar (circled) and the open channel. Groups G1 to G3 sit on separate shards; the green lines from the sidebar to G1 and G2 are the fan-out the sidebar would need." />
:::

The evidence for the second store came from Slack's own screen. The sidebar and the channel load separately, and sometimes the sidebar shows a new message that the channel only shows after a refresh, which suggests two sources updated at different moments. That is an inference from the UI, not Slack's published architecture. Telling members a new message arrived is another job, push notifications, covered in [Application layer protocols](/sessions/application-layer/).

::::

## Exercise: a worldwide restaurant catalogue

:::: beat
A food delivery app stores restaurant data for the whole world. The restaurants alone are not that many, the lecturer said, but restaurants times cuisines times menu items is large. He offered three candidates: cuisine, user ID and restaurant chain ID. The main request is "restaurants near me", filtered by cuisine, rating or price.

::: predict
Run the method. Which candidate survives, and what do you have to assume about the product?
:::
::::

Under ordinary assumptions about restaurant data:

| Candidate | Verdict |
|---|---|
| Cuisine | Fails. There are only so many cuisines, which caps the shard count, popular cuisines would make hot shards, one restaurant can serve several, and "near me" carries a location, not a cuisine, so it asks every shard. |
| User ID | Fails. This is restaurant data, and a restaurant has no user ID. Customer accounts are a separate database with their own key. |
| Restaurant chain ID | Fails. Many restaurants belong to no chain, one big chain is one large key whose outlets span many cities, and "near me" carries no chain. |
| City or zone ID | Passes, under one product assumption. |

The assumption, stated plainly: **customers search and filter within their own city or zone, and never read another city's restaurants.** Then every search carries the zone, and the zone's shard holds everything it needs. Divide the map however suits you; the zone ID is the key. If the product later adds "search every city" or a chain's dashboard across cities, those requests fan out, which is fine while they stay rare.

::: check In the one-to-one design sharded by user ID, A sends B a message while B's shard is down. What happens?
A's copy is stored and B's is not, so the two copies disagree. That is the price of per-user copies: one message is two writes. The app saves a note that B's copy is still owed, in the same write as A's copy, and retries it until it lands; B's shard skips a message ID it already has, so a retry cannot store it twice. B sees the message late. Without that note, a crash between the two writes could lose B's copy for good.
:::

::: check A Slack-like app shards messages by channel ID. Which request fans out, and how does the design keep it off the busy path?
Loading the sidebar: it needs the latest activity from every channel you belong to, spread over many shards. A second store keyed by user holds that sidebar, updated after each message, so loading it is one lookup. Opening one channel never fans out.
:::

::: check A company's chat app has one announcements channel with 50,000 members, and nearly everyone has it open. With messages sharded by channel ID, what goes wrong?
That one channel is one key, so its shard takes most of the reads: a hot shard, as in [What still breaks after you pick a good shard key?](/sessions/replication-cap-quorums/01-what-sharding-breaks). Channel ID is still the right key for the common case; the hot channel needs its own fix, such as read replicas or a cache of its recent messages.
:::
