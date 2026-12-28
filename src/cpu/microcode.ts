/**
 * Microcode ROM.
 *
 * The original table is transcribed from Ben Eater's
 * eeprom-programmer/microcode-eeprom-with-flags/microcode-eeprom-with-flags.ino
 * and built the same way that sketch builds it: one template is copied for
 * each of the four flag conditions, then the conditional jumps are patched in.
 *
 * In the hardware the ROM address is  { ZF, CF, byte-select, opcode[3:0], step[2:0] }.
 * The step counter is reset when it reaches 5, so only steps 0..4 are ever
 * addressed; the sketch's columns 5..7 are unreachable and are not stored here.
 */
import { BUILTIN_ALU_OPS, selectorToWord } from './alu'
import { EXTENDED_INSTRUCTIONS, EXT_PREFIX, ORIGINAL_INSTRUCTIONS, instructionKey } from './instructionSet'
import { SIG, STEPS_PER_INSTRUCTION, type MachineConfig, type MicroProgram } from './types'

const { HLT, MI, RI, RO, IO, II, AI, AO, EO, SU, BI, OI, CE, CO, J, FI } = SIG

/** Flag-condition indices, as in the sketch: index = (ZF << 1) | CF. */
export const FLAGS_Z0C0 = 0
export const FLAGS_Z0C1 = 1
export const FLAGS_Z1C0 = 2
export const FLAGS_Z1C1 = 3
export const FLAG_CONDITIONS = [
  { index: FLAGS_Z0C0, label: 'ZF=0 CF=0' },
  { index: FLAGS_Z0C1, label: 'ZF=0 CF=1' },
  { index: FLAGS_Z1C0, label: 'ZF=1 CF=0' },
  { index: FLAGS_Z1C1, label: 'ZF=1 CF=1' },
]

export const FETCH_T0 = MI | CO
export const FETCH_T1 = RO | II | CE

/** UCODE_TEMPLATE from the sketch, steps 0..4. */
export const UCODE_TEMPLATE: number[][] = [
  [MI | CO, RO | II | CE, 0, 0, 0],                         // 0000 - NOP
  [MI | CO, RO | II | CE, IO | MI, RO | AI, 0],             // 0001 - LDA
  [MI | CO, RO | II | CE, IO | MI, RO | BI, EO | AI | FI],  // 0010 - ADD
  [MI | CO, RO | II | CE, IO | MI, RO | BI, EO | AI | SU | FI], // 0011 - SUB
  [MI | CO, RO | II | CE, IO | MI, AO | RI, 0],             // 0100 - STA
  [MI | CO, RO | II | CE, IO | AI, 0, 0],                   // 0101 - LDI
  [MI | CO, RO | II | CE, IO | J, 0, 0],                    // 0110 - JMP
  [MI | CO, RO | II | CE, 0, 0, 0],                         // 0111 - JC
  [MI | CO, RO | II | CE, 0, 0, 0],                         // 1000 - JZ
  [MI | CO, RO | II | CE, 0, 0, 0],                         // 1001
  [MI | CO, RO | II | CE, 0, 0, 0],                         // 1010
  [MI | CO, RO | II | CE, 0, 0, 0],                         // 1011
  [MI | CO, RO | II | CE, 0, 0, 0],                         // 1100
  [MI | CO, RO | II | CE, 0, 0, 0],                         // 1101
  [MI | CO, RO | II | CE, AO | OI, 0, 0],                   // 1110 - OUT
  [MI | CO, RO | II | CE, HLT, 0, 0],                       // 1111 - HLT
]

const JC = 0b0111
const JZ = 0b1000

/** ucode[flags][opcode][step], exactly as initUCode() builds it. */
export function buildOriginalUcode(): number[][][] {
  const copy = () => UCODE_TEMPLATE.map((row) => [...row])
  const ucode = [copy(), copy(), copy(), copy()]
  ucode[FLAGS_Z0C1][JC][2] = IO | J
  ucode[FLAGS_Z1C0][JZ][2] = IO | J
  ucode[FLAGS_Z1C1][JC][2] = IO | J
  ucode[FLAGS_Z1C1][JZ][2] = IO | J
  return ucode
}

