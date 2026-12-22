# Pi Roam plugins

Plugins for [Pi Roam](https://pi.dev). For extensions of the Pi terminal agent, see
[pi-extensions](https://github.com/luongnv89/pi-extensions).

| Plugin | What it does |
| --- | --- |
| [Statusline](plugins/statusline/README.md) | CPU, memory, context zone and response speed in the row under the message box |

## Install

On the Plugins page, choose **Add plugin** and enter `git:github.com/luongnv89/pi-roam-plugins`, or the path of a clone.
It installs every plugin here; turn off the ones you don't want on the same page.

## Develop

```sh
npm install --ignore-scripts
pre-commit install      # the hooks: format, lint, types, tests; the browser tests on push
npm run format
npm run check
npm test
npm run test:browser    # with the browser tests, on your Chrome or Chromium
```

Install your clone's folder as the source, and choose **Apply** on the Plugins page after an edit.

## Add a plugin

Make a folder in `plugins/` with a `plugin.json` (its `name` is `montimage.<name>`), a `plugin.ts`, its `server.ts` or
`web.tsx`, a `README.md` and a `test/` folder. The root `package.json` serves every plugin: dependencies, checks and tests.
Then add a row to the table above.
