// Programs run through a real environment, as on the session's machine.
import assert from "node:assert/strict";
import { chmodSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, join } from "node:path";
import { afterEach, beforeEach, it } from "node:test";
import { BACKGROUND_CONTEXT as context } from "@earendil-works/pi-roam/v1";
import { type ExecutionEnv, NodeExecutionEnv } from "@earendil-works/pi-roam/v1/server";
import { runIn, whyOf } from "../run.ts";

let bin: string;
const { PATH } = process.env;

beforeEach(() => {
	bin = realpathSync(mkdtempSync(join(tmpdir(), "github-run-")));
	process.env.PATH = `${bin}${delimiter}${PATH}`;
});
afterEach(() => {
	process.env.PATH = PATH;
	rmSync(bin, { recursive: true, force: true });
});

it("runs programs in English, whatever the machine speaks", async () => {
	writeFileSync(join(bin, "git"), '#!/bin/sh\necho "$LC_ALL"\n');
	chmodSync(join(bin, "git"), 0o755);
	const ran = await runIn(new NodeExecutionEnv({ cwd: bin }), bin)("git", ["status"], context);
	assert.equal(ran.stdout, "C\n");
});

it("stops a program that hangs, after a minute unless told otherwise, and says so", async () => {
	writeFileSync(join(bin, "gh"), '#!/bin/sh\n[ "$1" = hang ] || exit 0\necho Connecting\nsleep 20\n');
	chmodSync(join(bin, "gh"), 0o755);
	const real = new NodeExecutionEnv({ cwd: bin });
	const limits: unknown[] = [];
	const env: Pick<ExecutionEnv, "exec"> = {
		exec: (command, options, ctx) => {
			limits.push(options?.timeout);
			return real.exec(command, options, ctx);
		},
	};

	const start = performance.now();
	const ran = await runIn(env, bin, 0.5)("gh", ["hang"], context);
	assert.deepEqual([ran.code, whyOf(ran, "gh")], [-1, "it took too long"]);
	assert.ok(performance.now() - start < 15_000, "stopped, not waited for");

	// `exec` takes seconds: 60_000 would be most of a day.
	assert.equal((await runIn(env, bin)("gh", ["work"], context)).code, 0);
	assert.deepEqual(limits, [0.5, 60]);
});
