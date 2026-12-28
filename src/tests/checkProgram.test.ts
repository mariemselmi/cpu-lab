import { LESSONS, sourceOf, valuesOf } from '../content/lessons'
import { transferLabel } from '../content/guide'
import { describe, expect, it } from 'vitest'
import { CHECK_LIMIT, checkProgram } from '../components/learn/checkProgram'
import { COMMANDS } from '../content/commands'
import { dryRun } from '../components/learn/dryRun'
import { COMMAND_GROUPS, OTHER_COMMANDS, RECIPES } from '../content/reference'
import { LAB_INSTRUCTIONS, COURSE_INSTRUCTIONS, D0_EQUATION, PROGRAMS, TABLE_SIGNALS, assemble, courseCompatConfig, signalText, stateBits, stateTable } from '../content/course'
import { clockCycle } from '../cpu/CPU'
import { createState } from '../cpu/registers'
import { SIG } from '../cpu/types'

const config = courseCompatConfig()
const lab = courseCompatConfig(LAB_INSTRUCTIONS)
const example = (id: string) => PROGRAMS.find((p) => p.id === id)!.source

describe('checkProgram', () => {
  it('accepts the value a program ends on, and only that one', () => {
    expect(checkProgram(example('multiply'), config, 24)).toMatchObject({ correct: true, ended: true, outputs: [24] })
    expect(checkProgram(example('multiply'), config, 25)!.correct).toBe(false)
    expect(checkProgram('LDA 14\nOUT\nLDA 15\nOUT\n14: 1\n15: 2', config, 1)!.correct).toBe(false)
  })
  it('accepts any displayed value of a program that never stops', () => {
    // Sixteen commands fill memory, so the program counter goes from 15 back to 0.
    const r = checkProgram(Array(16).fill('OUT').join('\n'), config, 0)!
    expect(r).toMatchObject({ correct: true, ended: false, cycles: CHECK_LIMIT })
    expect(checkProgram(Array(16).fill('OUT').join('\n'), config, 4)!.correct).toBe(false)
  })
  it('is never correct when nothing is displayed, and refuses invalid programs', () => {
    expect(checkProgram('LDA 14', config, 0)).toMatchObject({ correct: false, outputs: [] })
    expect(checkProgram('FOO', config, 0)).toBeNull()
  })
})

