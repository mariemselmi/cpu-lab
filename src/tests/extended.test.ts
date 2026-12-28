import { describe, expect, it } from 'vitest'
import { CPU } from '../cpu/CPU'
import { BUILTIN_ALU_OPS, executeAlu, selectorToWord } from '../cpu/alu'
import { AluFormulaError, parseAluFormula, validateAluFormula } from '../cpu/aluExpression'
import { assemble } from '../cpu/assembler'
import { decode, instructionKey } from '../cpu/instructionSet'
import { parseByte, parseProgramFile, serializeProgram } from '../cpu/memory'
import { buildOriginalUcode, createCompatConfig, createExtendedConfig, uniformProgram, FETCH_T0, FETCH_T1 } from '../cpu/microcode'
import { EXAMPLE_PROGRAMS } from '../cpu/programs'
import { wordOf } from '../cpu/registers'
import { SIG, type AluOperationDef } from '../cpu/types'
import { explainStep } from '../cpu/explain'

const op = (id: string) => BUILTIN_ALU_OPS.find((o) => o.id === id)!

describe('extended ALU operations', () => {
  it.each([
    ['mul', 7, 6, 42, false],
    ['mul', 16, 16, 0, true],
    ['mul', 20, 13, 4, true],
    ['and', 0b1100, 0b1010, 0b1000, false],
    ['or', 0b1100, 0b1010, 0b1110, false],
    ['xor', 0b1100, 0b1010, 0b0110, false],
    ['not', 0b0000_1111, 0, 0b1111_0000, false],
    ['inc', 255, 0, 0, true],
    ['inc', 41, 0, 42, false],
    ['dec', 0, 0, 255, false],
    ['dec', 43, 0, 42, true],
    ['shl', 0b1000_0001, 0, 0b0000_0010, true],
    ['shr', 0b1000_0001, 0, 0b0100_0000, true],
    ['shr', 0b0000_0010, 0, 0b0000_0001, false],
  ])('%s(%i, %i) = %i, carry %s', (id, a, b, result, carry) => {
    const out = executeAlu(op(id), a, b)
    expect(out.result).toBe(result)
    expect(out.carry).toBe(carry)
    expect(out.zero).toBe(result === 0)
  })
})

describe('custom ALU formulas', () => {
  const custom = (formula: string): AluOperationDef => ({
    id: 'c', name: 'C', expression: formula, description: '', usesB: true, builtin: false, carryRule: '', formula,
  })

  it('evaluates bitwise and arithmetic expressions with C-like precedence', () => {
    expect(executeAlu(custom('~(A & B)'), 0b1100, 0b1010).result).toBe(0b1111_0111)
    expect(executeAlu(custom('A + B << 1'), 3, 4).result).toBe(14)
    expect(executeAlu(custom('A | B & 0x0F'), 0x80, 0xff).result).toBe(0x8f)
    expect(executeAlu(custom('(A << 1) | 1'), 5, 0).result).toBe(11)
    expect(executeAlu(custom('-A'), 1, 0).result).toBe(255)
  })

  it('carry is set when the unwrapped result leaves 0..255', () => {
    expect(executeAlu(custom('A + B + 1'), 200, 100)).toMatchObject({ result: 45, carry: true })
    expect(executeAlu(custom('A - B'), 3, 5)).toMatchObject({ result: 254, carry: true })
    expect(executeAlu(custom('A - B'), 5, 3)).toMatchObject({ result: 2, carry: false })
  })

  it('rejects anything outside the grammar', () => {
    for (const bad of ['', 'A +', 'alert(1)', 'A * B', 'A; B', 'window', 'A + C', '(A', '300', 'A.constructor', '0x1G']) {
      expect(validateAluFormula(bad), bad).not.toBeNull()
    }
    expect(() => parseAluFormula('A'.padEnd(200, '+A'))).toThrow(AluFormulaError)
  })
})

