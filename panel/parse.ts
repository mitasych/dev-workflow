import type { Criterion, CriterionState, Finding, Mode, PlanItem, Snapshot, StepId, Written } from './types'

export type StepDef = {
  id: StepId
  label: string
  command: string
  /** Scratchpad heading the step's skill writes, matched as a prefix. */
  heading: string
  modes: readonly Mode[]
}

// Mirrors the section table in skills/workflow-status/SKILL.md, in the
// order workflow-help documents each path. Keep the two in step.
export const WORKFLOW_STEPS: readonly StepDef[] = [
  { id: 'clarify', label: 'Clarify', command: '/workflow-clarify', heading: '# Issue:', modes: ['regular', 'tdd'] },
  { id: 'plan', label: 'Plan', command: '/workflow-plan', heading: '## Implementation Plan', modes: ['regular', 'tdd'] },
  { id: 'implement', label: 'Implement', command: '/workflow-implement', heading: '## Implementation Status', modes: ['regular'] },
  { id: 'test', label: 'Test', command: '/workflow-test', heading: '## Test Status', modes: ['regular'] },
  { id: 'test-red', label: 'Test (Red)', command: '/workflow-test-red', heading: '## Test Red Status', modes: ['tdd'] },
  { id: 'implement-green', label: 'Implement (Green)', command: '/workflow-implement-green', heading: '## Implement Green Status', modes: ['tdd'] },
  { id: 'refactor', label: 'Refactor', command: '/workflow-refactor', heading: '## Refactor Status', modes: ['tdd'] },
  { id: 'review', label: 'Review', command: '/workflow-review', heading: '## Code Review', modes: ['regular', 'tdd'] },
  { id: 'document', label: 'Document', command: '/workflow-document', heading: '## Documentation Status', modes: ['regular', 'tdd'] },
  { id: 'release', label: 'Release', command: '/workflow-release', heading: '## Release', modes: ['regular', 'tdd'] },
]

export const emptySnapshot = (): Snapshot => ({
  key: null,
  title: '',
  branch: null,
  mode: null,
  present: [],
  partial: [],
  released: false,
  verdict: null,
  criteria: [],
  plan: [],
  written: null,
  findings: [],
})

type Section = { level: number; title: string; heading: string; lines: string[] }

const KEY = /(?<![A-Za-z0-9])[A-Z]{2,}-\d+(?!\d)/
const BRIEF_MAX = 200

const safe = <T>(fn: () => T, fallback: T): T => {
  try {
    return fn()
  } catch {
    return fallback
  }
}

