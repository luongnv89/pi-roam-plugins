// The device's load: what the system prints, and one real measure.
import assert from "node:assert/strict";
import { it } from "node:test";
import { deviceLoad, rate } from "../load.ts";
import { diskstats, ioreg, meminfo, netDev, netstat, vmStat } from "../system.ts";
import { DISKSTATS, IOREG, MEMINFO, MEMSIZE, NET_DEV, NETSTAT, VM_STAT } from "./system-output.ts";

it("reads memory, the physical interfaces and the whole disks", () => {
	assert.deepEqual(meminfo(MEMINFO), { used: 8_192_000 * 1024, total: 16_384_000 * 1024 });
	assert.deepEqual(vmStat(VM_STAT, MEMSIZE), { used: (764_905 - 8_234 + 203_523 + 716_032) * 16_384, total: MEMSIZE });
	assert.deepEqual(netDev(NET_DEV), [5_200, 3_100]);
	assert.deepEqual(
		netDev(NET_DEV, (name) => name === "wlan0"),
		[5_000, 3_000],
	);
	assert.deepEqual(netstat(NETSTAT), [1_300, 700]);
	assert.deepEqual(diskstats(DISKSTATS), [5_000 * 512, 2_600 * 512]);
	assert.deepEqual(ioreg(IOREG), [4_500, 3_200], "a disk image's bytes are its disk's too");
});

it("answers null for text the system never prints", () => {
	for (const text of ["", "hello world\nnot: a stat file\n1 2 3\n"]) {
		assert.equal(meminfo(text), null);
		assert.equal(vmStat(text, MEMSIZE), null);
		assert.equal(netstat(text), null);
		assert.equal(diskstats(text), null);
		assert.equal(ioreg(text), null);
	}
	assert.equal(netDev(""), null);
});

it("counts by the second, and nothing for a counter that went back", () => {
	assert.deepEqual(rate([100, 100], [1_100, 50], 2_000), [500, 0]);
	assert.deepEqual(rate([0, 0], [10, 10], 0), [0, 0]);
});

it("measures this device, once for those asking together", async () => {
	const load = deviceLoad();
	const [one, two] = await Promise.all([load(), load()]);
	assert.equal(one, two);
	assert.ok(one.cpu !== null && one.cpu >= 0 && one.cpu <= 100);
	assert.ok(one.memory !== null && one.memory.used > 0 && one.memory.used <= one.memory.total);
	assert.ok(one.disk !== null && one.disk.used > 0 && one.disk.used <= one.disk.total);
});
