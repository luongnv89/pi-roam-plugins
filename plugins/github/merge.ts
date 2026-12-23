// Merging a pull request, and what follows once its site says it merged: its branch deleted there, and the checkout
// brought back to an up-to-date default branch. What follows never undoes or hides the merge: a step that fails is said.
// Ported from rex-extensions' GitHub panel.

import { type Context, invalid } from "@earendil-works/pi-roam/v1";
import type { AfterMerge, Merged } from "./contract.ts";
import { type Forge, isCommit, type PullFacts, type RepoFacts } from "./forge.ts";
import { messages } from "./messages.ts";
import { type Ran, type Run, whyOf } from "./run.ts";

export type MergeAsked = {
	readonly forge: Forge;
	readonly number: number;
	readonly head: string;
	readonly after: AfterMerge;
};

/** Merges as asked with `run`, in the repository's folder; refused with the site's reason when it doesn't merge. */
export async function mergePull(
	{ forge, number, head, after }: MergeAsked,
	run: Run,
	context: Context,
): Promise<Merged> {
	const ref = `${forge.mark}${number}`;
	const refused = (why: string) =>
		invalid("args", `github: ${ref} not merged: ${why}`, { message: messages.message("cantMerge", ref, why) });
	const read = async (args: readonly string[]): Promise<unknown> => {
		const ran = await run(forge.program, args, context);
		if (ran.code !== 0) throw refused(whyOf(ran, forge.program));
		return JSON.parse(ran.stdout);
	};
	const repo = forge.repo(await read(forge.repoArgs));
	if (repo.method === "")
		throw invalid("args", "github: no merge method", { message: messages.message("noMethod", ref) });
	const pull = forge.facts(await read(forge.viewArgs(number)));
	// The list may be old. gh answers a merge of a merged one with success, whatever its branch holds by now.
	if (pull.state === "merged")
		return { state: "merged", steps: ["it was already merged, so nothing else was done"], failed: false };
	if (pull.state !== "open")
		throw refused(pull.state === "closed" ? "it's closed" : `${forge.program} didn't say whether it's open`);
	const inFork = whyNotOurs(forge.program, pull);
	const deletes = after === "delete" && inFork === undefined;
	const ran = await run(forge.program, forge.mergeArgs(number, repo.method, head, deletes), context);
	if (ran.code !== 0) throw refused(whyOf(ran, forge.program));

	// Accepted is not merged yet: it may wait for its checks or in a queue.
	const viewed = await run(forge.program, forge.viewArgs(number), context);
	const state = viewed.code === 0 ? stateIn(forge, viewed) : "unknown";
	if (state === "open") return { state: "waiting", steps: [], failed: false };
	if (state !== "merged") return { state: "unknown", steps: [], failed: false };
	if (after === "keep") return { state: "merged", steps: [], failed: false };
	const steps = [
		...(forge.id === "github"
			? await deleteBranch(repo, pull, head, run, context)
			: inFork === undefined
				? []
				: [keptBranch(pull, inFork)]),
		...(await tidyCheckout(repo, pull, head, run, context)),
	];
	return { state: "merged", steps: steps.map(({ said }) => said), failed: steps.some(({ failed }) => failed) };
}

function stateIn(forge: Forge, ran: Ran): PullFacts["state"] {
	try {
		return forge.facts(JSON.parse(ran.stdout)).state;
	} catch {
		return "unknown";
	}
}

type Step = { readonly said: string; readonly failed: boolean };

const done = (said: string): Step => ({ said, failed: false });
const failure = (said: string, ran: Ran, program: string): Step => ({
	said: `${said}: ${whyOf(ran, program)}`,
	failed: true,
});

const keptBranch = ({ branch }: PullFacts, why: string): Step => done(`kept the branch ${branch}: ${why}`);

/** Why `pull`'s branch isn't the repository's own to delete; `undefined`: it is. */
function whyNotOurs(program: string, { fork }: PullFacts): string | undefined {
	if (fork === false) return undefined;
	return fork ? "it's in a fork" : `${program} didn't say whether it's in a fork`;
}