describe('the lecture', () => {
  /** Slide "State Table", copied row by row: opcode, present state, next state, then the output columns. */
  const COLUMNS = 'MI RI RO IO II AI AO EO BO BI OI CE CO'
  const SLIDE = [
    'xxxx 000 001 1000000000001', 'xxxx 001 010 0010100000000', 'xxxx 010 011 0000000000010',
    '0000 011 100 1001000000000', '0000 100 000 0010010000000',
    '0001 011 100 1001000000000', '0001 100 101 0010000001000', '0001 101 000 0000010100000',
    '0010 011 000 0000001000100',
  ]
  it('the state table is the one on the slide', () => {
    expect(TABLE_SIGNALS.join(' ')).toBe(COLUMNS)
    expect(stateTable(config).map((r) => [r.opcode, stateBits(r.step), stateBits(r.next),
      TABLE_SIGNALS.map((x) => (x !== 'BO' && r.word & SIG[x] ? 1 : 0)).join('')].join(' '))).toEqual(SLIDE)
  })
  it('the machine goes through exactly those states and signals', () => {
    let st = createState(assemble(example('add'), config).image)
    const seen: string[] = []
    for (let i = 0; i < 15; i++) { const r = clockCycle(st, { config, control: { source: 'auto' } }); seen.push(signalText(r.evaluation.word)); st = r.state }
    expect(seen).toEqual([
      'CO, MI', 'RO, II', 'CE', 'IO, MI', 'RO, AI',
      'CO, MI', 'RO, II', 'CE', 'IO, MI', 'RO, BI', 'EO, AI',
      'CO, MI', 'RO, II', 'CE', 'AO, OI',
    ])
    expect(st).toMatchObject({ a: 44, b: 14, out: 44, pc: 3, microstep: 0 })
  })
  it('the D0 equation of the slide gives the next Q0 of every row', () => {
    for (const r of stateTable(config)) {
      const [q2, q1, q0] = [...stateBits(r.step)].map(Number)
      const [s3, s2, s1, s0] = [...r.opcode].map((x) => (x === '1' ? 1 : 0))
      const terms = D0_EQUATION.replace('D0 = ', '').split(' + ').map((t) => t.split(' ').every((f) => {
        const v = { Q2: q2, Q1: q1, Q0: q0, S3: s3, S2: s2, S1: s1, S0: s0 }[f.replace('′', '')]!
        return f.includes('′') ? v === 0 : v === 1
      }))
      expect(terms.some(Boolean) ? 1 : 0, JSON.stringify(r)).toBe(r.next & 1)
    }
  })
  it('has the three commands with their opcodes, and the program in memory is the one on the slide', () => {
    expect(COURSE_INSTRUCTIONS.map((d) => [d.mnemonic, d.opcode])).toEqual([['LDA', 0], ['ADD', 1], ['OUT', 2]])
    expect(COMMANDS.map((c) => c.mnemonic)).toEqual(['LDA', 'ADD', 'OUT'])
    const { image } = assemble(example('add'), config)
    expect([0, 1, 2, 14, 15].map((a) => image[a])).toEqual([0b0000_1110, 0b0001_1111, 0b0010_0000, 0b0001_1110, 0b0000_1110])
  })
  it('refuses commands and notation outside the lecture, and says what to write instead', () => {
    for (const line of ['HLT', 'SUB 3', 'STA 3', 'LDI 3', 'JMP 3', 'JC 3', 'JZ 3', 'NOP', 'x: JC 3', '.org 14', '.byte 28', 'x: .byte 28']) {
      const asm = assemble(`OUT\n${line}`, config)
      expect(asm.ok, line).toBe(false)
      expect(asm.errors, line).toHaveLength(1)
      expect(asm.errors[0]).toMatchObject({ line: 2, message: expect.stringContaining('There is no') })
    }
    expect(assemble('OUT ; HLT JC .byte', config).ok).toBe(true)
  })
  it('ready-made programs show the right values', () => {
    const outputs = Object.fromEntries(PROGRAMS.map((p) => [p.id, checkProgram(p.source, lab, 0)!.outputs]))
    const { loop, fibonacci, turns, downloop, doubleloop, ...ending } = outputs
    expect(ending).toEqual({
      show: [42], add: [44], add3: [60], multiply: [24], each: [5, 10, 15], sub: [16], addsub: [30], down: [10, 8, 6, 4],
      double: [3, 6, 12, 24], perimeter: [26], swap: [7, 3], store: [7], addi: [27], skip: [30],
    })
    expect(turns.slice(0, 4)).toEqual([10, 99, 10, 99])
    expect(downloop.slice(0, 4)).toEqual([100, 90, 80, 70])
    expect(doubleloop.slice(0, 9)).toEqual([1, 2, 4, 8, 16, 32, 64, 128, 0])
    expect(loop.slice(0, 4)).toEqual([5, 10, 15, 20])
    expect(fibonacci.slice(0, 7)).toEqual([1, 2, 3, 5, 8, 13, 21])
  })
  it('programs listed under LDA, ADD, OUT need only its three commands', () => {
    for (const l of LESSONS.filter((l) => l.group.startsWith('LDA'))) expect(assemble(sourceOf(l), config).ok, l.id).toBe(true)
    for (const l of LESSONS.filter((l) => !l.group.startsWith('LDA'))) expect(assemble(sourceOf(l), config).ok, l.id).toBe(false)
  })
  it('a program follows its number boxes, up to their limits, and the boxes follow the code', () => {
    for (const l of LESSONS) {
      const low = l.fields.map((f) => f.min), high = l.fields.map((f) => f.max)
      for (const v of [low, high, l.fields.map((f) => f.value), l.fields.map((f, i) => Math.min(f.max, 7 + i))]) {
        const source = l.build(v)
        expect(valuesOf(l, source), source).toEqual(v)
        const result = checkProgram(source, lab, 0)!
        expect(result.ended, source).toBe(l.answer !== undefined)
        if (l.answer) expect(result.outputs[result.outputs.length - 1], source).toBe(l.answer(v) & 255)
      }
      expect(valuesOf(l, sourceOf(l).replace('OUT', 'ADD 3'))).toBeNull()
    }
    const add = LESSONS.find((l) => l.id === 'add')!
    expect(valuesOf(add, sourceOf(add).replace('14: 30', '14: 31'))).toEqual([31, 14])
  })
  it('tracks fetch, count and execution directly from the evaluated bus', () => {
    let st = createState(assemble(example('add'), config).image)
    const labels = []
    for (let i = 0; i < 15; i++) {
      const r = clockCycle(st, { config, control: { source: 'auto' } })
      labels.push(transferLabel(st, r.evaluation, config))
      st = r.state
    }
    expect(labels[0]).toContain('PC → MAR')
    expect(labels[1]).toContain('RAM[0] → IR')
    expect(labels[2]).toContain('0 → 1')
    expect(labels[10]).toContain('44')
    expect(labels).not.toContain('Bus idle')
  })
  it('stores a difference and jumps over a load', () => {
    const source = 'LDI 9\nSUB 15\nSTA 14\nJMP 5\nLDI 0\nLDA 14\nOUT\n15: 2'
    expect(checkProgram(source, lab, 7)).toMatchObject({ ended: true, outputs: [7] })
  })
})

describe('the Reference page', () => {
  const guides = COMMAND_GROUPS.flatMap((g) => g.commands)
  it('explains every command once, with a program that uses it and a ready-made one to run', () => {
    expect(guides.map((c) => c.mnemonic).sort()).toEqual(LAB_INSTRUCTIONS.map((d) => d.mnemonic).sort())
    for (const c of guides) {
      expect(c.code.some((l) => l.startsWith(c.mnemonic)), c.mnemonic).toBe(true)
      expect(example(c.lesson), c.mnemonic).toMatch(new RegExp(`^${c.mnemonic}\\b`, 'm'))
    }
  })
  it('gives recipes that do what they say', () => {
    const run = (goal: string, before: string[], after: string[], data: string) =>
      dryRun([...before, ...RECIPES.find((r) => r.goal === goal)!.code, ...after, data].join('\n'), lab)!.outputs
    expect(run('Set A to 0', ['LDI 9'], ['OUT'], '')).toEqual([0])
    expect(run('Copy a number', [], ['LDI 0', 'LDA 15', 'OUT', 'LDA 14', 'OUT'], '14: 77')).toEqual([77, 77])
    expect(run('Double A', ['LDI 9'], ['OUT'], '')).toEqual([18])
    expect(run('Multiply by 3', [], ['OUT'], '14: 20')).toEqual([60])
    expect(run('Add 1 to a number in memory', [], ['LDI 0', 'LDA 14', 'OUT'], '14: 41')).toEqual([42])
    expect(RECIPES).toHaveLength(5)
  })
  it('lists as other commands only ones that do not exist here', () => {
    const own = new Set(LAB_INSTRUCTIONS.map((d) => d.mnemonic))
    for (const name of OTHER_COMMANDS.flatMap((c) => c.names.split(', '))) expect(own.has(name), name).toBe(false)
  })
})
