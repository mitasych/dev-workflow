import type { Criterion, CriterionState, Finding, Mode, Snapshot, StepId } from './types'
import { WORKFLOW_STEPS } from './parse'

export type Icon = '✅' | '🔄' | '⬜' | '❌'

export type StepRow = {
  id: StepId
  label: string
  icon: Icon
  detail: string
}

export type PlanRow = {
  n: number
  title: string
  brief: string
  icon: Icon
  /** Guessed from observed file edits, not written by a skill. */
  inferred: boolean
}

export type CriteriaView = {
  total: number
  counts: Record<CriterionState, number>
  /** Every criterion not yet met, failed first, in scratchpad order within a state. */
  pending: Criterion[]
}

export type View = {
  key: string | null
  title: string
  mode: Mode | null
  branch: string | null
  steps: StepRow[]
  planNoun: 'steps' | 'cycles'
  plan: PlanRow[]
  criteria: CriteriaView
  findings: Finding[]
  next: string | null
  /** The step being worked or next up; null once released. */
  currentId: StepId | null
  /** Plan progress while building (` ~3/5`, `~` when guessed); else empty. */
  progress: string
}

const BUILD_STEPS: readonly StepId[] = ['implement', 'implement-green']

// Not-met states, worst first.
export const CRITERION_ORDER: readonly CriterionState[] = ['failed', 'partly', 'unverified', 'open']

const criteriaView = (list: readonly Criterion[]): CriteriaView => {
  const counts: Record<CriterionState, number> = { open: 0, met: 0, unverified: 0, failed: 0, partly: 0 }
  for (const c of list) counts[c.state] += 1

  return {
    total: list.length,
    counts,
    pending: CRITERION_ORDER.flatMap(state => list.filter(c => c.state === state)),
  }
}

const norm = (p: string): string => p.replace(/^\.\//, '')

const planRows = (snap: Snapshot, edits: ReadonlySet<string>): PlanRow[] => {
  const items = [...snap.plan].sort((a, b) => a.n - b.n)
  // What a skill wrote always wins over what the edits suggest.
  if (snap.written) {
    const { done, blocked, completed } = snap.written
    // A listed status names its steps; a bare count ticks the first ones.
    let left = done
    return items.map(({ n, title, brief }) => {
      if (blocked.includes(n)) return { n, title, brief, icon: '❌', inferred: false }
      const isDone = completed ? completed.includes(n) : left > 0
      if (!completed && isDone) left -= 1
      return { n, title, brief, icon: isDone ? '✅' : '⬜', inferred: false }
    })
  }
  return items.map(({ n, title, brief, files }) => {
    const touched = files.filter(f => edits.has(norm(f))).length
    const icon: Icon = touched === 0 ? '⬜' : touched === files.length ? '✅' : '🔄'
    return { n, title, brief, icon, inferred: touched > 0 }
  })
}

export const deriveView = (
  snap: Snapshot,
  editedPaths: readonly string[],
  active: StepId | null,
): View => {
  const edits = new Set(editedPaths.map(norm))
  const present = new Set(snap.present)
  // A snapshot kept from before this field lacks it.
  const partial = new Set(snap.partial ?? [])
  const rejected = snap.verdict?.startsWith('❌') ?? false

  const steps: StepRow[] = WORKFLOW_STEPS.filter(d => snap.mode === null || d.modes.includes(snap.mode)).map(d => {
    const icon: Icon =
      d.id === 'review' && present.has('review') && rejected
        ? '❌'
        : partial.has(d.id)
          ? '🔄'
          : present.has(d.id)
            ? '✅'
            : active === d.id
              ? '🔄'
              : '⬜'
    const noun = snap.mode === 'tdd' ? 'cycles' : 'steps'
    const detail =
      d.id === 'plan' && snap.plan.length > 0
        ? `${snap.plan.length} ${noun}`
        : BUILD_STEPS.includes(d.id) && snap.written
          ? `${snap.written.done}/${snap.written.total}`
          : ''
    return { id: d.id, label: d.label, icon, detail }
  })

  const plan = planRows(snap, edits)
  // A release closes the issue unless it shipped one batch (`isReleased` in parse.ts). A snapshot kept from before the field lacks it.
  const isReleased = snap.released ?? present.has('release')
  // The running skill is current even when an earlier step is partial.
  const current = isReleased
    ? undefined
    : (steps.find(s => s.id === active && s.icon === '🔄') ??
      steps.find(s => s.icon === '🔄') ??
      steps.find(s => s.icon === '⬜' || s.icon === '❌'))
  // A partial step is next to run again, unless its skill is the one running.
  const pending = isReleased
    ? undefined
    : steps.find(s => s.icon === '⬜' || (partial.has(s.id) && s.id !== active))
  const command = WORKFLOW_STEPS.find(d => d.id === pending?.id)?.command
  // Only blocked steps are left, so running the build again cannot finish it.
  const w = snap.written
  const stuck =
    pending !== undefined && BUILD_STEPS.includes(pending.id) && partial.has(pending.id) &&
    w !== null && w.blocked.length > 0 && w.done + w.blocked.length >= w.total

  let progress = ''
  if (current && BUILD_STEPS.includes(current.id) && plan.length > 0) {
    const guessed = plan.some(r => r.inferred)
    progress = ` ${guessed ? '~' : ''}${plan.filter(r => r.icon === '✅').length}/${plan.length}`
  }

  return {
    key: snap.key,
    title: snap.title,
    mode: snap.mode,
    branch: snap.branch,
    steps,
    planNoun: snap.mode === 'tdd' ? 'cycles' : 'steps',
    plan,
    // A snapshot kept from before the five markers still holds `{ done, total }`.
    criteria: criteriaView(Array.isArray(snap.criteria) ? snap.criteria : []),
    findings: snap.findings,
    currentId: current?.id ?? null,
    progress,
    next: isReleased
      ? null
      : rejected
        ? 'Review requested changes — fix them, then re-run /workflow-review'
        : stuck
          ? `${pending.label} blocked on ${pending.id === 'implement-green' ? 'cycle' : 'step'} ${w.blocked.join(', ')} — unblock, then ${command}`
          : (command ?? null),
  }
}
