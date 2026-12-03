# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased] - 2026-12-03 Aleksandr Mitasov <mitasych@gmail.com>

### Fixed

- The status band no longer loses its place on an issue released in batches. A release used to close the
  whole issue, so after the first batch no step was current and `Next:` was empty, even while
  `/workflow-implement` ran. Now a release closes the issue unless plan steps are still unbuilt (neither done
  nor blocked) or a plan, build, test or review was written after it. An issue released with only blocked
  steps left stays closed.

### Changed

- The band marks a step that is in progress but not current as `◐` (warning color). `·` now means only "not
  started"; before, both looked the same.

## [1.18.0] - 2026-12-03 Aleksandr Mitasov <mitasych@gmail.com>

### Changed

- `/workflow-review` is built to finish in one or two passes instead of three or four.
  - The verdict follows the findings: any Critical is ❌, Warnings without a Critical are ⚠️, and
    Suggestions only (or none) are ✅, which never calls for another review. At most 3 suggestions are
    listed, worst first. Anything that makes the code or a skill do the wrong thing is at least a Warning.
  - A review lists every changed hunk, acceptance criterion and edge case with the reason it holds, so a
    gap shows. A criterion only a run can settle is marked `[?]` ("needs a run") and does not hold the
    verdict.
  - A review records a snapshot of the working tree, untracked files included, without touching your
    index, files or stash. A re-review settles each earlier finding by ID (fixed, not fixed, declined, or
    fix introduced a problem), then reviews only what changed since that snapshot.
  - The review diff is the whole change against the merge-base with the scratchpad's base branch, so
    committed, staged, unstaged and untracked work are all read.
- `/workflow-status` and `/workflow-help` describe the verdicts, and `/workflow-status` says to re-run
  `/workflow-test` before re-reviewing Warnings.

### Added

- `/workflow-review --deep` starts three fresh reviewers (correctness and edge cases, consistency between
  docs, skills and the panel parser, tests) and merges their findings after checking each one in the code.
  Without a subagent tool it runs the single pass and says so.

## [1.17.0] - 2026-12-02 Aleksandr Mitasov <mitasych@gmail.com>

### Fixed

- The status panel counts a plan built in several runs correctly. Building steps 1-4, then 5-6, then
  `--step 7` now shows `7/10` with exactly those steps ticked; a lone `--step 5` ticks step 5, not
  step 1. The total is the plan's step count, so a status that only counts its own run (`4 of 4`) no
  longer reads as complete.

### Changed

- `/workflow-implement` and `/workflow-implement-green` now write which steps are done:
  `**Steps completed**: 1, 2, 3, 4 (4 of 10)` (`**Cycles completed**` for TDD). The list holds every
  step done so far, and a later run rewrites the one status section and appends it at the end of the
  file, keeping the earlier run's changes and issues. A status that only says `X of Y` still reads as
  before, ticking the first X steps.

### Added

- `/workflow-implement-green` writes `**Blocked steps**`, so a blocked cycle shows ❌ and keeps the
  step in progress, as in the regular path. It also writes a status after a stopped or `--cycle` run.

## [1.16.1] - 2026-12-02 Aleksandr Mitasov <mitasych@gmail.com>

### Fixed

- The status panel no longer shows Implement ✅ after a partial run. With `/workflow-implement` or
  `/workflow-implement-green` on part of the plan (`Steps completed: 4 of 10`), the step stays in
  progress (🔄, `4/10`) until every step is done and none is blocked, and `Next:` says to continue it.
  When only blocked steps are left, `Next:` names them instead.
- Test and Review no longer show ✅ when they ran on an incomplete build, or before a later build
  status. They stay in progress until run again.
- `/workflow-status` follows the same rule.

### Changed

- In the band above the prompt, a partial step that is not the current one reads `·`, like a step not
  yet started; the panel row still shows 🔄.

## [1.16.0] - 2026-12-02 Aleksandr Mitasov <mitasych@gmail.com>

