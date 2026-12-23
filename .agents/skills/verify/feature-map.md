# Feature map: Pi Roam plugins

Rubric for `.claude/skills/verify/SKILL.md`. Keep this file identical to its copy in `.agents/skills/verify/`.
Base: 4f0560f28088240013bd7c9c6dc26705b36ae461 · App type: web app (plugins running in Pi Roam)

"Test" below is a line of the test runner's output in `$RUN_DIR/suite.log`: `✔` passed, `✖` failed, `﹣` skipped.
A skipped test makes its rows UNVERIFIED.

## Statusline

| ID | Feature | How to reach | Action | Expected result | Mutates | Source |
|---|---|---|---|---|---|---|
| F1 | Pi starts with the plugin | `npm run test:browser` | run the suite | exit 0, and `✔ draws the line in a session` | no | package.json (`test:browser`), plugins/statusline/test/line.test.ts |
| F2 | CPU and memory | `[data-statusline-figure="system"]` | read the tests and `wide.png` | `✔ answers the load to who may use the machine, nothing to a stranger` and `✔ draws the line in a session`; the picture shows `CPU n%` and `MEM n%`, each 0 to 100 | no | plugins/statusline/test/line.test.ts, plugins/statusline/line.tsx (`System`) |
| F3 | Context zone | `[data-statusline-figure="context"]` | read the test and `wide.png` | `✔ draws the line in a session`; the picture shows `😄 Plan` | no | plugins/statusline/test/line.test.ts, plugins/statusline/figures.ts (`zoneOf`) |
| F4 | Response speed | `[data-statusline-figure="speed"]` | read both tests | `✔ draws the line in a session` (`-- tps` before the first answer) and `✔ shows the speed after an answer, and nothing once turned off` (a number after it) | no | plugins/statusline/test/line.test.ts |
| F5 | One line on a desktop | 1280 px wide | read the test and look at `wide.png` | `✔ draws the line in a session`; the figures stand between the model's name and Pi Roam's own, nothing overlapping or cut | no | plugins/statusline/test/line.test.ts, plugins/statusline/README.md |
| F6 | A line of its own on a phone | 390 px wide | read the test and look at `phone.png` | `✔ draws the line in a session`; the figures stand on a line below the model's name, inside the screen | no | plugins/statusline/test/line.test.ts, plugins/statusline/README.md |
| F7 | A stranger gets nothing | someone without a role in the session | read the test | `✔ answers the load to who may use the machine, nothing to a stranger` | no | plugins/statusline/test/line.test.ts |
| F8 | The setting turns the figures off | Your settings → Preferences → Statusline | read the test | `✔ shows the speed after an answer, and nothing once turned off` (the figures go and come back without a reload; Pi Roam's own stay) | no | plugins/statusline/test/line.test.ts, plugins/statusline/line.tsx (`Statusline`) |
| F18 | Where the session works | `[data-statusline-where]` | read the tests; look at `where-wide.png` and `where-phone.png` | `✔ says the machine, project and folder a session works in`; a line under the figures shows the host name, `Work` and a path ending in `my-project`, on the phone with the path's start cut and nothing outside the screen; it goes with the setting of F8 | no | plugins/statusline/where.tsx, plugins/statusline/test/line.test.ts |
| F53 | The host name first | `[data-statusline-where]`, a session just opened | read the test | `✔ shows the host name first, the device's own name only without one`: an empty line while the name is asked for, then the host name; `This device` only where asking fails or takes over 3 seconds | no | plugins/statusline/where.tsx, plugins/statusline/polled.ts |
| F54 | The whole path of a cut folder | `[data-statusline-where-part="folder"] button` | read the tests; look at `where-path-phone.png` and `where-path-wide.png` | `✔ shows the whole path of a cut folder at a tap or a key`, and the test of F18 (a click); on the phone the line's path has its start cut; a popover above it shows `Folder` and the whole path, inside the screen | no | plugins/statusline/where.tsx, plugins/statusline/where.module.css |
| F55 | A folder below the home | `[data-statusline-where-part="folder"]` | read the test | `✔ shows a folder below the home as ~/…, its whole path in the tooltip` | no | plugins/statusline/where.tsx (`useFolder`), plugins/statusline/test/line.test.ts |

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

## GitHub

| ID | Feature | How to reach | Action | Expected result | Mutates | Source |
|---|---|---|---|---|---|---|
| F19 | Open pull requests | a session's **+** → GitHub | read the browser test; look at `github-pulls.png` | `✔ shows the lists, merges, closes, starts sessions and keeps its settings`; the picture shows the repository's name, GitHub's state, and a pull request with its title, description, number, author, branch, `Approved` and ✓ | no | plugins/github/test/panel.test.ts, plugins/github/rows.tsx |
| F20 | Open issues | the pane's **Issues** | look at `github-issues.png` | two issues with their label, each with Resolve and Close | no | plugins/github/rows.tsx |
| F21 | Resolve and review with a new session | `[data-github-resolve]`, `[data-github-review]` | read the tests | the test of F19, and `✔ starts a session beside this one, in the repository, with the prompt as the person's message` | no | plugins/github/start.ts |
| F22 | Auto-pilot on checked issues | `[data-github-autopilot]` | read the browser test; look at `github-autopilot.png` | the test of F19 (after Cancel and after Start the focus is on Auto-pilot again); the picture shows both issues checked, `Start on 2`, no Resolve or Close | no | plugins/github/pane.tsx |
| F23 | Merge asks first | `[data-github-merge]` | read the test; look at `github-merge.png` | the test of F19; the picture asks `Merge #34?`, saying how it merges and what becomes of the branch | no | plugins/github/rows.tsx |
| F24 | After a merge | a real git repository | read the tests | `✔ merges the commit the person saw, deletes its branch and ends on an up-to-date default branch`, `✔ refuses a branch that moved since, saying why, and touches nothing`, `✔ leaves uncommitted work where it is, and the branch with it`, `✔ does nothing for a pull request someone else merged, whatever its branch holds by now`, `✔ keeps a branch on the site with commits that didn't merge`, `✔ keeps a branch another open pull request merges into, or may` and `✔ never asks GitLab to delete a fork's branch, and says it stays` | no | plugins/github/test/merge.test.ts, plugins/github/merge.ts |
| F25 | A refusal is said | an issue the site won't close | read the test | `✔ says why a site can't be read, and an issue can't be closed` | no | plugins/github/server.ts |
| F26 | Only who may use the machine | a Viewer, a stranger | read the test | `✔ reads the repository for who may use its machine, from any folder in it, and nobody else` | no | plugins/github/server.ts |
| F27 | Settings | `[data-github-settings]` | look at `github-settings.png` | each button with its label and prompt, the plugin's own shown where empty | no | plugins/github/settings.tsx |
| F28 | On a phone | 390 px wide | look at `github-phone.png` | rows and buttons inside the screen, nothing cut | no | plugins/github/pane.module.css |
| F36 | The outcome, the list and the focus stay in reach | a long list on a phone | read the test; look at `github-working.png` and `github-offline.png` | `✔ keeps the outcome, the list and the focus in reach through long lists, waits and failures`; the first shows `Working…` over the last rows, their buttons greyed; the second why the read failed over the list, with one issue still checked | no | plugins/github/pane.tsx, plugins/github/use-repo.ts |
| F37 | No description holds the server up | an issue made of 65,000 spaces | read the test | `✔ reads any description at once, however it is made to be slow` | no | plugins/github/forge.ts |
| F39 | A program that hangs is stopped | gh, glab or git waiting for a network or a prompt | read the test | `✔ stops a program that hangs, after a minute unless told otherwise, and says so` | no | plugins/github/run.ts |
| F44 | Open for a whole project | two sessions of a project, and another project | read the test; look at `github-project.png` | `✔ is open or closed in all of a project's sessions at once`; the picture shows the session `Another` with the pane, opened in `Try` | no | plugins/github/project.tsx |
| F46 | How each pull request stands | six pull requests in different states | read the test; look at `github-states.png` and `github-states-dark.png` | `✔ says how each pull request stands, and asks only for what is ready` (its words have a contrast of at least 4.5:1); the pictures show a mark at the start of each row (✓, a clock, ✕, a dashed ring, a ring with a dot), and a filled Merge only on the two with passed checks and either approved or without a review to wait for | no | plugins/github/marks.tsx, plugins/github/rows.tsx |
| F47 | Check a whole row, or all | **Auto-pilot**, then a row, `[data-github-all]` | read the test; look at `github-picking-dark.png` | the test of F46; the picture shows `1 of 3 chosen`, the checked row tinted, checkboxes where the marks were | no | plugins/github/pane.tsx, plugins/github/pane.module.css |
| F48 | Dismiss the outcome | `[data-github-dismiss]` | read the test; look at `github-outcome.png` | the test of F46 (the focus is on the lists' control after it); the picture shows `Started a session.`, its link and ✕ | no | plugins/github/pane.tsx |
| F49 | Rows to come | the first read under way | read the test; look at `github-waiting.png` | the test of F46; the picture shows three grey placeholder rows | no | plugins/github/pane.tsx |
| F50 | A merged or closed row goes at once | a merge or a close, the list read again meanwhile | read the test | `✔ takes a merged or closed row away at once, also after a refresh during the act` | no | plugins/github/use-repo.ts |
| F52 | A prompt that can't be saved says why | `[data-github-settings]`, a button's prompt | read the tests; look at `github-settings-long.png` | the test of F19, and `✔ says what is wrong with a prompt: no placeholder, or else too long`; the picture shows `Use at most 2,000 characters.` in place of the hint under Auto-pilot's prompt, and a greyed Save | no | plugins/github/settings.tsx, plugins/github/prompts.ts |
| F56 | A cut list says so | more than 50 open | read the tests; look at `github-cut.png` and `github-cut-phone.png` | `✔ says that a list was cut, on either site, and never of a whole one` and `✔ shows no total for a cut list, and links to the whole one`; the first picture shows `50+` on both tabs and, under the last row, `More are open. See all on GitHub`; the second `See all on GitLab`, nothing cut | no | plugins/github/read.ts, plugins/github/pane.tsx |
| F57 | A repository on GitLab | a remote on gitlab.com or a host of one's own | read the tests | `✔ reads a repository on GitLab, also one with nothing open and one whose host names no site`, and `✔ starts no session for who may use the machine but not make one here, nor on GitLab` | no | plugins/github/read.ts, plugins/github/start.ts, plugins/github/server.ts |
| F60 | A worktree on the merged branch | a merge while the branch is open in another worktree | read the tests | `✔ removes a worktree with nothing to lose, then its branch`, `✔ removes a worktree that holds nothing more than files git ignores`, `✔ keeps a worktree with … work as it is, naming its folder and why` (uncommitted, untracked, hidden by git's settings, locked, unmerged), `✔ keeps the branch of a worktree whose folder is missing, which may be only moved or not mounted`, `✔ keeps a worktree with another one inside it, the session in …` (the main checkout, that one), `✔ knows a worktree inside another one by a path written in another case`, `✔ keeps a worktree with submodules, which git removes only by force`, `✔ keeps a commit made in the worktree while it is looked at`, `✔ keeps the worktree and its branch when …` (three failures of git), `✔ says which worktree still rebases or bisects the branch`, `✔ removes no worktree when the branch is to be kept`, `✔ never removes the main checkout` and `✔ stays in the merged branch's own worktree while the default branch is open elsewhere` | no | plugins/github/test/merge.test.ts, plugins/github/merge.ts |

## mcc usage

| ID | Feature | How to reach | Action | Expected result | Mutates | Source |
|---|---|---|---|---|---|---|
| F29 | Accounts in the sidebar | `[data-mcc-sidebar]` | read the browser test; look at `mcc-panel.png` and `mcc-folded.png` | `✔ shows the accounts in the sidebar and in the panel`; five numbered accounts under the places, each on one line with both percents (`84%!` marked) and the times left, days magenta, hours blue and minutes orange (`mcc-dark.png` too), ► at `work`, `default` in blue, `1d` before devin's first limit, under Claude Code's state and the device's load on one line; folded, one line with the highest | no | plugins/mcc/test/panel.test.ts, plugins/mcc/sidebar.tsx |
| F30 | The panel | a session's **+** → mcc usage | look at `mcc-panel.png` | the sidebar's lines again, the API key's spend against its budget, and `mcc login old` | no | plugins/mcc/pane.tsx, plugins/mcc/table.tsx, plugins/mcc/device.tsx |
| F31 | Details | `[data-mcc-details]` | look at `mcc-details.png` | `work`'s model limit with `(3h old)`, when each was last used, its login's end, its numbers' age and the reset times, devin's first one marked `daily` | no | plugins/mcc/table.tsx |
| F45 | Open everywhere | sessions of two projects | read the test | `✔ is open or closed in every session at once` | no | plugins/mcc/everywhere.tsx |
| F32 | A live lookup only when asked | `[data-mcc-refresh]` | read the tests | the test of F29 (`97%!!` after the press), and `✔ asks mcc once for pages asking together, and looks accounts up only when told to` | no | plugins/mcc/mcc.ts |
| F38 | A failed lookup is said, and forgotten once numbers are newer | `[data-mcc-sidebar]` | read the tests; look at `mcc-failed.png` | the test of F29, and `✔ forgets a failure once mcc has newer numbers`; the picture says `The lookup failed` over the sidebar's accounts | no | plugins/mcc/sidebar.tsx, plugins/mcc/mcc.ts |
| F33 | The owner's alone | someone else signed in | read the test | `✔ answers the owner, and nobody else` | no | plugins/mcc/server.ts |
| F34 | Without mcc | mcc not installed | read the test | `✔ leaves the sidebar as it is without mcc` | no | plugins/mcc/sidebar.tsx |
| F35 | On a phone | 390 px wide | look at `mcc-phone.png` | the lines inside the screen, nothing cut | no | plugins/mcc/usage.module.css |

## Themes

| ID | Feature | How to reach | Action | Expected result | Mutates | Source |
|---|---|---|---|---|---|---|
| F40 | Pick a theme | Your settings → Themes | read the test; look at `themes-gallery.png` and `themes-light.png` | `✔ picks a theme, makes one from it, keeps it, and deletes it`; the whole page in the theme with the check, every card readable | no | plugins/themes/gallery.tsx, plugins/themes/test/browser.test.ts |
| F41 | Customize a copy | a card's Customize | look at `themes-editor.png` and `themes-editor-phone.png` | the test of F40; the page behind in the edited colours, nothing cut on the phone | no | plugins/themes/editor.tsx, plugins/themes/draft.ts |
| F42 | Switch from the command menu | Cmd+K → Color theme… | look at `themes-menu.png` | the test of F40; every theme listed, the one shown checked | no | plugins/themes/command.tsx |
| F43 | Built-in themes are readable | none | read the test | `✔ keeps every built-in theme readable` | no | plugins/themes/test/themes.test.ts |

## Across the plugins

| ID | Feature | How to reach | Action | Expected result | Mutates | Source |
|---|---|---|---|---|---|---|
| F51 | One type of text | the statusline, the mcc sidebar and panel, the GitHub pane | read the tests; look at `wide.png`, `phone.png`, `mcc-panel.png`, `mcc-details.png`, `github-states.png` and `github-states-phone.png` | `✔ draws the line in a session`, `✔ shows the accounts in the sidebar and in the panel` and `✔ says how each pull request stands, and asks only for what is ready`; in each view every text has the size and font of Pi Roam's own beside it (the model's name, the sessions and tabs), only a command to type in the code font; nothing cut | no | plugins/statusline/line.module.css, plugins/mcc/usage.module.css, plugins/github/pane.module.css |
| F58 | Whole focus rings | the buttons of the GitHub pane, the mcc panel and the sidebar's accounts, on a desktop | read the tests | `✔ shows the lists, merges, closes, starts sessions and keeps its settings` and `✔ shows the accounts in the sidebar and in the panel`: nothing around a button cuts the 3 pixels of its ring, on any side | no | plugins/github/pane.module.css, plugins/mcc/usage.module.css |
| F59 | Room for a finger | the buttons of the GitHub pane and the mcc panel, 390 px wide | read the tests; look at `github-states-phone.png`, `github-picking-phone.png`, `github-started-phone.png` and `mcc-phone.png` | the tests of F58, `✔ shows no total for a cut list, and links to the whole one`, `✔ keeps the outcome, the list and the focus in reach through long lists, waits and failures` and `✔ says how each pull request stands, and asks only for what is ready`: every button, and the link under a cut list, at least 44 pixels high; in the pictures nothing cut, and the buttons of a row on one line | no | plugins/github/pane.module.css, plugins/mcc/usage.module.css |

## Adding a plugin

Give it a section of its own with the next free IDs, each row graded by a test under its `test/` folder, and by a
screenshot the test saves in `process.env.SHOTS` where looks matter.
