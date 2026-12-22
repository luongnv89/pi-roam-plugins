# AGENTS.md

## Commands
- Install: `npm install --ignore-scripts` (Node 26.15.1 or newer), then `pre-commit install`
- Test one: `node --disable-warning=ExperimentalWarning --import @earendil-works/pi-roam/v1/testing/register --test plugins/<name>/test/<file>.test.ts`
- Test all: `npm test`; with the browser tests: `npm run test:browser`
- Format and lint one file: `npx --no-install biome check --write <file>`
- Typecheck: `npm run typecheck`

## Constraints
- Never: skip the git hooks (`--no-verify`), push to `main` (CI runs on pull requests only), edit `node_modules/`
- Never: use the user's running Pi for tests; the test server starts one of its own
- Ask first: adding a dependency, changing the hooks or workflows, publishing or changing the repository's visibility
- Ask first: changing the stored shape of a preference or kind that has shipped; it needs a new version and a migration

## Done when
- `npm run check && npm run test:browser` pass
- `.agents/skills/verify/SKILL.md` was followed, and its feature map has a row for each new feature
- New behavior has a test in the plugin's `test/` folder

## Conventions
- A plugin runs in Pi Roam 1.10 too (`peerDependencies`), while types and tests use the newer dev dependency: don't
  rely on an API that only the newer one has
- New plugin: follow "Add a plugin" in `README.md` and copy the shape of `plugins/statusline/`

## Read when needed
Pi Roam's own docs, newer than your training data, in `node_modules/@earendil-works/pi-roam/docs/`:
- Writing a plugin: `writing-plugins.md`; by example: `recipes.md`
- What a plugin can change on the page: `ui-extension-points.md`
- Test servers and page tests: `testing.md`

## Token Efficiency
- Never re-read files you just wrote or edited. You know the contents.
- Never re-run commands to "verify" unless the outcome was uncertain.
- Don't echo back large blocks of code or file contents unless asked.
- Batch related edits into single operations. Don't make 5 edits when 1 handles it.
- Report results and blockers plainly.
- If a task needs 1 tool call, don't use 3.
