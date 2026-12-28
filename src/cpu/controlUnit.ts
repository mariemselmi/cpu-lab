/**
 * Microprogrammed control unit.
 *
 * The control word is a purely combinational function of the instruction
 * register, the microstep counter and the flags register, exactly like the
 * EEPROM lookup in the hardware. Nothing here is clocked.
 */
import { keyForIr } from './instructionSet'
import { microProgramFor } from './microcode'
import {
  ALL_SIGNALS, BASE_MASK, BASE_SIGNALS, SIG, STEPS_PER_INSTRUCTION,
  type CPUState, type ExecContext, type MachineConfig, type SignalName,
} from './types'

export function flagIndex(state: Pick<CPUState, 'zeroFlag' | 'carryFlag'>): number {
  return (state.zeroFlag ? 2 : 0) | (state.carryFlag ? 1 : 0)
}

/** Number of states of the instruction in IR: the length of its microprogram, 5 in the original machine. */
export function stepCount(state: CPUState, config: MachineConfig): number {
  return microProgramFor(config, keyForIr(state.ir, config))[flagIndex(state)]?.length ?? STEPS_PER_INSTRUCTION
}

/** Microcode ROM lookup: (IR, flags, step) -> control word. */
export function lookupControlWord(state: CPUState, config: MachineConfig): number {
  const program = microProgramFor(config, keyForIr(state.ir, config))
  const word = program[flagIndex(state)]?.[state.microstep % stepCount(state, config)] ?? 0
  // The X lines are not wired in compatibility mode.
  return config.mode === 'compat' ? word & BASE_MASK : word
}

/** The control word currently applied to the datapath, from the ROM or from the manual switches. */
export function activeControlWord(state: CPUState, ctx: ExecContext): number {
  if (ctx.control.source === 'manual') {
    return ctx.config.mode === 'compat' ? ctx.control.word & BASE_MASK : ctx.control.word
  }
  return lookupControlWord(state, ctx.config)
}

export function signalsOf(word: number): SignalName[] {
  return ALL_SIGNALS.filter((s) => (word & SIG[s]) !== 0)
}

/** Signals that exist in a configuration (the X lines only in extended mode). */
export function signalsFor(config: MachineConfig): SignalName[] {
  return config.mode === 'extended' ? ALL_SIGNALS : [...BASE_SIGNALS]
}

export function formatWord(word: number): string {
  const s = signalsOf(word)
  return s.length ? s.join(' ') : '—'
}

/**
 * Logical meaning and hardware polarity of each control signal.
 *
 * In the EEPROM every bit is stored active-high. Several chip inputs are
 * active-low, so the control board passes those lines through 74LS04
 * inverters. The simulator works with the logical (active = asserted) value
 * throughout; `activeLow` records which lines are inverted on the board,
 * following the overbars on the published control-logic schematic.
 */
export interface SignalInfo {
  name: SignalName
  title: string
  effect: string
  kind: 'bus-out' | 'bus-in' | 'control'
  component: string
  activeLow: boolean
  extended?: boolean
}

export const SIGNAL_INFO: Record<SignalName, SignalInfo> = {
  HLT: { name: 'HLT', title: 'Halt', effect: 'Gates the clock off. No further clock edges reach the machine until reset.', kind: 'control', component: 'CLOCK', activeLow: false },
  MI: { name: 'MI', title: 'Memory address register in', effect: 'MAR captures bus bits 3..0 at the clock edge.', kind: 'bus-in', component: 'MAR', activeLow: true },
  RI: { name: 'RI', title: 'RAM in', effect: 'RAM writes the bus value to the address held in MAR at the clock edge.', kind: 'bus-in', component: 'RAM', activeLow: false },
  RO: { name: 'RO', title: 'RAM out', effect: 'RAM drives the bus with the contents of the address held in MAR.', kind: 'bus-out', component: 'RAM', activeLow: true },
  IO: { name: 'IO', title: 'Instruction register out', effect: 'IR drives bus bits 3..0 with its operand field.', kind: 'bus-out', component: 'IR', activeLow: true },
  II: { name: 'II', title: 'Instruction register in', effect: 'IR captures the bus (all eight bits) at the clock edge.', kind: 'bus-in', component: 'IR', activeLow: true },
  AI: { name: 'AI', title: 'A register in', effect: 'Register A captures the bus at the clock edge.', kind: 'bus-in', component: 'A', activeLow: true },
  AO: { name: 'AO', title: 'A register out', effect: 'Register A drives the bus.', kind: 'bus-out', component: 'A', activeLow: true },
  EO: { name: 'EO', title: 'ALU out (sum out)', effect: 'The ALU drives the bus with its result.', kind: 'bus-out', component: 'ALU', activeLow: true },
  SU: { name: 'SU', title: 'Subtract', effect: 'Selects subtraction: B is inverted and the adder carry input is set.', kind: 'control', component: 'ALU', activeLow: false },
  BI: { name: 'BI', title: 'B register in', effect: 'Register B captures the bus at the clock edge.', kind: 'bus-in', component: 'B', activeLow: true },
  OI: { name: 'OI', title: 'Output register in', effect: 'The output register captures the bus at the clock edge.', kind: 'bus-in', component: 'OUT', activeLow: false },
  CE: { name: 'CE', title: 'Counter enable', effect: 'The program counter increments at the clock edge.', kind: 'control', component: 'PC', activeLow: false },
  CO: { name: 'CO', title: 'Counter out', effect: 'The program counter drives bus bits 3..0.', kind: 'bus-out', component: 'PC', activeLow: true },
  J: { name: 'J', title: 'Jump', effect: 'The program counter loads bus bits 3..0 at the clock edge.', kind: 'bus-in', component: 'PC', activeLow: true },
  FI: { name: 'FI', title: 'Flags in', effect: 'The flags register captures the ALU carry and zero outputs at the clock edge.', kind: 'control', component: 'FLAGS', activeLow: true },
  X2: { name: 'X2', title: 'ALU function select bit 2', effect: 'Extended mode: bit 3 of the ALU function selector (X2 X1 X0 SU).', kind: 'control', component: 'ALU', activeLow: false, extended: true },
  X1: { name: 'X1', title: 'ALU function select bit 1', effect: 'Extended mode: bit 2 of the ALU function selector (X2 X1 X0 SU).', kind: 'control', component: 'ALU', activeLow: false, extended: true },
  X0: { name: 'X0', title: 'ALU function select bit 0', effect: 'Extended mode: bit 1 of the ALU function selector (X2 X1 X0 SU).', kind: 'control', component: 'ALU', activeLow: false, extended: true },
}
