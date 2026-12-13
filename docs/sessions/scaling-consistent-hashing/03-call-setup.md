---
title: "How does a call find a working path between two phones?"

actors: [{id: p1, label: "Peer 1", icon: phone}, {id: sig, label: "Signalling server", icon: app}, {id: stun, label: "STUN server", icon: app}, {id: turn, label: "TURN server", icon: app}, {id: p2, label: "Peer 2", icon: phone}]
focus: sig
---

:::: beat
You are in your hostel room on one Bangalore campus and your friend is on the other. You start a video call. In [Why can't two phones just send each other packets?](/sessions/scaling-consistent-hashing/02-phone-to-phone) two phones opened a direct path by each sending first, but only because each already knew the other's public address and UDP port. Neither phone knows that. Yours knows its private address, 192.168.1.7, which means nothing outside the hostel network. Each phone sits behind a NAT, the box that rewrites private addresses into public ones. Peer 1 and Peer 2 are the class's A and B.

::: fig
```seq
p1 -> sig: join room 42
p2 -> sig: join room 42
p1 -> p1: knows only 192.168.1.7
p2 -> p2: knows only 10.0.0.23
bad p1,p2: send media where?
```
:::

::: predict
Which server could tell your phone the address the internet sees it at, and how would that address reach your friend's phone?
:::
::::

## Signalling: the app's server passes notes

:::: beat
Both phones already talk to the call app's own server: that is how they logged in and joined the room. WebRTC uses that channel to pass setup messages between them. This is **signalling**: whatever channel the app picks to carry setup messages from one peer to the other. It can be a WebSocket, plain HTTPS requests or anything else that delivers messages, and it need not stay open for the whole call.

The two key messages are an **offer** and an **answer**. Peer 1 lists what it can send and receive: audio and video, the **codecs** it supports (a codec is a method of compressing audio or video, such as Opus for audio or VP8, VP9, H.264 and AV1 for video), and a **fingerprint**, a short hash that identifies its encryption certificate. Peer 2 answers with what it accepts from that list, plus its own fingerprint. Both are written in **SDP** (Session Description Protocol), a plain-text format older than WebRTC.

Why agree up front? With a server in the middle, the server could **transcode**: decode the video and re-encode it in a format the other phone can play. Peer to peer there is nobody in between, so the two phones must settle on codecs both can decode, and limits both can handle, before media flows. The actual quality then adapts to the network during the call.

::: fig
```seq
p1 -> p1: supports Opus, VP8, H.264
p1 -> sig: offer
sig -> p2: offer
p2 -> sig: answer: Opus, VP8
sig -> p1: answer
ok p1,p2: codecs agreed
```
:::
::::

::: fold What an offer looks like | SDP, a few lines
A browser's offer runs to dozens of lines. These are the ones this unit talks about:

```
a=ice-ufrag:F7gI
a=ice-pwd:x9cml/YzichV2+XlhiMu8g
a=fingerprint:sha-256 D2:FA:0E:C3:...
m=audio 9 UDP/TLS/RTP/SAVPF 111
a=rtpmap:111 opus/48000/2
m=video 9 UDP/TLS/RTP/SAVPF 96 102
a=rtpmap:96 VP8/90000
a=rtpmap:102 H264/90000
```

Each `m=` line starts one kind of media and ends with a number for each format offered; the `a=rtpmap` lines under it say which codec each number means. `ice-ufrag` and `ice-pwd` let the peers recognise each other's connectivity checks, below. `fingerprint` identifies the certificate the media encryption will use. The port 9 is a placeholder: the real addresses arrive as candidates. The rules for building offers and answers are [JSEP, RFC 9429](https://www.rfc-editor.org/rfc/rfc9429).
:::

## STUN: what address does the internet see?

:::: beat
Your phone cannot learn its public address by looking at itself, because that address belongs to the NAT. So the phone asks a server on the public internet. A **STUN server** (Session Traversal Utilities for NAT) answers one question: "which address and port did your packet come from?" The NAT rewrote the packet on the way out, so the answer is the public address and port it assigned, say 49.36.12.8:62001.

Each phone then sends its own answer to the other through signalling. STUN tells each phone about itself; signalling carries it across. The lecturer said the STUN server holds both phones' addresses and exchanges them. It answers each phone about that phone alone and never passes one phone's address to the other.

::: fig
```seq
p1 -> stun: what is my address?
stun --> p1: 49.36.12.8:62001
p2 -> stun: what is my address?
stun --> p2: 61.4.9.20:51000
p1 -> sig: candidate
sig -> p2: 49.36.12.8:62001
p2 -> sig: candidate
sig -> p1: 61.4.9.20:51000
```
:::
::::

::: fold Which port does STUN report? | sockets, TCP vs UDP
The phone asks from the UDP socket it will send media on. That socket is separate from the TCP connection to the app's server, and the NAT keeps a separate mapping for each, so the TCP connection's public port says nothing about where the media can be reached. The two port numbers might even be the same, since TCP and UDP number their ports separately; what matters is the separate mapping. The lecturer said the media runs on a different port from the setup connection.
:::

:::: beat
Each address a phone might be reached at is a **candidate**. A phone gathers three kinds:

- **Host:** its own address on the local network, 192.168.1.7:50000. If both phones share a network that lets devices reach each other, this works without a STUN or TURN server.
- **Server-reflexive:** the public address STUN reported.
- **Relayed:** an address on a TURN server, the fallback further down.

Phones need not wait until they have all of them. With **trickle ICE**, which browsers support, each candidate goes out through signalling the moment it is found, so testing can start while gathering continues.

::: fig Candidates Peer 1 sends
| Kind | Example | Found by |
|---|---|---|
| Host | 192.168.1.7:50000 | the phone itself |
| Server-reflexive | 49.36.12.8:62001 | asking STUN |
| Relayed | 203.0.113.5:49152 | asking TURN |
:::
::::

## ICE: test the pairs, keep one that works

:::: beat
Now each phone holds its own candidates and the other's. Which pair of addresses actually connects depends on both NATs and any firewall, and nobody can tell in advance. So WebRTC tries them. **ICE** (Interactive Connectivity Establishment) pairs local candidates with remote ones, drops pairs that can't work, orders the rest by priority and tests them.

Each test, a **connectivity check**, is a small STUN request sent from one phone's candidate straight to the other's. These are the packets that punch the hole from the last unit.

Knowing your public address is not permission to receive. STUN told Peer 1 its address; it did not make NAT 2 accept anything from Peer 1. Permission comes from sending, as in the last unit: Peer 1's check opens NAT 1 toward Peer 2, and Peer 2's check opens NAT 2 toward Peer 1. Both phones send checks, in no fixed order, so an early one may be dropped and a later one gets through.

Unlike the plain UDP packets on the board, checks are acknowledged: a pair counts as working only when a request got its response.

Priority mostly reflects candidate type: host first, then server-reflexive, relayed last. One phone, the **controlling** one (normally the one that sent the offer), picks a working pair and **nominates** it with one more check that says "use this one". Which working pair to pick is left to the software, so the chosen path is not guaranteed to be the quickest.

::: fig
```seq
p1 -x p2: check, host pair
p1 -x p2: check, public pair
note p1,p2: NAT 1 now expects Peer 2
p2 -> p1: check, public pair
p1 --> p2: response
p1 -> p2: check again
p2 --> p1: response
ok p1,p2: pair works both ways
p1 -> p2: check: use this pair
p2 --> p1: response
```
:::
::::

:::: beat
**Secure, then send.** Before any audio or video, the phones run a **DTLS** handshake over the working pair (DTLS is TLS adapted to UDP). Each checks that the other's certificate matches the fingerprint from the offer or answer, and both derive keys for **SRTP**, the encrypted form media travels in. WebRTC never sends media unencrypted. The fingerprint check is also why signalling must be trusted: whoever runs it could swap fingerprints and sit in the middle.

Then media flows as SRTP over UDP. Each phone keeps sending a check about every 5 seconds and expects a response, to confirm the other side still wants the traffic. The same checks stop both NAT mappings from timing out.

::: fig
```seq
p1 -> p2: DTLS handshake
p2 --> p1: DTLS handshake
ok p1,p2: certificates match fingerprints
p1 -> p2: SRTP audio and video
p2 -> p1: SRTP audio and video
p1 -> p2: check, every 5 s
p2 --> p1: response
```
:::
::::

## TURN: when no direct pair works

:::: beat
Sometimes every direct check fails. The usual causes:

- A NAT that gives each destination a different public port, often called a **symmetric NAT**. The port STUN reported belongs to the conversation with the STUN server, so the peer may aim at a port that leads nowhere. ICE can sometimes still learn the real port from an incoming check (a peer-reflexive candidate), but not when the other side filters strictly too.
- A firewall that blocks UDP, common in offices and some campuses.

Strict filtering on its own is not one of them: [Why can't two phones just send each other packets?](/sessions/scaling-consistent-hashing/02-phone-to-phone) punched through two strict NATs. It defeats ICE only alongside a NAT that changes ports.

When every direct check fails, media goes through a **relay**, in WebRTC a **TURN server** (Traversal Using Relays around NAT). Early on, each phone asks TURN to reserve an address for it; that is its relayed candidate. ICE checks relayed pairs like any other. If one works and no direct pair does, the call uses it: Peer 1 sends to TURN, TURN forwards to Peer 2, and back. TURN only forwards from IP addresses the phone has allowed. Where UDP is blocked, a phone can reach TURN over TCP instead. If no pair works at all, the call fails.

::: fig
```seq
p1 -> turn: reserve an address
turn --> p1: relay 203.0.113.5:49152
p1 -> sig: candidate
sig -> p2: relayed candidate
p1 -> turn: allow Peer 2's IP
p2 -> turn: check via relay
turn -> p1: check
p1 -> turn: response
turn -> p2: response
ok p1,p2: relayed pair works
note p1,p2: then nominate, DTLS and SRTP, via TURN
```
:::
::::

Relaying costs money and time. Every byte of every relayed call crosses the operator's servers, and the extra hop adds delay unless the relay is well placed.

::: fold TURN in practice | ports, relaying on purpose
TURN's standard ports are 3478 for UDP and TCP and 5349 for TLS and DTLS. When UDP is blocked, a phone can reach TURN over TCP or TLS, trading some delay for a working call. Some operators also run TURN on 443, the HTTPS port, hoping strict networks let it through. That is a deployment choice, and some networks block it anyway.

An app can also relay on purpose. Setting `iceTransportPolicy: "relay"` makes the browser use only relayed candidates, so ICE never hands your IP address to the other side. The [WebRTC spec](https://www.w3.org/TR/webrtc/#rtcicetransportpolicy-enum) names this as a privacy use.
:::

::: fold Does Google Meet work this way? | the lecturer's claim, Google's docs
The lecturer said Google Meet sends relayed calls through a server near you, not one across the world. [Google's help page](https://support.google.com/meet/answer/12387251?hl=en) describes direct-or-relayed routing only for its older one-to-one "legacy calls", and describes meetings as encrypted between your device and Google's data centres, not as peer to peer. Treat the class's design as a model of WebRTC, not as an account of every Meet call.
:::

> Signalling carries the notes, STUN tells each phone its own public address, ICE tests pairs of addresses and picks one that works, and TURN relays when no direct pair does.

## What breaks if a piece fails?

:::: beat
A call leans on different servers at different moments, so "the server died" has several answers. The lecturer said that once a call is peer to peer, it survives the server dying. That holds for media that is already flowing, and for nothing that needs a new message.

A phone that moves from Wi-Fi to mobile data loses every candidate it had on Wi-Fi. If it already had working candidates on mobile data, some browsers can move to one of those without a restart. Otherwise the fix is an **ICE restart**: new ICE credentials, freshly gathered candidates and a new offer and answer, all through signalling, then new checks. So a network switch usually needs the signalling server up, even mid-call.

::: fig
```seq
note p1,p2: the whole call, in order
p1 -> sig: join the room
p1 -> stun: what is my address?
p1 -> turn: reserve a relay address
note p1,p2: Peer 2 gathers its candidates the same way
p1 -> sig: offer, candidates
sig -> p2: offer, candidates
p2 -> sig: answer, candidates
sig -> p1: answer, candidates
p1 -> p2: checks, both ways
p1 -> p2: nominate one pair
p1 -> p2: DTLS handshake
ok p1,p2: SRTP media, checks every 5 s
```
:::

| What fails | Before the call starts | During the call |
|---|---|---|
| Signalling server | The call never starts: no offer, answer or candidates | Media keeps flowing; anything needing a new message fails, such as someone joining or an ICE restart |
| STUN server | No public candidates from it; host or relayed pairs may still work | No effect until candidates are gathered again |
| TURN server | Calls that need a relay fail | Calls relayed through it drop; direct calls carry on |
| The media path | Checks on that pair fail; ICE tries the next | Checks go unanswered; the app can restart ICE, or some browsers switch pairs |
::::

## The words interviewers expect

:::: beat
The lecturer called this a super simplified version and listed the terms to know: signalling, STUN, hole punching and relay. He added that a protocol called ICE could be skipped. Keep it: "how does WebRTC decide between a direct path and a relay?" is a natural interview follow-up, and ICE is the answer.

| Term | What it does | Common mix-up |
|---|---|---|
| Signalling | Carries offer, answer and candidates through the app's own channel | It carries no media |
| STUN | Tells a device its own public address and port; also carries ICE's checks | It does not swap addresses between peers |
| Hole punching | Each side sends first, so its own NAT lets the other's packets in | The send does the work, not the dropped packet |
| Relay, TURN | Forwards media when no direct pair works, or to hide IP addresses | Relayed traffic uses the operator's bandwidth |
| ICE | Gathers candidates, checks pairs, nominates one | It doesn't promise the fastest path |

The lecturer asked everyone to read how WebRTC really connects. The [Connecting chapter of WebRTC for the Curious](https://webrtcforthecurious.com/docs/03-connecting/) covers NAT behaviour, STUN, TURN and ICE in plain language, and [RFC 8445](https://www.rfc-editor.org/rfc/rfc8445) is the ICE standard itself.

::: fig
<Board src="/boards/L04/webrtc-terms.jpg" at="1:06:00" caption="The four terms the lecturer listed: signalling, STUN, hole punching and relay. He mentioned ICE aloud and left it off." />
:::
::::

::: check Two phones on the same hostel Wi-Fi start a call while the STUN server is down. Does the call connect? What if they were on different networks?
On the same Wi-Fi it very likely connects. Signalling still carries the offer, answer and host candidates, and ICE checks host pairs first; the STUN server would only have added public candidates they don't need. (Some guest networks stop devices reaching each other; then a TURN relay is the usual way through.) On different networks with no TURN either, it likely fails: neither phone has an address the other can reach.
:::

::: check A peer-to-peer call has run for ten minutes when the signalling server crashes. A minute later Peer 2, whose candidates were all on Wi-Fi, walks out of range onto mobile data. What happens at each step?
The crash changes nothing you can see: media keeps flowing on the nominated pair. The network switch kills Peer 2's address, so checks on that pair go unanswered and no other pair works. Recovering needs an ICE restart, whose new offer, answer and candidates travel through signalling. With signalling down, the call freezes and then fails. "The call survives the server" only holds while nothing changes.
:::

::: check Peer 1 already has a TCP connection to the app's server. Why does it ask STUN from its media socket instead of reusing the public port the server sees on that connection?
The NAT keeps a separate mapping for each socket. The TCP connection's public port leads to that connection, not to the UDP socket the media uses; the numbers might even match by chance. Asking from the media socket returns the mapping a peer should aim at. Even that only helps when the NAT reuses that mapping for other destinations, the peer included. A symmetric NAT gives the peer a different port, and unless ICE learns it from an incoming check, the call needs TURN.
:::
