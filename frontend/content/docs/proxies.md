---
title: Proxies
description: Give each profile its own network route.
section: Basics
order: 3
cover: /images/docs-proxies.jpg
---

DiceLogin works with the proxies you already have. It supports **HTTP**, **HTTPS**, **SOCKS5**, **SOCKS4** and **SSH**, with or without a username and password (SOCKS4 has no passwords — only a user id).

## Set a proxy on one profile

In the profile's settings, open **Proxy**, choose the type, and enter host, port, and — if needed — username and password. Use **Check** to see whether the proxy answers and which IP address sites will see.

## Saved proxies

The **Proxies** page keeps a list you can reuse:

- **Add** one proxy, or **Import** many at once by pasting a list.
- **Check** proxies to see which ones work. A check shows the exit IP, city and country, how fast the proxy answered, the provider (ISP) and whether the address looks residential, mobile or datacenter. It also asks well-known spam lists (SpamCop, Barracuda, UCEPROTECT, PSBL, Spamhaus) about the IP and says whether it's known as a proxy or VPN — an IP on a spam list is distrusted by many sites, so pick another one for important accounts.
- **Change IP**: if your provider gives you a rotation link, add it to the proxy as *IP refresh link*. The rotate button calls it from your computer and checks the proxy again so you see the new address.
- **Assign** a saved proxy to many profiles in one step.

Pasted lists can use these formats, one proxy per line:

```
host:port
host:port:username:password
username:password@host:port
socks5://username:password@host:port
socks4://host:port
ssh://username:password@host:22
```

## SSH proxies

Any server you can log in to with SSH works as a proxy — a cheap VPS is enough. Choose **SSH**, enter the server, port (usually 22), user name and password. To log in with a key instead, paste the private key (the whole `-----BEGIN … PRIVATE KEY-----` text) into the password field; keys protected with a passphrase aren't supported. The server must allow TCP forwarding (`AllowTcpForwarding yes`, the default).

When the profile opens, DiceLogin keeps one SSH connection for it and sends the browser's traffic through it, as `ssh -D` would. If the connection drops, the profile loses its internet instead of falling back to yours.

## Backup proxies

In a profile's **Network** settings you can add up to five saved proxies as **backups**. When the profile opens, DiceLogin checks its proxy first; if it doesn't answer, the first backup that does is used, and you are told which one. If none answers, the profile does not open — it never falls back to your own connection.

## While a profile is open

- **Data used** — the Profiles list shows how much data each open profile has sent and received through its proxy. Useful for metered residential proxies.
- **IP changes** — every two minutes DiceLogin asks where the proxy exits. If the address changed (a rotating proxy, or the provider reconnected), you get a warning with a button to close the profile.

## Good to know

- Proxy passwords are stored encrypted. The browser never sees them — DiceLogin connects to the proxy for it.
- A profile without a proxy uses your normal internet connection.
- With *Match the proxy*, the time zone, location and language come from where the proxy is. DiceLogin asks a location service through the proxy when the profile opens; if it can't, you see a warning and the computer's values are used that time.
- Keep **WebRTC** on *Protect* so WebRTC can't show your real IP next to the proxy.
- **DNS**: with a proxy, site names are looked up by the proxy, not by your computer. DiceLogin also blocks local look-ups in the browser, so a mistake can't leak which sites you visit.
- **IPv6**: all page traffic goes through the proxy, so your own IPv6 address isn't used. If your proxy has only IPv4, sites see only IPv4.
