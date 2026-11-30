---
title: Proxies
description: Give each profile its own network route.
section: Basics
order: 3
---

DiceLogin works with the proxies you already have. It supports **HTTP**, **HTTPS** and **SOCKS5**, with or without a username and password.

## Set a proxy on one profile

In the profile's settings, open **Proxy**, choose the type, and enter host, port, and — if needed — username and password. Use **Check** to see whether the proxy answers and which IP address sites will see.

## Saved proxies

The **Proxies** page keeps a list you can reuse:

- **Add** one proxy, or **Import** many at once by pasting a list.
- **Check** proxies to see which ones work.
- **Assign** a saved proxy to many profiles in one step.

Pasted lists can use these formats, one proxy per line:

```
host:port
host:port:username:password
username:password@host:port
socks5://username:password@host:port
```

## Good to know

- Proxy passwords are stored encrypted. The browser never sees them — DiceLogin connects to the proxy for it.
- A profile without a proxy uses your normal internet connection.
- With *Match the proxy*, the time zone, location and language come from where the proxy is. DiceLogin asks a location service through the proxy when the profile opens; if it can't, you see a warning and the computer's values are used that time.
- Keep **WebRTC** on *Protect* so WebRTC can't show your real IP next to the proxy.
