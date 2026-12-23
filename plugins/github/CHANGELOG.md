## [0.4.1]

### Fixed

- After a merge, a worktree on the merged branch is removed when it holds nothing uncommitted or untracked, and the local
  branch is deleted. Any other worktree stays, and the outcome names its folder and says why, instead of git's error.

## [0.4.0]

### Added

- When more than 50 are open, the tab says `50+` instead of 50, and a link under the last row opens the whole list on the
  site.

### Changed

- On a phone every button is at least 44 pixels high, as high as a finger needs.

### Fixed

- The focus ring of the buttons beside the repository's name is no longer cut at its top.

## [0.3.1]

### Fixed

- A button's prompt that is too long says so and names the limit, 2,000 characters, instead of asking for a placeholder it
  already has. Spaces around a prompt no longer count, as they are not saved.

## [0.3.0]

### Changed

- One font size for the whole pane, that of the tabs above it: weight and colour set a title apart. A branch's name is in
  the same font as the rest of its line.

## [0.2.1]

### Fixed

- A merged or closed row leaves the list as soon as it is done, also when the list was read again meanwhile.

## [0.2.0]

### Added

- A mark at the start of each row says how it stands: checks passed, running or failed, a draft, open.
- While you choose issues for Auto-pilot, a press anywhere on a row checks it, and **All** checks every one.
- The outcome of the last act can be dismissed, and placeholder rows stand in while the first read is out.

### Changed

- A new look: the repository's name leads, buttons stand at the end of each row and say one word, and only a pull
  request with its checks passed, approved or in need of no review, has a filled Merge.
- GitHub's own state shows only when something is wrong, and opens githubstatus.com.

## [0.1.0]

- The open pull requests and issues of a session's repository, from GitHub or GitLab, in a side view.
- Resolve, Review and Auto-pilot start a session on them; Merge and Close ask first.
- GitHub's own state, and settings for the model, the merged branch and each button's label and prompt.
