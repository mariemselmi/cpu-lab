import type { DecodedInstruction, InstructionDef, MachineConfig } from './types'

/**
 * The instruction set of the original design, as defined by the opcodes in
 * Ben Eater's microcode-eeprom-with-flags.ino. Opcodes 1001..1101 are not
 * assigned there; the ROM holds only the fetch cycle for them.
 */
export const ORIGINAL_INSTRUCTIONS: InstructionDef[] = [
  { mnemonic: 'NOP', opcode: 0b0000, operand: 'none', original: true, summary: 'No operation.' },
  { mnemonic: 'LDA', opcode: 0b0001, operand: 'address', original: true, summary: 'Load the contents of a memory address into A.' },
  { mnemonic: 'ADD', opcode: 0b0010, operand: 'address', original: true, summary: 'Add the contents of a memory address to A; update flags.' },
  { mnemonic: 'SUB', opcode: 0b0011, operand: 'address', original: true, summary: 'Subtract the contents of a memory address from A; update flags.' },
  { mnemonic: 'STA', opcode: 0b0100, operand: 'address', original: true, summary: 'Store A at a memory address.' },
  { mnemonic: 'LDI', opcode: 0b0101, operand: 'immediate', original: true, summary: 'Load the 4-bit operand itself into A.' },
  { mnemonic: 'JMP', opcode: 0b0110, operand: 'address', original: true, summary: 'Jump: load the operand into the program counter.' },
  { mnemonic: 'JC', opcode: 0b0111, operand: 'address', original: true, summary: 'Jump if the carry flag is set.' },
  { mnemonic: 'JZ', opcode: 0b1000, operand: 'address', original: true, summary: 'Jump if the zero flag is set.' },
  { mnemonic: 'OUT', opcode: 0b1110, operand: 'none', original: true, summary: 'Copy A to the output register.' },
  { mnemonic: 'HLT', opcode: 0b1111, operand: 'none', original: true, summary: 'Halt the clock.' },
]

/** Opcode reserved in extended mode as the prefix of the two-level encoding. */
export const EXT_PREFIX = 0b1101

/**
 * Instructions added by the default extended configuration.
 *
 * AND / OR / XOR / MUL take a memory operand and occupy four of the five free
 * primary opcodes. The five unary operations would not fit in the remaining
 * opcode space, so they use an explicit extended encoding instead of widening
 * the opcode: IR[7:4] = 1101 selects the extension page and IR[3:0] is a
 * secondary opcode. Extended-encoding instructions therefore take no operand.
 */
export const EXTENDED_INSTRUCTIONS: InstructionDef[] = [
  { mnemonic: 'AND', opcode: 0b1001, operand: 'address', original: false, summary: 'Bitwise AND of A with the contents of a memory address; update flags.' },
  { mnemonic: 'OR', opcode: 0b1010, operand: 'address', original: false, summary: 'Bitwise OR of A with the contents of a memory address; update flags.' },
  { mnemonic: 'XOR', opcode: 0b1011, operand: 'address', original: false, summary: 'Bitwise XOR of A with the contents of a memory address; update flags.' },
  { mnemonic: 'MUL', opcode: 0b1100, operand: 'address', original: false, summary: 'Multiply A by the contents of a memory address (low eight bits); update flags.' },
  { mnemonic: 'NOT', opcode: EXT_PREFIX, subOpcode: 0, operand: 'none', original: false, summary: 'Complement A; update flags.' },
  { mnemonic: 'INC', opcode: EXT_PREFIX, subOpcode: 1, operand: 'none', original: false, summary: 'Increment A; update flags.' },
  { mnemonic: 'DEC', opcode: EXT_PREFIX, subOpcode: 2, operand: 'none', original: false, summary: 'Decrement A; update flags.' },
  { mnemonic: 'SHL', opcode: EXT_PREFIX, subOpcode: 3, operand: 'none', original: false, summary: 'Shift A left one bit; carry receives bit 7.' },
  { mnemonic: 'SHR', opcode: EXT_PREFIX, subOpcode: 4, operand: 'none', original: false, summary: 'Shift A right one bit; carry receives bit 0.' },
]

export function instructionKey(def: Pick<InstructionDef, 'opcode' | 'subOpcode'>): string {
  return def.subOpcode === undefined ? `op:${def.opcode}` : `ext:${def.subOpcode}`
}

/** Key of the microcode row that an instruction-register value selects. */
export function keyForIr(ir: number, config: MachineConfig): string {
  const opcode = (ir >> 4) & 0x0f
  if (config.extPrefix !== null && opcode === config.extPrefix) return `ext:${ir & 0x0f}`
  return `op:${opcode}`
}

export function findInstruction(config: MachineConfig, key: string): InstructionDef | null {
  return config.instructions.find((d) => instructionKey(d) === key) ?? null
}

/** The 8-bit machine code of an instruction with a given operand. */
export function encodeInstruction(def: InstructionDef, operand = 0): number {
  if (def.subOpcode !== undefined) return ((def.opcode & 0x0f) << 4) | (def.subOpcode & 0x0f)
  return ((def.opcode & 0x0f) << 4) | (operand & 0x0f)
}

/** Instruction decoder: split IR into opcode / operand and look the instruction up. */
export function decode(ir: number, config: MachineConfig): DecodedInstruction {
  const opcode = (ir >> 4) & 0x0f
  const operand = ir & 0x0f
  const key = keyForIr(ir, config)
  const isExt = key.startsWith('ext:')
  const def = findInstruction(config, key)
  if (!def) {
    return {
      key, opcode, operand, subOpcode: isExt ? operand : null,
      mnemonic: '—', defined: false, operandKind: 'none',
      text: isExt ? `undefined (ext ${operand})` : `undefined (${opcode.toString(2).padStart(4, '0')})`,
    }
  }
  const text = def.operand === 'none' ? def.mnemonic : `${def.mnemonic} ${operand}`
  return {
    key, opcode, operand, subOpcode: isExt ? operand : null,
    mnemonic: def.mnemonic, defined: true, operandKind: def.operand, text,
  }
}

/** Disassemble a memory byte as if it were an instruction. */
export function disassemble(value: number, config: MachineConfig): string {
  return decode(value, config).text
}
