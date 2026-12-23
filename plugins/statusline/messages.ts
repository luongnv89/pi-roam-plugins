// The plugin's texts people read.

import { statuslinePlugin } from "./plugin.ts";

export const messages = statuslinePlugin.messages({
	en: {
		line: "Statusline",
		group: "Statusline",
		preference: "Lines under the message box",
		preferenceHint: "CPU, memory, context zone and response speed; where the session works.",
		on: "On",
		off: "Off",
		system: "Load of the device Pi runs on",
		where: "Where this session works",
		machine: (name: string) => `Machine: ${name}`,
		project: (name: string) => `Project: ${name}`,
		folder: (path: string) => `Folder: ${path}`,
		folderTitle: "Folder",
		context: (left: string, percent: string) => `Context left: ${left} tokens (${percent}%)`,
		speed: "Average output speed of this model's recent answers",
	},
});
