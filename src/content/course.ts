import { LESSONS, sourceOf } from './lessons'
import { assemble as engineAssemble, type AsmError, type AsmResult } from '../cpu/assembler'
import { SIGNAL_INFO } from '../cpu/controlUnit'
import { FETCH_ONLY, cloneConfig, createCompatConfig, createExtendedConfig } from '../cpu/microcode'
import { EXTENDED_INSTRUCTIONS, ORIGINAL_INSTRUCTIONS } from '../cpu/instructionSet'
import type { ExampleProgram } from '../cpu/programs'
import { SIG, type CPUState, type InstructionDef, type MachineConfig, type SignalName } from '../cpu/types'

const isHalt = (d: MachineConfig['instructions'][number]) => d.mnemonic === 'HLT' && d.original

/** The same machine without the HLT instruction; its opcode, 1111, is free. */
export function withoutHalt(config: MachineConfig): MachineConfig {
  if (!config.instructions.some(isHalt)) return config
  const c = cloneConfig(config)
  c.instructions = c.instructions.filter((d) => !isHalt(d))
  c.microcode['op:15'] = FETCH_ONLY.map((row) => [...row])
  return c
}

const command = (mnemonic: string, opcode: number, operand: InstructionDef['operand'], summary: string): InstructionDef =>
  ({ mnemonic, opcode, operand, summary, original: false })

/** The lecture's commands and opcodes. */
export const COURSE_INSTRUCTIONS: InstructionDef[] = [
  command('LDA', 0b0000, 'address', 'Load the content of an address in register A.'),
  command('ADD', 0b0001, 'address', 'Load the content of an address in register B, and the sum in register A.'),
  command('OUT', 0b0010, 'none', 'Load register A in the output register.'),
]

/** States 000, 001 and 010, the same for every command. */
const FETCH = [SIG.CO | SIG.MI, SIG.RO | SIG.II, SIG.CE]
export const FETCH_STATES = FETCH.length
/** The largest number of states a command has. */
export const MAX_STATES = 6

/** The states from 011 on, as in the lecture's state table. The last one is followed by 000. */
const EXECUTE: Record<string, number[]> = {
  LDA: [SIG.IO | SIG.MI, SIG.RO | SIG.AI],
  ADD: [SIG.IO | SIG.MI, SIG.RO | SIG.BI, SIG.EO | SIG.AI],
  OUT: [SIG.AO | SIG.OI],
  SUB: [SIG.IO | SIG.MI, SIG.RO | SIG.BI, SIG.EO | SIG.SU | SIG.AI],
  STA: [SIG.IO | SIG.MI, SIG.AO | SIG.RI],
  LDI: [SIG.IO | SIG.AI],
  JMP: [SIG.IO | SIG.J],
}

/** The lecture's machine. */
export const LAB_INSTRUCTIONS = [...COURSE_INSTRUCTIONS,
  command('SUB', 3, 'address', 'Subtract a memory value from A.'),
  command('STA', 4, 'address', 'Write A to memory.'),
  command('LDI', 5, 'immediate', 'Load the four-bit value directly into A.'),
  command('JMP', 6, 'address', 'Load the next instruction address into PC.'),
]

/** Commands this lab adds to the lecture's three. */
export const isExtra = (mnemonic: string) => mnemonic !== '' && !COURSE_INSTRUCTIONS.some((d) => d.mnemonic === mnemonic)

// Keep the original lecture profile available for exact slide checks.
export function courseCompatConfig(instructions = COURSE_INSTRUCTIONS): MachineConfig {
  const c = cloneConfig(createCompatConfig())
  c.instructions = instructions.map((d) => ({ ...d }))
  // The engine keeps one row for each flag condition; the course has no flags, so they are alike.
  const rows = (execute: number[]) => [0, 1, 2, 3].map(() => [...FETCH, ...execute])
  for (let op = 0; op < 16; op++) c.microcode[`op:${op}`] = rows([0])
  for (const d of instructions) c.microcode[`op:${d.opcode}`] = rows(EXECUTE[d.mnemonic])
  return c
}
export const courseExtendedConfig = () => withoutHalt(createExtendedConfig())

/** The control signals of the lecture, in the order of its state table. BO is on the slides but no command uses it. */
export const TABLE_SIGNALS = ['MI', 'RI', 'RO', 'IO', 'II', 'AI', 'AO', 'EO', 'BO', 'BI', 'OI', 'CE', 'CO'] as const
export const LAB_SIGNALS = [...TABLE_SIGNALS, 'SU', 'J'] as const
export type TableSignal = (typeof LAB_SIGNALS)[number]
const COURSE_SIGNALS = LAB_SIGNALS.filter((s): s is Exclude<TableSignal, 'BO'> => s !== 'BO')

