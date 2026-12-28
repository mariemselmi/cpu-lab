import { describe, expect, it } from 'vitest'
import { CPU, clockCycle, evaluate, fallingEdge, risingEdge } from '../cpu/CPU'
import { assemble } from '../cpu/assembler'
import { createCompatConfig, createExtendedConfig } from '../cpu/microcode'
import { DEFAULT_PROGRAM, EXAMPLE_PROGRAMS } from '../cpu/programs'
import { createState, statesEqual, wordOf } from '../cpu/registers'
import { SIG, type ExecContext } from '../cpu/types'

const compat = createCompatConfig()
const manual = (word: number): ExecContext => ({ config: compat, control: { source: 'manual', word } })
const auto: ExecContext = { config: compat, control: { source: 'auto' } }

function programCpu(source: string, config = compat): CPU {
  const asm = assemble(source, config)
  expect(asm.errors).toEqual([])
  return new CPU(config, asm.image)
}

describe('program counter', () => {
  it('increments when CE is asserted at a clock edge', () => {
    const cpu = new CPU(compat)
    cpu.pulse(wordOf('CE'))
    expect(cpu.state.pc).toBe(1)
    cpu.pulse(wordOf('CE'))
    expect(cpu.state.pc).toBe(2)
  })

  it('does not change without CE or J', () => {
    const cpu = new CPU(compat)
    cpu.pulse(0)
    expect(cpu.state.pc).toBe(0)
  })

  it('wraps from 15 to 0', () => {
    const cpu = new CPU(compat)
    cpu.state.pc = 15
    cpu.pulse(wordOf('CE'))
    expect(cpu.state.pc).toBe(0)
  })

  it('loads the low four bus bits on J, and J takes priority over CE', () => {
    const cpu = new CPU(compat)
    cpu.state.a = 0b1010_0110
    cpu.pulse(wordOf('AO', 'J', 'CE'))
    expect(cpu.state.pc).toBe(0b0110)
  })

  it('drives only bus bits 3..0', () => {
    const cpu = new CPU(compat)
    cpu.state.pc = 9
    cpu.manualWord = wordOf('CO')
    const { bus } = cpu.evaluation
    expect(bus.status).toBe('driven')
    expect(bus.value).toBe(9)
    expect(bus.drivenMask).toBe(0x0f)
  })
})

describe('memory address register and RAM', () => {
  it('MAR receives only the lower four bus bits', () => {
    const cpu = new CPU(compat)
    cpu.state.a = 0b1111_0101
    cpu.pulse(wordOf('AO', 'MI'))
    expect(cpu.state.mar).toBe(0b0101)
  })

  it('RAM outputs the cell selected by MAR', () => {
    const cpu = new CPU(compat)
    cpu.state.ram[7] = 99
    cpu.state.ram[8] = 123
    cpu.state.mar = 7
    cpu.manualWord = wordOf('RO')
    expect(cpu.evaluation.bus.value).toBe(99)
    cpu.state.mar = 8
    expect(cpu.evaluation.bus.value).toBe(123)
  })

  it('RAM is written only when RI is asserted', () => {
    const cpu = new CPU(compat)
    cpu.state.a = 77
    cpu.state.mar = 5
    cpu.pulse(wordOf('AO'))
    expect(Array.from(cpu.state.ram)).toEqual(new Array(16).fill(0))
    cpu.pulse(wordOf('AO', 'RI'))
    expect(cpu.state.ram[5]).toBe(77)
    expect(cpu.state.ram.filter((v) => v !== 0).length).toBe(1)
  })

  it('writes the cell addressed before the edge when MAR changes in the same cycle', () => {
    const cpu = new CPU(compat)
    cpu.state.a = 0x3c
    cpu.state.mar = 2
    cpu.pulse(wordOf('AO', 'RI', 'MI'))
    expect(cpu.state.ram[2]).toBe(0x3c)
    expect(cpu.state.mar).toBe(0x0c)
  })
})

