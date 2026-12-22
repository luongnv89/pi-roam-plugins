// The theme being edited, kept for the page's life: turning a phone or closing the settings by accident loses nothing.

import { plugin } from "@earendil-works/pi-roam/v1/web";
import type { ColorTheme } from "./palettes.ts";
import { themesPlugin } from "./plugin.ts";

export const Draft = plugin(themesPlugin.name).pageSlot<ColorTheme | undefined>("draft", { initial: undefined });
