// The two sites, through their own command lines (GitHub's `gh`, GitLab's `glab`): what to ask, and their JSON turned
// into the contract's shapes. No program runs here. Ported from rex-extensions' GitHub panel.

import { type Issue, LIST_MAX, type Pull, type Repo } from "./contract.ts";

export type ForgeId = Repo["forge"];

type Json = Record<string, unknown>;

/** What a merge needs to know of a repository beyond what the pane shows. */
export type RepoFacts = {
	readonly name: string;
	readonly url: string;
	readonly method: Repo["method"];
	/** The site deletes a merged branch itself. */
	readonly autoDelete: boolean;
	/** `""`: the command line didn't say. */
	readonly defaultBranch: string;
};

/** What a merge needs to know of a pull request. `fork`: `undefined` when the command line didn't say. */
export type PullFacts = {
	readonly branch: string;
	readonly base: string;
	readonly fork: boolean | undefined;
	readonly state: "merged" | "open" | "closed" | "unknown";
};

export type Forge = {
	readonly id: ForgeId;
	readonly program: "gh" | "glab";
	readonly mark: "#" | "!";
	readonly repoArgs: readonly string[];
	readonly pullsArgs: readonly string[];
	readonly issuesArgs: readonly string[];
	/** Where labels' colors come from when the issues don't carry them. */
	readonly labelsArgs?: readonly string[];
	readonly repo: (json: unknown) => RepoFacts;
	readonly pull: (json: unknown) => Pull;
	readonly issue: (json: unknown, colors: ReadonlyMap<string, string>) => Issue;
	readonly viewArgs: (number: number) => readonly string[];
	readonly facts: (json: unknown) => PullFacts;
	readonly mergeArgs: (
		number: number,
		method: Repo["method"],
		head: string,
		deleteBranch: boolean,
	) => readonly string[];
	readonly closeArgs: (number: number) => readonly string[];
};

/** One more than is shown says that there are more. */
const LIMIT = String(LIST_MAX + 1);

const GITHUB: Forge = {
	id: "github",
	program: "gh",
	mark: "#",
	repoArgs: [
		"repo",
		"view",
		"--json",
		"nameWithOwner,url,squashMergeAllowed,mergeCommitAllowed,rebaseMergeAllowed,deleteBranchOnMerge,defaultBranchRef",
	],
	pullsArgs: [
		"pr",
		"list",
		"--limit",
		LIMIT,
		"--json",
		"number,title,body,author,isDraft,headRefName,headRefOid,updatedAt,url,reviewDecision,statusCheckRollup",
	],
	issuesArgs: ["issue", "list", "--limit", LIMIT, "--json", "number,title,body,author,labels,updatedAt,url"],
	repo: (json) => {
		const repo = object(json);
		return {
			name: text(repo.nameWithOwner),
			url: webUrl(repo.url),
			method:
				repo.squashMergeAllowed === true
					? "squash"
					: repo.mergeCommitAllowed === true
						? "merge"
						: repo.rebaseMergeAllowed === true
							? "rebase"
							: "",
			autoDelete: repo.deleteBranchOnMerge === true,
			defaultBranch: text(object(repo.defaultBranchRef).name),
		};
	},
	pull: (json) => {
		const pull = object(json);
		return {
			number: numberOf(pull.number),
			ref: `#${numberOf(pull.number)}`,
			title: clean(text(pull.title)),
			body: plain(text(pull.body)),
			author: text(object(pull.author).login),
			branch: text(pull.headRefName),
			head: commit(pull.headRefOid),
			draft: pull.isDraft === true,
			review: GITHUB_REVIEWS[text(pull.reviewDecision)] ?? "none",
			checks: checksOf(pull.statusCheckRollup),
			updatedAt: text(pull.updatedAt),
			url: webUrl(pull.url),
		};
	},
	issue: (json) => {
		const issue = object(json);
		return {
			number: numberOf(issue.number),
			ref: `#${numberOf(issue.number)}`,
			title: clean(text(issue.title)),
			body: plain(text(issue.body)),
			author: text(object(issue.author).login),
			labels: list(issue.labels).map((label) => ({
				name: clean(text(object(label).name)),
				color: hex(object(label).color),
			})),
			updatedAt: text(issue.updatedAt),
			url: webUrl(issue.url),
		};
	},
	viewArgs: (number) => ["pr", "view", String(number), "--json", "state,headRefName,baseRefName,isCrossRepository"],
	facts: (json) => {
		const pull = object(json);
		return {
			branch: text(pull.headRefName),
			base: text(pull.baseRefName),
			fork: typeof pull.isCrossRepository === "boolean" ? pull.isCrossRepository : undefined,
			state: STATES[text(pull.state).toLowerCase()] ?? "unknown",
		};
	},
	// Never `--delete-branch`: gh would also switch the checkout, and fail after the merge itself went through.
	mergeArgs: (number, method, head) => [
		"pr",
		"merge",
		String(number),
		`--${method}`,
		...(head === "" ? [] : ["--match-head-commit", head]),
	],
	closeArgs: (number) => ["issue", "close", String(number)],
};

