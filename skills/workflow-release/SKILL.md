---
name: workflow-release
description: "Workflow Step 7/8: changelog commit, optional SemVer bump and tag, optional push"
argument-hint: "[major | minor | patch] [--no-bump] [--no-tag] [--push | --no-push] [--dry-run]"
allowed-tools: Bash(git add:*), Bash(git status:*), Bash(git commit:*), Bash(git tag:*), Bash(git log:*), Bash(git push:*), Bash(git config --get:*), Bash(git branch --show-current), Bash(git remote), Bash(git diff:*), Bash(cat:*), Bash(grep:*), Bash(ls:*)
model: sonnet
disable-model-invocation: true
---

# Release

You are performing the final step of the development workflow: **Commit & Tag**.
The version bump, the tag and the push are all optional.
This follows a **single-commit + amend flow** to keep the release as one clean commit.

Never add a `Made-with` line. A `Co-authored-by` line only as section 3 Step 4 asks.

## Input

$ARGUMENTS

## Instructions

### 1. Decide the release

Three runs are allowed. A tag without a bump is not one of them.

| Run | Version | Tag |
|-----|---------|-----|
| **bump + tag** | new | yes |
| **bump, no tag** | new | no |
| **no bump** | none | no |

**First, reject a contradiction.** If a bump type (`major`, `minor`, `patch`) comes with `--no-bump`, or `--push` with `--no-push`, stop before reading or changing anything: say that the two conflict and ask for the command again with one of them.

**How to ask a menu.** Where this skill says to ask a menu, use the client's question tool (in Claude Code, `AskUserQuestion`); without one, print the rows as a numbered list. Keep the rows in the order given, wait for the answer, and never choose for the developer. Ask every time, and record nothing.

**Bump or not:**

- **A bump type is provided** → bump. Use it directly.
- **`--no-bump` is provided** → no bump.
- **Neither** → ask the menu `Bump the version?`:
  1. `Yes — bump the version`
  2. `No — commit the changelog under a date heading; no version, no tag`

**Push or not:**

- **Find the target.** `git branch --show-current`; empty is a detached HEAD: no push, no question, say why. Then the upstream: `git config --get branch.<name>.remote` and `git config --get branch.<name>.merge` (drop `refs/heads/`). Use it only when the remote is not `.` and the branch is `<name>` itself, as git's `push.default=simple` does; `<remote>/<name>` is the target. Otherwise there is no usable upstream; say why: a branch cut from `origin/develop` tracks `develop`, and pushing there would put the release on the base.
- `--push` → push. `--no-push` → no push. **Neither** → ask the menu `Push to <remote>/<name>?`:
  1. `Yes — push the commit, and the tag if one is created`
  2. `No — keep the release local`
- **No usable upstream** → the menu reads `Push <name>? It has no upstream yet.`, or, when it tracks another branch, `Push <name>? Its upstream <upstream> is another branch.` On **Yes**, or with `--push`, run `git remote` and ask which remote (`origin` first when it exists); the push goes to `<remote>/<name>`. It sets the upstream only when there was none; an existing one is left as is. No remote at all → no push, no question, say why.

**No bump** → there is no tag either: do not ask about one, whether or not `--no-tag` was passed. Skip the rest of this section and section 2.

**Bump with no type provided:**

- Read `.workflow/current-issue.md` for context on what changed.

- Look at the CHANGELOG draft from the `/document` step if available.

- Inspect `git log` for recent commits.

- Determine the appropriate bump based on SemVer:
  
  - **major** — Breaking changes to public API or behavior
  - **minor** — New features, backward-compatible
  - **patch** — Bug fixes, minor improvements

- Present your reasoning and **ask for confirmation** before proceeding.

### 2. Find current version and decide the tag

Only on a bump.