### Added

- `/workflow-release` now pushes. It asks `Push to <remote>/<branch>?` on every run, and `--push` or
  `--no-push` answer in advance; the two together are rejected. The approval step shows the push on
  its `Push:` line, and a dry run shows it without pushing. The release commit is pushed, and the tag
  too when one was created; a run with no tag pushes the branch only.
- A branch with no upstream asks which remote to use and sets the upstream. A branch that tracks a
  different branch, such as one cut from `origin/develop`, keeps that upstream and is pushed to its
  own name, so a release never lands on the base branch.

### Fixed

- `/workflow-release` described a push in its description, approval step, failure note, scratchpad
  and summary, but never ran one. The push is now a real step, run last, after the commit, any amend
  and the tag. A failed push is reported with which parts landed, is not retried or forced, and the
  retry command is printed; the scratchpad records `Pushed: yes`, `no` or `partly`.
- `/workflow-release` now asks for only the read-only git commands it uses (`git config --get`,
  `git branch --show-current`, `git remote`), and no longer lacks permission for the `git config`
  call that reads the changelog author.

## [1.15.0] - 2026-12-01 Aleksandr Mitasov <mitasych@gmail.com>

### Added

- The version bump and the tag in `/workflow-release` are now optional. You can release with a bump
  and a tag, with a bump and no tag, or with neither; a tag without a bump is not offered. The skill
  asks `Bump the version?` and then whether to create the tag, as menus with **Yes** first.
  `--no-bump` and `--no-tag` answer these questions in advance, and a `major`, `minor` or `patch`
  argument answers the first one. A bump type together with `--no-bump` is rejected.
- A run with no bump still commits through the same approval step. Its changelog entry goes under a
  date heading (`## <date> <name> <email>`), which replaces `[Unreleased]`, and its subject has no
  version or release wording (`chore(PROJ-123): <summary>`). Later versioned releases leave these
  entries where they are. With Conventional Commits, the skill asks whether the change is breaking,
  with **No** first.

### Changed

- A plain `/workflow-release` now asks about the bump and the tag. Answering **Yes** to both releases
  as before. The approval step also shows a `Version:` line.
- The current version is now the higher of the latest version tag and the highest versioned
  changelog heading, so a release made without a tag still counts. The skill tells you when the two
  differ, and stops if the next version is already a tag or a heading.
- The commit summary and a generated changelog entry now cover the changes since the last release,
  tagged or not.

### Fixed

- `/workflow-release` now considers only SemVer tags when it looks for the current version, so other
  tags, such as the `dev-*` tags from `/workflow-commit-dev`, can no longer hide your version tags.
- The skill's scratchpad and summary instructions are no longer nested inside its push-failure note
  or split by broken code blocks.

## [1.14.1] - 2026-11-27 Aleksandr Mitasov <mitasych@gmail.com>

### Fixed

- `/workflow-plan` now tells the agent to save the plan in the format the status panel reads, so the
  plan steps no longer go missing when the agent rewrites the plan after Plan mode. The skill states
  the format: one `### Step N:` (TDD: `### Cycle N:`) heading per step with its bullets, and related
  steps grouped by a title prefix such as `### Step 14: [SES] …`. In Plan mode the plan file is
  written in that format too, the scratchpad gets the same text in full rather than a summary or a
  link, and the agent then checks the number of step headings against the plan's count. The skill also
  no longer says the scratchpad is the only file it may write, which contradicted Plan mode, and no
  longer asks you to confirm a plan you have already approved there. The panel itself is unchanged.

## [1.14.0] - 2026-11-02 Aleksandr Mitasov <mitasych@gmail.com>

### Added

