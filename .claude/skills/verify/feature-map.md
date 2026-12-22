# Feature map: Pi Roam plugins

Rubric for `.claude/skills/verify/SKILL.md`. Keep this file identical to its copy in `.agents/skills/verify/`.
Base: 4f0560f28088240013bd7c9c6dc26705b36ae461 · App type: web app (plugins running in Pi Roam)

"Test" below is a line of the test runner's output in `$RUN_DIR/suite.log`: `✔` passed, `✖` failed, `﹣` skipped.
A skipped test makes its rows UNVERIFIED.

## Statusline

| ID | Feature | How to reach | Action | Expected result | Mutates | Source |
|---|---|---|---|---|---|---|
| F1 | Pi starts with the plugin | `npm run test:browser` | run the suite | exit 0, and `✔ draws the line in a session` | no | package.json:25, plugins/statusline/test/line.test.ts:116 |
| F2 | CPU and memory | `[data-statusline-figure="system"]` | read the test and `wide.png` | `✔ answers the load to who may use the machine`; the picture shows `CPU n%` and `MEM n%`, each 0 to 100 | no | plugins/statusline/test/line.test.ts:105,125, plugins/statusline/line.tsx:53 |
| F3 | Context zone | `[data-statusline-figure="context"]` | read the test and `wide.png` | `✔ draws the line in a session`; the picture shows `😄 Plan` | no | plugins/statusline/test/line.test.ts:130, plugins/statusline/figures.ts:81 |
| F4 | Response speed | `[data-statusline-figure="speed"]` | read both tests | `✔ draws the line in a session` (`-- tps` before the first answer) and `✔ shows the speed after an answer` (a number after it) | no | plugins/statusline/test/line.test.ts:126,159 |
| F5 | One line on a desktop | 1280 px wide | read the test and look at `wide.png` | `✔ draws the line in a session`; the figures stand between the model's name and Pi Roam's own, nothing overlapping or cut | no | plugins/statusline/test/line.test.ts:141-150, plugins/statusline/README.md:3 |
| F6 | A line of its own on a phone | 390 px wide | read the test and look at `phone.png` | `✔ draws the line in a session`; the figures stand on a line below the model's name, inside the screen | no | plugins/statusline/test/line.test.ts:151-156, plugins/statusline/README.md:15 |
| F7 | A stranger gets nothing | someone without a role in the session | read the test | `✔ answers the load to who may use the machine, nothing to a stranger` | no | plugins/statusline/test/line.test.ts:107-113 |
| F8 | The setting turns the figures off | Your settings → Preferences → Statusline | read the test | `✔ shows the speed after an answer, and nothing once turned off` (the figures go and come back without a reload; Pi Roam's own stay) | no | plugins/statusline/test/line.test.ts:159, plugins/statusline/line.tsx:32 |
| F18 | Where the session works | `[data-statusline-where]` | read the tests; look at `where-wide.png` and `where-phone.png` | `✔ says the machine, project and folder a session works in`; a line under the figures shows the host name, `Work` and a path ending in `my-project`, on the phone with the path's start cut and nothing outside the screen; it goes with the setting of F8 | no | plugins/statusline/where.tsx, plugins/statusline/test/line.test.ts |

## Own server

| ID | Feature | How to reach | Action | Expected result | Mutates | Source |
|---|---|---|---|---|---|---|
| F9 | One press makes the link | Global → Own server | read the browser test; look at `own-server-off.png` | `✔ makes this machine the server, invites a guest and adds a device, then stops`; the picture shows one button, Make this machine a server, and no link | no | plugins/own-server/test/browser.test.ts, plugins/own-server/device.ts |
| F10 | Invite someone | `[data-own-server-invite]` | read the browser test; look at `own-server-invite.png` and `own-server-guest.png` | the test of F9; the first shows an invite link, Copy and a QR code, the second asks a guest for a name | no | plugins/own-server/test/browser.test.ts, plugins/own-server/invite.tsx |
| F11 | Watching by default, a warning for more | `[data-own-server-role]` | read the page test | `✔ invites one person to one session, watching unless chosen otherwise, and warns what taking part means` | no | plugins/own-server/test/settings.test.tsx |
| F12 | Add my own device | `[data-own-server-device]` | look at `own-server-device.png` | a one-time link and QR code under the words that it signs in as you and is never to be sent to anyone else | no | plugins/own-server/invite.tsx |
| F13 | On a phone | 390 px wide | look at `own-server-invite-phone.png` | the link, both buttons and the QR code inside the screen, nothing cut | no | plugins/own-server/settings.tsx |
| F14 | Comes back, and Stop is retried | Tailscale fails | read the test | `✔ keeps the link through a failure, and retries taking the address away` | no | plugins/own-server/test/device.test.ts |
| F15 | Never over someone else's address or a public one | ports 443, 8443, 10443 | read the tests | `✔ follows the Pi's port, and goes beside what others serve` and `✔ takes away its own address only` | no | plugins/own-server/test/tailscale.test.ts |
| F16 | Only an owner changes it | an Editor, an Admin | read the tests | `✔ gives an Editor nothing: the server's details are the Admins'` and `✔ shows an Admin who is no owner how it stands, and refuses every change` | no | plugins/own-server/test/server.test.ts |
| F17 | A server elsewhere, over SSH | Use a server elsewhere (SSH) | read the test | `✔ shares the Pi at the owner's host name through a real tunnel, and stops` | no | plugins/own-server/test/e2e.test.ts |

## Themes

| ID | Feature | How to reach | Action | Expected result | Mutates | Source |
|---|---|---|---|---|---|---|
| F40 | Pick a theme | Your settings → Themes | read the test; look at `themes-gallery.png` and `themes-light.png` | `✔ picks a theme, makes one from it, keeps it, and deletes it`; the whole page in the theme with the check, every card readable | no | plugins/themes/gallery.tsx, plugins/themes/test/browser.test.ts |
| F41 | Customize a copy | a card's Customize | look at `themes-editor.png` and `themes-editor-phone.png` | the test of F40; the page behind in the edited colours, nothing cut on the phone | no | plugins/themes/editor.tsx, plugins/themes/draft.ts |
| F42 | Switch from the command menu | Cmd+K → Color theme… | look at `themes-menu.png` | the test of F40; every theme listed, the one shown checked | no | plugins/themes/command.tsx |
| F43 | Built-in themes are readable | none | read the test | `✔ keeps every built-in theme readable` | no | plugins/themes/test/themes.test.ts |

## Adding a plugin

Give it a section of its own with the next free IDs, each row graded by a test under its `test/` folder, and by a
screenshot the test saves in `process.env.SHOTS` where looks matter.