- Read both sources. A release made without a tag exists only in the changelog.

  ```bash
  git tag --sort=-v:refname | grep -E '^v?[0-9]+\.[0-9]+\.[0-9]+' | head -5
  grep -oE '^## \[v?[0-9]+\.[0-9]+\.[0-9]+[^]]*\]' CHANGELOG.md
  ```

  Date-only headings and `[Unreleased]` carry no version and do not count.

- The current version is the **higher** of the highest SemVer tag and the highest versioned heading. Tags that are not SemVer (such as the `dev-*` tags `/workflow-commit-dev` creates) do not count; the `grep` drops them, so they cannot push the version tags out of the first five. Compare by SemVer precedence, not as text and not by position, ignoring a leading `v`: a pre-release sorts below its release (`1.2.0-rc.1` < `1.2.0`). If the two differ, say so, for example `CHANGELOG.md has 1.15.0, untagged; latest tag is v1.14.1`.

- If neither source has a version, start at `v0.1.0`

- Ask about tag's (version) postfix according to SemVer spec (e.g. `-alpha`, `-beta`, `-rc.1`, `-dev`, etc.)

- Calculate the next version based on the bump type

- **Check that the version is unused.** If it is already a tag or a changelog heading, stop, show which, and ask how to proceed.

- **Name the tag.** `<version>` is the number without `v`. `<tag>` follows the existing tags, with or without the `v`; with no tags, it is `v<version>`.

- **Tag or not:** `--no-tag` → no tag. Otherwise ask the menu `Create tag <tag>?`:
  1. `Yes — create tag <tag>`
  2. `No — version in the changelog and commit only`

### 3. Build commit message

The commit message follows a structured format. Build it in this order:

#### Step 1 — Extract task ID (if available)

Read `.workflow/current-issue.md` and look at the **Source** field. If it contains a Jira ticket key or other task/issue identifier (e.g. `PROJ-123`, `#42`, `FEATURE-001`), extract it as `<TASK-ID>`. Prefer a `[A-Z]{2,}-\d+` key when more than one form is present: a bare `#42` is a legal conventional scope but an unusual one, and commitlint's scope rules may reject it, so use it only when it is the only identifier available.

If the Source field says "manual description" or contains no recognizable identifier, proceed without a task ID.

#### Step 2 — Generate a single-line summary

Analyze the actual code changes since the last release, tagged or not (or since the start if there is none).

`<last-release>` is the later of two commits:

- the highest SemVer tag, chosen as in section 2 (read the tags here on a no-bump run, which skips section 2);
- the commit that added the topmost changelog heading other than `[Unreleased]`, version or date: `git log -1 --format=%H -S'<heading line>' -- CHANGELOG.md`.

The later one has the shorter `git log --oneline <commit>..HEAD`. A heading that is not committed yet returns nothing: use the next one down. Several no-bump runs on one day share a date heading, so leave out changes already listed under it.

```bash
git diff --stat <last-release>..HEAD
git log --oneline <last-release>..HEAD
```

Write a concise, meaningful summary of **what changed** (not just "release"). Examples:

- `add retry logic for failed webhook deliveries`
- `fix race condition in consumer message ordering`
- `implement partner CRUD API endpoints`

Lowercase, imperative mood. Budget against the **assembled** subject rather than the summary alone — `chore(PROJ-123): release v1.2.0 — ` spends about 34 characters before the summary starts, so aim near 35 and treat 72 as the ceiling for the finished line. On a no-bump run only the prefix comes first (`chore(PROJ-123): ` is 17), with the same ceiling.

#### Step 3 — Detect the commit style

Decide the format before assembling. Check in order:

- **A commitlint config** — `ls -a | grep -iE '^\.?commitlint'`, plus `grep -l '"commitlint"' package.json 2>/dev/null` (the redirect matters — most repos have no `package.json`, and the bare form writes an error and exits 2). Any hit settles it: **conventional**. A config is what the repo intends to enforce and wins over history, even where older commits predate it.
- **Recent history** — `git log -20 --format='%s'`. **Conventional** when most subjects match `^(feat|fix|docs|style|refactor|perf|test|build|ci|chore|revert)(\([^)]+\))?!?: `. Read "most" as 60% **of the subjects that came back**, not of 20 — a young repo returns fewer, and an absolute count would leave a repo whose every commit is conventional undetectable until its twelfth. Under 3 commits there is no signal either way.

  History that fails to clear that bar proves nothing. It does **not** select house style — it means this check did not decide, and the next one runs.