describe('registers', () => {
  it('IR stores the complete 8-bit instruction and outputs only its operand', () => {
    const cpu = new CPU(compat)
    cpu.state.ram[0] = 0b0001_1110
    cpu.pulse(wordOf('RO', 'II'))
    expect(cpu.state.ir).toBe(0b0001_1110)
    cpu.manualWord = wordOf('IO')
    expect(cpu.evaluation.bus.value).toBe(0b1110)
    expect(cpu.evaluation.decoded.text).toBe('LDA 14')
  })

  it('A loads the bus value', () => {
    const cpu = new CPU(compat)
    cpu.state.ram[0] = 200
    cpu.pulse(wordOf('RO', 'AI'))
    expect(cpu.state.a).toBe(200)
  })

  it('B loads the bus value', () => {
    const cpu = new CPU(compat)
    cpu.state.ram[0] = 201
    cpu.pulse(wordOf('RO', 'BI'))
    expect(cpu.state.b).toBe(201)
    expect(cpu.state.a).toBe(0)
  })

  it('registers hold their value when their load signal is not asserted', () => {
    const cpu = new CPU(compat)
    cpu.state.a = 5
    cpu.state.b = 6
    cpu.state.ram[0] = 99
    cpu.pulse(wordOf('RO'))
    expect(cpu.state.a).toBe(5)
    expect(cpu.state.b).toBe(6)
  })

  it('updates are simultaneous: a register swap through the ALU uses pre-edge values', () => {
    const cpu = new CPU(compat)
    cpu.state.a = 10
    cpu.state.b = 3
    // A <- A + B and B <- A + B in the same edge: both must see the old A.
    cpu.pulse(wordOf('EO', 'AI', 'BI'))
    expect(cpu.state.a).toBe(13)
    expect(cpu.state.b).toBe(13)
  })

  it('output register latches only on OI; the display does not follow A', () => {
    const cpu = new CPU(compat)
    cpu.state.a = 42
    cpu.pulse(wordOf('AO', 'OI'))
    expect(cpu.state.out).toBe(42)
    cpu.state.ram[0] = 7
    cpu.pulse(wordOf('RO', 'AI'))
    expect(cpu.state.a).toBe(7)
    expect(cpu.state.out).toBe(42)
    cpu.pulse(wordOf('AO'))
    expect(cpu.state.out).toBe(42)
  })
})

describe('ALU and flags', () => {
  it('adds', () => {
    const cpu = new CPU(compat)
    cpu.state.a = 28
    cpu.state.b = 14
    const { alu } = cpu.evaluation
    expect(alu.result).toBe(42)
    expect(alu.carry).toBe(false)
    expect(alu.zero).toBe(false)
  })

  it('subtracts when SU is asserted', () => {
    const cpu = new CPU(compat)
    cpu.state.a = 28
    cpu.state.b = 14
    cpu.manualWord = wordOf('SU')
    expect(cpu.evaluation.alu.result).toBe(14)
  })

  it('wraps to eight bits and sets carry on overflow', () => {
    const cpu = new CPU(compat)
    cpu.state.a = 200
    cpu.state.b = 100
    const { alu } = cpu.evaluation
    expect(alu.result).toBe(44)
    expect(alu.carry).toBe(true)
  })

  it('subtraction carry follows the adder: set when no borrow occurs', () => {
    const cpu = new CPU(compat)
    cpu.manualWord = wordOf('SU')
    cpu.state.a = 5; cpu.state.b = 3
    expect(cpu.evaluation.alu).toMatchObject({ result: 2, carry: true, zero: false })
    cpu.state.a = 3; cpu.state.b = 5
    expect(cpu.evaluation.alu).toMatchObject({ result: 254, carry: false, zero: false })
    cpu.state.a = 5; cpu.state.b = 5
    expect(cpu.evaluation.alu).toMatchObject({ result: 0, carry: true, zero: true })
  })

  it('zero flag is set when the 8-bit result is zero, including 255 + 1', () => {
    const cpu = new CPU(compat)
    cpu.state.a = 255
    cpu.state.b = 1
    expect(cpu.evaluation.alu).toMatchObject({ result: 0, carry: true, zero: true })
  })

  it('does not modify A or B and reaches the bus only through EO', () => {
    const cpu = new CPU(compat)
    cpu.state.a = 1
    cpu.state.b = 2
    cpu.pulse(0)
    expect(cpu.state.a).toBe(1)
    expect(cpu.state.b).toBe(2)
    cpu.manualWord = 0
    expect(cpu.evaluation.bus.status).toBe('undriven')
    cpu.manualWord = wordOf('EO')
    expect(cpu.evaluation.bus.value).toBe(3)
  })

  it('flags register changes only when FI is asserted', () => {
    const cpu = new CPU(compat)
    cpu.state.a = 255
    cpu.state.b = 1
    cpu.pulse(wordOf('EO'))
    expect(cpu.state.carryFlag).toBe(false)
    expect(cpu.state.zeroFlag).toBe(false)
    cpu.pulse(wordOf('FI'))
    expect(cpu.state.carryFlag).toBe(true)
    expect(cpu.state.zeroFlag).toBe(true)
    cpu.state.b = 0
    cpu.pulse(0)
    expect(cpu.state.carryFlag).toBe(true)
    cpu.pulse(wordOf('FI'))
    expect(cpu.state.carryFlag).toBe(false)
    expect(cpu.state.zeroFlag).toBe(false)
  })

  it('flags captured with EO AI FI describe the operands before the edge', () => {
    const cpu = new CPU(compat)
    cpu.state.a = 250
    cpu.state.b = 10
    cpu.pulse(wordOf('EO', 'AI', 'FI'))
    expect(cpu.state.a).toBe(4)
    expect(cpu.state.carryFlag).toBe(true)
  })
})