/** Deletes a merged pull request's branch on GitHub, or says why it stays. */
async function deleteBranch(
	repo: RepoFacts,
	pull: PullFacts,
	head: string,
	run: Run,
	context: Context,
): Promise<readonly Step[]> {
	const plan = branchToDelete(repo, pull);
	if (plan === undefined) return [];
	if ("kept" in plan) return [keptBranch(pull, plan.kept)];
	const needed = await whyNeeded(pull, run, context);
	if (needed !== undefined) return [keptBranch(pull, needed)];
	// Last, right before it goes: commits pushed since the merge are nowhere else.
	const tip = await run("gh", refCall(repo, pull.branch, "ref"), context);
	if (tip.code !== 0 && `${tip.stderr}\n${tip.stdout}`.includes("HTTP 404"))
		return [done(`the branch ${pull.branch} was already deleted`)];
	if (tip.code !== 0) return [failure(`kept the branch ${pull.branch}, its tip can't be read`, tip, "gh")];
	if (!isCommit(head) || tipIn(tip) !== head) return [keptBranch(pull, "its tip isn't the commit that merged")];
	const ran = await run("gh", plan.args, context);
	if (ran.code === 0) return [done(`deleted the branch ${pull.branch}`)];
	if (`${ran.stderr}\n${ran.stdout}`.includes("Reference does not exist"))
		return [done(`the branch ${pull.branch} was already deleted`)];
	return [failure(`couldn't delete the branch ${pull.branch}`, ran, "gh")];
}

/**
 * Why another open pull request keeps `pull`'s branch; `undefined`: none does. GitHub closes those into a branch
 * deleted through its API, where its own button would first move them to the branch this one merged into.
 */
async function whyNeeded({ branch }: PullFacts, run: Run, context: Context): Promise<string | undefined> {
	const ran = await run(
		"gh",
		["pr", "list", "--base", branch, "--state", "open", "--limit", "1", "--json", "number"],
		context,
	);
	const pulls = ran.code === 0 ? parsed(ran) : undefined;
	if (!Array.isArray(pulls)) return "gh didn't say whether another pull request merges into it";
	const [first] = pulls as readonly { readonly number?: unknown }[];
	return first === undefined ? undefined : `#${String(first.number)} merges into it`;
}

function parsed(ran: Ran): unknown {
	try {
		return JSON.parse(ran.stdout);
	} catch {
		return undefined;
	}
}

/** The commit GitHub's API says a ref is at. */
function tipIn(ran: Ran): unknown {
	const answer = parsed(ran) as { readonly object?: { readonly sha?: unknown } } | null | undefined;
	return answer?.object?.sha;
}

/** GitHub's API on a branch of `repo`: `ref` reads it, `refs` changes it. */
function refCall(repo: RepoFacts, branch: string, part: "ref" | "refs", ...options: string[]): readonly string[] {
	const name = branch.split("/").map(encodeURIComponent).join("/");
	const { host } = new URL(repo.url);
	return ["api", "--hostname", host, ...options, `repos/${repo.name}/git/${part}/heads/${name}`];
}

/**
 * The call that deletes `pull`'s branch, or why it is kept; nothing where GitHub does it by itself. Never a fork's
 * branch, the one it merged into or the default one, nor any while gh didn't say which those are.
 */
export function branchToDelete(
	repo: RepoFacts,
	pull: PullFacts,
): { readonly args: readonly string[] } | { readonly kept: string } | undefined {
	if (repo.autoDelete) return undefined;
	const inFork = whyNotOurs("gh", pull);
	if (inFork !== undefined) return { kept: inFork };
	if (!isBranchName(pull.branch)) return { kept: "its name isn't one git takes" };
	if (repo.defaultBranch === "" || pull.base === "") return { kept: "gh didn't say which branch is the default" };
	if (pull.branch === pull.base || pull.branch === repo.defaultBranch)
		return { kept: "it's the default branch, or the one it merged into" };
	const host = URL.canParse(repo.url) ? new URL(repo.url).host : "";
	if (host === "" || !isRepoName(repo.name)) return { kept: "the repository's name can't be read" };
	return { args: refCall(repo, pull.branch, "refs", "-X", "DELETE") };
}

