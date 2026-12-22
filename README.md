# Pi Roam plugins

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

Plugins for [Pi Roam](https://pi.dev). For extensions of the Pi terminal agent, see
[pi-extensions](https://github.com/luongnv89/pi-extensions).

| Plugin | What it does |
| --- | --- |
| [Statusline](plugins/statusline/README.md) | CPU, memory, context zone and response speed in the row under the message box |
| [Own server](plugins/own-server/README.md) | Let others join your Pi without Radius: one button shares it in your Tailscale network, or an SSH tunnel through a server of yours |
| [GitHub](plugins/github/README.md) | A session's open pull requests and issues, from GitHub or GitLab: resolve and review them with a new session, merge, close |
| [mcc usage](plugins/mcc/README.md) | The 5-hour and weekly Claude Code usage of every [mcc](https://github.com/luongnv89/mcc) account, in the sidebar and in a panel |

## Installation

On the Plugins page, choose **Add plugin** and enter `git:github.com/luongnv89/pi-roam-plugins`, or the path of a clone.
It installs every plugin here; turn off the ones you don't want on the same page.

## Usage

Each plugin works as soon as it is on; its README says what it shows and how to set it. The Statusline adds these figures
under the message box of every session, and your settings → Preferences → Statusline turns them off:

```text
CPU 42%  MEM 68%  😐 Dump  135 tps
```

Own server shares nothing until you press **Make this machine a server** in Global → Own server; from there you invite people
or add your own devices.

GitHub and Claude usage are views of a session: press **+** beside its tabs. The accounts also stand in the sidebar.

## Develop

```sh
npm install --ignore-scripts
pre-commit install      # the hooks: format, lint, types, tests; the browser tests on push
npm run check
npm test
npm run test:browser    # with the browser tests, on your Chrome or Chromium
```

More in [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md) and [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md). Coding agents read
[AGENTS.md](AGENTS.md).

## Add a plugin

Make a folder in `plugins/` with a `plugin.json` (its `name` is `montimage.<name>`), a `plugin.ts`, its `server.ts` or
`web.tsx`, a `README.md` and a `test/` folder. The root `package.json` serves every plugin: dependencies, checks and tests.
Then add a row to the table above.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md). Questions: contact@luongnv.com.

## License

[MIT](LICENSE)
