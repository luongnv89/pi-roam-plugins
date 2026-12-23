# mcc usage

The 5-hour and weekly Claude Code usage of every account [mcc](https://github.com/luongnv89/mcc) manages, always in the
sidebar, and in a panel beside the conversation.

![The accounts in the sidebar and in the panel](images/panel.png)

On a phone the panel is a tab of the session ([picture](images/phone.png)).

It is [rex-extensions' mcc panel](https://github.com/luongnv89/rex-extensions/tree/main/mcc) for Pi Roam.

## Needs

mcc 0.6 or newer on the device Pi runs on: in `PATH`, `~/.local/bin`, `~/.cargo/bin` or Homebrew's folder, or where
`MCC_BIN` says. The model limits (Fable) need mcc 0.18. Without mcc the sidebar stays as it is.

## Use

It shows the same lines in the sidebar and in a session's panel, the least used week first:

```text
mcc usage ●        updated 1m ago  ↻
cpu 36% · mem 78% · disk 95% · net ● · io ●
─────────────────────────────────────────
  1 personal    0%  52m     5%  3d17h
► 2 work       15%  2m      5%  6d16h
  3 spare       8%  2h42   83%! 13h52
```

- Each account has its 5-hour percent and the time until that limit starts over, then the same for the week: days in
  magenta, hours in blue, minutes in orange. `!` marks 80% or more, `!!` 95% or more. Devin's first limit is a daily
  one, marked `1d`; an API key has its spend instead.
- **►** is the account `mcc run` would start in the session's folder, when a project default is set there or above. mcc's
  default account has its name in blue. **⚠** marks an account that needs a look.
- **●** after the title is Claude Code's own state, from [status.claude.com](https://status.claude.com). `net` and `io`
  say whether the device is on a network and whether its disks are busy. Hold the pointer over a figure for more.

**In the sidebar**, fold it to one line with the highest percents, or turn it off in your settings → Preferences → mcc
usage.

**In a session**, press **+** beside its tabs and choose **mcc usage** for the panel. It is then open in every
session of every project, and closing it in one closes it in all; your browser remembers it. It also has:

- the command that fixes a login that has ended or ends soon, and Devin's overage balance;
- in a wide panel, the weekly limits of single models, and how old numbers are once that is more than an hour;
- **Details**: the same limits, when each account was last used, when its login ends, how old its numbers are and when its
  limits reset, and the device's memory, disk space and speeds in full. A wide panel has them in a table, a narrower one
  under each account's name. Only **↻** reads the limits of single models.

**↻** looks every account up now (`mcc usage --all`), which sends each account's login to Anthropic. It never runs by
itself: between presses the numbers are the ones mcc saved, read every 30 seconds.

## Rules

- Only an owner of the Pi sees any of it. Agents and guests get nothing.
- Everything is of the device Pi runs on, also in a session that works on another machine.
- Only this device's accounts are read, also where mcc is set up with other machines. mcc 0.12 and 0.13 ask those over
  ssh at every read; newer ones only with `--remote`, which the plugin never passes.
