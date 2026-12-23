# GitHub

The open pull requests and issues of the repository a session works in, beside the conversation, from GitHub or GitLab.
Resolve an issue or review a pull request with a new session, merge a pull request, close an issue.

![The issues of a repository beside a conversation](images/issues.png)

The mark at the start of a row says how it stands: ✓ checks passed, a clock while they run, ✕ failed, a dashed ring for a
draft. **Merge** is filled only on a pull request whose checks passed and which is approved, or needs no review; elsewhere it is
there, but quiet.

On a phone it is a tab of the session ([picture](images/phone.png)).

It is [rex-extensions' GitHub panel](https://github.com/luongnv89/rex-extensions/tree/main/github) for Pi Roam.

## Needs

[`gh`](https://cli.github.com), signed in (`gh auth login`), on the machine the session works on; for GitLab,
[`glab`](https://gitlab.com/gitlab-org/cli). GitHub Enterprise and self-hosted GitLab work too.

## Use

In a session press **+** beside its tabs and choose **GitHub**. It is then open in every session of the same project, new
ones too, and closing it in one closes it in all; your browser remembers it for each project. The view follows the folder the conversation works in,
and reads the site again every two minutes and on **↻**. A read that fails says why over the list it had. A title opens
its page in your browser. Each list shows at most 50: where more are open its tab says `50+`, and a link under the last row
opens the whole list on the site.

- **Resolve** and **Review** (GitHub) start a new session beside this one, in the same folder and with the same model, and
  send it the issue's or the pull request's number. The agent uses the `issue-resolver` or `issue-pr-review` skill of
  [IDD](https://luongnv.com/idd) if it has it, and works without it otherwise.
- **Auto-pilot** (GitHub's issues) starts one session on all the issues you check: press a row, or **All**.
- **Merge** asks first, and says how it will merge: squash where the repository allows it, else a merge commit, else a
  rebase; on GitLab the project's own method. It merges only the commit you saw: when someone pushed since, it refuses.
  When someone else already merged it, it says so and does nothing.
- **Close** closes an issue without resolving it, and asks first too.
- When GitHub itself has trouble, a line under the name says so, from [githubstatus.com](https://www.githubstatus.com).

After a merge the branch is deleted on the site. A checkout on that branch, or on the default one, with nothing uncommitted
is then switched to the default branch and pulled, and the local copy of the branch is deleted if all its commits merged.
A worktree on that branch is removed first, with the files git ignores in it (`node_modules`, a local `.env`). It stays, and
the branch with it, while it has uncommitted or untracked files, is locked, has submodules or another worktree inside it, or
holds commits that didn't merge; the outcome then names its folder and says why. The main checkout is never removed, and
with branch deletion off no worktree is.
Never touched: a fork's branch, the default branch, uncommitted work, and commits that didn't merge. On GitHub a branch
another open pull request merges into stays too: deleting it would close that one.

**⚙** sets the model of the sessions it starts, whether branches are deleted, and each button's label and prompt. The
choices are yours alone, on every browser you sign in on.

## Rules

- Only people who may use the session's machine see the view: `gh`, `glab` and `git` run there as its user.
- A session it starts is yours, and needs the right to make sessions beside this one.
- Only numbers go into a prompt, never a title or a description. The agent then reads the issue itself: look at one from
  a stranger before you hand it over.
- The sessions share the folder. Start several at once only if their prompt gives each a branch and worktree of its own.

## Not brought over from Rex

Agent profiles, their test and their import from mcc: a session's agent is Pi, and Pi's own model picker says which model.
The keys: every button is reachable with Tab.