describe('bus semantics', () => {
  it('an undriven bus has no value', () => {
    const cpu = new CPU(compat)
    cpu.manualWord = 0
    const { bus, faults } = cpu.evaluation
    expect(bus.status).toBe('undriven')
    expect(bus.value).toBeNull()
    expect(faults).toEqual([])
  })

  it('loading from an undriven bus is reported and the register keeps its value', () => {
    const cpu = new CPU(compat)
    cpu.state.a = 55
    cpu.manualWord = wordOf('AI')
    expect(cpu.evaluation.faults.map((f) => f.kind)).toEqual(['UNDRIVEN_LOAD'])
    cpu.clock()
    expect(cpu.state.a).toBe(55)
  })

  it('two drivers produce a contention fault naming both sources', () => {
    const cpu = new CPU(compat)
    cpu.state.a = 1
    cpu.state.ram[0] = 2
    cpu.manualWord = wordOf('AO', 'RO')
    const { bus, faults } = cpu.evaluation
    expect(bus.status).toBe('contention')
    expect(bus.value).toBeNull()
    expect(bus.drivers.map((d) => d.source).sort()).toEqual(['A', 'RAM'])
    expect(faults[0].kind).toBe('BUS_CONTENTION')
    expect(faults[0].signals.sort()).toEqual(['AO', 'RO'])
  })

  it('register loads are inhibited during contention, but the counter still counts', () => {
    const cpu = new CPU(compat)
    cpu.state.a = 1
    cpu.state.ram[0] = 2
    cpu.state.b = 9
    cpu.pulse(wordOf('AO', 'RO', 'BI', 'CE'))
    expect(cpu.state.b).toBe(9)
    expect(cpu.state.pc).toBe(1)
  })

  it('lines not driven by a 4-bit source read low', () => {
    const cpu = new CPU(compat)
    cpu.state.ir = 0b0101_0111
    cpu.state.a = 0xff
    cpu.pulse(wordOf('IO', 'AI'))
    expect(cpu.state.a).toBe(0b0000_0111)
  })
})

describe('clock edges', () => {
  it('registers capture on the rising edge; the step counter advances on the falling edge', () => {
    let s = createState([0b0001_1110])
    const r = risingEdge(s, auto) // T0: CO MI
    expect(r.applied).toBe(true)
    expect(r.state.clk).toBe(1)
    expect(r.state.microstep).toBe(0)
    s = fallingEdge(r.state, auto)
    expect(s.clk).toBe(0)
    expect(s.microstep).toBe(1)
  })

  it('a second rising edge without a falling edge does nothing', () => {
    const s = createState([0b0001_1110])
    const r1 = risingEdge(s, manual(wordOf('CE')))
    const r2 = risingEdge(r1.state, manual(wordOf('CE')))
    expect(r2.applied).toBe(false)
    expect(r2.state.pc).toBe(1)
  })

  it('the step counter does not advance in manual mode', () => {
    const r = clockCycle(createState(), manual(wordOf('CE')))
    expect(r.state.microstep).toBe(0)
  })

  it('the step counter returns to T0 after T4', () => {
    const cpu = new CPU(compat)
    const steps: number[] = []
    for (let i = 0; i < 11; i++) { steps.push(cpu.state.microstep); cpu.clock() }
    expect(steps).toEqual([0, 1, 2, 3, 4, 0, 1, 2, 3, 4, 0])
  })

  it('reset clears registers, flags and the step counter but keeps RAM', () => {
    const cpu = programCpu(DEFAULT_PROGRAM.source)
    cpu.run(200)
    cpu.clock(); cpu.clock()
    cpu.reset()
    expect(cpu.state).toMatchObject({ pc: 0, mar: 0, ir: 0, a: 0, b: 0, out: 0, microstep: 0, clk: 0, carryFlag: false, zeroFlag: false })
    expect(cpu.state.ram[14]).toBe(28)
    expect(cpu.state.ram[0]).toBe(0b0001_1110)
  })
})

