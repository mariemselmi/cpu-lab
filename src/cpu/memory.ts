import { RAM_SIZE, type CpuMode } from './types'

export function createRam(values?: ArrayLike<number>): Uint8Array {
  const ram = new Uint8Array(RAM_SIZE)
  if (values) for (let i = 0; i < RAM_SIZE; i++) ram[i] = (values[i] ?? 0) & 0xff
  return ram
}

/** Combinational read of the cell selected by the memory address register. */
export function readRam(ram: Uint8Array, mar: number): number {
  return ram[mar & 0x0f]
}

/** Returns a new RAM image with one cell replaced. */
export function writeRam(ram: Uint8Array, address: number, value: number): Uint8Array {
  const next = new Uint8Array(ram)
  next[address & 0x0f] = value & 0xff
  return next
}

/** File format used by program import / export. */
export interface ProgramFile {
  format: 'cpu-lab-program'
  version: 1
  name: string
  mode: CpuMode
  /** Sixteen byte values, address 0 first. */
  ram: number[]
  /** Assembly source, if the image was produced by the assembler. */
  source?: string
}

export function serializeProgram(name: string, mode: CpuMode, ram: Uint8Array, source?: string): string {
  const file: ProgramFile = { format: 'cpu-lab-program', version: 1, name, mode, ram: Array.from(ram), source }
  return JSON.stringify(file, null, 2)
}

export function parseProgramFile(text: string): ProgramFile {
  let data: unknown
  try { data = JSON.parse(text) } catch { throw new Error('The file is not valid JSON.') }
  const f = data as Partial<ProgramFile>
  if (!f || f.format !== 'cpu-lab-program') throw new Error('The file is not a CPU Laboratory program.')
  if (!Array.isArray(f.ram) || f.ram.length !== RAM_SIZE) throw new Error(`The program must contain exactly ${RAM_SIZE} memory bytes.`)
  for (const v of f.ram) {
    if (!Number.isInteger(v) || v < 0 || v > 255) throw new Error('Memory bytes must be integers from 0 to 255.')
  }
  return {
    format: 'cpu-lab-program',
    version: 1,
    name: typeof f.name === 'string' ? f.name.slice(0, 80) : 'Imported program',
    mode: f.mode === 'extended' ? 'extended' : 'compat',
    ram: f.ram,
    source: typeof f.source === 'string' ? f.source : undefined,
  }
}

/** Parse a user-entered byte: decimal, 0x.. / $.. hexadecimal, or 0b.. / 8-digit binary. */
export function parseByte(text: string, base?: 'bin' | 'hex' | 'dec'): number | null {
  const t = text.trim().replace(/[\s_]/g, '')
  if (t === '') return null
  let v: number
  if (base === 'bin' || (!base && /^(0b[01]+|[01]{8})$/i.test(t))) {
    const digits = t.replace(/^0b/i, '')
    if (!/^[01]{1,8}$/.test(digits)) return null
    v = parseInt(digits, 2)
  } else if (base === 'hex' || (!base && /^(0x|\$)[0-9a-f]+$/i.test(t))) {
    const digits = t.replace(/^(0x|\$)/i, '')
    if (!/^[0-9a-f]{1,2}$/i.test(digits)) return null
    v = parseInt(digits, 16)
  } else {
    if (!/^-?[0-9]+$/.test(t)) return null
    v = Number(t)
    if (v < 0 && v >= -128) v += 256
  }
  return Number.isInteger(v) && v >= 0 && v <= 255 ? v : null
}
