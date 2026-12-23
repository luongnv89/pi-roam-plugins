// What the pane and the server say to each other (`luongnv89.github.panel`): the repository a folder is in with its open
// pull requests and issues, a merge, a close, and a session started on them. Data only: every facet imports it.
//
// GitLab's merge requests are "pulls" here too; `ref` is how a number is written there (`#12`, `!12`).

import {
	arr,
	bool,
	int,
	lit,
	method,
	nul,
	obj,
	oneOf,
	Server,
	SessionId,
	type Static,
	str,
	union,
} from "@earendil-works/pi-roam/v1";
import { LocationInput, ModelChoice } from "@earendil-works/pi-roam/v1/harness";
import { githubPlugin } from "./plugin.ts";
import { ACTIONS, LABEL_MAX, PROMPT_MAX } from "./prompts.ts";

// The plugin's message catalog, for translations.
export { messages } from "./messages.ts";

/** The most of each list. */
export const LIST_MAX = 50;

const Numbered = int({ min: 1, max: Number.MAX_SAFE_INTEGER });

/** A commit as git prints it, SHA-1 or SHA-256; `""`: the list didn't say. */
const Commit = str({ pattern: "^([0-9a-f]{40}|[0-9a-f]{64})?$" });

/** An open pull request, or GitLab's merge request. `head`: its newest commit, the only one a merge may take. */
export const Pull = obj({
	number: Numbered,
	ref: str(),
	title: str(),
	body: str(),
	author: str(),
	branch: str(),
	head: Commit,
	draft: bool(),
	review: oneOf("approved", "changes", "review", "none"),
	checks: oneOf("pass", "pending", "fail", "none"),
	updatedAt: str(),
	url: str(),
});
export type Pull = Static<typeof Pull>;

/** An open issue; a label's `color` is hex digits, or `""`. */
export const Issue = obj({
	number: Numbered,
	ref: str(),
	title: str(),
	body: str(),
	author: str(),
	labels: arr(obj({ name: str(), color: str() })),
	updatedAt: str(),
	url: str(),
});
export type Issue = Static<typeof Issue>;

/**
 * A repository and what is open in it. `method`: how a merge would merge (`""`: the repository allows none, or its site
 * didn't say). A list that couldn't be read is empty, its reason in `pullsError` or `issuesError`; `pullsMore` and
 * `issuesMore`: the site has more open than the list, how many is not known.
 */
export const Repo = obj({
	forge: oneOf("github", "gitlab"),
	/** Whether githubstatus.com speaks for it: github.com, not GitHub Enterprise nor GitLab. */
	dotCom: bool(),
	name: str(),
	url: str(),
	method: oneOf("squash", "merge", "rebase", "project", ""),
	pulls: arr(Pull, { max: LIST_MAX }),
	pullsMore: bool(),
	pullsError: str(),
	issues: arr(Issue, { max: LIST_MAX }),
	issuesMore: bool(),
	issuesError: str(),
});
export type Repo = Static<typeof Repo>;

/** What a folder is: in no repository, in one without a site, in one that can't be read, or in one that was. */
export const RepoRead = union([
	obj({ kind: lit("none"), why: oneOf("repository", "remote") }),
	obj({ kind: lit("failed"), details: str(), dotCom: bool() }),
	obj({ kind: lit("ready"), repo: Repo }),
]);
export type RepoRead = Static<typeof RepoRead>;

/** What became of a merge, and what was done after it (`steps`, each said; `failed`: one of them went wrong). */
export const Merged = obj({
	state: oneOf("merged", "waiting", "unknown"),
	steps: arr(str()),
	failed: bool(),
});
export type Merged = Static<typeof Merged>;

/** GitHub's own state, from githubstatus.com. */
export const SiteStatus = oneOf("none", "minor", "major", "critical", "maintenance", "unknown");
export type SiteStatus = Static<typeof SiteStatus>;

/** What becomes of a merged branch. */
export const AFTER_MERGE = ["delete", "keep"] as const;
export const AfterMerge = oneOf(...AFTER_MERGE);
export type AfterMerge = Static<typeof AfterMerge>;

/**
 * The pane's server side, for people present in the session. Every method naming a folder is refused to anyone who may
 * not use its machine: the command lines there are signed in as the machine's owner.
 */
export const Panel = githubPlugin.remote("panel", {
	version: 2,
	params: { session: SessionId },
	hostAddress: () => Server(),
	admission: obj({}),
	methods: {
		read: method(obj({ at: LocationInput }), RepoRead),
		status: method(obj({}), SiteStatus),
		/** Merges a pull request while its head is still `head`, as the person saw it. */
		merge: method(obj({ at: LocationInput, number: Numbered, head: Commit, after: AfterMerge }), Merged),
		close: method(obj({ at: LocationInput, number: Numbered }), nul()),
		/** Makes a session beside this one, in the repository's folder, and sends it `template` with the numbers filled in. */
		start: method(
			obj({
				at: LocationInput,
				action: oneOf(...ACTIONS),
				numbers: arr(Numbered, { min: 1, max: LIST_MAX }),
				label: str({ min: 1, max: LABEL_MAX }),
				template: str({ min: 1, max: PROMPT_MAX }),
				model: ModelChoice,
			}),
			obj({ session: SessionId }),
		),
	},
});