- `/workflow-commit`, `/workflow-commit-dev` and `/workflow-release` now ask whether to credit the
  agent with a `Co-authored-by` line: `Add a Co-authored-by line for the agent? (y/N)`. They used to
  forbid the line outright. The default is no, so answering nothing gives the message you got before,
  even when the harness asks the agent to add one. A yes adds one trailer naming the agent family,
  never the model (`Co-authored-by: Claude <noreply@anthropic.com>`), as the message's last paragraph,
  after any `BREAKING CHANGE:` footer. The question comes before the message is composed, so
  `--dry-run` and the approval gate show the real message. Nothing records the answer, and
  `/workflow-release` still never adds `Made-with`.

### Fixed

- The changelog heading that `/workflow-document` and `/workflow-release` write no longer wraps your
  email in backslashes. Their templates escaped the angle brackets around the email and the agent
  copied the backslashes into `CHANGELOG.md`; the escapes are gone from both, and the entry comes out
  as `Name <email>`. Entries already written with backslashes are not rewritten.

## [1.13.2] - 2026-10-30 Aleksandr Mitasov <mitasych@gmail.com>

### Fixed

- The workflow panel no longer marks the wrong steps as blocked when a note follows the step numbers
  in `**Blocked steps**`. It used to read every digit on the line as a step, so
  `10 (k3d functional check — silent since 2026-10-23)` also blocked step 3 and shifted the ✅ marks
  after it. Now only the leading list of step numbers counts (`3, 5`, `Steps 3 and 5`, `#3`) and what
  follows is a note. A value that starts with words rather than numbers reads as nothing blocked.

### Changed

- `/workflow-implement` now asks for `**Blocked steps**` as comma-separated step numbers, or `none`,
  with the reason under `### Issues Encountered`.

## [1.13.1] - 2026-10-26 Aleksandr Mitasov <mitasych@gmail.com>

### Fixed

- The workflow band above the prompt no longer hides another mod's line there. It used to replace
  whatever a mod beneath it drew, so with a second mod installed one of the two lines came and went
  with the scratchpad state. The band now draws on top and keeps the other mod's line under it. A mod
  that loads above this one and draws its band without keeping what is beneath it can still hide it.

## [1.13.0] - 2026-10-26 Aleksandr Mitasov <mitasych@gmail.com>

### Added

- Show what switching models saved against running the session on Opus alone. With `spendReport` at
  `total` or above, the workflow panel adds a line under `Spend`: `vs opus-only: saved $0.84 (43%)`, or
  `vs opus-only: $0.30 more (12%)` when the session cost more. It prices the same main-loop tokens at
  Opus, reads what each switch re-wrote as cache reads, and leaves subagents and `other` as spent.
  Opus's price is fitted from the session's own Opus responses (or taken from a switch to it until it
  has answered), so no price list is kept. It is an estimate: how many turns Opus would have needed in
  place of haiku or sonnet is unknowable. The line needs `showSwitchCost` on and is hidden while a
  model is `unpriced`.

### Changed

- A session already running 1.12.0 starts its spend ledger afresh after updating: the stored ledger
  gained fields, so it is read as empty and seeded again from what the session has cost so far.

## [1.12.0] - 2026-10-24 Aleksandr Mitasov <mitasych@gmail.com>

### Added

- Show what the session spends, per model and per workflow step. The new `spendReport` option (in
  `/config`, default `off`) turns on a ledger in the workflow panel: `total` shows the session's spend and
  the share the model switches caused, `model` adds tokens and dollars per model, `step` adds the spend
  per `/workflow-*` step. Dollars are what Claude Code's own `/cost` total rose by, so no price list is
  kept; a subagent's tokens, and compaction and background calls (`other`), get lines of their own.

### Fixed

- The panel's `Switches` total no longer keeps an estimate that was never replaced by a measurement. A
  switch you change again before sending anything costs nothing and comes off the total; a first
  request on another model leaves the estimate in place, marked `(rough guess)`; and a hot reload
  between a switch and its request no longer loses the pending measurement. A switch measured after
  `showSwitchCost` goes off is dropped instead of shown.

## [1.11.0] - 2026-10-24 Aleksandr Mitasov <mitasych@gmail.com>

### Added

