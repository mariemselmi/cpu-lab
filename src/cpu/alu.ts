/**
 * Arithmetic logic unit.
 *
 * The ALU is purely combinational: it continuously computes a result from
 * registers A and B and never modifies them. The result reaches the bus only
 * when EO is asserted, and the flags register captures the carry and zero
 * outputs only when FI is asserted at a clock edge.
 *
 * Function selection is separate from instruction decoding. The ALU sees a
 * 4-bit selector (X2 X1 X0 SU); the instruction decoder never talks to the
 * ALU directly. Microcode asserts selector lines, and the function table
 * (MachineConfig.aluSelect) maps selector codes to operations.
 */
import { evalAluNode, parseAluFormula, type AluNode } from './aluExpression'
import { SIG, type AluOperationDef, type AluState, type MachineConfig } from './types'

export interface AluOutput {
  result: number
  carry: boolean
  zero: boolean
}

type Compute = (a: number, b: number) => { value: number; carry: boolean }

/**
 * Built-in operations. ADD and SUB reproduce the 74LS283 adder chain with the
 * 74LS86 XOR gates on the B input: subtraction is A + NOT(B) + 1, so the
 * carry output is 1 when NO borrow occurs (A >= B).
 */
const BUILTIN: Record<string, Compute> = {
  add: (a, b) => { const s = a + b; return { value: s, carry: s > 0xff } },
  sub: (a, b) => { const s = a + (b ^ 0xff) + 1; return { value: s, carry: s > 0xff } },
  mul: (a, b) => { const p = a * b; return { value: p, carry: p > 0xff } },
  and: (a, b) => ({ value: a & b, carry: false }),
  or: (a, b) => ({ value: a | b, carry: false }),
  xor: (a, b) => ({ value: a ^ b, carry: false }),
  not: (a) => ({ value: a ^ 0xff, carry: false }),
  inc: (a) => { const s = a + 1; return { value: s, carry: s > 0xff } },
  dec: (a) => { const s = a + 0xff; return { value: s, carry: s > 0xff } },
  shl: (a) => ({ value: a << 1, carry: (a & 0x80) !== 0 }),
  shr: (a) => ({ value: a >> 1, carry: (a & 0x01) !== 0 }),
}

export const BUILTIN_ALU_OPS: AluOperationDef[] = [
  { id: 'add', name: 'ADD', expression: 'A + B', usesB: true, builtin: true,
    description: 'Eight-bit addition (two 74LS283 adders).',
    carryRule: 'Carry out of bit 7.' },
  { id: 'sub', name: 'SUB', expression: 'A - B', usesB: true, builtin: true,
    description: 'Subtraction computed as A + NOT(B) + 1: SU inverts B through the XOR gates and sets the carry input.',
    carryRule: 'Carry out of the adder: 1 when no borrow occurs (A >= B).' },
  { id: 'mul', name: 'MUL', expression: 'A × B', usesB: true, builtin: true,
    description: 'Unsigned multiplication; the result is the low eight bits of the product. Not part of the original hardware.',
    carryRule: '1 when the product does not fit in eight bits.' },
  { id: 'and', name: 'AND', expression: 'A AND B', usesB: true, builtin: true,
    description: 'Bitwise AND.', carryRule: 'Always 0.' },
  { id: 'or', name: 'OR', expression: 'A OR B', usesB: true, builtin: true,
    description: 'Bitwise OR.', carryRule: 'Always 0.' },
  { id: 'xor', name: 'XOR', expression: 'A XOR B', usesB: true, builtin: true,
    description: 'Bitwise exclusive OR.', carryRule: 'Always 0.' },
  { id: 'not', name: 'NOT', expression: 'NOT A', usesB: false, builtin: true,
    description: 'Bitwise complement of A.', carryRule: 'Always 0.' },
  { id: 'inc', name: 'INC', expression: 'A + 1', usesB: false, builtin: true,
    description: 'Increment A.', carryRule: 'Carry out of bit 7 (1 when A = 255).' },
  { id: 'dec', name: 'DEC', expression: 'A - 1', usesB: false, builtin: true,
    description: 'Decrement A, computed as A + 1111 1111.',
    carryRule: 'Carry out of the adder: 1 when no borrow occurs (A >= 1).' },
  { id: 'shl', name: 'SHL', expression: 'A << 1', usesB: false, builtin: true,
    description: 'Logical shift left by one position; bit 0 becomes 0.',
    carryRule: 'Bit 7 of A (the bit shifted out).' },
  { id: 'shr', name: 'SHR', expression: 'A >> 1', usesB: false, builtin: true,
    description: 'Logical shift right by one position; bit 7 becomes 0.',
    carryRule: 'Bit 0 of A (the bit shifted out).' },
]

const formulaCache = new Map<string, AluNode | Error>()

function compileFormula(formula: string): AluNode {
  let cached = formulaCache.get(formula)
  if (!cached) {
    try { cached = parseAluFormula(formula) } catch (e) { cached = e as Error }
    formulaCache.set(formula, cached)
  }
  if (cached instanceof Error) throw cached
  return cached
}

/** Execute one ALU operation on 8-bit operands. */
export function executeAlu(op: AluOperationDef, a: number, b: number): AluOutput {
  a &= 0xff
  b &= 0xff
  let value: number
  let carry: boolean
  if (op.builtin) {
    const fn = BUILTIN[op.id]
    if (!fn) throw new Error(`Unknown built-in ALU operation "${op.id}"`)
    ;({ value, carry } = fn(a, b))
  } else {
    if (!op.formula) throw new Error(`Custom ALU operation "${op.name}" has no formula`)
    value = evalAluNode(compileFormula(op.formula), a, b)
    carry = value < 0 || value > 0xff
  }
  const result = value & 0xff
  return { result, carry, zero: result === 0 }
}

/** The 4-bit ALU function selector encoded in a control word: X2 X1 X0 SU. */
export function aluSelector(word: number, config: MachineConfig): number {
  let sel = word & SIG.SU ? 1 : 0
  // In compatibility mode the X lines do not exist; only SU reaches the ALU.
  if (config.mode === 'extended') {
    if (word & SIG.X0) sel |= 2
    if (word & SIG.X1) sel |= 4
    if (word & SIG.X2) sel |= 8
  }
  return sel
}

export function selectorBits(sel: number): string {
  return sel.toString(2).padStart(4, '0')
}

/** Control-word bits that produce a given selector code. */
export function selectorToWord(sel: number): number {
  return (sel & 1 ? SIG.SU : 0) | (sel & 2 ? SIG.X0 : 0) | (sel & 4 ? SIG.X1 : 0) | (sel & 8 ? SIG.X2 : 0)
}

export function findAluOp(config: MachineConfig, id: string | null): AluOperationDef | null {
  if (!id) return null
  return config.aluOps.find((o) => o.id === id) ?? null
}

/** Combinational ALU evaluation for the current operands and control word. */
export function evaluateAlu(a: number, b: number, word: number, config: MachineConfig): AluState {
  const selector = aluSelector(word, config)
  const op = findAluOp(config, config.aluSelect[selector] ?? null)
  if (!op) {
    return { selector, opId: null, opName: 'unassigned', expression: '—', a, b, result: null, carry: false, zero: false }
  }
  const out = executeAlu(op, a, b)
  return { selector, opId: op.id, opName: op.name, expression: op.expression, a, b, ...out }
}