const GITLAB: Forge = {
	id: "gitlab",
	program: "glab",
	mark: "!",
	repoArgs: ["repo", "view", "--output", "json"],
	pullsArgs: ["mr", "list", "--per-page", LIMIT, "--order", "updated_at", "--output", "json"],
	issuesArgs: ["issue", "list", "--per-page", LIMIT, "--order", "updated_at", "--output", "json"],
	labelsArgs: ["label", "list", "--per-page", "100", "--output", "json"],
	repo: (json) => {
		const repo = object(json);
		return {
			name: text(repo.path_with_namespace),
			url: webUrl(repo.web_url),
			// glab applies the project's own method when it is given none.
			method: "project",
			autoDelete: false,
			defaultBranch: text(repo.default_branch),
		};
	},
	pull: (json) => {
		const pull = object(json);
		return {
			number: numberOf(pull.iid),
			ref: `!${numberOf(pull.iid)}`,
			title: clean(text(pull.title)),
			body: plain(text(pull.description)),
			author: text(object(pull.author).username),
			branch: text(pull.source_branch),
			head: commit(pull.sha),
			draft: (pull.draft ?? pull.work_in_progress) === true,
			review: GITLAB_REVIEWS[text(pull.detailed_merge_status)] ?? "none",
			// The list carries no pipeline.
			checks: "none",
			updatedAt: text(pull.updated_at),
			url: webUrl(pull.web_url),
		};
	},
	issue: (json, colors) => {
		const issue = object(json);
		return {
			number: numberOf(issue.iid),
			ref: `#${numberOf(issue.iid)}`,
			title: clean(text(issue.title)),
			body: plain(text(issue.description)),
			author: text(object(issue.author).username),
			labels: list(issue.labels).map((label) => {
				const name = typeof label === "string" ? label : text(object(label).name);
				return { name: clean(name), color: colors.get(name) ?? "" };
			}),
			updatedAt: text(issue.updated_at),
			url: webUrl(issue.web_url),
		};
	},
	viewArgs: (number) => ["mr", "view", String(number), "--output", "json"],
	facts: (json) => {
		const pull = object(json);
		return {
			branch: text(pull.source_branch),
			base: text(pull.target_branch),
			fork:
				typeof pull.source_project_id === "number" && typeof pull.target_project_id === "number"
					? pull.source_project_id !== pull.target_project_id
					: undefined,
			state: STATES[text(pull.state)] ?? "unknown",
		};
	},
	// `--yes`: nobody is there to answer. GitLab deletes the branch itself, also when it waits for its pipeline first.
	mergeArgs: (number, _method, head, deleteBranch) => [
		"mr",
		"merge",
		String(number),
		"--yes",
		...(deleteBranch ? ["--remove-source-branch"] : []),
		...(head === "" ? [] : ["--sha", head]),
	],
	closeArgs: (number) => ["issue", "close", String(number)],
};

export const FORGES: Record<ForgeId, Forge> = { github: GITHUB, gitlab: GITLAB };

const GITHUB_REVIEWS: Partial<Record<string, Pull["review"]>> = {
	APPROVED: "approved",
	CHANGES_REQUESTED: "changes",
	REVIEW_REQUIRED: "review",
};

/** GitLab says when changes are asked for or an approval is missing, never that one was given. */
const GITLAB_REVIEWS: Partial<Record<string, Pull["review"]>> = {
	requested_changes: "changes",
	not_approved: "review",
};

const STATES: Partial<Record<string, PullFacts["state"]>> = {
	merged: "merged",
	open: "open",
	opened: "open",
	closed: "closed",
};

const FAILED = new Set(["FAILURE", "ERROR", "TIMED_OUT", "CANCELLED", "ACTION_REQUIRED", "STARTUP_FAILURE"]);

/** A pull request's checks in one word: a failure beats a pending one, which beats a pass. */
export function checksOf(rollup: unknown): Pull["checks"] {
	const checks = list(rollup).map(object);
	if (checks.length === 0) return "none";
	if (checks.some(({ conclusion, state }) => FAILED.has(text(conclusion)) || FAILED.has(text(state)))) return "fail";
	const pending = checks.some(
		({ status, state }) =>
			(text(status) !== "" && status !== "COMPLETED") || state === "PENDING" || state === "EXPECTED",
	);
	return pending ? "pending" : "pass";
}

/** The host of the remote named origin in `git remote -v`'s output, else of the first one. */
export function hostOfRemotes(remotes: string): string | undefined {
	const urls = new Map<string, string>();
	for (const line of remotes.split("\n")) {
		const [name, url] = line.split(/\s+/);
		if (name && url && !urls.has(name)) urls.set(name, url);
	}
	const url = urls.get("origin") ?? urls.values().next().value;
	return url === undefined ? undefined : hostOfRemote(url);
}