/** Control signals that can be switched: the lecture's, without BO, which the machine does not have. */
export const courseSignals = (_config?: MachineConfig): SignalName[] => [...COURSE_SIGNALS]

/** A state as the lecture writes it: Q2 Q1 Q0. */
export const stateBits = (step: number) => step.toString(2).padStart(3, '0')
/** The letter of a state in the lecture's state diagram. */
export const stateLetter = (step: number) => 'abcdef'[step]

/** The input of the first flip-flop, as on the state table slide. */
export const D0_EQUATION = 'D0 = Q′2 Q′1 Q′0 + Q′2 Q1 Q′0 + S′3 S′2 S′1 S0 Q2 Q′1 Q′0'

/** The signals of a control word as the lecture lists them: who sends, who stores, then the rest. */
export function signalText(word: number): string {
  const rank = { 'bus-out': 0, 'bus-in': 1, control: 2 }
  return COURSE_SIGNALS.filter((s) => (word & SIG[s]) !== 0).sort((a, b) => rank[SIGNAL_INFO[a].kind] - rank[SIGNAL_INFO[b].kind]).join(', ')
}

export interface StateRow { command: string | null; opcode: string; step: number; next: number; word: number }
/** The state table: the three fetch states, then the states of each command. */
export function stateTable(config: MachineConfig): StateRow[] {
  return [
    ...FETCH.map((word, step) => ({ command: null, opcode: 'xxxx', step, next: step + 1, word })),
    ...config.instructions.flatMap((d) => {
      const program = config.microcode[`op:${d.opcode}`][0]
      return program.slice(FETCH_STATES).map((word, i) => {
        const step = FETCH_STATES + i
        return { command: d.mnemonic, opcode: d.opcode.toString(2).padStart(4, '0'), step, next: (step + 1) % program.length, word }
      })
    }),
  ]
}

/** Commands of the engine that the course leaves out, with what to do instead where there is something. */
const OUTSIDE = new Set([...ORIGINAL_INSTRUCTIONS, ...EXTENDED_INSTRUCTIONS].map((d) => d.mnemonic))

/** The engine's assembler, minus the notation the course does not use. */
export function assemble(source: string, config: MachineConfig): AsmResult {
  const asm = engineAssemble(source, config)
  const own: AsmError[] = []
  const known = new Set(config.instructions.map((d) => d.mnemonic))
  source.split(/\r?\n/).forEach((raw, i) => {
    const text = raw.replace(/(;|\/\/).*$/, '').toUpperCase()
    const directive = text.split(/[\s:]+/).find((w) => ['.ORG', 'ORG', '.BYTE', '.DATA', 'DB'].includes(w))
    // The command is the first word after an optional "label:".
    const word = /^\s*(?:\w+\s*:)?\s*([A-Z]+)/.exec(text)?.[1]
    if (directive) own.push({ line: i + 1, message: `There is no ${directive.toLowerCase()} command. To put 28 at address 14, write 14: 28` })
    else if (word && !known.has(word) && OUTSIDE.has(word)) {
      own.push({ line: i + 1, message: word === 'HLT'
        ? 'There is no HLT command. The program ends by itself after its last line.'
        : `There is no ${word} command. The commands are ${[...known].join(', ')}.` })
    }
  })
  if (own.length === 0) return asm
  const lines = new Set(own.map((e) => e.line))
  const errors = [...asm.errors.filter((e) => !lines.has(e.line)), ...own].sort((a, b) => a.line - b.line)
  return { ...asm, ok: false, errors }
}

/** Between two commands: is the program over? True once the program counter has left the commands. */
export function programEnded(cpu: CPUState, cellKinds: AsmResult['cellKinds']): boolean {
  if (cpu.cycle === 0 || cpu.microstep !== 0 || cpu.clk !== 0) return false
  return cellKinds[cpu.pc] === 'data' || (cellKinds[cpu.pc] === null && cpu.ram[cpu.pc] === 0)
}

export const PROGRAMS: ExampleProgram[] = LESSONS.map((l) => ({ id: l.id, name: l.name, mode: 'compat', description: l.description, source: sourceOf(l) }))

/** The lecture's program, with the numbers its memory table holds. */
export const DEFAULT_PROGRAM: ExampleProgram = PROGRAMS.find((p) => p.id === 'add')!

export const labSignalInfo = {
  ...SIGNAL_INFO,
  SU: { ...SIGNAL_INFO.SU, effect: 'Selects A − B on the ALU.' },
}
