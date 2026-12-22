# Contributing

Bug reports, ideas and pull requests are welcome. Start with an
[issue](https://github.com/luongnv89/pi-roam-plugins/issues) for anything larger than a small fix. By taking part you agree
to the [Code of Conduct](CODE_OF_CONDUCT.md); report security problems as [SECURITY.md](SECURITY.md) says.

## Set up

You need Node 26.15.1 or newer, [pre-commit](https://pre-commit.com), and Chrome or Chromium for the browser tests.

```sh
git clone https://github.com/luongnv89/pi-roam-plugins.git
cd pi-roam-plugins
npm install --ignore-scripts
pre-commit install
npm run test:browser
```

[docs/DEVELOPMENT.md](docs/DEVELOPMENT.md) has the daily commands and how to try a change in your own Pi.

## Make a change

1. Branch from `main`: `feat/<what>`, `fix/<what>` or `docs/<what>`.
2. Add a test for new behavior in the plugin's `test/` folder, and a line in the plugin's `CHANGELOG.md`.
3. Commit in the [Conventional Commits](https://www.conventionalcommits.org) form, with the plugin as the scope:
   `fix(statusline): save the setting`.
4. Open a pull request to `main`. Its checks re-run the same hooks; please don't skip them with `--no-verify`.

Biome formats and lints, TypeScript checks the types, and `pi-roam plugin check` holds Pi Roam's plugin rules; the hooks run
all three. A new plugin follows "Add a plugin" in the [README](README.md).