- Keep the session on a skill's model after its first turn. Claude Code applies a skill's `model:` to
  that turn only, so the skills you go back and forth with (`/workflow-clarify`, `/workflow-plan`,
  `/workflow-learn`, `/learn-code`) dropped to the session model on your first reply. The new
  `modelSwitch` option (in `/config`, default `off`) chooses what happens when a skill names another
  model: `suggest` asks in a question dialog, `upgrade` switches up only, `multi-turn` switches for the
  four skills above, `always` follows every skill. The switch happens before the skill's prompt is
  sent and acts only on this plugin's skills that you type. As with `/model`, a switch also saves the
  model as your default; the next session puts your previous default back.
- Show what a model switch costs in prompt cache. On every switch — yours included — a toast gives an
  upper-bound estimate, then replaces it with the tokens and cost measured from the next response; the
  workflow panel keeps a session total. A model whose cache is still warm re-writes little, so the
  measured figure is often far below the estimate. Turn it off with the `showSwitchCost` option.

### Changed

- Four skills (`workflow-clarify`, `workflow-plan`, `workflow-learn`, `learn-code`) carry a new
  `multi-turn: true` frontmatter key, which the panel mod reads; other clients ignore it.

## [1.10.3] - 2026-10-21 Aleksandr Mitasov <mitasych@gmail.com>

### Fixed

- The regular path now runs in one order everywhere: implement → test → review → document. The
  skills used to hand off review before test, against the help, the README and the status panel, so
  `/workflow-implement` and the panel named different next steps and a passing review sent you back
  to `/workflow-test`. `/workflow-test` is now Step 4 and hands off to `/workflow-review`
  (Step 5/6), whose ✅ goes to `/workflow-document`; `/workflow-status` lists Test Status before
  Code Review.
- `/workflow-refactor` pointed at `/implement-green`, which does not exist; it now names
  `/workflow-implement-green`.

### Changed

- `/workflow-implement` offers `/workflow-test` and `/workflow-review` side by side, saying what
  each runs, since testing is optional. After a ❌ review, `/workflow-review` says to re-run
  `/workflow-test` if it was used, then `/workflow-review`.
- `/workflow-review` keeps a criterion marked `[x]` from a `## Test Status` written after the latest
  review, unless the code shows a defect the tests missed; an older one is reassessed.

## [1.10.2] - 2026-10-19 Aleksandr Mitasov <mitasych@gmail.com>

### Added

- Install it as a Claude Code plugin, not only from a skills directory: the repository is its own
  marketplace (`.claude-plugin/marketplace.json`).
  `/plugin install dev-workflow --marketplace https://gitlab.wiz-team.com/ai-tools/dev-workflow.git`
  (or the `ssh://` URL). The README covers updates — a release reaches an install only through a
  `version` bump, and auto-update is off by default for this marketplace — and that an installed
  copy takes precedence over a skills-directory one.

## [1.10.1] - 2026-10-19 Aleksandr Mitasov <mitasych@gmail.com>

### Fixed

- `/workflow-jira-report` writes each open acceptance criterion's state as a word — failed, partly,
  unverified or open — instead of copying its checkbox marker, which Jira's wiki markup would read
  as a link (`[!]`) or a user mention (`[~]`).

## [1.10.0] - 2026-10-19 Aleksandr Mitasov <mitasych@gmail.com>

### Added

- **Acceptance criteria that move.** The panel's `Criteria` line used to stay at `0/N` because no
  skill ticked the boxes. `/workflow-test` and `/workflow-review` now set each item under
  `## Acceptance Criteria` from their evidence, changing only the bracket character:
  `[x]` met, `[!]` failed, `[~]` partly, `[?]` unverified, `[ ]` open. The latest run wins,
  hand-set ticks included. A scratchpad with only `[ ]` and `[x]` boxes counts as before.
