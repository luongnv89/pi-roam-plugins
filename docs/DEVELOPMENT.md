# Development

Set up as [CONTRIBUTING.md](../CONTRIBUTING.md) says.

## Commands

| Command | What |
| --- | --- |
| `npm run format` | format and fix every file |
| `npm run check` | types, lint and Pi Roam's plugin rules |
| `npm test` | the tests that need no browser |
| `npm run test:page` | the page tests alone (`*.test.tsx`), which `npm test` runs too |
| `npm run test:browser` | every test, on your Chrome or Chromium (`CHROMIUM_BIN` picks another) |

One test file:

```sh
node --disable-warning=ExperimentalWarning --import @earendil-works/pi-roam/v1/testing/register --test plugins/statusline/test/figures.test.ts
```

The tests start a Pi of their own and stop it; they never touch the one you use. A test that runs git clears git's
variables first (`plugins/github/test/own-repositories.ts`): in a hook they name this repository.

## Try a change in your Pi

On the Plugins page choose **Add plugin** and enter your clone's folder. After an edit choose **Apply** there; open pages
load the new code by themselves.

## When something goes wrong

- A plugin's page under Plugins shows what failed to load and the errors its pages hit.
- A browser test that times out names the wait it stopped in and saves a screenshot (`PI_ROAM_SHOTS` says where).
- Pictures of the browser tests: `SHOTS=/some/folder npm run test:browser`. They show a made-up owner in place of your
  machine's user.

## Checks

| When | What runs |
| --- | --- |
| commit | format, lint, types, plugin rules, tests without a browser, secret scan, workflow lint |
| push | every test, with a browser |
| pull request | the same hooks again, the history's secrets, semgrep |
| weekly | known vulnerabilities in the dependencies (`osv-scanner.toml` lists the accepted ones) |
