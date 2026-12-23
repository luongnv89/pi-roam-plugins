// A merge and what follows it, in real git repositories, with a stand-in for gh.
import "./own-repositories.ts";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, it } from "node:test";
import { BACKGROUND_CONTEXT as context } from "@earendil-works/pi-roam/v1";
import { FORGES } from "../forge.ts";
import { branchToDelete, isBranchName, mergePull } from "../merge.ts";
import type { Run } from "../run.ts";

let outer: string;
let root: string;
let clone: string;
/** Where the session works: `clone` unless a test says otherwise. */
let folder: string;
let head: string;
let asked: string[][];
let state: string;
let repo: Record<string, unknown>;
let pull: Record<string, unknown>;
/** Open pull requests into the merged branch, as gh lists them; `undefined`: gh fails. */
let onTop: { number: number }[] | undefined;

const git = (cwd: string, ...args: string[]) =>
	execFileSync("git", ["-c", "user.name=T", "-c", "user.email=t@t.test", "-c", "commit.gpgsign=false", ...args], {
		cwd,
		encoding: "utf8",
		stdio: "pipe",
	}).trim();

/** gh answers from `repo` and `pull`, its merge done in the "site" clone; git is the real one, in `folder`. */
const run: Run = async (program, args) => {
	if (program === "git") {
		const ran = spawnSync("git", args, { cwd: folder, encoding: "utf8" });
		return { code: ran.status ?? -1, stdout: ran.stdout, stderr: ran.stderr };
	}
	asked.push([...args]);
	const ok = (json: unknown) => ({ code: 0, stdout: JSON.stringify(json), stderr: "" });
	switch (`${args[0]} ${args[1]}`) {
		case "repo view":
			return ok(repo);
		case "pr view":
			return ok({ ...pull, state });
		case "pr list":
			return onTop === undefined ? { code: 1, stdout: "", stderr: "HTTP 502" } : ok(onTop);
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
			if (!args.includes("DELETE")) {
				assert.equal(args.at(-1), "repos/acme/app/git/ref/heads/fix");
				const tip = remoteTip();
				return tip === ""
					? { code: 1, stdout: '{"message":"Not Found"}', stderr: "gh: Not Found (HTTP 404)" }
					: ok({ ref: "refs/heads/fix", object: { type: "commit", sha: tip } });
			}
			git(join(root, "site"), "push", "origin", "--delete", "fix");
			return ok({});
	}
};

/** The merged branch's newest commit on the site; `""`: it is gone. */
const remoteTip = () => git(root, "ls-remote", join(root, "origin.git"), "refs/heads/fix").split("\t")[0]!;

/** Someone else pushes a commit to the branch. */
function moveOn(): void {
	const site = join(root, "site");
	git(site, "fetch");
	git(site, "switch", "fix");
	git(site, "commit", "--allow-empty", "-m", "More");
	git(site, "push", "origin", "fix");
	git(site, "switch", "main");
}

beforeEach(() => {
	// Inside another repository, as when the temporary folder is in one: there git takes a relative path from its top.
	outer = realpathSync(mkdtempSync(join(tmpdir(), "github-merge-")));
	git(outer, "init");
	root = join(outer, "root");
	mkdirSync(root);
	clone = join(root, "clone");
	folder = clone;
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
	onTop = [];
	repo = {
		nameWithOwner: "acme/app",
		url: "https://github.com/acme/app",
		squashMergeAllowed: true,
		defaultBranchRef: { name: "main" },
	};
	pull = { headRefName: "fix", baseRefName: "main", isCrossRepository: false };
});
afterEach(() => rmSync(outer, { recursive: true, force: true }));

const merge = (after: "delete" | "keep" = "delete", at = head, from = clone) => {
	folder = from;
	return mergePull({ forge: FORGES.github, number: 1, head: at, after }, run, context);
};

/** `fix` is open in a worktree of its own, `work`, as an agent leaves it, and `clone` is back on `main`. */
function inWorktree(): string {
	const work = join(root, "wörk trees", "fix it");
	git(clone, "switch", "main");
	git(clone, "worktree", "add", work, "fix");
	return work;
}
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

