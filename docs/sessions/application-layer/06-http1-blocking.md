---
title: "Why does one slow file hold up a whole page on HTTP/1.1?"

actors: [browser, app]
focus: browser
---

:::: beat
The class's page has three files, as the lecturer drew them: one HTML, one CSS and one JS, fetched over a connection that is already open. Give them numbers the class didn't: the HTML needs a 300 ms database query before the server can build it. The CSS and JS are static files the server can send about 20 ms after it is asked. A round trip between browser and server takes 100 ms, 50 ms each way.

The browser wants all three, and it has one HTTP/1.1 connection to ask on.

::: fig
```seq
browser -> app: GET /index.html
note browser: CSS and JS wait
app -> app: 300 ms database query
app --> browser: index.html, at 400 ms
```
:::

::: predict
The server could have the CSS ready in 20 ms. On this one connection, when does the browser have all three files, and what is the CSS waiting for?
:::
::::

## One page is many requests

:::: beat
The lecturer started from the HTTP request you already know: a method such as GET or POST, a URL, headers and an optional body. Headers carry details such as the content type, and the cookies and session token that tell the server who you are. HTTP hands the message to the operating system's TCP (through TLS on HTTPS), which cuts it into numbered segments and sends them over a connection opened with a handshake. [How does the receiver know which bytes went missing?](/sessions/application-layer/01-missing-bytes) follows those numbers. To HTTP, the connection is one pipe from browser to server.

Then he asked how many requests one page makes, and offered "one request, right?" Students mentioned subdomains and APIs. He answered that APIs only fire when you do something, opened amazon.com with Chrome's DevTools on the Network panel, and reloaded. The counter read 81 in the frame below, then 88, 90 and 95 as he talked, and it was still climbing.

::: fig
<Board src="/boards/L02/devtools-network.jpg" at="1:35:40" caption="A screen share, not the board: Chrome's Network panel after reloading amazon.com. The status bar reads 81 requests, 418 kB transferred, 3.4 MB resources, Load 1.39 s, Finish 13.26 s. The first row came from disk cache; ping and xhr rows are background calls from the page's scripts; one row is a 204." />
:::
::::

That screen corrects two things said around it.

