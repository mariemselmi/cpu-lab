/**
 * Core types of the CPU simulation engine.
 *
 * Nothing in src/cpu depends on React or the DOM. The engine is a pure,
 * deterministic state machine: (state, control context) -> next state.
 */

/** The 16 control signals of the original control word, most significant bit first. */
export const BASE_SIGNALS = [
  'HLT', 'MI', 'RI', 'RO', 'IO', 'II', 'AI', 'AO',
  'EO', 'SU', 'BI', 'OI', 'CE', 'CO', 'J', 'FI',
] as const

/** Additional ALU function-select lines that exist only in extended mode. */
export const EXT_SIGNALS = ['X2', 'X1', 'X0'] as const

export type BaseSignal = (typeof BASE_SIGNALS)[number]
export type ExtSignal = (typeof EXT_SIGNALS)[number]
export type SignalName = BaseSignal | ExtSignal

/**
 * Bit masks of the control word. The low 16 bits are identical to the
 * constants in Ben Eater's microcode-eeprom-with-flags.ino, so a word from
 * that sketch can be used here unchanged. Bits 16..18 are the extended ALU
 * function-select lines.
 */
export const SIG: Record<SignalName, number> = {
  HLT: 0b1000000000000000,
  MI: 0b0100000000000000,
  RI: 0b0010000000000000,
  RO: 0b0001000000000000,
  IO: 0b0000100000000000,
  II: 0b0000010000000000,
  AI: 0b0000001000000000,
  AO: 0b0000000100000000,
  EO: 0b0000000010000000,
  SU: 0b0000000001000000,
  BI: 0b0000000000100000,
  OI: 0b0000000000010000,
  CE: 0b0000000000001000,
  CO: 0b0000000000000100,
  J: 0b0000000000000010,
  FI: 0b0000000000000001,
  X0: 1 << 16,
  X1: 1 << 17,
  X2: 1 << 18,
}

export const ALL_SIGNALS: SignalName[] = [...BASE_SIGNALS, ...EXT_SIGNALS]
export const BASE_MASK = 0xffff
export const EXT_MASK = SIG.X0 | SIG.X1 | SIG.X2

/** Number of microsteps per instruction. The step counter is reset when it reaches 5. */
export const STEPS_PER_INSTRUCTION = 5
export const RAM_SIZE = 16

/** The stored (sequential) state of the machine. Everything else is derived combinationally. */
export interface CPUState {
  /** Program counter, 4 bits. */
  pc: number
  /** Memory address register, 4 bits. */
  mar: number
  /** 16 x 8-bit RAM. */
  ram: Uint8Array
  /** Instruction register, 8 bits. */
  ir: number
  /** Register A (accumulator), 8 bits. */
  a: number
  /** Register B, 8 bits. */
  b: number
  /** Output register, 8 bits. */
  out: number
  /** Flags register. */
  carryFlag: boolean
  zeroFlag: boolean
  /** Microstep counter, 0..4 (T0..T4). */
  microstep: number
  /** Current clock level. Registers capture on 0 -> 1, the step counter advances on 1 -> 0. */
  clk: 0 | 1
  /** Number of rising clock edges since reset. */
  cycle: number
  /** Address the instruction now in execution was fetched from (bookkeeping, not hardware). */
  instrAddr: number
}

export type BusSourceId = 'PC' | 'RAM' | 'IR' | 'A' | 'ALU'
export type LoadTargetId = 'MAR' | 'RAM' | 'IR' | 'A' | 'B' | 'OUT' | 'PC' | 'FLAGS'
export type ComponentId =
  | 'CLOCK' | 'PC' | 'MAR' | 'RAM' | 'IR' | 'A' | 'B' | 'ALU' | 'FLAGS' | 'OUT' | 'CONTROL' | 'BUS'

export interface BusDriver {
  source: BusSourceId
  signal: SignalName
  /** Value the source places on the bus (already masked to the lines it drives). */
  value: number
  /** Which bus lines this source actually drives. PC and IR drive only bits 3..0. */
  mask: number
}

export type BusStatus = 'undriven' | 'driven' | 'contention' | 'invalid'