- In the panel, a colored count per state (`Criteria 12/19 · ❌ 1 failed · 🌓 2 partly · 🔍 3
  unverified · ⬜ 1 open`), then each criterion not met, marked ✅ ❌ 🌓 🔍 ⬜. Docked lists all of
  them; inline lists the failed and partly ones, and says so (`2 of 4 not met`).

### Changed

- The panel is in color — headings, plan-step marks, review findings by severity and criteria by
  state — and follows the terminal theme. Plan-step names, finding titles and criterion text stay
  plain.
- `/workflow-jira-report` names the five markers in *Open items*, so a `[~]` or `[?]` criterion is
  reported as open rather than resolved.
- The status-panel mod now lives in one folder, `panel/` (hooks module, types, tests, fixtures).
  `.claude-plugin/plugin.json` points at it with `hooks` and `types`; the root `plugin.json` is
  unchanged.
- Inline, plan-step briefs give way sooner when the review and criteria lists need the room.

## [1.9.0] - 2026-10-19 Aleksandr Mitasov <mitasych@gmail.com>

### Added

- A live view of the current issue in Claude Code, with no model calls, read from
  `.workflow/current-issue.md`. It is Claude Code only: the skills work unchanged elsewhere, and
  Agent Plugins defines no `hooks/` location for other clients to read.
  - **A band above the prompt**, always on while a scratchpad exists: the issue, then each
    workflow step — Regular or TDD, per the plan's mode — marked done (`✓`), current (`▸`, with
    plan progress such as `~3/5` while building), failed (`✗`) or pending (`·`).
  - **`/workflow-panel`**, which shows or hides the detail: acceptance-criteria progress, every
    plan step with its status and a one-line brief, and the latest review's findings — open
    (`🔴`/`🟡`/`🔵`), fixed (`✅`, once a later `## Review Fixes` section names them) or declined
    (`➖`). It docks as a right sidebar in the fullscreen renderer at 110+ columns (`/tui
    fullscreen`); in the classic renderer it sits above the prompt, and the command says which it
    got and what to change.
  - **`autoOpen`**, a plugin option (default off) that opens the panel on the first `/workflow-*`
    skill of a session.
  - Status is *confirmed* when a skill wrote it (`Steps completed`, `Blocked steps`) and
    *inferred* — shown dim with a `~` — when a plan step's files were edited this session; a
    skill's own status replaces the guess. Edits made through `Bash`, or outside the session, are
    not seen.
- `/workflow-panel` in `/workflow-help` and the README. No existing skill's behaviour changed.

### Fixed

- `/workflow-status` named `/release` in its step table, a command that does not exist; it now
  reads `/workflow-release`.

## [1.8.0] - 2026-08-26 Aleksandr Mitasov <mitasych@gmail.com>

### Added

