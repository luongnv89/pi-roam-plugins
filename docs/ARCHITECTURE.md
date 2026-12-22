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

- **From the server**: `Status` answers the load of the device Pi runs on (`machine.ts`), only to someone who may use that
  machine in that session. One measure serves every page for five seconds; a page asks every ten while it is visible.
- **From what the page already holds**: the context's zone and the speed, worked out from the conversation (`figures.ts`).
  They add no request.
- **On the page**: `line.tsx` is a part of the message box's footer. `line.module.css` places it between the model picker
  and Pi Roam's own figures, or on a line of its own where there is little room.
- **The setting**: `preference.ts`, declared by the server and drawn by the page.