export interface BusState {
  status: BusStatus
  drivers: BusDriver[]
  /**
   * Resolved bus value. null when the bus is undriven, in contention, or
   * driven by a source whose output is undefined.
   */
  value: number | null
  /** Lines actively driven by the (single) source; the rest are held low by the pull-down resistors. */
  drivenMask: number
}

export interface AluState {
  /** 4-bit function selector: X2 X1 X0 SU. */
  selector: number
  /** Id of the operation assigned to the selector, or null if none is assigned. */
  opId: string | null
  opName: string
  /** Human-readable form, e.g. "A + B". */
  expression: string
  a: number
  b: number
  /** null when no operation is assigned to the selector. */
  result: number | null
  carry: boolean
  zero: boolean
}

/** A register update that will be committed at the next rising clock edge. */
export interface PendingLoad {
  target: LoadTargetId
  signal: SignalName
  /** Value to be captured; null when the load is inhibited by a bus fault. */
  value: number | null
  description: string
}

export type FaultKind =
  | 'BUS_CONTENTION'
  | 'UNDRIVEN_LOAD'
  | 'ALU_UNASSIGNED'

export interface Fault {
  kind: FaultKind
  message: string
  detail: string
  /** Components involved, for highlighting. */
  components: ComponentId[]
  signals: SignalName[]
}

export interface DecodedInstruction {
  /** Key into the microcode table: "op:N" or "ext:N". */
  key: string
  opcode: number
  operand: number
  /** Present when the instruction uses the extended (two-level) encoding. */
  subOpcode: number | null
  mnemonic: string
  /** False when no instruction is defined for this encoding. */
  defined: boolean
  operandKind: OperandKind
  /** e.g. "LDA 14" or "OUT". */
  text: string
}

/** Everything that follows combinationally from the stored state and the control source. */
export interface Evaluation {
  word: number
  signals: SignalName[]
  decoded: DecodedInstruction
  alu: AluState
  bus: BusState
  loads: PendingLoad[]
  faults: Fault[]
  /** True when HLT is asserted: the clock is gated off. */
  halted: boolean
  /** Flag-condition index used to address the microcode: (ZF << 1) | CF. */
  flagIndex: number
}

export interface StateChange {
  target: LoadTargetId | 'STEP'
  label: string
  from: number
  to: number
  /** For RAM writes: the address written. */
  address?: number
}

export type OperandKind = 'none' | 'address' | 'immediate'

export interface InstructionDef {
  mnemonic: string
  /** 4-bit primary opcode. */
  opcode: number
  /**
   * Secondary opcode carried in IR[3:0]. Only used with the extended
   * encoding, where `opcode` is the EXT prefix. Such instructions take no operand.
   */
  subOpcode?: number
  operand: OperandKind
  summary: string
  /** True for the eleven instructions of the original design. */
  original: boolean
}

/** Microcode for one instruction: [flagIndex 0..3][step 0..4] -> control word. */
export type MicroProgram = number[][]

export interface AluOperationDef {
  id: string
  name: string
  /** Display form using A and B, e.g. "A AND B". */
  expression: string
  description: string
  usesB: boolean
  builtin: boolean
  /** How the carry output is produced, for documentation. */
  carryRule: string
  /**
   * For custom operations: source text in the restricted ALU expression
   * language (see aluExpression.ts). Never evaluated as JavaScript.
   */
  formula?: string
}

export type CpuMode = 'compat' | 'extended'

/** The configurable part of the machine: instruction set, microcode ROM and ALU function table. */
export interface MachineConfig {
  mode: CpuMode
  instructions: InstructionDef[]
  /** Keyed by instruction key ("op:N" / "ext:N"). */
  microcode: Record<string, MicroProgram>
  /** ALU operation library. */
  aluOps: AluOperationDef[]
  /** 16 selector codes (X2 X1 X0 SU) -> operation id. */
  aluSelect: (string | null)[]
  /** Opcode that escapes to the two-level extended encoding, or null if not available. */
  extPrefix: number | null
}

export type ControlSource =
  | { source: 'auto' }
  | { source: 'manual'; word: number }

export interface ExecContext {
  config: MachineConfig
  control: ControlSource
}
