# Statusline

Figures from [statusline-pi](https://github.com/luongnv89/pi-extensions/tree/main/extensions/statusline-pi) for Pi Roam,
in the row under the message box, between the model picker and Pi Roam's own context, cache and cost:

```text
Claude Opus 5.6 (Anthropic)  medium        CPU 42%  MEM 68%  😐 Dump  135 tps     309K/1M  CH 100%  $3.35
                        build-box · Pi Roam plugins · ~/code/pi-roam-plugins
```

- **Where the session works**, on a line of its own: the machine, the project and the folder. The device Pi runs on goes by
  its host name until you rename it from "This device"; a long path keeps its end: press it for the whole path.
- **CPU, MEM**: of the device Pi runs on, every 10 seconds; left out in sessions on other machines and for people who may
  not use the machine. Memory the system can take back (caches) counts as free, unlike in statusline-pi.
- **Context zone**: Plan, Code, Dump, ExDump or Dead, by statusline-pi's rules; the tokens left are in its tooltip.
- **tps**: the average output speed of the current model's answers among the newest 50 to 100 entries, from request to end.

A narrow message box (a phone, a split pane) shows the figures on a line of their own. Your settings → Preferences → Statusline
turns it all off.
