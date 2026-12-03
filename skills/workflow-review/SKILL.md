---
name: workflow-review
description: "Workflow Step 5/6: Code review against project standards and best practices"
argument-hint: "[--deep] [--source <obsidian note | file | URL>]"
model: opus
disable-model-invocation: true
---

# Code Review

You are performing the **Code Review** step of the development workflow.

Adopt a **critical reviewer mindset**: look for problems rather than assuming the code is correct, and catch what the implementer missed. A pass is done when every row of the coverage list (§2) has a reason or a finding. It is not a hunt for one more suggestion.

## Input

$ARGUMENTS

## Instructions

### 1. Load context

- Read `.workflow/current-issue.md` for the issue description, plan, implementation status, and test status (when `/workflow-test` ran).
- Record the snapshot and look for an earlier review (both below) before choosing the diff.
- **The whole change** is `git diff $(git merge-base <base> HEAD) <snapshot>`, where `<snapshot>` is this run's (below) and `<base>` is the scratchpad's `**Base branch**`, or `main` when it names no branch (`n/a` or missing). It holds committed, staged, unstaged and untracked work. A first review reviews the whole change.

**Additional sources (if `--source` is provided):**

- **Obsidian note path** → Use the `obsidian-cli` skill (invoke the `obsidian` CLI via bash per `~/.claude/skills/obsidian-cli/SKILL.md`). Only if the skill is unavailable in this session, fall back to the `obsidian-cli-mcp` MCP tools.
- **Project file path** → Read the file contents
- **URL** → Fetch the page contents

#### Record the snapshot

Before reading the code, record the tree this review sees, untracked files included, so a later review can diff against it. Build it in a scratch index, which leaves the real index, the tree and the stash untouched:

    idx="$(git rev-parse --git-dir)/review-index"; rm -f "$idx"
    GIT_INDEX_FILE="$idx" git add -A
    git commit-tree "$(GIT_INDEX_FILE="$idx" git write-tree)" -p HEAD -m "review snapshot"; rm -f "$idx"

The sha it prints goes in `**Snapshot**` (§5). Ignored files are not in it.

#### Earlier review

If the scratchpad has an earlier `## Code Review`, this is a re-review against the latest one:

1. Read its `**Snapshot**` and check the commit still exists: `git cat-file -e <sha>^{commit}`.
2. With a snapshot, review only `git diff <sha> <snapshot>` (this run's snapshot against that review's: its fixes and any later work). Keep only the hunks the whole change also contains: that drops upstream code a merge or rebase from the base brought in since then. Code that did not change was covered by the earlier review: do not walk it again.
3. Without one (no `**Snapshot**` line, or the commit is gone), review the files named in the `## Review Fixes` sections after that review, then the whole change, and say so in the output.
4. Before any new finding, settle each 🔴 and 🟡 of that review by its ID: **fixed**, **not fixed**, **declined** (a later `## Review Fixes` declines it), or **fix introduced a problem**, with the line that shows it. A declined finding is not listed again and does not count toward the verdict: leaving it is the developer's call.

With no earlier review, review the whole change.

### 2. Review dimensions

#### Coverage

Before the dimensions below, list what this pass must cover, and walk all of it:

