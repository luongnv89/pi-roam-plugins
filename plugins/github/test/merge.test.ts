// A merge and what follows it, in real git repositories, with a stand-in for gh.
import "./own-repositories.ts";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, it } from "node:test";
import { BACKGROUND_CONTEXT as context } from "@earendil-works/pi-roam/v1";
import { FORGES } from "../forge.ts";
import { branchToDelete, isBranchName, mergePull } from "../merge.ts";
import type { Run } from "../run.ts";

let root: string;
let clone: string;
let head: string;
let asked: string[][];
let state: string;
let repo: Record<string, unknown>;
let pull: Record<string, unknown>;

const git = (cwd: string, ...args: string[]) =>
	execFileSync("git", ["-c", "user.name=T", "-c", "user.email=t@t.test", "-c", "commit.gpgsign=false", ...args], {
		cwd,
		encoding: "utf8",
		stdio: "pipe",
	}).trim();

/** gh answers from `repo` and `pull`, its merge done in the "site" clone; git is the real one, in `clone`. */
const run: Run = async (program, args) => {
	if (program === "git") {
		const ran = spawnSync("git", args, { cwd: clone, encoding: "utf8" });
		return { code: ran.status ?? -1, stdout: ran.stdout, stderr: ran.stderr };
	}
	asked.push([...args]);
	const ok = (json: unknown) => ({ code: 0, stdout: JSON.stringify(json), stderr: "" });
	switch (`${args[0]} ${args[1]}`) {
		case "repo view":
			return ok(repo);
		case "pr view":
			return ok({ ...pull, state });
		case "pr merge": {
			if (args.includes("--match-head-commit") && !args.includes(head))
				return { code: 1, stdout: "", stderr: "Head branch was modified. Review and try the merge again." };
			if (state === "MERGED") return ok({});
			const site = join(root, "site");
			git(site, "merge", "--squash", "origin/fix");
			git(site, "commit", "-m", "Fix (#1)");
			git(site, "push", "origin", "main");
			state = "MERGED";
			return ok({});
		}
		default:
			git(join(root, "site"), "push", "origin", "--delete", "fix");
			return ok({});
	}
};

beforeEach(() => {
	root = realpathSync(mkdtempSync(join(tmpdir(), "github-merge-")));
	clone = join(root, "clone");
	git(root, "init", "--bare", "-b", "main", "origin.git");
	git(root, "clone", "origin.git", "clone");
	git(clone, "commit", "--allow-empty", "-m", "First");
	git(clone, "push", "origin", "HEAD:main");
	git(clone, "switch", "-c", "fix");
	writeFileSync(join(clone, "a.txt"), "a\n");
	git(clone, "add", ".");
	git(clone, "commit", "-m", "Fix");
	git(clone, "push", "origin", "fix");
	head = git(clone, "rev-parse", "HEAD");
	git(root, "clone", "origin.git", "site");
	asked = [];
	state = "OPEN";
	repo = {
		nameWithOwner: "acme/app",
		url: "https://github.com/acme/app",
		squashMergeAllowed: true,
		defaultBranchRef: { name: "main" },
	};
	pull = { headRefName: "fix", baseRefName: "main", isCrossRepository: false };
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

const merge = (after: "delete" | "keep" = "delete", at = head) =>
	mergePull({ forge: FORGES.github, number: 1, head: at, after }, run, context);
const branches = () => git(clone, "branch", "--format=%(refname:short)").split("\n").sort();

it("merges the commit the person saw, deletes its branch and ends on an up-to-date default branch", async () => {
	const merged = await merge();
	assert.deepEqual(merged, {
		state: "merged",
		steps: ["deleted the branch fix", "switched to main", "pulled main", "deleted the local fix"],
		failed: false,
	});
	assert.deepEqual(
		asked.find(([, verb]) => verb === "merge"),
		["pr", "merge", "1", "--squash", "--match-head-commit", head],
	);
	assert.equal(git(clone, "branch", "--show-current"), "main");
	assert.equal(git(clone, "log", "-1", "--format=%s"), "Fix (#1)");
	assert.deepEqual(branches(), ["main"]);
});

it("refuses a branch that moved since, saying why, and touches nothing", async () => {
	await assert.rejects(merge("delete", "b".repeat(40)), /Head branch was modified/);
	assert.equal(git(clone, "branch", "--show-current"), "fix");
	assert.ok(!asked.some(([first]) => first === "api"));
});

it("leaves uncommitted work where it is, and the branch with it", async () => {
	writeFileSync(join(clone, "b.txt"), "mine\n");
	const { steps, failed } = await merge();
	assert.deepEqual(steps, ["deleted the branch fix", "stayed on fix: it has uncommitted changes"]);
	assert.equal(failed, false);
	assert.ok(branches().includes("fix"));
	assert.equal(git(clone, "branch", "--show-current"), "fix");
});

it("keeps a local branch with commits that didn't merge", async () => {
	git(clone, "commit", "--allow-empty", "-m", "More");
	const { steps } = await merge();
	assert.ok(steps.includes("kept the local fix: its tip isn't the commit that merged"));
	assert.ok(branches().includes("fix"));
});

it("does nothing after a merge that keeps the branch, or one still waiting", async () => {
	assert.deepEqual(await merge("keep"), { state: "merged", steps: [], failed: false });
	assert.equal(git(clone, "branch", "--show-current"), "fix");
	const waiting: Run = async (program, args, ctx) =>
		args[1] === "merge" ? { code: 0, stdout: "", stderr: "" } : run(program, args, ctx);
	state = "OPEN";
	assert.deepEqual(await mergePull({ forge: FORGES.github, number: 1, head, after: "delete" }, waiting, context), {
		state: "waiting",
		steps: [],
		failed: false,
	});
});

it("refuses a repository that allows no merge method", async () => {
	repo = { ...repo, squashMergeAllowed: false };
	await assert.rejects(merge());
	assert.ok(!asked.some(([, verb]) => verb === "merge"));
});

it("deletes only a branch of the repository's own that isn't the default one", () => {
	const facts = FORGES.github.repo(repo);
	const at = (changes: Record<string, unknown>) =>
		branchToDelete(facts, FORGES.github.facts({ ...pull, state: "MERGED", ...changes }));
	assert.deepEqual(at({ headRefName: "fix/a b" }), { kept: "its name isn't one git takes" });
	assert.deepEqual(at({ headRefName: "fix/ü#1" }), {
		args: ["api", "--hostname", "github.com", "-X", "DELETE", "repos/acme/app/git/refs/heads/fix/%C3%BC%231"],
	});
	assert.deepEqual(at({ isCrossRepository: true }), { kept: "it's in a fork" });
	assert.deepEqual(at({ isCrossRepository: undefined }), { kept: "gh didn't say whether it's in a fork" });
	assert.ok("kept" in at({ headRefName: "main" })!);
	assert.equal(branchToDelete({ ...facts, autoDelete: true }, FORGES.github.facts(pull)), undefined);
	for (const name of ["-D", "a..b", "a/../b", "a.lock", "/a", "a/", "@", "a@{1}", "a\nb"])
		assert.equal(isBranchName(name), false, name);
});

it("asks GitLab to delete the branch itself", () => {
	assert.deepEqual(FORGES.gitlab.mergeArgs(3, "project", head, true), [
		"mr",
		"merge",
		"3",
		"--yes",
		"--remove-source-branch",
		"--sha",
		head,
	]);
});