describe('microcode sequences', () => {
  it('fetch: T0 = CO MI, T1 = RO II CE for every opcode and flag condition', () => {
    for (let op = 0; op < 16; op++) {
      for (const [zf, cf] of [[false, false], [false, true], [true, false], [true, true]]) {
        const s = createState()
        s.ir = op << 4
        s.zeroFlag = zf
        s.carryFlag = cf
        expect(evaluate(s, auto).word).toBe(SIG.CO | SIG.MI)
        s.microstep = 1
        expect(evaluate(s, auto).word).toBe(SIG.RO | SIG.II | SIG.CE)
      }
    }
  })

  it('LDA: IO MI, RO AI, then an unused step', () => {
    const cpu = programCpu('LDA 14\n.org 14\n.byte 28')
    const words: string[] = []
    for (let i = 0; i < 5; i++) { words.push(cpu.evaluation.signals.join(' ')); cpu.clock() }
    expect(words).toEqual(['MI CO', 'RO II CE', 'MI IO', 'RO AI', ''])
    expect(cpu.state.a).toBe(28)
    expect(cpu.state.pc).toBe(1)
    expect(cpu.state.microstep).toBe(0)
  })

  it('ADD: IO MI, RO BI, EO AI FI', () => {
    const cpu = programCpu('ADD 15\n.org 15\n.byte 14')
    cpu.state.a = 28
    const words: string[] = []
    for (let i = 0; i < 5; i++) { words.push(cpu.evaluation.signals.join(' ')); cpu.clock() }
    expect(words.slice(2)).toEqual(['MI IO', 'RO BI', 'AI EO FI'])
    expect(cpu.state.a).toBe(42)
    expect(cpu.state.b).toBe(14)
  })

  it('SUB asserts SU in T4', () => {
    const cpu = programCpu('SUB 15\n.org 15\n.byte 14')
    cpu.state.a = 28
    for (let i = 0; i < 4; i++) cpu.clock()
    expect(cpu.evaluation.signals).toEqual(['AI', 'EO', 'SU', 'FI'])
    cpu.clock()
    expect(cpu.state.a).toBe(14)
    expect(cpu.state.carryFlag).toBe(true)
  })

  it('STA writes A to the addressed cell', () => {
    const cpu = programCpu('STA 9')
    cpu.state.a = 0xa5
    cpu.stepInstruction()
    expect(cpu.state.ram[9]).toBe(0xa5)
  })

  it('LDI loads the operand itself', () => {
    const cpu = programCpu('LDI 11')
    cpu.state.a = 0xff
    cpu.stepInstruction()
    expect(cpu.state.a).toBe(11)
  })

  it('OUT: AO OI in T2', () => {
    const cpu = programCpu('OUT')
    cpu.state.a = 42
    cpu.clock(); cpu.clock()
    expect(cpu.evaluation.signals).toEqual(['AO', 'OI'])
    cpu.clock()
    expect(cpu.state.out).toBe(42)
  })

  it('NOP and unassigned opcodes only fetch', () => {
    for (const byte of [0x00, 0x90, 0xa5, 0xd0]) {
      const cpu = new CPU(compat, [byte])
      cpu.state.a = 3
      cpu.stepInstruction()
      expect(cpu.state).toMatchObject({ pc: 1, a: 3, b: 0, out: 0, microstep: 0 })
    }
  })

  it('every instruction takes exactly five clock cycles', () => {
    const cpu = programCpu('NOP\nLDI 1\nOUT')
    cpu.stepInstruction()
    expect(cpu.state.cycle).toBe(5)
    cpu.stepInstruction()
    expect(cpu.state.cycle).toBe(10)
  })
})