it("removes a worktree with nothing to lose, then its branch", async () => {
	const work = inWorktree();
	assert.deepEqual(await merge(), {
		state: "merged",
		steps: ["deleted the branch fix", "pulled main", `removed the worktree ${work}`, "deleted the local fix"],
		failed: false,
	});
	assert.equal(existsSync(work), false);
	assert.deepEqual(branches(), ["main"]);
	assert.equal(git(clone, "worktree", "list", "--porcelain").match(/^worktree /gm)?.length, 1);
});

it("removes a worktree that holds nothing more than files git ignores", async () => {
	const work = inWorktree();
	writeFileSync(join(clone, ".git", "info", "exclude"), ".env\n");
	writeFileSync(join(work, ".env"), "A=1\n");
	assert.ok((await merge()).steps.includes(`removed the worktree ${work}`));
	assert.equal(existsSync(work), false);
});

for (const [what, change, why] of [
	["uncommitted", (work) => writeFileSync(join(work, "a.txt"), "mine\n"), "it has uncommitted or untracked files"],
	["untracked", (work) => writeFileSync(join(work, "b.txt"), "mine\n"), "it has uncommitted or untracked files"],
	[
		"untracked, and hidden by git's settings,",
		(work) => {
			git(clone, "config", "status.showUntrackedFiles", "no");
			writeFileSync(join(work, "b.txt"), "mine\n");
		},
		"it has uncommitted or untracked files",
	],
	["locked", (work) => git(clone, "worktree", "lock", "--reason", "on a stick", work), "it's locked"],
	["unmerged", (work) => git(work, "commit", "--allow-empty", "-m", "More"), "its tip isn't the commit that merged"],
] as readonly [string, (work: string) => unknown, string][])
	it(`keeps a worktree with ${what} work as it is, naming its folder and why`, async () => {
		const work = inWorktree();
		change(work);
		const before = [git(work, "rev-parse", "fix"), git(work, "status", "--porcelain", "-uall"), readdirSync(work)];
		assert.deepEqual(await merge(), {
			state: "merged",
			steps: ["deleted the branch fix", "pulled main", `kept the worktree ${work} and its branch fix: ${why}`],
			failed: false,
		});
		assert.deepEqual(
			[git(work, "rev-parse", "fix"), git(work, "status", "--porcelain", "-uall"), readdirSync(work)],
			before,
		);
	});

it("keeps the branch of a worktree whose folder is missing, which may be only moved or not mounted", async () => {
	const work = inWorktree();
	rmSync(work, { recursive: true });
	const { steps, failed } = await merge();
	assert.equal(
		steps.at(-1),
		`kept the worktree ${work} and its branch fix: its folder is missing ("git worktree prune" forgets it)`,
	);
	assert.equal(failed, false);
	assert.deepEqual(branches(), ["fix", "main"]);
});

for (const session of ["the main checkout", "that one"])
	it(`keeps a worktree with another one inside it, the session in ${session}`, async () => {
		const work = inWorktree();
		writeFileSync(join(clone, ".git", "info", "exclude"), ".worktrees/\n");
		const nested = join(work, ".worktrees", "other");
		git(clone, "worktree", "add", "-b", "other", nested);
		writeFileSync(join(nested, "b.txt"), "mine\n");
		const { steps, failed } = await merge("delete", head, session === "that one" ? nested : clone);
		assert.equal(steps.at(-1), `kept the worktree ${work} and its branch fix: the worktree ${nested} is inside it`);
		assert.equal(failed, false);
		assert.ok(existsSync(join(nested, "b.txt")));
		assert.ok(branches().includes("fix"));
	});

it("knows a worktree inside another one by a path written in another case", async () => {
	const work = inWorktree();
	const nested = join(work.toUpperCase(), "other");
	const { steps } = await mergeWhile((args) => {
		if (args[1] !== "list") return undefined;
		const listed = git(clone, "worktree", "list", "--porcelain");
		return { code: 0, stdout: `${listed}\n\nworktree ${nested}\nHEAD ${head}\ndetached\n\n`, stderr: "" };
	});
	assert.equal(steps.at(-1), `kept the worktree ${work} and its branch fix: the worktree ${nested} is inside it`);
	assert.ok(existsSync(work));
});

