// The figures on plain data.
import assert from "node:assert/strict";
import { it } from "node:test";
import type { EntryRecord } from "@earendil-works/pi-roam/v1/web";
import { contextTokens, loadLevel, speedLevel, speedOf, speedText, zoneOf } from "../figures.ts";
import { cpuPercent } from "../machine.ts";

const usage = (output: number, totalTokens: number, total = 0) => ({
	input: 0,
	output,
	cacheRead: 0,
	cacheWrite: 0,
	totalTokens,
	cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, total },
});
const entry = (id: number, model: object[], more = {}) => ({ id, model, ...more }) as unknown as EntryRecord;
const answer = (output: number, durationMs: number, totalTokens: number, model = "m", stopReason = "stop") => ({
	role: "assistant",
	model,
	content: [],
	stopReason,
	durationMs,
	usage: usage(output, totalTokens),
});
const user = (chars: number) => ({ role: "user", content: "x".repeat(chars) });

it("measures the context from the newest answer that counts and estimates what followed", () => {
	const entries = [entry(1, [user(7)]), entry(2, [answer(10, 1000, 500)]), entry(3, [user(35)])];
	assert.equal(contextTokens({ entries }), 510);
	const aborted = [...entries, entry(4, [answer(5, 100, 9000, "m", "aborted")])];
	assert.equal(contextTokens({ entries: aborted }), 510);
});

it("counts from a compaction's summary, not the answers before it", () => {
	const entries = [
		entry(1, [answer(10, 1000, 90_000)]),
		entry(2, [user(35)]),
		entry(3, [user(70)], { head: 2 }),
		entry(4, [user(7)]),
	];
	assert.equal(contextTokens({ entries }), 10 + 20 + 2);
});

it("doesn't know the context while its measure is not in view", () => {
	assert.equal(contextTokens({ entries: [entry(9, [user(7)])], before: 8 as never }), undefined);
	assert.equal(contextTokens({ entries: [] }), 0);
});

it("puts large windows in zones by tokens, others by share", () => {
	assert.deepEqual(
		[149_999, 249_999, 399_999, 449_999, 450_000].map((used) => zoneOf(used, 1_000_000).name),
		["Plan", "Code", "Dump", "ExDump", "Dead"],
	);
	assert.deepEqual(
		[39_000, 69_000, 74_000, 79_000, 80_000].map((used) => zoneOf(used, 100_000).name),
		["Plan", "Code", "Dump", "ExDump", "Dead"],
	);
});

it("averages the chosen model's answers by time, with the streaming one", () => {
	const entries = [
		entry(1, [answer(100, 1000, 1)]),
		entry(2, [answer(100, 3000, 1)]),
		entry(3, [answer(9, 1, 1, "other")]),
	];
	assert.equal(speedOf(entries, "m", undefined, 0), 50);
	const streaming = { content: [{ type: "text", text: "x".repeat(400) }], timestamp: 1000 } as never;
	assert.equal(speedOf([], "m", streaming, 3000), 50);
	assert.equal(speedOf([], "m", undefined, 0), undefined);
	assert.deepEqual([undefined, 42.51, 194.6].map(speedText), ["--", "42.5", "195"]);
});

it("measures the cpu between two samples", () => {
	assert.equal(cpuPercent({ idle: 0, total: 0 }, { idle: 25, total: 100 }), 75);
	assert.equal(cpuPercent({ idle: 5, total: 5 }, { idle: 5, total: 5 }), undefined);
});

it("estimates a message's images, and blocks the feed emptied by what they held", () => {
	const content = [
		{ type: "text", text: "x".repeat(35) },
		{ type: "image" },
		{ type: "text", text: "", emptied: { type: "text", chars: 70 } },
		{ type: "text", text: "", emptied: { type: "image" } },
	];
	// (35 + 4800 + 70 + 4800) characters, 3.5 a token.
	assert.equal(contextTokens({ entries: [entry(1, [{ role: "user", content }])] }), 2773);
});

it("estimates an unmeasured answer from its text, thinking and tool calls", () => {
	const content = [
		{ type: "text", text: "x".repeat(7) },
		{ type: "thinking", thinking: "x".repeat(7) },
		{ type: "toolCall", name: "read", arguments: { a: "bcd" } },
	];
	const unmeasured = { role: "assistant", model: "m", stopReason: "stop", content, usage: usage(0, 0) };
	// 7 + 7 + 4 ("read") + 11 ({"a":"bcd"}) characters, 3.5 a token.
	assert.equal(contextTokens({ entries: [entry(1, [unmeasured])] }), 9);
});

it("rates the speed at its bounds", () => {
	assert.deepEqual([undefined, 4.9, 5, 19.9, 20].map(speedLevel), ["quiet", "bad", "warning", "warning", "good"]);
});

it("rates the load at its bounds", () => {
	assert.deepEqual([84.9, 85, 94.9, 95].map(loadLevel), ["good", "warning", "warning", "bad"]);
});
