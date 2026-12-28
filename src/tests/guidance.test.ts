import { describe, expect, it } from 'vitest'
import { dryRun, testTask } from '../components/learn/dryRun'
import { LAB_INSTRUCTIONS, assemble, courseCompatConfig } from '../content/course'
import { guideStep } from '../content/guide'
import { LESSONS, sourceOf } from '../content/lessons'
import { TASKS, taskStart } from '../content/tasks'
import { clockCycle } from '../cpu/CPU'
import { createState } from '../cpu/registers'

const config = courseCompatConfig(LAB_INSTRUCTIONS)
const ANSWERS: Record<string, string> = {
  'task-show': 'LDA 14\nOUT', 'task-add': 'LDA 15\nADD 14\nOUT', 'task-triple': 'LDA 15\nADD 15\nADD 15\nOUT', 'task-both': 'LDA 14\nOUT\nADD 15\nOUT',
  'task-mix': 'LDA 14\nADD 14\nADD 15\nOUT', 'task-twice': 'LDA 14\nADD 15\nSTA 13\nADD 13\nOUT',
  'task-sum3': 'LDA 13\nADD 14\nADD 15\nOUT', 'task-diff': 'LDA 14\nSUB 15\nOUT', 'task-change': 'LDA 15\nSUB 13\nSUB 14\nOUT',
  'task-eight': 'LDA 15\nADD 15\nSTA 14\nADD 14\nSTA 14\nADD 14\nOUT', 'task-plus10': 'LDI 10\nADD 15\nOUT', 'task-count': 'ADD 15\nOUT\nJMP 0',
}
const passes = (id: string, code: string) => {
  const task = TASKS.find((t) => t.id === id)!
  const r = testTask(task, code + taskStart(task), config)
  return 'tests' in r && r.tests.every((t) => t.ok)
}

describe('guidance', () => {
  it('explains every cycle of every ready-made program', () => {
    for (const l of LESSONS) {
      let s = createState(assemble(sourceOf(l), config).image)
      for (let i = 0; i < 60; i++) {
        const r = clockCycle(s, { config, control: { source: 'auto' } })
        expect(guideStep(s, r.evaluation.word, config), `${l.id} cycle ${i + 1}`).not.toBeNull()
        s = r.state
      }
    }
  })
  it('every exercise accepts a right program and refuses the others', () => {
    for (const task of TASKS) {
      expect(passes(task.id, ANSWERS[task.id]), task.id).toBe(true)
      // Only exercises with the same numbers: adding an empty address changes nothing.
      for (const other of TASKS) if (other !== task && other.at.join() === task.at.join()) expect(passes(task.id, ANSWERS[other.id]), `${other.id} for ${task.id}`).toBe(false)
      expect(testTask(task, taskStart(task), config)).toEqual({ problem: 'There is no command yet.' })
    }
    // Six right values, but it stops; and eight times the long way.
    expect(passes('task-count', 'ADD 15\nOUT\n'.repeat(6))).toBe(false)
    expect(passes('task-count', 'ADD 15\nSTA 14\nOUT\nJMP 0')).toBe(true)
    expect(testTask(TASKS.find((x) => x.id === 'task-eight')!, 'LDA 15\n' + 'ADD 15\n'.repeat(7) + 'OUT\n15: 3', config)).toEqual({ problem: 'Your program has 9 commands. Use at most 7.' })
    // Right for the numbers in the code only: LDI cannot stand in for the addition.
    expect(passes('task-show', 'LDI 14\nADD 14\nOUT')).toBe(false)
  })
  it('says what each command did, and warns about the usual mistakes', () => {
    const run = (s: string) => dryRun(s, config)!
    expect(run('LDA 14\nADD 15\nOUT\n14: 30\n15: 14')).toMatchObject({
      rows: [{ code: 'LDA 14', effect: 'A = 30' }, { code: 'ADD 15', effect: 'A = 30 + 14 = 44' }, { code: 'OUT', effect: 'shows 44' }], warnings: [], outputs: [44], ended: true,
    })
    expect(run('LDA 14\nOUT').warnings[0]).toContain('nothing is there')
    expect(run('LDA 0\nOUT').warnings[0]).toContain('holds a command')
    expect(run('LDA 14\n14: 1').warnings[0]).toContain('Add OUT')
    expect(run('LDI 3\nSTA 13\nLDA 13\nOUT').warnings).toEqual([])
    expect(run('OUT\nJMP 0').ended).toBe(false)
    expect(run('').rows).toEqual([])
    expect(dryRun('FOO', config)).toBeNull()
  })
})
