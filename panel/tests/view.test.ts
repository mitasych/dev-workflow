import { describe, expect, test } from 'claude-code/testing'

import { parseScratchpad } from '../parse'
import { deriveView } from '../view'
import dw2 from './fixtures/dw2'
import mid from './fixtures/mid'
import tdd from './fixtures/tdd'

const icons = (v: ReturnType<typeof deriveView>) => v.steps.map(s => `${s.icon} ${s.id}`)

describe('deriveView', () => {
  test('Regular mode lists the Regular path only', () => {
    const v = deriveView(parseScratchpad(mid), [], null)

    expect(v.steps.map(s => s.id)).toEqual(['clarify', 'plan', 'implement', 'test', 'review', 'document', 'release'])
  })

  test('TDD mode lists the TDD path only', () => {
    const v = deriveView(parseScratchpad(tdd), [], null)

    expect(v.steps.map(s => s.id)).toEqual([
      'clarify', 'plan', 'test-red', 'implement-green', 'refactor', 'review', 'document', 'release',
    ])
    expect(v.planNoun).toBe('cycles')
  })

  test('an unplanned issue shows both paths', () => {
    const v = deriveView(parseScratchpad('# Issue: x\n**Source**: AB-1\n'), [], null)
    const ids = v.steps.map(s => s.id)

    expect(ids).toContain('implement')
    expect(ids).toContain('implement-green')
    expect(new Set(ids).size).toBe(ids.length)
  })

  test('marks written sections done, the active skill in progress, the rest pending', () => {
    const v = deriveView(parseScratchpad(mid), [], 'implement')

    expect(icons(v).slice(0, 4)).toEqual(['✅ clarify', '✅ plan', '🔄 implement', '⬜ test'])
    expect(v.steps[1]?.detail).toBe('3 steps')
    expect(v.next).toBe('/workflow-test')
  })

  test('an active skill whose section already exists stays done', () => {
    const v = deriveView(parseScratchpad(dw2), [], 'plan')

    expect(v.steps.find(s => s.id === 'plan')?.icon).toBe('✅')
  })

  test('infers plan progress from edited files, flagged as guesses', () => {
    const v = deriveView(parseScratchpad(mid), ['src/router.ts', 'src/pages/Settings.tsx'], 'implement')

    expect(v.plan.map(r => `${r.icon}${r.inferred ? '~' : ''}`)).toEqual(['✅~', '🔄~', '⬜'])
    expect([v.currentId, v.progress]).toEqual(['implement', ' ~1/3'])
  })

  test('written progress overrides inference', () => {
    const md = `${mid}\n## Implementation Status\n\n**Steps completed**: 1 of 3\n**Blocked steps**: 2\n`
    const v = deriveView(parseScratchpad(md), ['src/Menu.tsx'], null)

    expect(v.plan.map(r => `${r.icon}${r.inferred ? '~' : ''}`)).toEqual(['✅', '❌', '⬜'])
  })

  test('digits in a blocked-step note do not block other steps', () => {
    const md = `${mid}\n## Implementation Status\n\n**Steps completed**: 1 of 3\n**Blocked steps**: 2 (waiting on k3d since 2026-10-23)\n`
    const v = deriveView(parseScratchpad(md), [], null)

    expect(v.plan.map(r => r.icon)).toEqual(['✅', '❌', '⬜'])
  })

  test('a blocked step with a dated note leaves the rest of a 14-step plan unshifted', () => {
    const steps = Array.from({ length: 14 }, (_, i) => `### Step ${i + 1}: s${i + 1}\n- **Action**: Do ${i + 1}.\n- **Files**: \`src/f${i + 1}.ts\` — modify\n`)
    const status = '**Steps completed**: 10 of 14\n**Blocked steps**: 10 (k3d functional check — Maxwell silent since 2026-10-23)\n'
    const md = `# Issue: x\n\n## Implementation Plan\n\n**Mode**: Regular\n\n${steps.join('\n')}\n## Implementation Status\n\n${status}`
    const v = deriveView(parseScratchpad(md), [], null)

    expect(v.plan.map(r => r.icon)).toEqual([...Array(9).fill('✅'), '❌', '✅', '⬜', '⬜', '⬜'])
  })

  test('a leading ./ on a file does not hide an edit', () => {
    const md = mid.replace('`src/router.ts`', '`./src/router.ts`')
    const v = deriveView(parseScratchpad(md), ['src/router.ts'], null)

    expect(v.plan[0]?.icon).toBe('✅')
  })

  test('confirmed TDD progress counts cycles', () => {
    const v = deriveView(parseScratchpad(tdd), [], null)

    expect(v.plan.map(r => r.icon)).toEqual(['✅', '✅', '❌'])
    expect(v.steps.find(s => s.id === 'implement-green')?.detail).toBe('2/3')
  })

  test('an unanswered rejection marks Review ❌ and says what to do', () => {
    const md = `${mid}\n## Code Review\n\n**Verdict**: ❌ Request changes\n`
    const v = deriveView(parseScratchpad(md), [], null)

    expect(v.steps.find(s => s.id === 'review')?.icon).toBe('❌')
    expect(v.next).toContain('re-run /workflow-review')
  })

  test('a release closes the issue even with skipped steps', () => {
    const v = deriveView(parseScratchpad(dw2), [], null)

    expect(v.steps.find(s => s.id === 'test')?.icon).toBe('⬜')
    expect(v.criteria.total).toBe(8)
    expect(v.criteria.counts.open).toBe(8)
    expect(v.currentId).toBeNull()
    expect(v.next).toBeNull()
  })

  test('the current step is the first pending one, with plan progress while building', () => {
    const v = deriveView(parseScratchpad(mid), [], null)

    expect([v.currentId, v.progress]).toEqual(['implement', ' 0/3'])
  })

  describe('partial runs', () => {
    const status = (done: number, extra = '', total = 3) =>
      `\n## Implementation Status\n\n**Steps completed**: ${done} of ${total}\n**Blocked steps**: none${extra}\n`
    const row = (v: ReturnType<typeof deriveView>, id: string) => v.steps.find(s => s.id === id)

    test('a build short of its total is in progress, with the count and a next step that continues it', () => {
      const v = deriveView(parseScratchpad(mid + status(1)), [], null)

      expect([row(v, 'implement')?.icon, row(v, 'implement')?.detail]).toEqual(['🔄', '1/3'])
      expect([v.currentId, v.next]).toEqual(['implement', '/workflow-implement'])
    })

    test('a complete build is done', () => {
      const v = deriveView(parseScratchpad(mid + status(3)), [], null)

      expect(row(v, 'implement')?.icon).toBe('✅')
      expect(v.next).toBe('/workflow-test')
    })

    test('a later, complete status turns a partial build done', () => {
      const v = deriveView(parseScratchpad(mid + status(1) + status(3)), [], null)

      expect(row(v, 'implement')?.icon).toBe('✅')
    })

    test('a blocked step keeps the build in progress and its row ❌', () => {
      const md = `${mid}\n## Implementation Status\n\n**Steps completed**: 2 of 3\n**Blocked steps**: 3\n`
      const v = deriveView(parseScratchpad(md), [], null)

      expect([row(v, 'implement')?.icon, row(v, 'implement')?.detail]).toEqual(['🔄', '2/3'])
      expect(v.plan.map(r => r.icon)).toEqual(['✅', '✅', '❌'])
    })

    test('with only blocked steps left, Next names them instead of continuing', () => {
      const status2 = (done: number, blocked: string) =>
        `\n## Implementation Status\n\n**Steps completed**: ${done} of 3\n**Blocked steps**: ${blocked}\n`
      const stuck = deriveView(parseScratchpad(mid + status2(1, '2, 3')), [], null)
      const open = deriveView(parseScratchpad(mid + status2(1, '3')), [], null)

      expect(stuck.next).toBe('Implement blocked on step 2, 3 — unblock, then /workflow-implement')
      expect(open.next).toBe('/workflow-implement')
    })

    test('a Test and a Review written on an incomplete build are in progress', () => {
      const md = `${mid + status(1)}\n## Test Status\n\nok\n\n## Code Review\n\n**Verdict**: ✅ Approve\n`
      const v = deriveView(parseScratchpad(md), [], null)

      expect(icons(v).slice(2, 5)).toEqual(['🔄 implement', '🔄 test', '🔄 review'])
      expect(v.next).toBe('/workflow-implement')
    })

    test('a build written after a Test makes it stale until it is run again', () => {
      const md = `${mid + status(3)}\n## Test Status\n\nok\n${status(3)}`
      const v = deriveView(parseScratchpad(md), [], null)

      expect([row(v, 'implement')?.icon, row(v, 'test')?.icon]).toEqual(['✅', '🔄'])
      expect(v.next).toBe('/workflow-test')
    })

    test('a Test written after the build is done', () => {
      const v = deriveView(parseScratchpad(`${mid + status(3)}\n## Test Status\n\nok\n`), [], null)

      expect(row(v, 'test')?.icon).toBe('✅')
    })

    test('a status with no readable count leaves the build done', () => {
      const v = deriveView(parseScratchpad(`${mid}\n## Implementation Status\n\n**Completed**: today\n`), [], null)

      expect(row(v, 'implement')?.icon).toBe('✅')
    })

    test('TDD: Implement (Green) is in progress, Test (Red) stays done', () => {
      const v = deriveView(parseScratchpad(tdd), [], null)

      expect([row(v, 'test-red')?.icon, row(v, 'implement-green')?.icon]).toEqual(['✅', '🔄'])
      expect(v.next).toBe('Implement (Green) blocked on cycle 3 — unblock, then /workflow-implement-green')
    })

    const release = '\n## Release\n\n**Version**: none\n'

    test('a release closes the issue when the steps left are blocked (DW-6)', () => {
      const md = `${mid}\n## Implementation Status\n\n**Steps completed**: 1 of 3\n**Blocked steps**: 2, 3\n${release}`
      const v = deriveView(parseScratchpad(md), [], null)

      expect(row(v, 'implement')?.icon).toBe('🔄')
      expect([v.currentId, v.next]).toEqual([null, null])
    })

    test('a release of one batch leaves the issue open while steps are unstarted (DW-22)', () => {
      const idle = deriveView(parseScratchpad(mid + status(1) + release), [], null)
      const running = deriveView(parseScratchpad(mid + status(1) + release), [], 'implement')

      expect([idle.currentId, idle.progress, idle.next]).toEqual(['implement', ' 1/3', '/workflow-implement'])
      expect([running.currentId, running.next]).toEqual(['implement', '/workflow-test'])
    })

    test('a release with no build section closes the issue (DW-22)', () => {
      const v = deriveView(parseScratchpad(mid + release), [], null)

      expect([v.currentId, v.next]).toEqual([null, null])
    })

    test('a release over a build with no readable count closes the issue (DW-22)', () => {
      const md = `${mid}\n## Implementation Status\n\n**Steps completed**: some\n${release}`
      const v = deriveView(parseScratchpad(md), [], null)

      expect([v.currentId, v.next]).toEqual([null, null])
    })

    test('TDD: a release of one batch leaves Implement (Green) current while it runs (DW-22)', () => {
      const head = tdd.slice(0, tdd.indexOf('## Implement Green Status'))
      const green = '## Implement Green Status\n\n**Cycles completed**: 1 (1 of 3)\n**Blocked steps**: none\n'
      const md = head + green + release
      const idle = deriveView(parseScratchpad(md), [], null)
      const running = deriveView(parseScratchpad(md), [], 'implement-green')

      expect([idle.currentId, idle.next]).toEqual(['implement-green', '/workflow-implement-green'])
      expect(running.currentId).toBe('implement-green')
    })

    test('a snapshot kept from before the field lets any release close the issue (DW-22)', () => {
      const snap = parseScratchpad(mid + status(1) + release)
      const { released: _, ...old } = snap
      const v = deriveView(old as typeof snap, [], null)

      expect([v.currentId, v.next]).toEqual([null, null])
    })

    test('fixes and docs written after a release do not reopen the issue (DW-22)', () => {
      const done = `${mid}\n## Implementation Status\n\n**Steps completed**: 1, 2, 3 (3 of 3)\n**Blocked steps**: none\n${release}`
      const after = `${done}\n## Review Fixes\n\nW1 fixed\n\n## Documentation Status\n\nok\n`
      const v = deriveView(parseScratchpad(after), [], null)

      expect([v.currentId, v.next]).toEqual([null, null])
    })

    test('TDD: a Test (Red) written after a release reopens the issue (DW-22)', () => {
      const head = tdd.slice(0, tdd.indexOf('## Implement Green Status'))
      const green = '## Implement Green Status\n\n**Cycles completed**: 1, 2, 3 (3 of 3)\n**Blocked steps**: none\n'
      const closed = deriveView(parseScratchpad(head + green + release), [], null)
      const reopened = deriveView(parseScratchpad(`${head + green + release}\n## Test Red Status\n\nnext batch\n`), [], null)

      expect([closed.currentId, closed.next]).toEqual([null, null])
      // A Test (Red) after a complete Green leaves Green done, so the first step not started is next.
      expect([reopened.currentId, reopened.next]).toEqual(['refactor', '/workflow-refactor'])
    })

    test('work written after a release reopens the issue, a complete build included (DW-22)', () => {
      const v = deriveView(parseScratchpad(mid + status(1) + release + status(3)), [], null)

      expect([row(v, 'implement')?.icon, row(v, 'test')?.icon, row(v, 'release')?.icon]).toEqual(['✅', '⬜', '✅'])
      expect([v.currentId, v.next]).toEqual(['test', '/workflow-test'])
    })

    test('a rejected review stays ❌ on a partial build', () => {
      const md = `${mid + status(1)}\n## Code Review\n\n**Verdict**: ❌ Request changes\n`
      const v = deriveView(parseScratchpad(md), [], null)

      expect(row(v, 'review')?.icon).toBe('❌')
      expect(v.next).toContain('re-run /workflow-review')
    })

    test('the running skill stays current when an earlier step is partial', () => {
      const md = `${mid + status(3)}\n## Test Status\n\nok\n${status(3)}`
      const v = deriveView(parseScratchpad(md), [], 'review')

      expect([row(v, 'test')?.icon, row(v, 'review')?.icon]).toEqual(['🔄', '🔄'])
      expect([v.currentId, v.next]).toEqual(['review', '/workflow-test'])
    })

    test('the running skill is not its own next step', () => {
      const v = deriveView(parseScratchpad(mid + status(1)), [], 'implement')

      expect(v.next).toBe('/workflow-test')
    })

    test('a snapshot kept from before the field renders as it did', () => {
      const old = parseScratchpad(mid + status(1)) as Partial<ReturnType<typeof parseScratchpad>>
      delete old.partial
      const v = deriveView(old as Parameters<typeof deriveView>[0], [], null)

      expect(row(v, 'implement')?.icon).toBe('✅')
    })
  })

  describe('step lists', () => {
    const plan = (n: number) =>
      Array.from({ length: n }, (_, i) => `### Step ${i + 1}: s${i + 1}\n- **Action**: Do ${i + 1}.\n- **Files**: \`src/f${i + 1}.ts\` — modify\n`)
    const head = (n: number) => `# Issue: x\n\n## Implementation Plan\n\n**Mode**: Regular\n\n${plan(n).join('\n')}`
    const status = (list: string, blocked = 'none') =>
      `\n## Implementation Status\n\n**Steps completed**: ${list}\n**Blocked steps**: ${blocked}\n`
    const ten = (md: string) => deriveView(parseScratchpad(head(10) + md), [], null)
    const rows = (v: ReturnType<typeof deriveView>) => v.plan.map(r => r.icon).join('')
    const impl = (v: ReturnType<typeof deriveView>) => v.steps.find(s => s.id === 'implement')

    test('runs of 1-4, then 5-6, then 7, each rewriting the section, add up to 7/10', () => {
      const first = ten(status('1, 2, 3, 4 (4 of 10)'))
      const second = ten(status('1, 2, 3, 4, 5, 6 (6 of 10)'))
      const third = ten(status('1, 2, 3, 4, 5, 6, 7 (7 of 10)'))

      expect(impl(first)?.detail).toBe('4/10')
      expect(impl(second)?.detail).toBe('6/10')
      expect([impl(third)?.detail, impl(third)?.icon, rows(third)]).toEqual(['7/10', '🔄', '✅✅✅✅✅✅✅⬜⬜⬜'])
    })

    test('a lone step 5 ticks step 5, not step 1', () => {
      const v = ten(status('5 (1 of 10)'))

      expect([impl(v)?.icon, impl(v)?.detail, rows(v)]).toEqual(['🔄', '1/10', '⬜⬜⬜⬜✅⬜⬜⬜⬜⬜'])
    })

    test('steps that are not next to each other keep their gap', () => {
      const v = ten(status('1, 2, 3, 4, 6 (5 of 10)'))

      expect([impl(v)?.detail, rows(v)]).toEqual(['5/10', '✅✅✅✅⬜✅⬜⬜⬜⬜'])
    })

    test('a count with no list still ticks the first steps', () => {
      expect(rows(ten(status('4 of 10')))).toBe('✅✅✅✅⬜⬜⬜⬜⬜⬜')
    })

    test('the plan gives the total, so a run-sized Y does not read as complete', () => {
      const v = ten(status('1, 2, 3, 4 (4 of 4)'))

      expect([impl(v)?.icon, impl(v)?.detail]).toEqual(['🔄', '4/10'])
    })

    test('a list with no plan takes its total from Y', () => {
      const v = deriveView(parseScratchpad(`# Issue: x\n${status('1, 2 (2 of 5)')}`), [], null)

      expect(impl(v)?.detail).toBe('2/5')
    })

    test('a step listed as done and as blocked counts as done', () => {
      const v = ten(status('1, 2, 3 (3 of 10)', '3'))

      expect(rows(v)).toBe('✅✅✅⬜⬜⬜⬜⬜⬜⬜')
    })

    test('the list wins over a count that disagrees', () => {
      expect(impl(ten(status('1, 2, 3 (4 of 10)')))?.detail).toBe('3/10')
    })

    test('a list of every step with none blocked completes the build', () => {
      const v = ten(status('1, 2, 3, 4, 5, 6, 7, 8, 9, 10 (10 of 10)'))

      expect([impl(v)?.icon, impl(v)?.detail]).toEqual(['✅', '10/10'])
      expect(v.next).toBe('/workflow-test')
    })

    test('an empty list is zero done; duplicates and steps outside the plan are ignored', () => {
      expect(impl(ten(status('none (0 of 10)')))?.detail).toBe('0/10')
      expect(impl(ten(status('2, 2, 11, 3 (4 of 10)')))?.detail).toBe('2/10')
    })

    test('a list that cannot be read falls back to the count', () => {
      expect(rows(ten(status('first, second (2 of 10)')))).toBe('✅✅⬜⬜⬜⬜⬜⬜⬜⬜')
      expect(rows(ten(status('1-4 (4 of 10)')))).toBe('✅✅✅✅⬜⬜⬜⬜⬜⬜')
    })

    test('TDD cycles: a listed cycle and a blocked one', () => {
      const md = `${tdd.slice(0, tdd.indexOf('## Implement Green Status'))}## Implement Green Status\n\n**Cycles completed**: 1 (1 of 3)\n**Blocked steps**: 3\n`
      const v = deriveView(parseScratchpad(md), [], null)

      expect(v.plan.map(r => r.icon)).toEqual(['✅', '⬜', '❌'])
      expect(v.steps.find(s => s.id === 'implement-green')?.detail).toBe('1/3')
    })

    test('TDD: cycles 1 and 3 listed with cycle 2 blocked', () => {
      const md = `${tdd.slice(0, tdd.indexOf('## Implement Green Status'))}## Implement Green Status\n\n**Cycles completed**: 1, 3 (2 of 3)\n**Blocked steps**: 2\n`
      const v = deriveView(parseScratchpad(md), [], null)
      const green = v.steps.find(s => s.id === 'implement-green')

      expect(v.plan.map(r => r.icon)).toEqual(['✅', '❌', '✅'])
      expect([green?.icon, green?.detail]).toEqual(['🔄', '2/3'])
      expect(v.next).toBe('Implement (Green) blocked on cycle 2 — unblock, then /workflow-implement-green')
    })

    test('the band count follows the listed steps', () => {
      expect(ten(status('5, 6 (2 of 10)')).progress).toBe(' 2/10')
    })

    test('a rewritten status placed after a Test makes that Test stale', () => {
      const all = '1, 2, 3, 4, 5, 6, 7, 8, 9, 10 (10 of 10)'
      const v = ten(`${status(all)}\n## Test Status\n\nok\n${status(all)}`)

      expect(v.steps.find(s => s.id === 'test')?.icon).toBe('🔄')
    })

    test('a snapshot kept from before the list renders by count', () => {
      const old = parseScratchpad(head(10) + status('5 (1 of 10)'))
      delete old.written?.completed
      const v = deriveView(old, [], null)

      expect(rows(v)).toBe('✅⬜⬜⬜⬜⬜⬜⬜⬜⬜')
    })
  })

  test('lists the criteria not met, worst first and in scratchpad order within a state', () => {
    const md = [
      '# Issue: x',
      '## Acceptance Criteria',
      '- [ ] open one',
      '- [x] met one',
      '- [?] unverified one',
      '- [!] failed one',
      '- [~] partly one',
      '- [!] failed two',
      '',
    ].join('\n')
    const v = deriveView(parseScratchpad(md), [], null)

    expect(v.criteria.total).toBe(6)
    expect(v.criteria.counts).toEqual({ open: 1, met: 1, unverified: 1, failed: 2, partly: 1 })
    expect(v.criteria.pending.map(c => c.text)).toEqual([
      'failed one',
      'failed two',
      'partly one',
      'unverified one',
      'open one',
    ])
  })

  test('nothing is pending once every criterion is met, and a pre-marker snapshot is empty', () => {
    const done = deriveView(parseScratchpad('# Issue: x\n## Acceptance Criteria\n- [x] a\n- [x] b\n'), [], null)

    expect(done.criteria.pending).toEqual([])
    expect(done.criteria.counts.met).toBe(2)

    const old = { ...parseScratchpad(mid), criteria: { done: 1, total: 3 } } as unknown as Parameters<typeof deriveView>[0]

    expect(deriveView(old, [], null).criteria.total).toBe(0)
  })
})