/** Never `.` or `..`: the name goes into an address. */
function isRepoName(name: string): boolean {
	return /^[\w.-]+\/[\w.-]+$/.test(name) && !name.split("/").some((part) => part === "." || part === "..");
}

/** git's own rules for a branch's name, so it is never read as an option, another ref or a way out of an address. */
export function isBranchName(name: string): boolean {
	return (
		name.length > 0 &&
		name.length <= 255 &&
		name !== "@" &&
		!/[\p{Cc} ~^:?*[\\]/u.test(name) &&
		!["..", "//", "@{"].some((part) => name.includes(part)) &&
		!/^[-/]|[/.]$/.test(name) &&
		!name.split("/").some((part) => part.startsWith(".") || part.endsWith(".lock"))
	);
}

type Worktree = {
	readonly path: string;
	/** `undefined`: on no branch, as in the middle of a rebase. */
	readonly branch: string | undefined;
	/** The main checkout, which git lists first. */
	readonly isMain: boolean;
	readonly locked: boolean;
	/** Its folder is missing: deleted, moved, or on a disk that isn't there now. */
	readonly missing: boolean;
};

/** What `git worktree list --porcelain` says: a paragraph for each worktree, a line for each fact. */
function worktreesIn(stdout: string): readonly Worktree[] {
	return stdout
		.split("\n\n")
		.filter((paragraph) => paragraph.trim() !== "")
		.map((paragraph, index) => {
			const facts = new Map(
				paragraph.split("\n").map((line): [string, string] => {
					const [name = ""] = line.split(" ", 1);
					return [name, line.slice(name.length + 1)];
				}),
			);
			return {
				path: facts.get("worktree") ?? "",
				branch: facts.get("branch")?.replace(/^refs\/heads\//, ""),
				isMain: index === 0,
				locked: facts.has("locked"),
				missing: facts.has("prunable"),
			};
		});
}

type Git = (...args: string[]) => Promise<Ran>;

/** The repository's worktrees; none when git can't list them: it still refuses to delete a branch one of them is on. */
async function listWorktrees(git: Git): Promise<readonly Worktree[]> {
	const ran = await git("worktree", "list", "--porcelain");
	return ran.code === 0 ? worktreesIn(ran.stdout) : [];
}

/**
 * Removes a worktree on the merged branch, whose tip is the commit that merged; `undefined`: done, else why it stays.
 * Never forced, so git looks for changes once more itself.
 */
async function removeWorktree(
	{ path, isMain, locked, missing }: Worktree,
	branch: string,
	worktrees: readonly Worktree[],
	git: Git,
): Promise<Step | undefined> {
	if (isMain) return done(`kept the local ${branch}: the main checkout ${path} is on it`);
	const kept = `kept the worktree ${path} and its branch ${branch}`;
	if (locked) return done(`${kept}: it's locked`);
	if (missing) return done(`${kept}: its folder is missing ("git worktree prune" forgets it)`);
	// git would delete it too, whatever it holds, also when it is locked or the one the session works in.
	// Whatever its case: macOS and Windows take a folder's name in any.
	const folder = `${path}/`.toLowerCase();
	const inside = worktrees.find((worktree) => worktree.path.toLowerCase().startsWith(folder));
	if (inside !== undefined) return done(`${kept}: the worktree ${inside.path} is inside it`);
	// Said in full: git's settings may hide untracked files, also from its own look before it removes a worktree.
	const look = ["status", "--porcelain", "--untracked-files=normal", "--ignore-submodules=none"];
	const status = await git("-C", path, ...look);
	if (status.code !== 0) return failure(`${kept}, its changes can't be read`, status, "git");
	if (status.stdout.trim() !== "") return done(`${kept}: it has uncommitted or untracked files`);
	const ran = await git("worktree", "remove", path);
	if (ran.code !== 0 && ran.stderr.includes("containing submodules"))
		return done(`${kept}: it has submodules, and git removes such a worktree only by force`);
	return ran.code === 0
		? undefined
		: failure(`couldn't finish removing the worktree ${path}, so its branch ${branch} stays`, ran, "git");
}

/**
 * Brings the checkout back to the default branch: off the merged branch when nothing is uncommitted, pulled fast-forward
 * only, and the local copy of the merged branch deleted while its tip is still the commit that merged. A worktree on that
 * branch goes first, if it has nothing to lose; else both stay.
 */
async function tidyCheckout(
	repo: RepoFacts,
	pull: PullFacts,
	head: string,
	run: Run,
	context: Context,
): Promise<readonly Step[]> {
	const { branch } = pull;
	const main = repo.defaultBranch;
	if (!isBranchName(branch) || !isBranchName(main) || branch === main || branch === pull.base) return [];
	const steps: Step[] = [];
	const git = (...args: string[]) => run("git", args, context);
	const shown = await git("branch", "--show-current");
	if (shown.code !== 0) return [failure("couldn't read the checkout", shown, "git")];
	let current = shown.stdout.trim();
	let unchanged = false;
	if (current === branch || current === main) {
		const status = await git("status", "--porcelain");
		if (status.code !== 0) return [failure("couldn't read the checkout", status, "git")];
		unchanged = status.stdout.trim() === "";
	}
	if (current === branch) {
		const worktrees = await listWorktrees(git);
		const own = worktrees.find((worktree) => worktree.branch === branch && !worktree.isMain);
		const stayed = `stayed on ${branch}${own === undefined ? "" : ` in ${own.path}`}`;
		const taken = worktrees.find((worktree) => worktree.branch === main);
		if (!unchanged) steps.push(done(`${stayed}: it has uncommitted changes`));
		else if (taken !== undefined) steps.push(done(`${stayed}: ${main} is open in ${taken.path}`));
		else {
			const ran = await git("switch", main);
			if (ran.code !== 0) steps.push(failure(`couldn't switch to ${main}`, ran, "git"));
			else {
				current = main;
				steps.push(done(`switched to ${main}`));
			}
		}
	}
	if (current === main && unchanged) {
		const ran = await git("pull", "--ff-only", "--prune");
		steps.push(ran.code === 0 ? done(`pulled ${main}`) : failure(`couldn't pull ${main}`, ran, "git"));
	} else {
		const ran = await git("fetch", "--prune");
		if (ran.code !== 0) steps.push(failure("couldn't fetch", ran, "git"));
	}
	if (current === branch) return steps;
	const readTip = () => git("rev-parse", "--verify", "--quiet", `refs/heads/${branch}`);
	const why = "its tip isn't the commit that merged";
	const tip = await readTip();
	if (tip.code !== 0) return steps;
	const worktrees = await listWorktrees(git);
	const onBranch = worktrees.filter((worktree) => worktree.branch === branch);
	if (!isCommit(head) || tip.stdout.trim() !== head) {
		const worktree = onBranch.find(({ isMain }) => !isMain);
		steps.push(
			done(
				worktree === undefined
					? `kept the local ${branch}: ${why}`
					: `kept the worktree ${worktree.path} and its branch ${branch}: ${why}`,
			),
		);
		return steps;
	}
	for (const worktree of onBranch) {
		const kept = await removeWorktree(worktree, branch, worktrees, git);
		steps.push(kept ?? done(`removed the worktree ${worktree.path}`));
		if (kept !== undefined) return steps;
	}
	// Once more: an agent may have committed in the worktree while it was looked at.
	if (onBranch.length > 0 && (await readTip()).stdout.trim() !== head) {
		steps.push(done(`kept the local ${branch}: ${why}`));
		return steps;
	}
	// `-D`: a squash leaves the branch unmerged as git sees it.
	const ran = await git("branch", "-D", "--", branch);
	// A worktree in the middle of a rebase or a bisect is listed as on no branch, and git keeps the branch for it.
	const user = /used by worktree at '(.+)'/.exec(ran.stderr)?.[1];
	if (ran.code === 0) steps.push(done(`deleted the local ${branch}`));
	else if (user !== undefined)
		steps.push(done(`kept the local ${branch}: ${user} still uses it, perhaps in an unfinished rebase or bisect`));
	else steps.push(failure(`couldn't delete the local ${branch}`, ran, "git"));
	return steps;
}
