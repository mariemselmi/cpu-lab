import { RAM_SIZE, SIG, type CPUState, type SignalName } from './types'

export const mask4 = (v: number) => v & 0x0f
export const mask8 = (v: number) => v & 0xff

/** Static description of each register: width and the control signals that load / output it. */
export interface RegisterSpec {
  id: 'PC' | 'MAR' | 'IR' | 'A' | 'B' | 'OUT'
  name: string
  width: 4 | 8
  load: SignalName | null
  out: SignalName | null
}

export const REGISTERS: RegisterSpec[] = [
  { id: 'PC', name: 'Program counter', width: 4, load: 'J', out: 'CO' },
  { id: 'MAR', name: 'Memory address register', width: 4, load: 'MI', out: null },
  { id: 'IR', name: 'Instruction register', width: 8, load: 'II', out: 'IO' },
  { id: 'A', name: 'Register A', width: 8, load: 'AI', out: 'AO' },
  { id: 'B', name: 'Register B', width: 8, load: 'BI', out: null },
  { id: 'OUT', name: 'Output register', width: 8, load: 'OI', out: null },
]

/** Power-on / reset state. Reset clears every register and the step counter; RAM is not cleared. */
export function createState(ram?: ArrayLike<number>): CPUState {
  const mem = new Uint8Array(RAM_SIZE)
  if (ram) for (let i = 0; i < RAM_SIZE; i++) mem[i] = (ram[i] ?? 0) & 0xff
  return {
    pc: 0,
    mar: 0,
    ram: mem,
    ir: 0,
    a: 0,
    b: 0,
    out: 0,
    carryFlag: false,
    zeroFlag: false,
    microstep: 0,
    clk: 0,
    cycle: 0,
    instrAddr: 0,
  }
}

/** Reset line: clears registers, flags and step counter, keeps memory contents. */
export function resetState(state: CPUState): CPUState {
  return createState(state.ram)
}

export function cloneState(state: CPUState): CPUState {
  return { ...state, ram: new Uint8Array(state.ram) }
}

export function statesEqual(x: CPUState, y: CPUState): boolean {
  if (
    x.pc !== y.pc || x.mar !== y.mar || x.ir !== y.ir || x.a !== y.a || x.b !== y.b ||
    x.out !== y.out || x.carryFlag !== y.carryFlag || x.zeroFlag !== y.zeroFlag ||
    x.microstep !== y.microstep
  ) return false
  for (let i = 0; i < RAM_SIZE; i++) if (x.ram[i] !== y.ram[i]) return false
  return true
}

/* ---------- control-word helpers ---------- */

export function wordHas(word: number, signal: SignalName): boolean {
  return (word & SIG[signal]) !== 0
}

export function wordOf(...signals: SignalName[]): number {
  let w = 0
  for (const s of signals) w |= SIG[s]
  return w
}

/* ---------- number formatting ---------- */

export function toBin(value: number, width = 8): string {
  return (value >>> 0).toString(2).padStart(width, '0').slice(-width)
}

/** Binary with a space between nibbles: "0001 1100". */
export function toBinSpaced(value: number, width = 8): string {
  const s = toBin(value, width)
  return width === 8 ? `${s.slice(0, 4)} ${s.slice(4)}` : s
}

export function toHex(value: number, width = 8): string {
  return (value >>> 0).toString(16).toUpperCase().padStart(width / 4, '0')
}

/** Two's-complement interpretation of an 8-bit value. */
export function toSigned(value: number): number {
  return value & 0x80 ? (value & 0xff) - 256 : value & 0xff
}
