// Imported first by every test that runs git. A git hook runs the tests with `GIT_DIR` and `GIT_INDEX_FILE` naming the
// repository being committed to, which git obeys over the folder it runs in: without this, a test's commits and pushes
// would go there.

for (const name of Object.keys(process.env)) if (name.startsWith("GIT_")) delete process.env[name];