describe('jumps', () => {
  it('JMP loads the program counter', () => {
    const cpu = programCpu('JMP 7')
    cpu.stepInstruction()
    expect(cpu.state.pc).toBe(7)
  })

  it('JC jumps only when the carry flag is set', () => {
    const notTaken = programCpu('JC 9')
    notTaken.stepInstruction()
    expect(notTaken.state.pc).toBe(1)

    const taken = programCpu('JC 9')
    taken.state.carryFlag = true
    taken.stepInstruction()
    expect(taken.state.pc).toBe(9)

    const zeroOnly = programCpu('JC 9')
    zeroOnly.state.zeroFlag = true
    zeroOnly.stepInstruction()
    expect(zeroOnly.state.pc).toBe(1)
  })

  it('JZ jumps only when the zero flag is set', () => {
    const notTaken = programCpu('JZ 4')
    notTaken.state.carryFlag = true
    notTaken.stepInstruction()
    expect(notTaken.state.pc).toBe(1)

    const taken = programCpu('JZ 4')
    taken.state.zeroFlag = true
    taken.stepInstruction()
    expect(taken.state.pc).toBe(4)
  })

  it('with both flags set, both conditional jumps are taken', () => {
    for (const src of ['JC 5', 'JZ 5']) {
      const cpu = programCpu(src)
      cpu.state.zeroFlag = true
      cpu.state.carryFlag = true
      cpu.stepInstruction()
      expect(cpu.state.pc).toBe(5)
    }
  })

  it('a conditional jump does not alter the flags', () => {
    const cpu = programCpu('JC 5')
    cpu.state.carryFlag = true
    cpu.state.zeroFlag = true
    cpu.stepInstruction()
    expect(cpu.state.carryFlag).toBe(true)
    expect(cpu.state.zeroFlag).toBe(true)
  })
})

describe('halt', () => {
  it('HLT stops the clock: further pulses change nothing', () => {
    const cpu = programCpu('LDI 3\nHLT\nLDI 9')
    const cycles = cpu.run(100)
    expect(cpu.halted).toBe(true)
    expect(cycles).toBe(7) // 5 for LDI, 2 fetch steps of HLT
    const before = { ...cpu.state, ram: new Uint8Array(cpu.state.ram) }
    const r = cpu.clock()
    expect(r.applied).toBe(false)
    expect(statesEqual(cpu.state, before)).toBe(true)
    expect(cpu.state.a).toBe(3)
    expect(cpu.state.cycle).toBe(7)
  })

  it('reset releases the halt', () => {
    const cpu = programCpu('HLT')
    cpu.run(100)
    expect(cpu.halted).toBe(true)
    cpu.reset()
    expect(cpu.halted).toBe(false)
  })

  it('the HLT switch halts the clock in manual mode', () => {
    const cpu = new CPU(compat)
    const r = cpu.pulse(wordOf('HLT', 'CE'))
    expect(r.applied).toBe(false)
    expect(cpu.state.pc).toBe(0)
  })
})

describe('demonstration program', () => {
  it('has the documented machine code', () => {
    const asm = assemble(DEFAULT_PROGRAM.source, compat)
    expect(asm.errors).toEqual([])
    expect(asm.image[0]).toBe(0b00011110)
    expect(asm.image[1]).toBe(0b00101111)
    expect(asm.image[2]).toBe(0b11100000)
    expect(asm.image[14]).toBe(0b00011100)
    expect(asm.image[15]).toBe(0b00001110)
  })

  it('passes through the documented register values and outputs 42', () => {
    const cpu = programCpu(DEFAULT_PROGRAM.source)
    cpu.stepInstruction() // LDA 14
    expect(cpu.state.a).toBe(28)
    cpu.clock(); cpu.clock(); cpu.clock(); cpu.clock() // ADD up to and including T3
    expect(cpu.state.b).toBe(14)
    expect(cpu.state.a).toBe(28)
    expect(cpu.evaluation.alu.result).toBe(42)
    cpu.clock() // T4
    expect(cpu.state.a).toBe(42)
    expect(cpu.state.out).toBe(0)
    cpu.stepInstruction() // OUT
    expect(cpu.state.out).toBe(42)
  })

  it('changing the operands changes the output', () => {
    const cpu = programCpu(DEFAULT_PROGRAM.source)
    cpu.state.ram[14] = 100
    cpu.state.ram[15] = 23
    for (let i = 0; i < 3; i++) cpu.stepInstruction()
    expect(cpu.state.out).toBe(123)

    cpu.reset()
    cpu.state.ram[14] = 250
    cpu.state.ram[15] = 10
    for (let i = 0; i < 3; i++) cpu.stepInstruction()
    expect(cpu.state.out).toBe(4)
    expect(cpu.state.carryFlag).toBe(true)
  })
})