- **Pages call APIs on load.** The rows include `ping` and `xhr` requests (calls a page's scripts make in the background), and the lecturer read out POST requests to unagi.amazon.com, all sent as the page loaded. Many pages send analytics and fetch data without waiting for a click.
- **Cached files are already in the count.** The lecturer pointed to port 443 on one row to show these were HTTP requests, and guessed that many more files were cached, so a fresh browser would show even more. DevTools lists a cached file as a row, with "(disk cache)" in the Size column, and counts it. And port 443, the usual HTTPS port, on one row describes that one request, not the others.

Why so many files? A student pointed out that CSS and JS can be written inline inside the HTML. A page can also have neither, so no page needs three requests, though the lecturer had called three the minimum. Teams split them anyway for **separation of concerns**: each part is easier to debug, maintain and extend. A separate file can also be cached once and reused on every page, as in [Where can a copy of the data live?](/sessions/caching-sharding/01-where-copies-live).

::: fold Investigate a page load yourself | DevTools, Network panel, 10 minutes
1. Open any large site, press F12 (Cmd+Option+I on a Mac), open **Network**, tick **Disable cache** and reload.
2. Read the [status bar](https://developer.chrome.com/docs/devtools/network/reference#total-number). *Requests* counts rows, cached ones included. *Transferred* counts bytes that crossed the network, after compression. *Resources* is the size of everything the page loaded, uncompressed. In the class's frame: 81 requests, 418 kB transferred, 3.4 MB resources.
3. Untick Disable cache and reload twice. The request count usually stays in a similar range, because cached files still appear as rows, while transferred usually drops and rows show "(disk cache)" or "(memory cache)".
4. Right-click a column header and add [Scheme, Protocol, Domain and Connection ID](https://developer.chrome.com/docs/devtools/network/reference#columns). Scheme shows whether a request used HTTPS; Protocol shows `http/1.1`, `h2` or `h3`. Rows with the same connection ID shared one connection: on `h2` or `h3` dozens of rows share a few connections.
5. Read the rest of a row. **Status**: 200, 204, 304 and so on. **Type**: document, script, ping, xhr, image. **Initiator**: what started it, such as the parser reading the HTML or a script at a given line. **Size**: bytes, or which cache served it. **Waterfall**: when the request started and how long each phase took.
6. Find three rows: a cached file, an API or tracking call that fired without a click (the Fetch/XHR filter helps), and a request to another domain.
7. Compare Load with Finish. In the class's frame the page fired its load event at 1.39 s and was still making requests at 13.26 s.

What this proves: what this browser fetched on this load, after its own cache, extensions and earlier visits. What it can't: the count another user sees. The number changes from run to run, so look for kinds of rows rather than a total.
:::

## One connection, one response at a time

:::: beat
HTTP/1.1 sends each message's request line and headers as text, one message after another. On one connection the rule is plain: the next response cannot start until the current one has ended. In the class's version, the browser sends the HTML request and holds the CSS and JS requests until the whole HTML response has arrived.

On our page, the HTML request reaches the server at 50 ms, the query finishes at 350 ms, and the HTML arrives at 400 ms. Only then does the CSS request leave. It reaches the server at 450 ms, is ready at 470 ms and is back at 520 ms. The JS follows and is back at 640 ms.

::: fig Slow page, one HTTP/1.1 connection
| File | Request leaves | Server has it ready | Reaches the browser |
|---|---|---|---|
| HTML | 0 ms | 350 ms | 400 ms |
| CSS | 400 ms | 470 ms | 520 ms |
| JS | 520 ms | 590 ms | 640 ms |
:::
::::

The CSS spent 400 ms waiting on a response it had nothing to do with. The lecturer's picture is the airport gate: you have your passport, your Aadhaar card and DigiYatra ready, the person in front is still hunting for documents, and nobody lets you past. That is **head-of-line blocking** (HOL): the first item in a queue holds up everything behind it, however ready the rest is. [Why does one lost packet freeze a video call?](/sessions/application-layer/02-video-call-freeze) defines it for the whole site. Here HTTP's own rule causes it, so it is **application-layer HOL**.

> On one HTTP/1.1 connection, responses come back one at a time and in request order, so the slowest response sets the pace for everything behind it.

One simplification carries into the next two units: the timings assume the browser knows all three files from the start, though a real browser finds the CSS and JS by reading the HTML.

::: fold Two things the class's picture simplifies | finding the files, first paint
- **Finding the files.** Without a hint from the server, the browser cannot ask for the CSS and JS before the HTML starts arriving. A real page gets close to knowing them at the start when the server sends the top of the HTML, which names the CSS and JS, before the slow query finishes, or sends a hint to preload them.
- **What the user sees.** The lecturer described the page arriving in stages: plain HTML, then styled when the CSS lands, then clickable when the JS lands, then images. Browsers usually hold the first paint until the stylesheets in the page's head have arrived ([render-blocking CSS](https://web.dev/articles/critical-rendering-path/render-blocking-css)), so the user more often stares at a blank page until 520 ms and then sees it styled. Either way, the slow file sets the pace.
:::

## Pipelining asks early but answers in order

:::: beat
HTTP/1.1 keeps a connection open for the next request by default, a **persistent connection** (also called keep-alive), so you don't pay a new handshake per file. It also allows **pipelining**: the browser sends several requests without waiting for each response. That looks like the fix. It isn't, because of one rule in [RFC 9112, section 9.3.2](https://www.rfc-editor.org/rfc/rfc9112.html#section-9.3.2): the server may work on pipelined requests at the same time if they are safe ones such as GETs, but it must send the responses in the order the requests arrived.

Pipeline all three at 0 ms. They reach the server at 50 ms. The CSS and JS are ready at 70 ms and sit finished on the server until the HTML's response has gone out at 350 ms. All three arrive around 400 ms.

::: fig
```seq
browser -> app: GET html, css, js, pipelined
app -> app: CSS and JS ready at 70 ms
app -> app: HTML ready at 350 ms
app --> browser: HTML, then CSS, then JS
note browser: all by about 400 ms
```
:::
::::

Running a handler early is allowed; sending its response early is not. The whole page is done at 400 ms instead of 640 ms, yet the finished CSS still sat on the server for 280 ms behind the HTML. Pipelining removes the gaps between requests, not the queue of responses. It also broke on proxies that mishandled the order, so browsers ship with it turned off ([MDN](https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/Connection_management_in_HTTP_1.x)).

## Six connections: more lanes, more cost

:::: beat
What browsers actually do is open more connections. The lecturer's next drawing adds a second handshake beside the first, so a waiting file no longer has to queue behind the HTML. Chrome and Firefox open up to six HTTP/1.1 connections per origin (one scheme, host and port, such as `https://www.amazon.com`); the standard leaves the number to browsers and asks them to be conservative ([RFC 9112, section 9.4](https://www.rfc-editor.org/rfc/rfc9112.html#section-9.4)). With separate connections already open, our CSS and JS arrive at 50 + 20 + 50 = 120 ms, while the HTML still arrives at 400 ms.

Each extra connection costs a TCP handshake before its first byte, plus TLS on HTTPS. Each needs a socket and buffers on both ends, so the server holds that state for every user. Each also starts slowly, sending a little and growing only as acknowledgements return. The lecturer's summary: more sockets and more work for the operating system, which is why HTTP/1.1 is inefficient.

::: fig
<Board src="/boards/L02/http11-second-connection.jpg" at="1:47:40" caption="Top: the end of the HTML response on the first connection, labelled head-of-line blocking. Middle: a second connection's three-way handshake, so one of the files waiting at left (CSS, JS) can go without queuing behind the HTML." />
:::

Now the second scenario, **Loss**: the server has all three files ready the moment they are asked for, and one packet carrying HTML bytes is lost; everything sent after it arrives.

- **One connection, no pipelining.** The HTML bytes after the gap wait in TCP's receive buffer until the server resends the missing segment. The server learns of the gap from the browser's repeated ACKs or, failing that, from its own timer, so the repair lands at least a round trip after the loss. The CSS and JS have not even been requested yet.
- **One connection with pipelining.** The CSS and JS responses sit behind the gap in the same byte stream, so they wait too.
::::

:::: beat
**Separate connections.** Only the HTML's connection waits. The CSS and JS have their own byte streams and arrive.

::: fig
```seq
app -x browser: HTML segment, connection 1
app -> browser: CSS, connection 2
app -> browser: JS, connection 3
note browser: only connection 1 waits
```
:::
::::

## Where does one response end?

Reusing a connection only works if the browser knows where one response stops and the next begins. [Network fundamentals](/sessions/network-fundamentals/) shows why a byte stream needs this. HTTP/1.1 has three ways to mark the end of a body ([RFC 9112, section 6.3](https://www.rfc-editor.org/rfc/rfc9112.html#section-6.3)):

- **`Content-Length: 5120`**: the body is exactly 5,120 bytes. The receiver reads that many and expects the next response to start right after, so the number must match the body.
- **`Transfer-Encoding: chunked`**: for a body whose size isn't known when sending starts, such as a page built while its query runs. Each chunk carries its own size, and a zero-size chunk ends the body. The server can send the first chunk as soon as it has it, without holding the whole body in memory, and the connection stays reusable.
- **Closing the connection**: the body ends when the server closes it. It works for unknown sizes too, but this connection can't be reused, and a connection cut by a failure looks like a finished body.

A sender must never send both `Content-Length` and `Transfer-Encoding` in one message ([RFC 9112, section 6.2](https://www.rfc-editor.org/rfc/rfc9112.html#section-6.2)). Some responses never have a body, whatever their headers say: a response to a HEAD request, any 1xx, 204 No Content (like the 204 row in the DevTools frame) and 304 Not Modified.

::: fold When the framing is wrong | wrong length, both headers, smuggling
**A wrong Content-Length.** Too small, and the rest of the body is left on the connection, where it could be mistaken for the next response; a browser must never treat such leftover bytes as a response of their own. Too large, and the receiver either waits for bytes that never come and treats the response as incomplete, or, if another response follows, swallows the start of it.

**Both headers at once.** A message that arrives with both is suspect. Transfer-Encoding overrides the length, and the receiver ought to treat the message as an error; a server that accepts such a request must close the connection after answering it ([RFC 9112, section 6.3](https://www.rfc-editor.org/rfc/rfc9112.html#section-6.3)). Servers that disagree about which header to trust are how request smuggling attacks work: a front server and a back server split the same bytes into requests differently, so what one treats as a body the other treats as a new request.

**The end of a chunked body.** After the zero-size chunk come any trailer fields and an empty line; only then is the body over ([RFC 9112, section 7.1](https://www.rfc-editor.org/rfc/rfc9112.html#section-7.1)).
:::

The next unit keeps one connection and removes the response queue: [How does HTTP/2 send a whole page over one connection?](/sessions/application-layer/07-http2-one-connection)

::: check A page loads 40 small images from one host over HTTP/1.1, with a 100 ms round trip and connections already open. Roughly how long does fetching them take on one connection without pipelining, and on six?
One connection: one image per round trip, so about 40 × 100 ms = 4 s. Six connections: 40 ÷ 6 rounds up to 7 rounds, about 0.7 s. If the six connections aren't open yet, add about two round trips for the TCP and TLS 1.3 handshakes, paid once and in parallel.
:::

::: check A browser revalidates a cached stylesheet and gets `304 Not Modified` with `Content-Length: 1200`. How many body bytes should it read before the next response on that connection?
None. A 304 never has a body; its Content-Length gives the size the full response would have had. A browser that read 1,200 bytes would swallow the start of the next response and lose track of where messages begin.
:::

::: check A browser pipelines three GETs on one connection, and the connection drops after the first response arrives. What should it do with the other two, and why shouldn't it pipeline requests behind a POST that places an order?
Send both again on a new connection, since it can't tell whether the server handled them, and send one at a time at first: the first of them may have caused an error response that the dropped connection lost, and would lose again. Repeating a GET is harmless. A pipelined POST caught in the same drop may already have run, and sending it again could place the order twice. So a client should not pipeline anything after a request that is unsafe to repeat until that request's response has arrived ([RFC 9112, section 9.3.2](https://www.rfc-editor.org/rfc/rfc9112.html#section-9.3.2)).
:::