describe('extended mode', () => {
  const ext = createExtendedConfig()

  it('keeps the original instructions and their microcode unchanged', () => {
    const compat = createCompatConfig()
    for (const def of compat.instructions) {
      const key = instructionKey(def)
      expect(ext.microcode[key], def.mnemonic).toEqual(compat.microcode[key])
    }
  })

  it('compatibility microcode equals the published ROM contents', () => {
    const compat = createCompatConfig()
    const ucode = buildOriginalUcode()
    for (let f = 0; f < 4; f++) {
      for (let opc = 0; opc < 16; opc++) {
        expect(compat.microcode[`op:${opc}`][f]).toEqual(ucode[f][opc])
      }
    }
    // Spot checks against the sketch.
    expect(ucode[0][2][4]).toBe(SIG.EO | SIG.AI | SIG.FI)
    expect(ucode[0][7][2]).toBe(0)
    expect(ucode[1][7][2]).toBe(SIG.IO | SIG.J)
    expect(ucode[2][8][2]).toBe(SIG.IO | SIG.J)
    expect(ucode[1][8][2]).toBe(0)
  })

  it('decodes the two-level encoding only in extended mode', () => {
    expect(decode(0xd1, ext).text).toBe('INC')
    expect(decode(0xd1, ext).subOpcode).toBe(1)
    expect(decode(0xdf, ext).defined).toBe(false)
    expect(decode(0xd1, createCompatConfig()).defined).toBe(false)
    expect(decode(0x9e, ext).text).toBe('AND 14')
  })

  it('runs the bit-masking example', () => {
    const p = EXAMPLE_PROGRAMS.find((e) => e.id === 'ext-logic')!
    const cpu = new CPU(ext, assemble(p.source, ext).image)
    const outputs: number[] = []
    for (let i = 0; i < 500 && !cpu.halted; i++) {
      for (const c of cpu.clock().changes) if (c.target === 'OUT') outputs.push(c.to)
    }
    expect(outputs).toEqual([0b0000_0110, 0b0000_1100, 0b1111_0011])
    expect(cpu.halted).toBe(true)
  })

  it('runs the DEC countdown', () => {
    const p = EXAMPLE_PROGRAMS.find((e) => e.id === 'ext-countdown')!
    const cpu = new CPU(ext, assemble(p.source, ext).image)
    const outputs: number[] = []
    for (let i = 0; i < 2000 && !cpu.halted; i++) {
      for (const c of cpu.clock().changes) if (c.target === 'OUT') outputs.push(c.to)
    }
    expect(outputs).toEqual([10, 9, 8, 7, 6, 5, 4, 3, 2, 1, 0])
  })

  it('the X lines have no effect in compatibility mode', () => {
    const cpu = new CPU(createCompatConfig())
    cpu.state.a = 12
    cpu.state.b = 10
    cpu.manualWord = wordOf('EO') | selectorToWord(0b0010)
    expect(cpu.evaluation.alu.opId).toBe('add')
    expect(cpu.evaluation.bus.value).toBe(22)
    expect(cpu.evaluation.signals).toEqual(['EO'])
  })

  it('selecting an unassigned ALU function is a fault and loads nothing', () => {
    const cpu = new CPU(ext)
    cpu.state.a = 5
    cpu.manualWord = wordOf('EO', 'AI') | selectorToWord(0b1111)
    expect(cpu.evaluation.faults.map((f) => f.kind)).toContain('ALU_UNASSIGNED')
    cpu.clock()
    expect(cpu.state.a).toBe(5)
  })

  it('a user-defined instruction with a custom ALU operation executes', () => {
    const config = createExtendedConfig()
    config.aluOps.push({
      id: 'custom-nand', name: 'NAND', expression: '~(A & B)', description: '', usesB: true,
      builtin: false, carryRule: '', formula: '~(A & B)',
    })
    config.aluSelect[0b1011] = 'custom-nand'
    // All primary opcodes are in use; free 1100 by removing MUL.
    config.instructions = config.instructions.filter((d) => d.mnemonic !== 'MUL')
    config.instructions.push({ mnemonic: 'NAND', opcode: 0b1100, operand: 'address', original: false, summary: '' })
    config.microcode['op:12'] = uniformProgram([
      FETCH_T0, FETCH_T1, SIG.IO | SIG.MI, SIG.RO | SIG.BI, SIG.EO | SIG.AI | SIG.FI | selectorToWord(0b1011),
    ])
    const asm = assemble('LDA 14\nNAND 15\nOUT\nHLT\n.org 14\n.byte 0b11001100\n.byte 0b10101010', config)
    expect(asm.errors).toEqual([])
    expect(asm.image[1]).toBe(0b1100_1111)
    const cpu = new CPU(config, asm.image)
    cpu.run(100)
    expect(cpu.state.out).toBe(0b0111_0111)
  })
})

