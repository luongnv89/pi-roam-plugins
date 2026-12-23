// The repository a folder is in, read anew through its site's command line: git says where it is and which site it is
// on, then gh or glab its open pull requests and issues.

import type { Context } from "@earendil-works/pi-roam/v1";
import { LIST_MAX, type Repo, type RepoRead } from "./contract.ts";
import { colorsOf, type Forge, forgesFor, hostOfRemotes, list } from "./forge.ts";
import { type Ran, type Run, whyOf } from "./run.ts";

/** The top folder of the repository `run` runs in, or `undefined` in none. */
export async function rootOf(run: Run, context: Context): Promise<string | undefined> {
	const ran = await run("git", ["rev-parse", "--show-toplevel"], context);
	const root = ran.stdout.trim();
	return ran.code === 0 && root !== "" ? root : undefined;
}

/** The sites the repository `run` runs in may be on, the likelier first; none without a remote. */
export async function hostOf(run: Run, context: Context): Promise<string | undefined> {
	return hostOfRemotes((await run("git", ["remote", "-v"], context)).stdout);
}

/** What is open in the repository `run` runs in, on `host`. */
export async function readRepo(host: string, run: Run, context: Context): Promise<RepoRead> {
	const failures: string[] = [];
	for (const forge of forgesFor(host)) {
		const read = await readFrom(forge, run, context);
		if (typeof read === "string") failures.push(read);
		else return { kind: "ready", repo: { ...read, dotCom: isDotCom(host, read) } };
	}
	return { kind: "failed", details: failures.join("\n"), dotCom: host === "github.com" };
}

/** Its address says so where the remote's host is a name of the person's own ssh configuration. */
function isDotCom(host: string, { forge, url }: Pick<Repo, "forge" | "url">): boolean {
	return forge === "github" && (host === "github.com" || url.startsWith("https://github.com/"));
}

/** As `forge`'s command line reads it, or why it can't. */
async function readFrom(forge: Forge, run: Run, context: Context): Promise<Omit<Repo, "dotCom"> | string> {
	const ask = (args: readonly string[]) => run(forge.program, args, context);
	const [repo, pulls, issues, labels] = await Promise.all([
		ask(forge.repoArgs),
		ask(forge.pullsArgs),
		ask(forge.issuesArgs),
		forge.labelsArgs === undefined ? undefined : ask(forge.labelsArgs),
	]);
	if (repo.code !== 0) return whyOf(repo, forge.program);
	try {
		const { name, url, method } = forge.repo(JSON.parse(repo.stdout));
		const colors = labels?.code === 0 ? colorsOf(JSON.parse(labels.stdout)) : new Map<string, string>();
		const open = rowsOf(pulls, forge, forge.pull);
		const reported = rowsOf(issues, forge, (json) => forge.issue(json, colors));
		return {
			forge: forge.id,
			name,
			url,
			method,
			pulls: open.rows,
			pullsMore: open.more,
			pullsError: open.error,
			issues: reported.rows,
			issuesMore: reported.more,
			issuesError: reported.error,
		};
	} catch (error) {
		return `${forge.program}: ${error instanceof Error ? error.message : String(error)}`;
	}
}

type Rows<T> = { readonly rows: T[]; readonly more: boolean; readonly error: string };

/** The items `ran` printed, as many as are shown and whether there are more; or none and why. */
function rowsOf<T>(ran: Ran, { program }: Forge, item: (json: unknown) => T): Rows<T> {
	if (ran.code !== 0) return { rows: [], more: false, error: whyOf(ran, program) };
	// glab prints nothing for an empty list.
	const printed = ran.stdout.trim() === "" ? [] : list(JSON.parse(ran.stdout));
	return { rows: printed.slice(0, LIST_MAX).map(item), more: printed.length > LIST_MAX, error: "" };
}
