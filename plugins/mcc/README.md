# mcc usage

The 5-hour and weekly Claude Code usage of every account [mcc](https://github.com/luongnv89/mcc) manages, always in the
sidebar, and in full in a panel under the conversation.

![The accounts in the sidebar and in the panel](images/panel.png)

On a phone the panel is a tab of the session ([picture](images/phone.png)).

It is [rex-extensions' mcc panel](https://github.com/luongnv89/rex-extensions/tree/main/mcc) for Pi Roam.

## Needs

mcc 0.6 or newer on the device Pi runs on: in `PATH`, `~/.local/bin`, `~/.cargo/bin` or Homebrew's folder, or where
`MCC_BIN` says. The model limits (Fable) need mcc 0.18. Without mcc the sidebar stays as it is.

## Use

**In the sidebar**, each account shows its two percents, the least used week first. `!` marks 80% or more, `!!` 95% or
more, ⚠ an account that needs a look, ★ mcc's default account. Devin's limit is a daily one (`1d`). Fold it to one line with the highest percents, or turn it off in your settings →
Preferences → Claude usage.

**In a session**, press **+** beside its tabs and choose **Claude usage** for the panel:

- the bars, the time until each limit starts over, and the weekly limits of single models, with their age once they are
  more than an hour old: only **↻** reads them;
- **►** at the account `mcc run` would start in the session's folder, when a project default is set there or above;
- the spend of API-key profiles against their budget, and Devin's daily limit and overage balance;
- the command that fixes a login that has ended or ends soon;
- **Details**: when each account was last used, when its login ends, how old its numbers are and when its limits reset;
- Claude Code's own state, from [status.claude.com](https://status.claude.com);
- the device's processor, memory, disk space, network and disk speed.

**↻** looks every account up now (`mcc usage --all`), which sends each account's login to Anthropic. It never runs by
itself: between presses the numbers are the ones mcc saved, read every 30 seconds.

## Rules

- Only an owner of the Pi sees any of it. Agents and guests get nothing.
- Everything is of the device Pi runs on, also in a session that works on another machine.
- If mcc is set up with other machines, every read makes mcc ask them over ssh, as `mcc usage` does.
