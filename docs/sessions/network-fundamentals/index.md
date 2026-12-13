---
title: "Network fundamentals"
date: "2026-10-30"
part: "router"
summary: "Why every fix in system design brings a new problem and how one tap can pay twice, then one request followed from a hostel laptop to a US server: layers, segments, routers, the handshake, private addresses and NAT."
---

## You'll be able to

- Name the new problem each fix brings: a shard key that slows the inbox or splits one message across two shards, copies that disagree when the leader dies, a retry that charges twice.
- Make a payment safe to retry with a request ID the server checks, and say why TCP's acknowledgements can't tell you the payment went through.
- Estimate where a request's time goes, and explain why cutting round trips beats faster server code for far-away users.
- Cut a request into TCP segments, IP packets and Ethernet frames with exact byte counts, and work out the fragments when a link is too small.
- Explain how the server finds where a request ends on a byte stream, and what a lost segment, a second request or TLS changes.
- Say what each router changes in a packet and what it never touches, and what "connection established" really sets up.
- Read your own IP settings, size a subnet, and explain how a whole hostel shares one public address.

## The story so far

This is the first session. If words like client, server, latency or round trip are new, read [Basics you need first](/basics) before the first unit.

The class's first hour laid out the course and the idea it keeps returning to: in system design every fix brings new problems, and the skill is choosing which ones to live with. The first two units cover that hour with the class's own examples, a WhatsApp-sized chat database and a ₹5,000 UPI payment tapped twice.

The rest of the class traced one request, and so do the other eight units. A laptop on hostel Wi-Fi uploads 3,202 bytes to api.example.com, a server in the US, 250 ms there and back. You follow it through every layer, router and table until the reply finds its way back to the right laptop.

[Application layer protocols](/sessions/application-layer/) picks up from here: how TCP recovers lost bytes, DNS, and why HTTP went from 1.1 to 2 to 3.

## How the course runs

- **Classes.** Each runs about three hours, as two blocks of about 90 minutes with a short break. Attendance is mandatory; in this class it was still undecided whether watching recordings counts.
- **Teachers.** The lecturer expected to take the foundation classes. Practitioners teach later ones, built around problems they face at work, and expect a lot of reading and building on your own.
- **Before the next classes.** Nothing is needed before Application layer protocols. The revision classes after it move fast through the earlier HLD course, so revise that first. The lecturer's advice: work through one or two of its case studies end to end rather than skim everything.
- **Grading,** from the published syllabus. Assignments are 50%: problems on the dashboard, MCQs and coding, plus implementation work outside it. An exam on the assignments multiplies that score, so the practice pages here aim at it. A capstone project is the other 50% and may be followed by a viva or assessment.
- **Cloud accounts.** You probably won't need your own AWS account; the lecturer said he would try to arrange access where a class needs it.