- **Nothing returned *conventional*** — **STOP and ask before composing anything:**

  `No commit convention detected. Use Conventional Commits (type(scope): description)? (y/N)`

  A repo whose history is entirely `TASK-ID: …` lands here every time. That is the designed path, not an edge case — and reading unmatched history as a vote for house style is the specific mistake this gate exists to prevent. Do not compose, do not stage-report, do not commit until the question is answered.

Ask every time. Do not record the answer — not in the scratchpad, not in a config, not in session memory. A repo that has not adopted the convention should keep being offered it, and re-asking is cheaper than state that goes quietly stale.

#### Step 4 — Assemble the commit message

On a bump, with or without a tag, the subject names the version. For a no-bump run, see **No bump** below.

**House style** (conventional not in use) — unchanged.

With task ID:

```
<TASK-ID>: release v<version> — <summary>
```

Without task ID:

```
release v<version> — <summary>
```

Examples:

- `PROJ-123: release v1.2.0 — add retry logic for failed webhook deliveries`
- `release v0.3.1 — fix race condition in consumer message ordering`

**Conventional style** — the type is `chore` and the scope is the task ID, matching
`/workflow-commit` and `/workflow-commit-dev`:

```
chore(<TASK-ID>): release v<version> — <summary>
chore: release v<version> — <summary>            (no task ID; never `chore():`)
```

Examples:

- `chore(PROJ-123): release v1.2.0 — add retry logic for webhooks`
- `chore: release v0.3.1 — fix race in consumer ordering`

Note that this deliberately does **not** use the `chore(release):` scope that
`standard-version` and `semantic-release` key on — the task ID owns the scope slot in every
skill in this plugin. Those tools will not recognise these as release commits; `/workflow-release`
is what cuts releases here.

**Breaking changes.** In conventional style, a **major** bump is a breaking change by
definition: apply `!` before the colon and add a footer.

```
chore(PROJ-123)!: release v2.0.0 — remove the legacy webhook path

BREAKING CHANGE: <what broke, and what callers must do instead>
```

Ask for the footer text — a major bump the user just confirmed in section 1 tells you a break
happened, not what it was. This skill deliberately has no `--breaking` flag: the bump already
carries the decision, and a flag able to contradict it would be a second source of truth. In house style there is no `!` and no footer; the version number
carries the signal alone.

**No bump.** The subject has no release wording and no version:

| Style | With task ID | Without task ID |
|-------|--------------|-----------------|
| Conventional | `chore(<TASK-ID>): <summary>` | `chore: <summary>` |
| House | `<TASK-ID>: <summary>` | `<summary>` |

No version means no major bump to mark a break, so in conventional style ask the menu `Is this a breaking change?`:

1. `No`
2. `Yes — add ! and a BREAKING CHANGE: footer`

`No` comes first because a false `!` is worse than a missing one. On **Yes**, add `!` before the colon, ask for the footer text and add the `BREAKING CHANGE:` footer. In house style, do not ask and add neither.

**Co-authored-by.** Before composing, ask:

`Add a Co-authored-by line for the agent? (y/N)`

