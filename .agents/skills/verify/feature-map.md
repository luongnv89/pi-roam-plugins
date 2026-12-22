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

## Adding a plugin

Give it a section of its own with the next free IDs, each row graded by a test under its `test/` folder, and by a
screenshot the test saves in `process.env.SHOTS` where looks matter.