/** `https://host/x`, `ssh://git@host:22/x` or `git@host:x`; none for a path on this machine. */
function hostOfRemote(url: string): string | undefined {
	const found = /^[a-z][\w+.-]*:\/\/(?:[^@/]*@)?([^:/]+)/i.exec(url) ?? /^(?:[^@/]*@)?([^:/]+):/.exec(url);
	return found?.[1]?.toLowerCase();
}

/** The sites to try for `host`, the likelier first: a self-hosted one's name may say neither. */
export function forgesFor(host: string): readonly Forge[] {
	if (host.includes("github")) return [GITHUB];
	if (host.includes("gitlab")) return [GITLAB];
	return [GITHUB, GITLAB];
}

const ENTITIES: Partial<Record<string, string>> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };

/** One line of `said`: entities read, control and invisible characters gone. */
export function clean(said: string): string {
	return said
		.replace(/&(#\d+|#x[0-9a-f]+|[a-z]+);/gi, (whole, entity: string) => {
			if (entity[0] !== "#") return ENTITIES[entity.toLowerCase()] ?? whole;
			const code = /^#x/i.test(entity) ? Number.parseInt(entity.slice(2), 16) : Number.parseInt(entity.slice(1), 10);
			return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : whole;
		})
		.replace(/[\p{Cc}\u200b-\u200f\u2028-\u202e\u2066-\u2069\ufeff]+/gu, " ")
		.trim();
}

const TAGS =
	/<\/?(details|summary|br|hr|img|picture|source|video|p|div|span|a|b|i|em|strong|sub|sup|code|pre|kbd|blockquote|center|table|thead|tbody|tr|td|th|ul|ol|li|h[1-6])\b[^<>]*>/gi;

/** As much of a description as is read: anyone may write a long one, and its start is all that shows. */
const READ_MAX = 4_000;

/** `said` with every span from `open` to `close` a space; one never closed goes to the end, as on the site. */
function without(said: string, open: string, close: string): string {
	const kept: string[] = [];
	let at = 0;
	for (;;) {
		const start = said.indexOf(open, at);
		if (start === -1) return [...kept, said.slice(at)].join(" ");
		kept.push(said.slice(at, start));
		const end = said.indexOf(close, start + open.length);
		if (end === -1) return kept.join(" ");
		at = end + close.length;
	}
}

/**
 * The start of a description as one line of prose: no template comments, headings, code, images or marks. It runs on the
 * server on what strangers wrote, so no pattern may backtrack over a long run: none repeats two parts that take the same
 * characters, those at a line's start stay on their line, and links are bounded.
 */
export function plain(markdown: string): string {
	return clean(
		without(without(markdown.slice(0, READ_MAX), "<!--", "-->"), "```", "```")
			.replace(/!\[[^\]]{0,500}\]\([^)]{0,1000}\)/g, " ")
			.replace(/\[([^[\]]*)\]\([^)]{0,1000}\)/g, "$1")
			.replace(TAGS, " ")
			.replace(/^[ \t]{0,3}#{1,6}(?:[ \t].*)?$/gm, " ")
			.replace(/^[-=|: \t]{3,}$/gm, " ")
			.replace(/^[ \t]*(?:>[ \t]?|[-*+](?:[ \t]+|$)(?:\[[ xX]\](?:[ \t]+|$))?|\d+[.)](?:[ \t]+|$))/gm, "")
			.replace(/\*+|__|~~|`|\|/g, ""),
	)
		.replace(/\s+/g, " ")
		.trim()
		.slice(0, 400);
}

/** What a command line printed, as a list. */
export function list(json: unknown): readonly unknown[] {
	return Array.isArray(json) ? json : [];
}

/** The colors of `glab label list`'s labels, by name. */
export function colorsOf(json: unknown): ReadonlyMap<string, string> {
	return new Map(list(json).map((label) => [text(object(label).name), hex(object(label).color)]));
}

function object(json: unknown): Json {
	return typeof json === "object" && json !== null ? (json as Json) : {};
}

function text(json: unknown): string {
	return typeof json === "string" ? json : "";
}

function numberOf(json: unknown): number {
	if (!Number.isSafeInteger(json) || (json as number) < 1) throw new Error("an item without a number");
	return json as number;
}

function hex(json: unknown): string {
	const color = text(json).replace(/^#/, "");
	return /^([0-9a-f]{3}|[0-9a-f]{6})$/i.test(color) ? color : "";
}

export function isCommit(json: unknown): json is string {
	return typeof json === "string" && /^(?:[0-9a-f]{40}|[0-9a-f]{64})$/.test(json);
}

function commit(json: unknown): string {
	return isCommit(json) ? json : "";
}

/** `json` when it is a web address a link may open. */
function webUrl(json: unknown): string {
	const url = text(json);
	return /^https?:\/\//i.test(url) && URL.canParse(url) ? url : "";
}
