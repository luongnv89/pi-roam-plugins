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
	const ran = await run(forge.program, forge.mergeArgs(number, repo.method, head, after === "delete"), context);
	if (ran.code !== 0) throw refused(whyOf(ran, forge.program));

	// Accepted is not merged yet: it may wait for its checks or in a queue.
	const viewed = await run(forge.program, forge.viewArgs(number), context);
	const state = viewed.code === 0 ? stateIn(forge, viewed) : "unknown";
	if (state === "open") return { state: "waiting", steps: [], failed: false };
	if (state !== "merged") return { state: "unknown", steps: [], failed: false };
	if (after === "keep") return { state: "merged", steps: [], failed: false };
	const steps = [
		...(forge.id === "github" ? await deleteBranch(repo, pull, run, context) : []),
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

/** Deletes a merged pull request's branch on GitHub, or says why it stays. */
async function deleteBranch(repo: RepoFacts, pull: PullFacts, run: Run, context: Context): Promise<readonly Step[]> {
	const plan = branchToDelete(repo, pull);
	if (plan === undefined) return [];
	if ("kept" in plan) return [done(`kept the branch ${pull.branch}: ${plan.kept}`)];
	const ran = await run("gh", plan.args, context);
	if (ran.code === 0) return [done(`deleted the branch ${pull.branch}`)];
	if (`${ran.stderr}\n${ran.stdout}`.includes("Reference does not exist"))
		return [done(`the branch ${pull.branch} was already deleted`)];
	return [failure(`couldn't delete the branch ${pull.branch}`, ran, "gh")];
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
	if (pull.fork !== false) return { kept: pull.fork ? "it's in a fork" : "gh didn't say whether it's in a fork" };
	if (!isBranchName(pull.branch)) return { kept: "its name isn't one git takes" };
	if (repo.defaultBranch === "" || pull.base === "") return { kept: "gh didn't say which branch is the default" };
	if (pull.branch === pull.base || pull.branch === repo.defaultBranch)
		return { kept: "it's the default branch, or the one it merged into" };
	const host = URL.canParse(repo.url) ? new URL(repo.url).host : "";
	if (host === "" || !isRepoName(repo.name)) return { kept: "the repository's name can't be read" };
	const ref = pull.branch.split("/").map(encodeURIComponent).join("/");
	return { args: ["api", "--hostname", host, "-X", "DELETE", `repos/${repo.name}/git/refs/heads/${ref}`] };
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

/**
 * Brings the checkout back to the default branch: off the merged branch when nothing is uncommitted, pulled fast-forward
 * only, and the local copy of the merged branch deleted while its tip is still the commit that merged.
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
		if (!unchanged) steps.push(done(`stayed on ${branch}: it has uncommitted changes`));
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
	const tip = await git("rev-parse", "--verify", "--quiet", `refs/heads/${branch}`);
	if (tip.code !== 0) return steps;
	if (!isCommit(head) || tip.stdout.trim() !== head) {
		steps.push(done(`kept the local ${branch}: its tip isn't the commit that merged`));
		return steps;
	}
	// `-D`: a squash leaves the branch unmerged as git sees it.
	const ran = await git("branch", "-D", "--", branch);
	steps.push(
		ran.code === 0 ? done(`deleted the local ${branch}`) : failure(`couldn't delete the local ${branch}`, ran, "git"),
	);
	return steps;
}
