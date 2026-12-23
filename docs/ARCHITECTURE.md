# Architecture

This repository holds several Pi Roam plugins. `package.json` names them for Pi (`"chord": { "plugins": ["plugins/*"] }`) and
holds the one set of dependencies, checks and tests. Plugins ship as TypeScript: Pi builds them as it loads them.

## A plugin

| File | Role |
| --- | --- |
| `plugin.json` | its name, version and description |
| `plugin.ts` | the maker of every name it declares |
| `contract.ts` | what its server and page say to each other: data only |
| `server.ts` | runs in Pi's server |
| `web.tsx` | runs in the page |
| `test/` | unit tests, and tests on a real Pi of the test's own |

## Statusline

- **From the server** (`server.ts`): `Status` answers the load and the host name of the device Pi runs on (`machine.ts`). It
  refuses anyone who isn't in the session. Someone in it who may not use that machine there gets `null`, checked at every
  call; so does everyone who asks about another machine.
- **How often** (`polled.ts`): a page asks for the load every ten seconds while it is visible, and one measure serves every
  page for five. It asks for the host name every ten minutes, and only while the device still has the name "This device".
- **From what the page already holds**: the context's zone and the speed, worked out from the conversation (`figures.ts`).
  They add no request.
- **The figures** (`line.tsx`) are a part of the message box's footer. `line.module.css` places them between the model picker
  and Pi Roam's own figures, or on a line of their own where there is little room.
- **Where the session works** (`where.tsx`) is a second line, under the message box: the machine, the project (or Global) and
  the folder. The machine goes by the name people gave it, or by its host name while it is still "This device". The line
  stays empty until that name is there, for three seconds at most for the machine and three more for its host name. A folder
  below the machine's home shows as `~/…`; its tooltip, and a popover at a press, give the whole path.
- **The setting**: `preference.ts`, declared by the server and drawn by the page.

## Own server

- **This device** (`device.ts`): while on, keeps an https address of the owner's tailnet forwarding to the Pi
  (`tailscale.ts` runs `tailscale serve`, never Funnel), lets Pi's HTTP server answer that host name, and keeps a Mac on
  its charger awake (`awake.ts`). The link is shown once it was seen to reach this very Pi (`reach.ts`, `probe.ts`).
- **A server elsewhere** (`store.ts`): the same over an SSH reverse tunnel (`tunnel.ts`), held by a small shell so ssh
  never outlives the Pi. Both name one public address for the Pi, where its invite links open.
- **Who may** (`server.ts`): Admins see it, only an owner changes it, agents get nothing: it opens the Pi to others with
  the owner's own Tailscale and SSH keys.
- **On the page** (`settings.tsx`, `invite.tsx`): the button, the link, and two ways in kept apart: an invite to one session
  (watching by default, one person, one day) and a one-time sign-in for the owner's own device.
- **In tests** Tailscale is a stand-in and sshd one of the test's own; no real tailnet or server is touched.

## GitHub

- **On the server** (`server.ts`): `Panel` runs `git`, `gh` and `glab` on the session's own machine (`run.ts`), in the
  repository's top folder, only for people with Use of that machine. `forge.ts` turns either site's JSON into one shape.
- **A merge** (`merge.ts`) takes only the commit the person saw, reads the pull request again itself, and then tidies up.
  Once started, a merge or a close is finished even if the page closes.
- **A session it starts** (`start.ts`) is made as the asking person, so their rights decide; only numbers are filled into
  its prompt (`prompts.ts`), never a title or a description.
- **On the page** (`pane.tsx`, `rows.tsx`, `marks.tsx`, `settings.tsx`): a side view of the session. The choices are preferences.
- **For a project** (`project.tsx`): a session's tabs are its own, so two parts that draw nothing open and close the view in
  each session of a project as it was last left in one of them. The browser keeps that, as it keeps the tabs.

## mcc usage

- **On the server** (`server.ts`): `MccUsage`, for owners only, since the accounts are theirs. `mcc.ts` shares one reading
  among all pages and runs one live lookup at a time, only when asked. It runs on the device Pi runs on.
- **The device's load** (`load.ts`, `system.ts`) and Claude Code's state (`status.ts`) are shared readings too.
- **On the page**: `sidebar.tsx` is a group of the coding rail, `pane.tsx` a side view of a session; both draw `table.tsx`
  and `device.tsx`. A session's view tells the sidebar which conversation is on the page, for the ► mark.
- **For the whole Pi** (`everywhere.tsx`): as GitHub's view for a project, the panel is open in every session or in none.

## Themes

- **The themes** (`palettes.ts`): 21 colours each. `css.ts` sets them on Pi Roam's colour tokens; nothing else is restyled.
- **What is kept** (`preference.ts`): per person, a dark theme, a light theme and the themes they made.
- **On the page** (`painter.tsx`): one stylesheet of its own follows the preference, and a theme being edited is drawn over
  it. `remembered.ts` draws the last one before the page's first paint, from a copy in the browser.
- **Picking**: the settings' section (`gallery.tsx`, `editor.tsx`) and the command menu (`command.tsx`). Picking a theme of
  the other mode also sets Pi's own Theme preference.