- every changed hunk: file and line range (merge a file's hunks on a large diff)
- every item under `## Acceptance Criteria`
- every item under `## Edge Cases & Error Scenarios`

Give each row a short reason it holds ("empty input: guard at parse.ts:41") or the ID of the finding it belongs to. A bare "ok" is not a reason. A row with neither is a gap: read the code until it has one. A row that only a run or a manual check can settle (a skill's behaviour, a UI) takes "needs a run: <what to run>" as its reason and marks its criterion `[?]`; it does not hold the verdict. Report a 🟡 "not verifiable" only for code you cannot follow.

On a re-review the hunks are those of the snapshot diff (with `--deep`, the whole change), a criterion or edge case is a row only where those hunks touch it, and every row the earlier `**Coverage**` left as "needs a run" stays a row until a run settles it.

Evaluate the changes across these dimensions, in priority order:

#### a) Correctness

- Does the code actually solve the problem stated in the issue?
- Are all acceptance criteria met?
- Are there logic errors, off-by-one mistakes, race conditions?
- Are edge cases from the clarification handled?

Then set each item under `## Acceptance Criteria` in `.workflow/current-issue.md` to what reading the
code shows. Change only the character inside the brackets, never the criterion's text.

| Marker | State | Use when |
|---|---|---|
| `[x]` | met | the evidence shows the whole criterion holds |
| `[!]` | failed | the evidence shows it is broken or missing |
| `[~]` | partly | some of its Then-clauses hold, others do not or are untested |
| `[?]` | unverified | no evidence either way; needs a manual look |
| `[ ]` | open | not assessed |

This run replaces any earlier marker, hand-set ones included — except a `[x]` backed by a `## Test Status` written after the latest `## Code Review`: keep it unless the code shows a defect the tests missed, and report that defect as a finding. A `[x]` from tests that ran before an earlier review's fixes is stale; reassess it like any other. On a re-review, keep the earlier marker of a criterion the snapshot diff does not touch.

#### b) Security

- SQL injection, XSS, CSRF vulnerabilities
- Improper input validation or sanitization
- Secrets or credentials exposed
- Insecure deserialization, path traversal
- Missing authorization checks

#### c) Performance

- N+1 queries, missing indexes
- Unnecessary loops, redundant computations
- Memory leaks, unbounded collections
- Missing caching where appropriate
- Blocking operations in async contexts

#### d) Architecture & Design

- Does it follow the project's established patterns?
- Proper separation of concerns (controller/service/repository layers)
- Dependency injection used correctly
- No circular dependencies introduced
- Appropriate use of framework features (e.g. Symfony/Laravel services, Node.js/TypeScript modules, Go interfaces)

#### e) Language & Framework Conventions

Apply the idioms of the project's actual language and framework. Common stacks (examples, not an exhaustive list):

- PHP (vanilla): PSR-12, `declare(strict_types=1)`, modern PHP idioms
- PHP/Symfony: PSR standards, type hints, Symfony service/DI best practices
- PHP/Laravel or Lumen: Eloquent conventions, service providers, framework helpers used idiomatically
- Node.js / TypeScript: async/await over callbacks, strict `tsconfig` types, ESLint/Prettier conventions
- Go: effective Go patterns, error handling, interface usage
- Python: PEP 8, type annotations, pythonic idioms
- Proper use of framework-specific features and patterns

#### f) Maintainability

- Clear naming (variables, methods, classes)
- Inline documentation present solely where the implementation is not self-explanatory, maximally concise, and semantically complete
- Reasonable method/function length
- No unnecessary complexity

#### g) Tests (if present in the diff)

- Do tests actually test what they claim?
- Are assertions meaningful (not just `assertNotNull`)?
- Test isolation — no shared mutable state between tests
- Edge cases covered?

### 2a. Deep review (`--deep`)

Only with `--deep`. A reviewer that did not write the code, and never saw its conversation, has none of the writer's blind spots.

- **With a subagent tool** (in Claude Code, `Agent`): start three reviewers in one message, so they run in parallel, one per focus:
  1. correctness and edge cases: logic errors, unhandled inputs and states, the acceptance criteria and edge cases
  2. consistency: docs, skills, the parser and their copies saying the same thing; names and formats that must match across files
  3. tests: whether they test what they claim, and what is not covered

  Give each one the scratchpad path, the diff commands for this run's scope (§1), its focus, and this reply shape: one line per finding with `file:line`, 🔴/🟡/🔵 and the evidence. Tell it to edit nothing and to stay within its focus. Do not give it the conversation or your own findings.
- **Merge**: remove duplicates, check every finding against the code, drop what does not hold, and regrade by §3. A finding you cannot confirm is dropped.
- On a re-review, `--deep` adds the whole change to the snapshot diff, for the reviewers and for the coverage rows (§2).
- You still write the coverage rows and the criteria markers (§2) yourself; the reviewers' findings feed §3.
- **With no subagent tool**: run the single pass and say in the output that `--deep` fell back to it.

### 3. Severity classification

Classify each finding:

- 🔴 **Critical** — Must fix. Bugs, security issues, data loss risks.
- 🟡 **Warning** — Should fix. Performance problems, missing validation, architectural violations.
- 🔵 **Suggestion** — Optional. Style, naming, duplication, docs wording, alternative approaches.

Anything that makes the code or a skill do the wrong thing for some input or state is at least a 🟡, however small the fix. Report at most 3 🔵, worst first, then "N more not listed".

**Verdict**, from the findings of this pass:

- any 🔴 → ❌ Request changes
- 🟡 but no 🔴 → ⚠️ Approve with comments
- only 🔵, or nothing → ✅ Approve. Suggestions never call for another review.

### 4. Output format

Present the review as:

```
## Code Review Results

**Reviewed**: <date>
**Changes**: <file count> files, +<additions> -<deletions>
**Verdict**: ✅ Approve | ⚠️ Approve with comments | ❌ Request changes

### Earlier findings            (re-review only)

- C1 fixed — <the line that shows it>
- W2 not fixed — <why>; listed again below under its ID
- W3 fix introduced a problem — see W5 below
- W4 declined — <the reason given in Review Fixes>

### 🔴 Critical (<count>)

**[C1]** `<file>:<line>` — <title>
<explanation of the problem and why it matters>
**Suggested fix:**
<code or description of the fix>

### 🟡 Warnings (<count>)

**[W1]** `<file>:<line>` — <title>
<explanation>

### 🔵 Suggestions (<count>)

**[S1]** `<file>:<line>` — <title>
<explanation>
<N> more not listed          (when there are more than 3)

### Coverage

- `<file>:<range>` — <reason it holds, or → W1>
- Criterion <n> — <reason, or → W1>
- Edge case "<text>" — <reason, or → W1>

### Summary
<1-2 sentence overall assessment>
```

New findings keep counting after the highest ID of their severity that any earlier review used (W3 after W1 and W2); a finding that is not fixed keeps its ID.

### 5. Update scratchpad

Append to `.workflow/current-issue.md`:

```markdown
## Code Review

**Date**: <date>
**Verdict**: <verdict>
**Snapshot**: <sha from §1>
**Coverage**: <H> hunks, <C> criteria, <E> edge cases — <all with a reason | needs a run: ...>
**Earlier findings**: <re-review only, IDs bare: "W1 fixed, W2 not fixed, W3 declined">
**Criticals**: <count>
**Warnings**: <count>
**Suggestions**: <count>

### Findings requiring action
- [C1] <title> — <file>
- [W1] <title> — <file>

### Optional suggestions
- [S1] <title> — <file>
```

The panel reads a finding from a `- [C1]`-style bullet and nothing else, so never write the coverage rows or `**Earlier findings**` as bracketed bullets.

Create a `.gitignore` file within the `.workflow` directory containing a single line `*`, if such a file does not already exist.

### 6. Next step

Based on the verdict:

- **✅ Approve** → Suggest `/workflow-document`. Suggestions are the developer's call; fixing only suggestions needs no re-review.
- **⚠️ Approve with comments** → List the Warnings to fix; proceeding with them open is the developer's call. Once they are fixed, re-run `/workflow-test` if this issue used it, then `/workflow-review`: it checks only what changed since this review.
- **❌ Request changes** → List the critical items that must be fixed before continuing. Do NOT suggest moving forward. Once they are fixed, re-run `/workflow-test` if this issue used it, then `/workflow-review`.