/** A microprogram with the same steps under every flag condition. */
export function uniformProgram(steps: number[]): MicroProgram {
  const padded = [...steps]
  while (padded.length < STEPS_PER_INSTRUCTION) padded.push(0)
  return [0, 1, 2, 3].map(() => padded.slice(0, STEPS_PER_INSTRUCTION))
}

export const FETCH_ONLY: MicroProgram = uniformProgram([FETCH_T0, FETCH_T1])

function originalMicrocode(): Record<string, MicroProgram> {
  const ucode = buildOriginalUcode()
  const table: Record<string, MicroProgram> = {}
  for (let op = 0; op < 16; op++) {
    table[`op:${op}`] = [0, 1, 2, 3].map((f) => [...ucode[f][op]])
  }
  return table
}

/** Compatibility mode: the original instruction set, ROM and add/subtract ALU. Never modified. */
export function createCompatConfig(): MachineConfig {
  const aluSelect: (string | null)[] = new Array(16).fill(null)
  aluSelect[0] = 'add'
  aluSelect[1] = 'sub'
  return {
    mode: 'compat',
    instructions: ORIGINAL_INSTRUCTIONS.map((d) => ({ ...d })),
    microcode: originalMicrocode(),
    aluOps: BUILTIN_ALU_OPS.filter((o) => o.id === 'add' || o.id === 'sub').map((o) => ({ ...o })),
    aluSelect,
    extPrefix: null,
  }
}

/** Selector codes of the default extended function table (X2 X1 X0 SU). */
export const DEFAULT_ALU_SELECT: Record<string, number> = {
  add: 0b0000, sub: 0b0001, and: 0b0010, or: 0b0011, xor: 0b0100,
  not: 0b0101, inc: 0b0110, dec: 0b0111, shl: 0b1000, shr: 0b1001, mul: 0b1010,
}

/**
 * Default extended configuration: the original machine plus three extra
 * control lines (X2 X1 X0) that widen the ALU function selector, eight more
 * ALU operations, and instructions that use them. The original eleven
 * instructions keep their opcodes and microcode.
 */
export function createExtendedConfig(): MachineConfig {
  const aluSelect: (string | null)[] = new Array(16).fill(null)
  for (const [id, sel] of Object.entries(DEFAULT_ALU_SELECT)) aluSelect[sel] = id
  const microcode = originalMicrocode()
  const sel = (id: string) => selectorToWord(DEFAULT_ALU_SELECT[id])

  // Binary operations with a memory operand follow the ADD pattern.
  for (const id of ['and', 'or', 'xor', 'mul']) {
    const def = EXTENDED_INSTRUCTIONS.find((d) => d.mnemonic === id.toUpperCase())!
    microcode[instructionKey(def)] = uniformProgram([
      FETCH_T0, FETCH_T1, IO | MI, RO | BI, EO | AI | FI | sel(id),
    ])
  }
  // The EXT prefix opcode no longer has a row of its own: decoding continues with IR[3:0].
  delete microcode[`op:${EXT_PREFIX}`]
  for (const id of ['not', 'inc', 'dec', 'shl', 'shr']) {
    const def = EXTENDED_INSTRUCTIONS.find((d) => d.mnemonic === id.toUpperCase())!
    microcode[instructionKey(def)] = uniformProgram([FETCH_T0, FETCH_T1, EO | AI | FI | sel(id)])
  }
  return {
    mode: 'extended',
    instructions: [...ORIGINAL_INSTRUCTIONS, ...EXTENDED_INSTRUCTIONS].map((d) => ({ ...d })),
    microcode,
    aluOps: BUILTIN_ALU_OPS.map((o) => ({ ...o })),
    aluSelect,
    extPrefix: EXT_PREFIX,
  }
}

/** Microprogram addressed by an instruction key; undefined encodings behave as fetch-only. */
export function microProgramFor(config: MachineConfig, key: string): MicroProgram {
  return config.microcode[key] ?? FETCH_ONLY
}

export function cloneConfig(config: MachineConfig): MachineConfig {
  const microcode: Record<string, MicroProgram> = {}
  for (const [k, prog] of Object.entries(config.microcode)) microcode[k] = prog.map((row) => [...row])
  return {
    mode: config.mode,
    instructions: config.instructions.map((d) => ({ ...d })),
    microcode,
    aluOps: config.aluOps.map((o) => ({ ...o })),
    aluSelect: [...config.aluSelect],
    extPrefix: config.extPrefix,
  }
}