describe('assembler', () => {
  const compat = createCompatConfig()

  it('resolves labels, directives and number formats', () => {
    const r = assemble('start: LDA val\n  JMP start\n.org 0xE\nval: .byte 0b101\n15: $FF', compat)
    expect(r.errors).toEqual([])
    expect(r.image[0]).toBe(0x1e)
    expect(r.image[1]).toBe(0x60)
    expect(r.image[14]).toBe(5)
    expect(r.image[15]).toBe(255)
    expect(r.cellKinds[0]).toBe('instruction')
    expect(r.cellKinds[14]).toBe('data')
    expect(r.cellKinds[5]).toBeNull()
  })

  it('reports errors with line numbers', () => {
    const r = assemble('LDA 16\nFOO 1\nOUT 3\nLDA\nJMP nowhere\nINC', compat)
    expect(r.ok).toBe(false)
    expect(r.errors.map((e) => e.line)).toEqual([1, 2, 3, 4, 5, 6])
    expect(r.errors[5].message).toMatch(/extended mode/)
  })

  it('rejects programs larger than memory and overlapping addresses', () => {
    expect(assemble(new Array(17).fill('NOP').join('\n'), compat).ok).toBe(false)
    expect(assemble('NOP\n.org 0\nNOP', compat).ok).toBe(false)
  })

  it('assembles extended instructions in extended mode', () => {
    const r = assemble('INC\nSHR\nXOR 3', createExtendedConfig())
    expect(r.errors).toEqual([])
    expect(Array.from(r.image.slice(0, 3))).toEqual([0xd1, 0xd4, 0xb3])
  })
})

describe('program files and byte parsing', () => {
  it('round-trips a program', () => {
    const ram = new Uint8Array(16).map((_, i) => i * 3)
    const file = parseProgramFile(serializeProgram('test', 'compat', ram, 'NOP'))
    expect(file.ram).toEqual(Array.from(ram))
    expect(file.source).toBe('NOP')
  })

  it('rejects malformed files', () => {
    expect(() => parseProgramFile('{}')).toThrow()
    expect(() => parseProgramFile('not json')).toThrow()
    expect(() => parseProgramFile(JSON.stringify({ format: 'cpu-lab-program', ram: [1, 2] }))).toThrow()
    expect(() => parseProgramFile(JSON.stringify({ format: 'cpu-lab-program', ram: new Array(16).fill(300) }))).toThrow()
  })

  it('parses bytes in the three notations', () => {
    expect(parseByte('00011100')).toBe(28)
    expect(parseByte('0001 1100', 'bin')).toBe(28)
    expect(parseByte('0x1C')).toBe(28)
    expect(parseByte('1c', 'hex')).toBe(28)
    expect(parseByte('28', 'dec')).toBe(28)
    expect(parseByte('-1')).toBe(255)
    expect(parseByte('256')).toBeNull()
    expect(parseByte('abc')).toBeNull()
  })
})

describe('explanations', () => {
  it('describes the LDA load step from the actual state', () => {
    const compat = createCompatConfig()
    const cpu = new CPU(compat, assemble('LDA 14\n.org 14\n.byte 28', compat).image)
    cpu.clock(); cpu.clock(); cpu.clock()
    const e = explainStep(cpu.state, cpu.evaluation, false)
    expect(e.title).toBe('T3 — Load A from memory')
    expect(e.driver).toBe('RAM (RO)')
    expect(e.receivers).toEqual(['Register A (AI)'])
    expect(e.lines.join(' ')).toContain('RAM address 14 contains 28')
    expect(e.after.join(' ')).toContain('A = 28')
  })
})
