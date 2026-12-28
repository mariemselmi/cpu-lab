/**
 * Two-pass assembler for the 16-byte machine.
 *
 * Syntax, one statement per line:
 *
 *   LDA 14          ; instruction with an address operand
 *   LDI 5           ; instruction with an immediate operand (0..15)
 *   OUT             ; instruction without operand
 *   loop:  ADD x    ; a label marks the address of the statement after it
 *   .org 14         ; continue assembling at address 14
 *   .byte 28        ; a data byte (also: .data, DB)
 *   x: .byte 0b101  ; labels work for data, too
 *   14: 28          ; shorthand: place a data byte at an address
 *
 * Numbers are decimal, 0x.. / $.. hexadecimal or 0b.. binary. Mnemonics and
 * directives are case-insensitive. Comments start with ';' or '//'.
 * The mnemonics available are those of the active machine configuration.
 */
import { encodeInstruction } from './instructionSet'
import { RAM_SIZE, type InstructionDef, type MachineConfig } from './types'

export interface AsmError {
  line: number
  message: string
}

export interface ListingEntry {
  address: number
  value: number
  line: number
  kind: 'instruction' | 'data'
  text: string
}

export interface AsmResult {
  ok: boolean
  image: Uint8Array
  errors: AsmError[]
  listing: ListingEntry[]
  /** kind of each memory cell: what the assembler placed there, if anything. */
  cellKinds: ('instruction' | 'data' | null)[]
  labels: Record<string, number>
}

function parseNumber(text: string): number | null {
  const t = text.trim()
  if (/^0x[0-9a-f]+$/i.test(t)) return parseInt(t.slice(2), 16)
  if (/^\$[0-9a-f]+$/i.test(t)) return parseInt(t.slice(1), 16)
  if (/^0b[01]+$/i.test(t)) return parseInt(t.slice(2), 2)
  if (/^-?[0-9]+$/.test(t)) return Number(t)
  return null
}

interface Statement {
  line: number
  address: number
  kind: 'instruction' | 'data'
  def?: InstructionDef
  operandText?: string
  text: string
}

export function assemble(source: string, config: MachineConfig): AsmResult {
  const errors: AsmError[] = []
  const labels: Record<string, number> = {}
  const statements: Statement[] = []
  const byMnemonic = new Map(config.instructions.map((d) => [d.mnemonic.toUpperCase(), d]))
  let address = 0

  const lines = source.split(/\r?\n/)
  // Pass 1: assign addresses, collect labels.
  lines.forEach((raw, idx) => {
    const line = idx + 1
    let text = raw.replace(/(;|\/\/).*$/, '').trim()
    if (!text) return

    // "14: 28" shorthand places a data byte at an explicit address.
    const placed = /^(0x[0-9a-f]+|\$[0-9a-f]+|0b[01]+|[0-9]+)\s*:\s*(.+)$/i.exec(text)
    if (placed) {
      const at = parseNumber(placed[1])
      if (at === null || at < 0 || at >= RAM_SIZE) {
        errors.push({ line, message: `Address ${placed[1]} is outside 0..${RAM_SIZE - 1}.` })
        return
      }
      address = at
      text = `.byte ${placed[2]}`
    }

    // Labels (possibly several) at the start of the line.
    for (;;) {
      const m = /^([A-Za-z_][A-Za-z0-9_]*)\s*:\s*(.*)$/.exec(text)
      if (!m) break
      const name = m[1]
      if (byMnemonic.has(name.toUpperCase())) {
        errors.push({ line, message: `"${name}" is an instruction mnemonic and cannot be used as a label.` })
      } else if (name in labels) {
        errors.push({ line, message: `Label "${name}" is defined more than once.` })
      } else {
        labels[name] = address
      }
      text = m[2].trim()
    }
    if (!text) return

    const [head, ...rest] = text.split(/\s+/)
    const upper = head.toUpperCase()
    const operandText = rest.join(' ').trim()

    if (upper === '.ORG' || upper === 'ORG') {
      const at = parseNumber(operandText)
      if (at === null || at < 0 || at >= RAM_SIZE) {
        errors.push({ line, message: `.org needs an address from 0 to ${RAM_SIZE - 1}.` })
      } else {
        address = at
      }
      return
    }

    const isData = upper === '.BYTE' || upper === '.DATA' || upper === 'DB'
    const def = byMnemonic.get(upper)
    if (!isData && !def) {
      const hint = config.mode === 'compat' ? ' (extended instructions require extended mode)' : ''
      errors.push({ line, message: `Unknown instruction "${head}"${hint}.` })
      return
    }
    if (address >= RAM_SIZE) {
      errors.push({ line, message: `The program does not fit: memory has only ${RAM_SIZE} bytes.` })
      return
    }
    statements.push({ line, address, kind: isData ? 'data' : 'instruction', def, operandText, text })
    address++
  })

  // Pass 2: resolve operands and emit bytes.
  const image = new Uint8Array(RAM_SIZE)
  const cellKinds: AsmResult['cellKinds'] = new Array(RAM_SIZE).fill(null)
  const listing: ListingEntry[] = []
  const used = new Map<number, number>()

  const resolve = (text: string): number | null => {
    const n = parseNumber(text)
    if (n !== null) return n
    return text in labels ? labels[text] : null
  }

  for (const st of statements) {
    let value: number | null = null
    if (st.kind === 'data') {
      if (!st.operandText) {
        errors.push({ line: st.line, message: 'A data byte needs a value.' })
        continue
      }
      const v = resolve(st.operandText)
      if (v === null) errors.push({ line: st.line, message: `Cannot evaluate "${st.operandText}".` })
      else if (v < -128 || v > 255) errors.push({ line: st.line, message: `Value ${v} does not fit in 8 bits.` })
      else value = v & 0xff
    } else {
      const def = st.def!
      if (def.operand === 'none') {
        if (st.operandText) errors.push({ line: st.line, message: `${def.mnemonic} takes no operand.` })
        else value = encodeInstruction(def)
      } else if (!st.operandText) {
        errors.push({ line: st.line, message: `${def.mnemonic} needs ${def.operand === 'address' ? 'an address' : 'a value'} from 0 to 15.` })
      } else {
        const v = resolve(st.operandText)
        if (v === null) errors.push({ line: st.line, message: `Unknown label or number "${st.operandText}".` })
        else if (v < 0 || v > 15) errors.push({ line: st.line, message: `Operand ${v} does not fit in 4 bits (0..15).` })
        else value = encodeInstruction(def, v)
      }
    }
    if (value === null) continue
    if (used.has(st.address)) {
      errors.push({ line: st.line, message: `Address ${st.address} is already used by line ${used.get(st.address)}.` })
      continue
    }
    used.set(st.address, st.line)
    image[st.address] = value
    cellKinds[st.address] = st.kind
    listing.push({ address: st.address, value, line: st.line, kind: st.kind, text: st.text })
  }

  errors.sort((x, y) => x.line - y.line)
  listing.sort((x, y) => x.address - y.address)
  return { ok: errors.length === 0, image, errors, listing, cellKinds, labels }
}