it("keeps a worktree with submodules, which git removes only by force", async () => {
	git(clone, "-c", "protocol.file.allow=always", "submodule", "add", join(root, "origin.git"), "sub");
	git(clone, "commit", "-m", "Add a submodule");
	git(clone, "push", "origin", "fix");
	git(join(root, "site"), "fetch");
	head = git(clone, "rev-parse", "HEAD");
	const work = inWorktree();
	git(work, "-c", "protocol.file.allow=always", "submodule", "update", "--init");
	const { steps, failed } = await merge();
	assert.equal(
		steps.at(-1),
		`kept the worktree ${work} and its branch fix: it has submodules, and git removes such a worktree only by force`,
	);
	assert.equal(failed, false);
	assert.ok(existsSync(join(work, "a.txt")));
});

/** A merge where `meanwhile` answers in git's place, or does something and lets git answer. */
const mergeWhile = (meanwhile: (args: readonly string[]) => Awaited<ReturnType<Run>> | undefined) =>
	mergePull(
		{ forge: FORGES.github, number: 1, head, after: "delete" },
		async (program, args, ctx) => {
			folder = clone;
			return (program === "git" ? meanwhile(args) : undefined) ?? run(program, args, ctx);
		},
		context,
	);

it("keeps a commit made in the worktree while it is looked at", async () => {
	const work = inWorktree();
	let made = "";
	const { steps } = await mergeWhile((args) => {
		if (!args.includes("status") || !args.includes(work)) return undefined;
		git(work, "commit", "--allow-empty", "-m", "More");
		made = git(work, "rev-parse", "HEAD");
		return undefined;
	});
	assert.equal(steps.at(-1), "kept the local fix: its tip isn't the commit that merged");
	assert.notEqual(made, "");
	assert.equal(git(clone, "rev-parse", "fix"), made);
});

for (const [what, fails, said, failed] of [
	[
		"the worktrees can't be listed",
		(args) => args[1] === "list",
		(work) => `kept the local fix: ${work} still uses it, perhaps in an unfinished rebase or bisect`,
		false,
	],
	[
		"its changes can't be read",
		(args) => args[2] === "status",
		(work) => `kept the worktree ${work} and its branch fix, its changes can't be read: fatal: no`,
		true,
	],
	[
		"git won't remove it",
		(args) => args[1] === "remove",
		(work) => `couldn't finish removing the worktree ${work}, so its branch fix stays: fatal: no`,
		true,
	],
] as readonly [string, (args: readonly string[]) => boolean, (work: string) => string, boolean][])
	it(`keeps the worktree and its branch when ${what}`, async () => {
		const work = inWorktree();
		const merged = await mergeWhile((args) =>
			fails(args) ? { code: 128, stdout: "", stderr: "fatal: no" } : undefined,
		);
		assert.deepEqual([merged.steps.at(-1), merged.failed], [said(work), failed]);
		assert.ok(existsSync(work));
		assert.ok(branches().includes("fix"));
	});

it("says which worktree still rebases or bisects the branch", async () => {
	const work = inWorktree();
	git(work, "bisect", "start");
	git(work, "switch", "--detach");
	const { steps, failed } = await merge();
	assert.equal(steps.at(-1), `kept the local fix: ${work} still uses it, perhaps in an unfinished rebase or bisect`);
	assert.equal(failed, false);
	assert.deepEqual(branches(), ["fix", "main"]);
	assert.ok(existsSync(work));
});

it("removes no worktree when the branch is to be kept", async () => {
	const work = inWorktree();
	assert.deepEqual(await merge("keep"), { state: "merged", steps: [], failed: false });
	assert.ok(existsSync(work));
	assert.ok(branches().includes("fix"));
});

it("never removes the main checkout", async () => {
	// `clone`, the main checkout, is on `fix`; the session works in a worktree on another branch.
	const other = join(root, "other");
	git(clone, "worktree", "add", "-b", "other", other);
	assert.deepEqual((await merge("delete", head, other)).steps, [
		"deleted the branch fix",
		`kept the local fix: the main checkout ${clone} is on it`,
	]);
	assert.equal(git(clone, "branch", "--show-current"), "fix");
});

