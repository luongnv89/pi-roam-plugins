# Pi Roam plugins

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

Plugins for [Pi Roam](https://pi.dev) that show CPU, memory and response speed under the message box, let others join your Pi without Radius, and change its colours.

## Install

Requires Pi Roam 1.10 or later. On the Plugins page, choose **Add plugin** and enter:

```text
git:github.com/luongnv89/pi-roam-plugins
```

This installs every plugin here; turn off the ones you don't want on the same page. Other methods: [from a clone](#installation-options)

## Quick start

Open any session and send a message. The Statusline adds these figures under the message box:

```text
CPU 42%  MEM 68%  😐 Dump  135 tps
```

[Plugins](#plugins) · [Usage](#usage) · [Development](#development) · [Changelog](docs/CHANGELOG.md)

## Plugins

| Plugin | What it does |
| --- | --- |
| [Statusline](plugins/statusline/README.md) | CPU, memory, context zone, response speed, and the machine, project and folder, under the message box |
| [Own server](plugins/own-server/README.md) | Let others join your Pi without Radius: one button shares it in your Tailscale network, or an SSH tunnel through a server of yours |
| [GitHub](plugins/github/README.md) | A session's open pull requests and issues, from GitHub or GitLab: resolve and review them with a new session, merge, close |
| [mcc usage](plugins/mcc/README.md) | The 5-hour and weekly Claude Code usage of every [mcc](https://github.com/luongnv89/mcc) account, in the sidebar and in a panel |
| [Themes](plugins/themes/README.md) | Colour themes (opencode, Aura, Omarchy, Synthwave '84, Zed, Neon Green), and your own made from any of them |

For extensions of the Pi terminal agent, see [pi-extensions](https://github.com/luongnv89/pi-extensions).

## Usage

Each plugin works as soon as it is on. Its README says what it shows and how to set it.

### Read the Statusline

| Figure | Meaning |
| --- | --- |
| `CPU`, `MEM` | Load of the device Pi runs on, updated every 10 seconds |
| `Dump` | Context zone: Plan, Code, Dump, ExDump or Dead; its tooltip shows the tokens left |
| `tps` | Average output speed of the current model's recent answers |

A line of its own says where the session works: the machine, the project and the folder.

CPU and memory are left out in sessions on other machines, and for people who may not use the machine. To turn it all
off, the line included, open your settings → Preferences → Statusline.

### Pick a theme

Open your settings → **Themes** and press a card, or press Cmd+K (Ctrl+K) and choose **Color theme…**. **Customize** makes a
theme of your own from any of them. In dark mode Pi shows opencode until you pick another.

### Share your Pi with Own server

Own server shares nothing until you turn it on. It runs on macOS and Linux, and only an owner of the Pi can change it.

1. Connect Tailscale, with MagicDNS and HTTPS certificates on.
2. Open **Global → Own server** and press **Make this machine a server**. The page says what is missing, if anything.
3. Press **Invite someone** for a link that works for one person, for one day, or **Add my own device** for a one-time
   link that signs another device in as you.

An invited person's device must be in your Tailscale network, or have this machine shared with it. Someone who **can take
part** in a session can have the agent run commands on this machine as you; choose **can watch** to avoid that.

<img src="plugins/own-server/images/invite.png" width="600" alt="The Own server page while it is on: your link, the Invite someone and Add my own device buttons, and an invite link with its QR code">

To go through a server of yours instead, see [A server elsewhere, over SSH](plugins/own-server/README.md#a-server-elsewhere-over-ssh).
Press **Stop** before you remove the plugin: it can't take the address away once removed.

### Open GitHub and mcc usage

Both are views of a session: press **+** beside its tabs and choose **GitHub** or **mcc usage**. GitHub needs `gh` or
`glab`, signed in; mcc usage needs `mcc`. The accounts also stand in the sidebar, for owners of the Pi.

## Installation options

To install from a clone, choose **Add plugin** on the Plugins page and enter the path of the clone. After you edit a
file, choose **Apply** there; open pages load the new code by themselves.

## Development

You need Node 26.15.1 or newer, [pre-commit](https://pre-commit.com), and Chrome or Chromium for the browser tests.

```sh
npm install --ignore-scripts
pre-commit install      # the hooks: format, lint, types, tests; the browser tests on push
npm run check
npm test
npm run test:browser    # with the browser tests, on your Chrome or Chromium
```

More in [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md) and [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md). Coding agents read
[AGENTS.md](AGENTS.md).

### Add a plugin

Make a folder in `plugins/` with a `plugin.json` (its `name` is `montimage.<name>`), a `plugin.ts`, its `server.ts` or
`web.tsx`, a `README.md` and a `test/` folder. The root `package.json` serves every plugin: dependencies, checks and tests.
Then add a row to the [table above](#plugins).

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md). Questions: contact@luongnv.com.

## License

[MIT](LICENSE)
