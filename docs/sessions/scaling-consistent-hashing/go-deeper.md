---
title: "Go deeper"
order: 4
---

# Go deeper

## Calls

- [WebRTC for the Curious: Connecting](https://webrtcforthecurious.com/docs/03-connecting/): a free book chapter on NAT behaviour, STUN, TURN and ICE in plain language: the detail the lecturer asked everyone to read up on.
- [ICE, RFC 8445](https://www.rfc-editor.org/rfc/rfc8445.html): the standard behind candidates, connectivity checks, priorities and nomination, for when you want the exact rules.
- [RTP topologies, RFC 7667](https://www.rfc-editor.org/rfc/rfc7667.html): mesh, SFU, MCU and their relatives side by side, with what each costs the endpoints and the middle.

## Consistent hashing

- [Consistent Hashing and Random Trees (Karger et al., 1997)](https://people.csail.mit.edu/karger/Papers/web.pdf): the paper that introduced consistent hashing. Its definitions of balance and monotonicity are where "consistent" comes from.
- [Tom White: Consistent Hashing](https://tom-e-white.com/2007/11/consistent-hashing.html): a short classic post with diagrams and a small Java implementation on a sorted map, with several positions per server (it calls them replicas).
- [Amazon's Dynamo paper (SOSP 2007)](https://www.allthingsdistributed.com/files/amazon-dynamo-sosp2007.pdf): the partitioning sections show consistent hashing and virtual nodes in a production store, including spreading a failed node's load, giving bigger machines more virtual nodes, and keeping temporary outages apart from membership changes.
- [Apache Cassandra: production recommendations](https://cassandra.apache.org/doc/latest/cassandra/getting-started/production.html): how a real database chooses the number of virtual nodes (tokens) per server, and why more is not always better.
