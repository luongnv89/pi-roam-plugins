# Own server

Lets people join this Pi without Radius: one button makes this machine the server inside your Tailscale network, or an SSH tunnel leads to a server of yours elsewhere.

![The page while it is on, with an invite link](images/invite.png)

The simplest server is this device, inside your Tailscale network; a server elsewhere, over SSH, is the other way.

## This device, over Tailscale

Open **Global → Own server** and press **Make this machine a server**. **Your link** opens this Pi on every device
already let in. A new one gets in by one of two buttons:

- **Invite someone**: choose a session, and whether they **can watch** (as it starts) or **can take part**. The link
  works for one person, for one day; they join under their own name. Taking part lets them tell the agent what to do,
  and it runs commands on this machine as you. Their device must be in your Tailscale network, or have this machine
  shared with it in Tailscale's admin console.
- **Add my own device**: a one-time link and QR code that sign the other device in as you. Never send it to anyone.

While it is on, a Mac on its charger is kept awake (`caffeinate -s`; a closed lid may still sleep); on a battery the
page says that it sleeps when idle. A lost connection comes back by itself, the link staying the same.

It runs `tailscale serve` (the tailnet only, never Funnel) and allows the address in Pi. It needs Tailscale connected,
with MagicDNS and HTTPS certificates on; the page says what is missing. An address where you already serve something
else is left alone: it takes port 8443 or 10443 then. **Stop** takes the address away, trying
again while Tailscale is off. Press it before removing this plugin: a removed plugin can't.

## A server elsewhere, over SSH

```text
a guest's browser ──https──▶ your server (Caddy, nginx) ──▶ 127.0.0.1:18790 ══SSH tunnel══▶ this Pi
```

The Pi still runs on this device: people reach it while the device is awake and online. Your server only passes the
traffic on; nothing is stored there. TLS ends at your web server, so whoever runs that server can read the traffic.

### Set it up

You need a server with SSH and ports 80 and 443 open, and a host name whose DNS points at it (`pi.example.com`).

1. **SSH.** `ssh you@server` must work from this device without a password. A server on another SSH port, or behind a
   jump host, goes in as a `Host` of your `~/.ssh/config`.
2. **In Pi**, open **Global → Own server** → **Use a server elsewhere (SSH)**. Fill in the SSH destination and the host name, and press **Save**.
3. **On the server**, add the site the settings show to `/etc/caddy/Caddyfile` and run `sudo systemctl reload caddy`:

   ```text
   pi.example.com {
   	reverse_proxy 127.0.0.1:18790
   }
   ```

4. **In Pi**, turn on **Share through my server**. **Tunnel** says Connected and **Public address** says Reaches this Pi.
5. Open **Share** on a workspace or session and make an invite link. It starts with your host name.

While Radius's remote access is on, invite links still open there: turn it off in **Global → Radius**. Don't add the
same host name under **Public address** too; this plugin allows it by itself.

### nginx instead of Caddy

It must keep the `Host` header and pass WebSockets on:

```nginx
server {
	listen 443 ssl;
	server_name pi.example.com;
	# ssl_certificate and ssl_certificate_key, from certbot for example
	client_max_body_size 0;
	location / {
		proxy_pass http://127.0.0.1:18790;
		proxy_http_version 1.1;
		proxy_set_header Host $host;
		proxy_set_header Upgrade $http_upgrade;
		proxy_set_header Connection "upgrade";
		proxy_buffering off;
		proxy_read_timeout 1h;
	}
}
```

### A key for the tunnel alone

Optional. In the server's `~/.ssh/authorized_keys`, a key that can do nothing but this tunnel:

```text
restrict,port-forwarding,permitlisten="127.0.0.1:18790" ssh-ed25519 AAAA… pi-tunnel
```

## Rules

- Reaching the address lets nobody in: people need an invite link or a sign-in, as on any Pi.
- Both are off at the start: the Pi refuses the host names, and no address or tunnel is made.
- Admins of the Pi see the settings; only an owner changes them, since the tunnel uses the owner's SSH keys. Agents
  can't read or change them.
- The server listens for the tunnel on its own loopback only.
- A dropped tunnel comes back by itself (after 1 s, then up to every 30 s). ssh ends with the Pi, also after a crash.
- The check asks the public address, from this device, for a word only this run of the Pi knows.
- macOS and Linux.