- **No** (the default) → no `Co-authored-by` line, even when the harness asks for one.
- **Yes** → end the message with one trailer naming the agent family, not the model: take the
  attribution line the agent uses for commits and drop the model name and version —
  `Co-authored-by: Claude <noreply@anthropic.com>`, never `Claude <model> <version> <…>`.
  An attribution line that names no model (custom text, another agent's form) is used
  unchanged. The committing model is often not the one that wrote the change, so a model name
  would credit the wrong one. The trailer is the last paragraph, after any `BREAKING CHANGE:`
  footer, separated by a blank line. Pass each paragraph to `git commit` as its own `-m`.
- If the agent has no attribution line of its own, skip the question and say so in the
  summary. Never invent a name or address.

Ask every time, and record nothing, the same as the convention prompt.

**Assemble the final message now, before section 6 commits anything.** Section 6 amends with
`git commit --amend --no-edit`, which reuses the subject verbatim — a `!` or a footer decided
after the initial commit will never reach the message.
### 4. Dry run check

  If `--dry-run` is present:

- Ask the same questions as a real run; flags and arguments settle them the same way.

- Show everything that **would** happen: the run (bump + tag | bump, no tag | no bump), the version or `none`, the assembled commit message from section 3, the changelog entry, the tag or `none`, and the push (`<remote>/<name>`, with the tag when there is one, `sets upstream` when it does) or `none`. A dry run never runs `git push`.

- Compose the changelog entry as section 5 describes but **display it instead of writing it** — a dry run must leave `CHANGELOG.md` untouched.

- Stop after showing the preview.

### 5. Prepare CHANGELOG.md

- **REQUIRED — get the author first** (before writing any changelog text):
  
  ```bash
  git config --get user.name
  git config --get user.email
  ```
  
  Store these values. The author **must** appear inline on the version or date heading — never omit it.

- **No bump** → the heading is the date alone, with the author. It takes the place of `[<version>] - <YYYY-MM-DD>` everywhere below:

  ```markdown
  ## <YYYY-MM-DD> <git user.name> <<git user.email>>
  ```

  It **replaces** an `[Unreleased]` heading, including the `## [Unreleased] - <date> <author>` form `/workflow-document` writes: never keep both, and never nest one under the other. If the topmost heading is already today's date heading with the same author, add the entries under it instead of writing a second one. With another author, write a new heading above it.

- If a CHANGELOG draft exists in `.workflow/current-issue.md` → Use it (ensure the heading includes the inline author; rewrite if missing)

- If CHANGELOG.md has an `[Unreleased]` section → Move its contents under the new version heading and replace `[Unreleased]` with the version + date + author

- If no draft exists → Generate one from `git log <last-release>..HEAD` (section 3 Step 2)
  Update CHANGELOG.md:
  
  ```markdown
  ## [<version>] - <YYYY-MM-DD> <git user.name> <<git user.email>>
  
  ### <Category>
  ```
  
  Example heading:
  
  ```
  ## [2.0.0] - 2026-05-14 Aleksandr Mitasov <mitasych@gmail.com>
  ```
  
  The inline author is **mandatory** — it must appear on the same line as the version and date (on a no-bump run, the date) in every release entry. Do **not** emit a separate `**Author**:` line below the heading.

- Follow the existing changelog format. If no format exists, use [Keep a Changelog](https://keepachangelog.com/).

### 6. Execute the single-commit + amend flow

#### Step 1 — Approve the message, tag and push

If a tag is wanted, check first that it is actually available:

```bash
git tag -l "<tag>"
```

If it already exists, stop and ask how to proceed — a gate advertising a tag it cannot create
sends the developer to approve something that is about to fail.

Then show exactly what is about to happen, and wait for an answer:

```
Proposed commit message:

  <the message assembled in section 3, including any BREAKING CHANGE: footer and Co-authored-by trailer>

Style:   <conventional | house> — <how it was decided>
Staged:  <n> file(s)
  <file list>
Version: <version> | none
Tag:     <tag> | none (<no bump | --no-tag | not chosen>)
Push:    <remote>/<name>[ + <tag>][ (sets upstream)] | no (<--no-push | not chosen | detached HEAD | no remote>)

Commit this? (yes / edit / no)
```

- **yes** → commit exactly the message shown. Do not recompose it.
- **edit** → take the replacement the developer types and use it **verbatim** as the entire
  subject line. Do not re-apply the `TASK-ID:` prefix or the `type(scope):` wrapper — the text
  they typed already *is* the subject, and re-wrapping it produces
  `chore(PROJ-123): chore(PROJ-123): …`. If the edit does not match a convention the repo
  enforces, say so once and take it anyway; the gate exists to give the developer the last word.
- **no** → commit nothing, create no tag and push nothing. Leave the staged changes staged and stop, so
  re-running picks up where this left off.

This gate is the only chance to change the subject. Step 3 below amends with
`git commit --amend --no-edit`, which reuses it verbatim — an edit made after the initial commit
reaches the changelog and the files, never the message.

Ask every time. No flag skips this — `--dry-run` never reaches here, having stopped at section 4.

#### Step 2 — Initial release commit

Commit all release-related files (changelog, docs, etc.) in a single commit:

```bash
git add CHANGELOG.md
git commit -m "<subject>" [-m "<BREAKING CHANGE: footer>"] [-m "<Co-authored-by trailer>"]
```

If there are other documentation files updated by `/document` that haven't been committed yet, include them:

```bash
git add CHANGELOG.md README.md docs/
git commit -m "<subject>" [-m "<BREAKING CHANGE: footer>"] [-m "<Co-authored-by trailer>"]
```

#### Step 3 — Review and amend

Show the commit and changelog to the user for review. If any edits are needed to CHANGELOG.md or other files:

```bash
# After edits are made:
git add CHANGELOG.md
git commit --amend --no-edit
```

Repeat amending until the user is satisfied.

#### Step 4 — Tag the final commit

Only if a tag is wanted. Otherwise create none, and say why: no bump, `--no-tag`, or not chosen.

```bash
git tag -a <tag> -m "v_<version>"
```

#### Step 5 — Push

Only if a push is wanted. Otherwise push nothing.

```bash
git push [-u] <remote> HEAD:<name> [refs/tags/<tag>]
```

`-u` only when the branch has no upstream at all; the tag only when Step 4 created one, written in full so a branch of the same name cannot shadow it. Both refs are named: `--follow-tags` would also push other annotated tags that were never part of this release. This step is last because an amend after a push would need a force-push. Never use `--force`.

### 7. Handle problems

- **Uncommitted changes exist** — Stop. List the uncommitted files and ask whether to include them in a pre-release commit or stash them.

- **Tag already exists** — only when a tag is wanted; checked in section 6 Step 1, before the
  approval gate. Stop there, show the existing tag, and ask how to proceed.

- **Version already released** — the version has a changelog heading but maybe no tag. The check
  in section 2 stops there.

- **Push fails** — Report git's output, and say which refs landed (the commit, the tag) and which did not. Do not retry and never force. The commit and the tag stay. Print the `git push` command for what did not land: re-running this skill would cut a new release, not retry the push. Section 8 records `no`, or `partly (<refs that landed>)`.

### 8. Update scratchpad

Append to `.workflow/current-issue.md`, on every run. The `## Release` heading is required even with no version: the status panel reads it.

```markdown
## Release

**Version**: <version> | none
**Date**: <date>
**Tag**: <tag> | none
**Pushed**: yes | no | partly (<refs that landed>)

### Commit
- `<sha short>` — <commit subject> (tagged <tag>)
```

Leave out `(tagged <tag>)` when there is no tag.

Create a `.gitignore` file within the `.workflow` directory containing a single line `*`, if such a file does not already exist.

### 9. Done

  Display a summary:

```
✅ Released v<version>                    (no bump: ✅ Committed changelog <date> (no version))
 Tag: <tag>                               (omit this line when there is no tag)
 Branch: <branch>
 Pushed: <remote>/<name> + <tag>          (drop "+ <tag>" when there is no tag; "Pushed: no" when nothing was pushed; "Pushed: partly (<refs that landed>)" when only some landed)
```

Print only the lines that apply, without the notes in parentheses on the right.

  If this was the final step of the workflow, note that the issue is complete. The `.workflow/` scratchpad can be cleaned up or kept for reference.