/** Headings outside fenced code, each with the lines up to the next heading. */
const sectionsOf = (md: string): Section[] => {
  const out: Section[] = []
  let inFence = false
  for (const line of md.split(/\r?\n/)) {
    if (/^\s*```/.test(line)) {
      inFence = !inFence
    }
    const m = inFence ? null : /^(#{1,6})\s+(.*\S)\s*$/.exec(line)
    if (m) {
      out.push({ level: (m[1] ?? '').length, title: m[2] ?? '', heading: line.trim(), lines: [] })
    } else {
      out[out.length - 1]?.lines.push(line)
    }
  }
  return out
}

/** `heading` is a prefix of `line`, ending at a word boundary. */
const startsWithHeading = (line: string, heading: string): boolean =>
  line.startsWith(heading) && !/[A-Za-z0-9]/.test(line.charAt(heading.length))

const field = (lines: readonly string[], name: string): string | null => {
  const re = new RegExp(`^\\*\\*${name}\\*\\*:\\s*(.*\\S)\\s*$`)
  for (const line of lines) {
    const m = re.exec(line)
    if (m) return m[1] ?? null
  }
  return null
}

// Only the leading list names steps: a note after it can hold dates, versions or names with digits.
// Each item may repeat the word: "Steps: 3", "step 3, step 5", "#3"; "3, 5, and 7" is one list.
// Every `\s*` is followed by a non-space token, so a run of spaces splits one way only.
const LIST_ITEM = String.raw`\s*(?:(?:steps?|cycles?)\b:?\s*)?(?:#\s*)?\d+`
const LIST = String.raw`${LIST_ITEM}(?:\s*(?:,(?:\s*and\b)?|&|\band\b)${LIST_ITEM})*`
const BLOCKED_LIST = new RegExp(`^(${LIST})`, 'i')
// A done list is followed by its bracketed count, so "4 of 10", "4" and "1-4 (4 of 10)" are no list.
const DONE_LIST = new RegExp(String.raw`^(?:none|(${LIST}))\s*\(`, 'i')

const blockedSteps = (text: string): number[] =>
  /^none/i.test(text) ? [] : (BLOCKED_LIST.exec(text)?.[1]?.match(/\d+/g) ?? []).map(Number)

/** The step numbers of a `**Steps completed**` list, or null when the value holds no list. */
const doneSteps = (text: string): number[] | null => {
  const m = DONE_LIST.exec(text)
  return m ? (m[1]?.match(/\d+/g) ?? []).map(Number) : null
}

const lastOf = (sections: readonly Section[], heading: string): Section | undefined =>
  [...sections].reverse().find(s => startsWithHeading(s.heading, heading))

const firstSentence = (text: string): string => {
  const plain = text.replace(/\*\*/g, '').replace(/\s+/g, ' ').trim()
  const cut = plain.split(/(?<=[a-z)`][.!?])\s+(?=[A-Z])/)[0] ?? plain
  return cut.length > BRIEF_MAX ? `${cut.slice(0, BRIEF_MAX - 1)}…` : cut
}

/** A bullet's text plus its indented continuation lines. */
const bulletText = (lines: readonly string[], label: string): string | null => {
  const start = lines.findIndex(l => new RegExp(`^\\s*[-*]\\s+\\*\\*${label}\\*\\*:`).test(l))
  if (start < 0) return null
  const parts = [(lines[start] ?? '').replace(new RegExp(`^\\s*[-*]\\s+\\*\\*${label}\\*\\*:\\s*`), '')]
  for (const line of lines.slice(start + 1)) {
    if (!/^\s{2,}\S/.test(line) || /^\s*[-*]\s/.test(line)) break
    parts.push(line.trim())
  }
  return parts.join(' ')
}

const planItems = (plan: Section | undefined, sections: readonly Section[]): PlanItem[] => {
  if (!plan) return []
  const from = sections.indexOf(plan)
  const items: PlanItem[] = []
  for (const s of sections.slice(from + 1)) {
    if (s.level <= plan.level) break
    const m = /^(?:Step|Cycle)\s+(\d+)\s*:\s*(.+)$/.exec(s.title)
    if (!m) continue
    const text = bulletText(s.lines, 'Action') ?? bulletText(s.lines, 'Minimal change') ?? ''
    const files = (bulletText(s.lines, 'Files') ?? '').match(/`[^`]+`/g) ?? []
    items.push({
      n: Number(m[1]),
      title: (m[2] ?? '').trim(),
      brief: firstSentence(text),
      files: files.map(f => f.slice(1, -1)).filter(f => /[./]/.test(f)),
    })
  }
  return items
}

const BUILD_STEPS = WORKFLOW_STEPS.filter(d => d.id === 'implement' || d.id === 'implement-green')

type Build = { id: StepId; section: Section }

/** The later of the two build status sections. */
const latestBuild = (sections: readonly Section[]): Build | undefined =>
  BUILD_STEPS.flatMap(({ id, heading }) => {
    const section = lastOf(sections, heading)
    return section ? [{ id, section }] : []
  }).sort((a, b) => sections.indexOf(b.section) - sections.indexOf(a.section))[0]

/** `planNumbers` are the plan's step numbers: they give the total, and the list keeps only steps the plan has. */
const writtenProgress = (build: Build | undefined, planNumbers: readonly number[]): Written | null => {
  if (!build) return null
  const text = field(build.section.lines, 'Steps completed') ?? field(build.section.lines, 'Cycles completed') ?? ''
  const listed = doneSteps(text)
  const counts = /(\d+)\s+of\s+(\d+)/.exec(text)
  const total = planNumbers.length || (counts ? Number(counts[2]) : NaN)
  const blocked = blockedSteps(field(build.section.lines, 'Blocked steps') ?? '')

  if (listed) {
    if (Number.isNaN(total)) return null
    const completed = [...new Set(listed)]
      .filter(n => planNumbers.length === 0 || planNumbers.includes(n))
      .sort((a, b) => a - b)
    return {
      done: completed.length,
      total,
      blocked: blocked.filter(n => !completed.includes(n)),
      completed,
    }
  }
  if (!counts) return null
  return { done: Number(counts[1]), total, blocked }
}

// Mirrors the partial rule in skills/workflow-status/SKILL.md. Keep the two in step. `done` is the
// listed steps' count when the status lists them, else its X.
const partialSteps = (sections: readonly Section[], build: Build | undefined, written: Written | null): StepId[] => {
  if (!build) return []
  const short = written !== null && (written.done < written.total || written.blocked.length > 0)
  const at = sections.indexOf(build.section)
  const out: StepId[] = short ? [build.id] : []
  for (const id of ['test', 'review'] as const) {
    const heading = WORKFLOW_STEPS.find(d => d.id === id)?.heading
    if (!heading) continue
    const latest = lastOf(sections, heading)
    if (latest && (short || sections.indexOf(latest) < at)) out.push(id)
  }
  return out
}

// Steps whose section after the latest release means more work on the issue.
const WORK_STEPS = WORKFLOW_STEPS.filter(d => !['clarify', 'document', 'release'].includes(d.id))

/** A release closes the issue, whatever steps it skipped (a release with only blocked steps left closes it),
 *  unless it shipped one batch: the build still has steps neither done nor blocked, or a plan, build, test or
 *  review section follows the release. */
const isReleased = (sections: readonly Section[], written: Written | null): boolean => {
  const release = lastOf(sections, '## Release')
  if (!release) return false
  if (written !== null && written.done + written.blocked.length < written.total) return false
  return !sections
    .slice(sections.indexOf(release) + 1)
    .some(s => WORK_STEPS.some(d => startsWithHeading(s.heading, d.heading)))
}

const FINDING = /^\s*[-*]\s+\[([CWS]\d+)\]\s+(.+)$/

/** The latest review's `[C1]`/`[W1]`/`[S1]` bullets, each settled by a later
 *  `## Review Fixes` section that names it (as a bullet or in a list). */
const findings = (sections: readonly Section[]): Finding[] => {
  const review = lastOf(sections, '## Code Review')
  if (!review) return []
  const from = sections.indexOf(review)
  const after = sections.slice(from + 1)
  const ownEnd = after.findIndex(s => s.level <= review.level)
  const own = [review, ...(ownEnd < 0 ? after : after.slice(0, ownEnd))]

  let inFixes = false
  const fixes: string[] = []
  for (const s of after) {
    if (s.level <= 2) inFixes = startsWithHeading(s.heading, '## Review Fixes')
    if (inFixes) fixes.push(s.heading, ...s.lines)
  }
  const fixText = fixes.join('\n')

  const out: Finding[] = []
  for (const line of own.flatMap(s => s.lines)) {
    const m = FINDING.exec(line)
    if (!m) continue
    const id = m[1] ?? ''
    if (out.some(f => f.id === id)) continue
    // "W2 declined" (no other ID in between), or a "Declined: W2, S1" list
    const declined = new RegExp(
      `\\b${id}\\b(?:(?![CWS]\\d)[^\\n,;])*\\bdeclined|declined[*\\s]*:[^\\n]*\\b${id}\\b`,
      'i',
    )
    const named = new RegExp(`\\b${id}\\b`)
    out.push({
      id,
      title: (m[2] ?? '').split(' — ')[0]?.replace(/\.$/, '').trim() ?? '',
      state: declined.test(fixText) ? 'declined' : named.test(fixText) ? 'fixed' : 'open',
    })
  }
  return out
}

// The checkbox markers workflow-test and workflow-review write. Keep the three in step.
const MARKER: Record<string, CriterionState> = { x: 'met', '?': 'unverified', '!': 'failed', '~': 'partly' }

// One marker character at most, spaces allowed around it, so `[UI]` tags and `[link](url)` are no box.
const BOX = /^\s*[-*]\s+\[\s?([^\]\s]?)\s?\](?!\()\s*(.*)$/

/** An unknown marker counts as open rather than dropping out of the total. */
const criteria = (sections: readonly Section[]): Criterion[] =>
  (lastOf(sections, '## Acceptance Criteria')?.lines ?? []).flatMap(line => {
    const m = BOX.exec(line)
    if (!m) return []
    const text = (m[2] ?? '').replace(/\*\*/g, '').replace(/\s+/g, ' ').trim()

    return [{ text, state: MARKER[(m[1] ?? '').trim().toLowerCase()] ?? 'open' }]
  })

/** Reads a scratchpad into what the panel draws. Never throws: each part
 *  that cannot be read falls back to its empty value. */
export const parseScratchpad = (md: string): Snapshot => {
  const empty = emptySnapshot()
  const sections = safe(() => sectionsOf(md), [])
  if (sections.length === 0) return empty

  const issue = sections.find(s => startsWithHeading(s.heading, '# Issue:'))
  const title = issue ? issue.title.replace(/^Issue:\s*/, '') : ''
  const header = issue?.lines ?? []
  const source = field(header, 'Source')
  const branch = field(header, 'Branch')

  const plan = lastOf(sections, '## Implementation Plan')
  const modeText = plan ? field(plan.lines, 'Mode') ?? '' : ''
  const mode: Mode | null = /^tdd/i.test(modeText) ? 'tdd' : /^regular/i.test(modeText) ? 'regular' : null

  const review = lastOf(sections, '## Code Review')
  // A verdict stops counting once later work answers it.
  const isAnswered = (r: Section): boolean =>
    sections.slice(sections.indexOf(r) + 1).some(
      s =>
        startsWithHeading(s.heading, '## Review Fixes') ||
        WORKFLOW_STEPS.some(
          d => ['test', 'document', 'release'].includes(d.id) && startsWithHeading(s.heading, d.heading),
        ),
    )

  const items = safe(() => planItems(plan, sections), empty.plan)
  const build = safe(() => latestBuild(sections), undefined)
  const written = safe(
    () =>
      writtenProgress(
        build,
        items.map(i => i.n),
      ),
    empty.written,
  )

  return {
    key: [source, title, branch].map(t => KEY.exec(t ?? '')?.[0]).find(Boolean) ?? null,
    title,
    branch,
    mode,
    present: safe(
      () => WORKFLOW_STEPS.filter(d => sections.some(s => startsWithHeading(s.heading, d.heading))).map(d => d.id),
      empty.present,
    ),
    verdict: review && !isAnswered(review) ? field(review.lines, 'Verdict') : null,
    criteria: safe(() => criteria(sections), empty.criteria),
    plan: items,
    written,
    partial: safe(() => partialSteps(sections, build, written), empty.partial),
    released: safe(() => isReleased(sections, written), empty.released),
    findings: safe(() => findings(sections), empty.findings),
  }
}
