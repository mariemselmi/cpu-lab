import { LESSONS, sourceOf, valuesOf } from '../content/lessons'
import { guideStep } from '../content/guide'
import { describe, expect, it } from 'vitest'
import { CHECK_LIMIT, checkProgram } from '../components/learn/checkProgram'
import { COMMANDS } from '../content/commands'
import { EDGES } from '../components/learn/StateDiagram'
import { COURSE_INSTRUCTIONS, D0_EQUATION, PROGRAMS, TABLE_SIGNALS, assemble, courseCompatConfig, signalText, stateBits, stateTable } from '../content/course'
import { clockCycle } from '../cpu/CPU'
import { createState } from '../cpu/registers'
import { SIG } from '../cpu/types'
import { EXERCISES } from '../exercises/exercises'

const config = courseCompatConfig()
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
    let st = createState(assemble(PROGRAMS[0].source, config).image)
    const seen: string[] = []
    for (let i = 0; i < 15; i++) { const r = clockCycle(st, { config, control: { source: 'auto' } }); seen.push(signalText(r.evaluation.word)); st = r.state }
    expect(seen).toEqual([
      'CO, MI', 'RO, II', 'CE', 'IO, MI', 'RO, AI',
      'CO, MI', 'RO, II', 'CE', 'IO, MI', 'RO, BI', 'EO, AI',
      'CO, MI', 'RO, II', 'CE', 'AO, OI',
    ])
    expect(st).toMatchObject({ a: 44, b: 14, out: 44, pc: 3, microstep: 0 })
  })
  it('the arrows of the state diagram are those of the state table', () => {
    const arrows = EDGES.flatMap((e) => (e.commands ?? [null]).map((c) => `${c} ${e.from}>${e.to}`)).sort()
    expect(arrows).toEqual(stateTable(config).map((r) => `${r.command} ${r.step}>${r.next}`).sort())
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
    const { image } = assemble(PROGRAMS[0].source, config)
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
    const outputs = Object.fromEntries(PROGRAMS.map((p) => [p.id, checkProgram(p.source, config, 0)!.outputs]))
    expect(outputs).toEqual({ add: [44], add3: [60], multiply: [24], each: [5, 10, 15] })
  })
  it('a program follows its number boxes, up to their limits, and the boxes follow the code', () => {
    for (const l of LESSONS) {
      const low = l.fields.map((f) => f.min), high = l.fields.map((f) => f.max)
      for (const v of [low, high, l.fields.map((f) => f.value), l.fields.map((f, i) => Math.min(f.max, 7 + i))]) {
        const source = l.build(v)
        expect(valuesOf(l, source), source).toEqual(v)
        const result = checkProgram(source, config, 0)!
        expect(result.ended, source).toBe(true)
        expect(result.outputs[result.outputs.length - 1], source).toBe(l.answer(v) & 255)
      }
      expect(valuesOf(l, sourceOf(l).replace('OUT', 'ADD 3'))).toBeNull()
    }
    expect(valuesOf(LESSONS[0], sourceOf(LESSONS[0]).replace('14: 30', '14: 31'))).toEqual([31, 14])
  })
  it('the guide has its own words for every state of every command', () => {
    const st = createState(assemble(PROGRAMS[0].source, config).image)
    for (const r of stateTable(config)) expect(guideStep(st, r.word, config), r.command + ' ' + r.step).not.toBeNull()
  })
  it('every pick in an exercise has one right option, and only offered parts are asked for', () => {
    for (const ex of EXERCISES) {
      expect(assemble(ex.setup.source!, config).ok, ex.id).toBe(true)
      for (const step of ex.steps) {
        if (step.kind === 'pick') {
          expect(ex.setup.source!.split(step.note)).toHaveLength(2)
          expect(step.options.filter((o) => !o.wrong)).toHaveLength(1)
        }
        if (step.kind === 'move') { expect(ex.senders).toContain(step.from); expect(ex.receivers).toContain(step.to) }
      }
    }
  })
})