describe('manual and automatic equivalence', () => {
  it('replaying the automatic control words by hand yields the same machine state', () => {
    for (const program of EXAMPLE_PROGRAMS.filter((p) => p.mode === 'compat')) {
      const image = assemble(program.source, compat).image
      const automatic = new CPU(compat, image)
      const byHand = new CPU(compat, image)
      for (let i = 0; i < 400 && !automatic.halted; i++) {
        const word = automatic.evaluation.word
        automatic.clock()
        byHand.pulse(word)
        // The manual machine has no step counter; compare everything else.
        byHand.state.microstep = automatic.state.microstep
        expect(statesEqual(automatic.state, byHand.state), `${program.id} cycle ${i}`).toBe(true)
      }
    }
  })

  it('LDA / ADD / OUT performed with manual control words outputs 42', () => {
    const cpu = programCpu(DEFAULT_PROGRAM.source)
    const sequence = [
      ['CO', 'MI'], ['RO', 'II', 'CE'], ['IO', 'MI'], ['RO', 'AI'],
      ['CO', 'MI'], ['RO', 'II', 'CE'], ['IO', 'MI'], ['RO', 'BI'], ['EO', 'AI', 'FI'],
      ['CO', 'MI'], ['RO', 'II', 'CE'], ['AO', 'OI'],
    ] as const
    for (const signals of sequence) cpu.pulse(wordOf(...signals))
    expect(cpu.state.a).toBe(42)
    expect(cpu.state.out).toBe(42)
  })
})

describe('example programs', () => {
  const run = (id: string, maxCycles = 5000) => {
    const p = EXAMPLE_PROGRAMS.find((e) => e.id === id)!
    const config = p.mode === 'extended' ? createExtendedConfig() : compat
    const cpu = programCpu(p.source, config)
    const outputs: number[] = []
    for (let i = 0; i < maxCycles && !cpu.halted; i++) {
      const r = cpu.clock()
      for (const c of r.changes) if (c.target === 'OUT') outputs.push(c.to)
    }
    return { cpu, outputs }
  }

  it('all assemble without errors', () => {
    for (const p of EXAMPLE_PROGRAMS) {
      const config = p.mode === 'extended' ? createExtendedConfig() : compat
      expect(assemble(p.source, config).errors, p.id).toEqual([])
    }
  })

  it('subtract outputs 14 and halts with carry set', () => {
    const { cpu } = run('sub')
    expect(cpu.state.out).toBe(14)
    expect(cpu.halted).toBe(true)
    expect(cpu.state.carryFlag).toBe(true)
  })

  it('count by threes produces multiples of three', () => {
    const { outputs } = run('count3', 200)
    expect(outputs.slice(0, 5)).toEqual([3, 6, 9, 12, 15])
  })

  it('multiply outputs 42', () => {
    const { cpu } = run('multiply')
    expect(cpu.halted).toBe(true)
    expect(cpu.state.out).toBe(42)
  })

  it('fibonacci produces the sequence and restarts on overflow', () => {
    const { outputs } = run('fibonacci', 2000)
    expect(outputs.slice(0, 14)).toEqual([0, 1, 1, 2, 3, 5, 8, 13, 21, 34, 55, 89, 144, 233])
    expect(outputs[14]).toBe(0)
  })

  it('up/down counter reverses on carry and on zero', () => {
    const { outputs } = run('updown', 60000)
    expect(outputs.slice(0, 3)).toEqual([0, 1, 2])
    const top = outputs.indexOf(255)
    expect(top).toBe(255)
    expect(outputs[top + 1]).toBe(255) // SUB 1 from 0 after the carry
    expect(outputs[top + 2]).toBe(254)
  })
})
