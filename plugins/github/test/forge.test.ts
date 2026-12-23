// What gh and glab print, turned into the pane's rows, and which site a remote is on.
import assert from "node:assert/strict";
import { it } from "node:test";
import { checksOf, clean, colorsOf, FORGES, forgesFor, hostOfRemotes, plain } from "../forge.ts";
import { promptFault, promptFits, promptOf, sessionName } from "../prompts.ts";

const HEAD = "a".repeat(40);

it("reads gh's pull requests and issues", () => {
	const pull = FORGES.github.pull({
		number: 12,
		title: "Fix &lt;b&gt;\u202e login",
		body: "<!-- template -->\n## Why\nThe [login](https://x.test) was **broken**.",
		author: { login: "ann" },
		isDraft: true,
		headRefName: "fix/login",
		headRefOid: HEAD,
		updatedAt: "2026-12-20T10:00:00Z",
		url: "https://github.com/acme/app/pull/12",
		reviewDecision: "CHANGES_REQUESTED",
		statusCheckRollup: [{ status: "COMPLETED", conclusion: "SUCCESS" }],
	});
	assert.deepEqual(pull, {
		number: 12,
		ref: "#12",
		title: "Fix <b>  login",
		body: "The login was broken.",
		author: "ann",
		branch: "fix/login",
		head: HEAD,
		draft: true,
		review: "changes",
		checks: "pass",
		updatedAt: "2026-12-20T10:00:00Z",
		url: "https://github.com/acme/app/pull/12",
	});
	const issue = FORGES.github.issue(
		{
			number: 7,
			title: "Slow",
			body: null,
			author: null,
			labels: [
				{ name: "bug", color: "d73a4a" },
				{ name: "odd", color: "red;x" },
			],
			updatedAt: "",
			url: "javascript:alert(1)",
		},
		new Map(),
	);
	assert.deepEqual(issue.labels, [
		{ name: "bug", color: "d73a4a" },
		{ name: "odd", color: "" },
	]);
	assert.equal(issue.url, "", "only a web address becomes a link");
	assert.throws(() => FORGES.github.issue({ number: "7" }, new Map()));
});

it("reads glab's merge requests and issues, the labels' colors from their own list", () => {
	const pull = FORGES.gitlab.pull({ iid: 3, title: "T", sha: HEAD, detailed_merge_status: "not_approved" });
	assert.deepEqual([pull.ref, pull.review, pull.checks, pull.head], ["!3", "review", "none", HEAD]);
	const colors = colorsOf([{ name: "bug", color: "#ff0000" }]);
	assert.deepEqual(FORGES.gitlab.issue({ iid: 4, labels: ["bug", "new"] }, colors).labels, [
		{ name: "bug", color: "ff0000" },
		{ name: "new", color: "" },
	]);
});

it("says a pull request's checks in one word: a failure, else a pending one, else a pass", () => {
	assert.equal(checksOf([]), "none");
	assert.equal(checksOf([{ status: "IN_PROGRESS" }, { state: "FAILURE" }]), "fail");
	assert.equal(checksOf([{ status: "IN_PROGRESS" }, { conclusion: "SUCCESS", status: "COMPLETED" }]), "pending");
	assert.equal(checksOf([{ state: "SUCCESS" }]), "pass");
});

it("finds the site by origin's host, trying both for a name that says neither", () => {
	const host = (url: string) => hostOfRemotes(`other\tgit@gitlab.com:a/b.git (fetch)\norigin\t${url} (fetch)`);
	assert.equal(host("https://github.com/a/b.git"), "github.com");
	assert.equal(host("ssh://git@GitLab.acme.test:22/a/b"), "gitlab.acme.test");
	assert.equal(host("git@github-work:a/b.git"), "github-work");
	assert.equal(host("/srv/git/b"), undefined);
	assert.equal(hostOfRemotes(""), undefined);
	assert.deepEqual(
		["github.com", "gitlab.acme.test", "git.acme.test"].map((name) => forgesFor(name).map(({ id }) => id)),
		[["github"], ["gitlab"], ["github", "gitlab"]],
	);
});

it("shows a description as prose on one line", () => {
	assert.equal(plain("- [x] one\n- two\n\n```js\ncode()\n```\n![shot](x.png) end<br>"), "one two end");
	assert.equal(clean("a\u0000\u200bb &#x41; &bogus;"), "a b A &bogus;");
	assert.equal(plain("x".repeat(2_000)).length, 400);
});

it("drops what a description's marks leave open, and marks with nothing after them", () => {
	assert.equal(
		plain("Why\r\n\r\n---\r\n> quoted\r\n1. first\r\n-\r\n##\r\nlast <!-- never closed"),
		"Why quoted first last",
	);
	assert.equal(plain("[a [b](https://x.test/c_(d)) ![s](y.png)"), "[a b)");
	assert.equal(plain(`${"<!-- a -->".repeat(3)}said${" ".repeat(5_000)}far`), "said");
});

it("reads any description at once, however it is made to be slow", () => {
	const long = 65_000;
	const runs = [" ", "\n", " \n", "\t", "[", "![", "[a](", "<!--", "```", "<p ", "#", "- ", "-", "> ", "1", "&", "*"];
	for (const run of runs) {
		const body = `Hi\n${run.repeat(long / run.length)}x`;
		// Also as long as is read, where a slow pattern would still be cubic.
		for (const said of [body, `${body.slice(0, 3_999)}x`]) {
			const start = performance.now();
			plain(said);
			const took = performance.now() - start;
			assert.ok(took < 250, `${JSON.stringify(run)} took ${Math.round(took)} ms`);
		}
	}
});

it("fills numbers alone into a prompt, and refuses one that names none", () => {
	assert.equal(promptOf("resolve", " Fix #{number}, then #{number} ", [12]), "Fix #12, then #12");
	assert.equal(promptOf("autopilot", "--issues {numbers}", [12, 15]), "--issues 12,15");
	assert.equal(promptFits("resolve", "Fix it"), false);
	assert.equal(promptFits("autopilot", "Fix {number}"), false);
	assert.equal(sessionName("Auto-pilot", [1, 2, 3, 4]), "Auto-pilot #1 +3");
	assert.equal(sessionName("Resolve", [12]), "Resolve #12");
});

it("says what is wrong with a prompt: no placeholder, or else too long", () => {
	for (const [action, placeholder] of [
		["resolve", "{number}"],
		["review", "{number}"],
		["autopilot", "{numbers}"],
	] as const) {
		const longest = placeholder.padEnd(2_000, "é");
		assert.equal(promptFault(action, longest), undefined);
		assert.equal(promptFits(action, longest), true);
		assert.equal(promptFault(action, `${longest}é`), "length");
		assert.equal(promptFits(action, `${longest}é`), false);
		assert.equal(promptFault(action, ""), "placeholder");
		assert.equal(promptFault(action, "é".repeat(2_001)), "placeholder");
	}
});