it("stays in the merged branch's own worktree while the default branch is open elsewhere", async () => {
	const work = inWorktree();
	assert.deepEqual(await merge("delete", head, work), {
		state: "merged",
		steps: ["deleted the branch fix", `stayed on fix in ${work}: main is open in ${clone}`],
		failed: false,
	});
	assert.equal(git(work, "branch", "--show-current"), "fix");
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

it("does nothing for a pull request someone else merged, whatever its branch holds by now", async () => {
	state = "MERGED";
	moveOn();
	const tip = remoteTip();
	assert.notEqual(tip, head);
	assert.deepEqual(await merge(), {
		state: "merged",
		steps: ["it was already merged, so nothing else was done"],
		failed: false,
	});
	assert.ok(
		asked.every(([, verb]) => verb === "view"),
		"nothing but reads",
	);
	assert.equal(remoteTip(), tip);
	assert.equal(git(clone, "branch", "--show-current"), "fix");
});

it("refuses one that is closed, or that the site says nothing of", async () => {
	state = "CLOSED";
	await assert.rejects(merge(), /not merged: it's closed/);
	state = "";
	await assert.rejects(merge(), /gh didn't say whether it's open/);
	assert.ok(!asked.some(([, verb]) => verb === "merge"));
});

it("keeps a branch on the site with commits that didn't merge", async () => {
	// Merged by someone else, and moved on, after gh said it was open.
	const raced: Run = async (program, args, ctx) => {
		if (args[1] === "merge") {
			await run(program, args, ctx);
			moveOn();
		}
		return run(program, args, ctx);
	};
	const { steps } = await mergePull({ forge: FORGES.github, number: 1, head, after: "delete" }, raced, context);
	assert.equal(steps[0], "kept the branch fix: its tip isn't the commit that merged");
	assert.notEqual(remoteTip(), "");
	assert.ok(!asked.some((args) => args.includes("DELETE")));
});

it("says a branch the site already deleted is gone", async () => {
	const deleting: Run = async (program, args, ctx) => {
		const ran = await run(program, args, ctx);
		if (args[1] === "merge") git(join(root, "site"), "push", "origin", "--delete", "fix");
		return ran;
	};
	const { steps, failed } = await mergePull(
		{ forge: FORGES.github, number: 1, head, after: "delete" },
		deleting,
		context,
	);
	assert.deepEqual([steps[0], failed], ["the branch fix was already deleted", false]);
});

it("keeps a branch another open pull request merges into, or may", async () => {
	onTop = [{ number: 2 }];
	assert.equal((await merge()).steps[0], "kept the branch fix: #2 merges into it");
	assert.deepEqual(
		asked.find(([, verb]) => verb === "list"),
		["pr", "list", "--base", "fix", "--state", "open", "--limit", "1", "--json", "number"],
	);
	assert.equal(remoteTip(), head);
});

it("keeps a branch while gh can't say what merges into it", async () => {
	onTop = undefined;
	assert.equal(
		(await merge()).steps[0],
		"kept the branch fix: gh didn't say whether another pull request merges into it",
	);
	assert.equal(remoteTip(), head);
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

it("never asks GitLab to delete a fork's branch, and says it stays", async () => {
	const mergeOf = async (source: number | undefined) => {
		const asked: (readonly string[])[] = [];
		const glab: Run = async (program, args, ctx) => {
			if (program === "git") return run(program, args, ctx);
			asked.push(args);
			const said =
				args[0] === "repo"
					? { path_with_namespace: "acme/app", web_url: "https://gitlab.com/acme/app", default_branch: "main" }
					: {
							source_branch: "theirs",
							target_branch: "main",
							source_project_id: source,
							target_project_id: 1,
							state: asked.some(([, verb]) => verb === "merge") ? "merged" : "opened",
						};
			return { code: 0, stdout: JSON.stringify(said), stderr: "" };
		};
		const { steps } = await mergePull({ forge: FORGES.gitlab, number: 3, head, after: "delete" }, glab, context);
		return [asked.find(([, verb]) => verb === "merge")!.includes("--remove-source-branch"), steps];
	};
	assert.deepEqual(await mergeOf(1), [true, []]);
	assert.deepEqual(await mergeOf(2), [false, ["kept the branch theirs: it's in a fork"]]);
	assert.deepEqual(await mergeOf(undefined), [
		false,
		["kept the branch theirs: glab didn't say whether it's in a fork"],
	]);
});
