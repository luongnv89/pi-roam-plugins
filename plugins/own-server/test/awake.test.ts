import assert from "node:assert/strict";
import { it } from "node:test";
import { powerOf } from "../awake.ts";

it("reads what the device runs on", () => {
	assert.equal(powerOf("Now drawing from 'AC Power'\n -InternalBattery-0"), "plugged");
	assert.equal(powerOf("Now drawing from 'Battery Power'\n"), "battery");
	assert.equal(powerOf(""), "unknown");
});
