// The device's load over a clock, processors and memory of the test's own.
import assert from "node:assert/strict";
import os from "node:os";
import { it, type TestContext } from "node:test";
import { hostName, systemLoad } from "../machine.ts";

/** Fakes the device: `busy` and `idle` are what every processor has counted so far; its memory is 75% used. */
function device(t: TestContext) {
	const counted = { busy: 0, idle: 0 };
	t.mock.timers.enable({ apis: ["Date", "setTimeout"] });
	const cpus = t.mock.method(os, "cpus", () => [
		{ model: "", speed: 0, times: { user: counted.busy, nice: 0, sys: 0, idle: counted.idle, irq: 0 } },
	]);
	t.mock.method(os, "totalmem", () => 1000);
	t.mock.method(process, "availableMemory", () => 250);
	/** Lets `ms` pass, with the processors `percent` busy. */
	const pass = (ms: number, percent: number) => {
		counted.busy += (ms * percent) / 100;
		counted.idle += (ms * (100 - percent)) / 100;
		t.mock.timers.tick(ms);
	};
	return { pass, cpus };
}

it("measures over half a second the first time", async (t) => {
	const { pass } = device(t);
	const load = systemLoad()();
	pass(400, 0);
	await null; // A sample taken too early would miss the busy end.
	pass(100, 100);
	assert.deepEqual(await load, { cpu: 20, memory: 75 });
});

it("answers everyone from one measure for five seconds", async (t) => {
	const { pass, cpus } = device(t);
	const read = systemLoad();
	const first = read();
	pass(500, 40);
	await first;
	const samples = cpus.mock.callCount();
	pass(4_500, 90);
	assert.deepEqual(await read(), { cpu: 40, memory: 75 });
	assert.equal(cpus.mock.callCount(), samples);
});

it("measures from the last sample while it is recent", async (t) => {
	const { pass } = device(t);
	const read = systemLoad();
	const first = read();
	pass(500, 40);
	await first;
	pass(10_000, 90);
	assert.deepEqual(await read(), { cpu: 90, memory: 75 });
});

it("doesn't average over the time nobody asked", async (t) => {
	const { pass } = device(t);
	const read = systemLoad();
	const first = read();
	pass(500, 40);
	await first;
	pass(60_000, 0);
	const next = read();
	pass(500, 80);
	assert.deepEqual(await next, { cpu: 80, memory: 75 });
});

it("leaves the cpu out where the processors count nothing", async (t) => {
	device(t);
	const load = systemLoad()();
	t.mock.timers.tick(500);
	assert.deepEqual(await load, { memory: 75 });
});

it("says a host name without macOS's .local", () => {
	assert.deepEqual(["Mac-mini.local", "build-box", "ci.local.example"].map(hostName), [
		"Mac-mini",
		"build-box",
		"ci.local.example",
	]);
});
