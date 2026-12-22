// The plugin's texts people read.

import { statuslinePlugin } from "./plugin.ts";

export const messages = statuslinePlugin.messages({
	en: {
		line: "Statusline",
		group: "Statusline",
		preference: "Figures under the message box",
		preferenceHint: "CPU, memory, context zone and response speed.",
		on: "On",
		off: "Off",
		system: "Load of the device Pi runs on",
		context: (left: string, percent: string) => `Context left: ${left} tokens (${percent}%)`,
		speed: "Average output speed of this model's recent answers",
	},
});