- A portable `plugin.json` at the repo root, conforming to [Agent Plugins
  1.0.0](https://github.com/agentplugins/agent-plugins-spec) — the vendor-neutral packaging
  standard read by ChatGPT, Codex, Cursor, GitHub Copilot, Kiro, and VS Code. It sits alongside
  the existing `.claude-plugin/plugin.json` rather than replacing it: Claude Code reads the
  latter path, the spec requires the former, and the portable schema is closed — it rejects the
  `displayName` and `skills` fields Claude Code relies on. No `SKILL.md` differs between
  clients; the `skills/<name>/SKILL.md` layout was already what the spec expects.
- Verified against `codex-cli` 0.149.0: Codex loads all 18 skills through a symlink into
  `~/.agents/skills/`, frontmatter included. The plugin deliberately keeps `model`,
  `argument-hint`, and `disable-model-invocation`, which sit outside the Agent Skills spec —
  dropping them would let an agent fire `/workflow-release` on its own, and clients ignore
  unknown keys in practice.
- README section "Other agents", documenting both routes into `~/.agents/skills/` — a direct
  clone, or a symlink to an existing Claude Code copy so one `git pull` updates both — along
  with the dual-manifest arrangement and the six fields (`name`, `version`, `description`,
  `author`, `license`, `keywords`) that must be kept identical across the two.
- README bullet for `/workflow-jira-report`, which had shipped undocumented.

### Fixed

- README no longer claims every step sets `disable-model-invocation: true`. That stopped being
  true in 1.7.3, when `/workflow-branch` became model-invocable; the "How it loads" paragraph
  now names it as the exception and notes that it always asks before cutting anything.
- Stale skill counts in the README — 18 skills and 17 `/workflow-*` commands, with the Layout
  block's breakdown corrected to 15 workflow steps + 2 commit helpers + `learn-code`.

## [1.7.3] - 2026-08-26 Aleksandr Mitasov <mitasych@gmail.com>

### Added

- `/workflow-branch` is now model-invocable — the only skill in the plugin that is. Its
  `description` carries explicit triggers (an outright request for a branch, work starting on a
  keyed ticket while HEAD sits on a base branch, or the handoff straight after
  `/workflow-clarify`) and matching anti-triggers (read-only branch questions, a branch name
  mentioned in passing, HEAD already carrying the issue's key). Every other skill keeps
  `disable-model-invocation: true`; this one sets it to `false` explicitly rather than dropping
  the key, so the exception stays visible.
- An unconditional decision gate closing section 1 of `/workflow-branch`, reached before any base
  is offered. It presents a menu rather than a yes/no — the parent story's branch first when one
  exists, then any other branch carrying the key annotated with its position relative to HEAD,
  then "cut a new branch", then "stay on the current branch" always last. Choosing to stay ends
  the skill without fetching, without moving a local ref, without switching, and without writing
  to the scratchpad. The gate runs on typed invocations too: a `SKILL.md` cannot tell how it was
  started, since a bare `/workflow-branch` presents the same empty arguments an autonomous fire
  does.

### Changed

- Section 1's existing checks no longer ask anything on their own. The "HEAD is already on it"
  and "it exists elsewhere" branches now record findings that the gate consumes as rows, so
  exactly one place in the skill asks whether to branch. The parent-story search feeds the same
  menu instead of making a competing offer.
- Section 5's "abandon the branch" is now described as the gate's answer arriving late, so a
  dirty tree does not produce a second version of a question already asked.
- Plugin description no longer claims every step is an explicit `/workflow-*` skill, which
  stopped being true once branch creation could be offered automatically.

## [1.7.2] - 2026-08-22 Aleksandr Mitasov <mitasych@gmail.com>

### Added

- Commit message approval gate in `/workflow-commit`, `/workflow-commit-dev`, and
  `/workflow-release`: each skill now shows the composed message — along with the tag and push
  target where those apply — and waits for `yes` / `edit` / `no` before committing anything. An
  `edit` is taken verbatim as the whole subject line, so a wrong type or scope costs a retype
  rather than a re-run. The gate is unconditional: no flag skips it, and `--dry-run` stops
  before reaching it.

### Changed

- `/workflow-release` now checks tag availability in section 6, ahead of the approval gate,
  instead of after the commit — so it can no longer offer a tag it is about to fail to create.

## [1.7.1] - 2026-08-21 Aleksandr Mitasov <mitasych@gmail.com>

### Added

- Conventional Commits support in `/workflow-commit`, `/workflow-commit-dev`, and
  `/workflow-release`: each skill detects a commitlint config or matching repo history and
  offers `type(scope): description` formatting, with the Task ID as the scope, `!` +
  `BREAKING CHANGE:` footer support for breaking changes, and a stateless prompt fallback
  when no convention is detected.

### Fixed

- Commit-style detection no longer infers house style from non-conventional history alone.
  The prior check used an absolute count of conventional subjects out of the last 20, which
  could never trigger in a repo with fewer than 12 commits — a young repo whose every commit
  was a valid Conventional Commit would have hit the prompt forever. Replaced with a
  percentage-of-returned-subjects threshold (60%) and a minimum-sample floor (under 3 commits,
  no signal either way).
