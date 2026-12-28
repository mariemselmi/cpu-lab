/**
 * Restricted expression language for custom ALU operations.
 *
 * A custom operation is described by a formula over the operands A and B,
 * for example  ~(A & B)  or  (A << 1) | 1.  The formula is parsed into an
 * abstract syntax tree by the hand-written parser below and evaluated by a
 * small interpreter. It is never passed to eval / Function, so a formula can
 * do nothing except compute a number from A and B.
 *
 * Grammar (lowest precedence first):
 *   or     := xor ('|' xor)*
 *   xor    := and ('^' and)*
 *   and    := shift ('&' shift)*
 *   shift  := sum (('<<' | '>>') sum)*
 *   sum    := unary (('+' | '-') unary)*
 *   unary  := ('~' | '-') unary | atom
 *   atom   := 'A' | 'B' | number | '(' or ')'
 *   number := decimal | 0x.. | 0b..      (0..255)
 *
 * Semantics: operands are unsigned 8-bit values; arithmetic is carried out
 * on unbounded integers; '~' is the 8-bit complement. The ALU result is the
 * low 8 bits of the value and the carry output is 1 when the unwrapped value
 * lies outside 0..255.
 */

export type AluNode =
  | { kind: 'var'; name: 'A' | 'B' }
  | { kind: 'num'; value: number }
  | { kind: 'unary'; op: '~' | '-'; arg: AluNode }
  | { kind: 'binary'; op: '+' | '-' | '&' | '|' | '^' | '<<' | '>>'; left: AluNode; right: AluNode }

export const MAX_FORMULA_LENGTH = 80

export class AluFormulaError extends Error {}

type Token = { type: 'var' | 'num' | 'op' | 'lparen' | 'rparen'; text: string; value?: number }

function tokenize(src: string): Token[] {
  const tokens: Token[] = []
  let i = 0
  while (i < src.length) {
    const ch = src[i]
    if (/\s/.test(ch)) { i++; continue }
    if (ch === 'A' || ch === 'a' || ch === 'B' || ch === 'b') {
      if (/[A-Za-z0-9_]/.test(src[i + 1] ?? '')) throw new AluFormulaError(`Unknown name near "${src.slice(i, i + 6)}"`)
      tokens.push({ type: 'var', text: ch.toUpperCase() }); i++; continue
    }
    if (/[0-9]/.test(ch)) {
      const m = /^(0[xX][0-9a-fA-F]+|0[bB][01]+|[0-9]+)/.exec(src.slice(i))!
      const text = m[1]
      const value = /^0[bB]/.test(text) ? parseInt(text.slice(2), 2) : Number(text)
      if (!Number.isInteger(value) || value < 0 || value > 255) throw new AluFormulaError(`Constant ${text} is outside 0..255`)
      if (/[A-Za-z0-9_]/.test(src[i + text.length] ?? '')) throw new AluFormulaError(`Malformed number "${text}${src[i + text.length]}"`)
      tokens.push({ type: 'num', text, value }); i += text.length; continue
    }
    if (src.startsWith('<<', i) || src.startsWith('>>', i)) { tokens.push({ type: 'op', text: src.slice(i, i + 2) }); i += 2; continue }
    if ('+-&|^~'.includes(ch)) { tokens.push({ type: 'op', text: ch }); i++; continue }
    if (ch === '(') { tokens.push({ type: 'lparen', text: ch }); i++; continue }
    if (ch === ')') { tokens.push({ type: 'rparen', text: ch }); i++; continue }
    throw new AluFormulaError(`Unexpected character "${ch}"`)
  }
  return tokens
}

export function parseAluFormula(src: string): AluNode {
  if (src.length > MAX_FORMULA_LENGTH) throw new AluFormulaError(`Formula is longer than ${MAX_FORMULA_LENGTH} characters`)
  const tokens = tokenize(src)
  if (tokens.length === 0) throw new AluFormulaError('Formula is empty')
  let pos = 0
  const peek = () => tokens[pos]
  const isOp = (...ops: string[]) => peek()?.type === 'op' && ops.includes(peek().text)

  const level = (next: () => AluNode, ...ops: string[]) => (): AluNode => {
    let left = next()
    while (isOp(...ops)) {
      const op = tokens[pos++].text as '+'
      left = { kind: 'binary', op, left, right: next() }
    }
    return left
  }

  const atom = (): AluNode => {
    const t = tokens[pos++]
    if (!t) throw new AluFormulaError('Formula ends unexpectedly')
    if (t.type === 'var') return { kind: 'var', name: t.text as 'A' | 'B' }
    if (t.type === 'num') return { kind: 'num', value: t.value! }
    if (t.type === 'lparen') {
      const inner = or()
      if (tokens[pos++]?.type !== 'rparen') throw new AluFormulaError('Missing closing parenthesis')
      return inner
    }
    throw new AluFormulaError(`Unexpected "${t.text}"`)
  }
  const unary = (): AluNode => {
    if (isOp('~', '-')) {
      const op = tokens[pos++].text as '~' | '-'
      return { kind: 'unary', op, arg: unary() }
    }
    return atom()
  }
  const sum = level(unary, '+', '-')
  const shift = level(sum, '<<', '>>')
  const and = level(shift, '&')
  const xor = level(and, '^')
  const or: () => AluNode = level(xor, '|')

  const tree = or()
  if (pos < tokens.length) throw new AluFormulaError(`Unexpected "${tokens[pos].text}"`)
  return tree
}

/** Evaluate to an unbounded integer (before wrapping to 8 bits). */
export function evalAluNode(node: AluNode, a: number, b: number): number {
  switch (node.kind) {
    case 'var': return node.name === 'A' ? a & 0xff : b & 0xff
    case 'num': return node.value
    case 'unary': {
      const v = evalAluNode(node.arg, a, b)
      return node.op === '~' ? (v & 0xff) ^ 0xff : -v
    }
    case 'binary': {
      const l = evalAluNode(node.left, a, b)
      const r = evalAluNode(node.right, a, b)
      switch (node.op) {
        case '+': return l + r
        case '-': return l - r
        case '&': return (l & 0xffff) & (r & 0xffff)
        case '|': return (l & 0xffff) | (r & 0xffff)
        case '^': return (l & 0xffff) ^ (r & 0xffff)
        case '<<': return (l & 0xffff) * 2 ** Math.min(Math.max(r, 0), 8)
        case '>>': return Math.floor((l & 0xffff) / 2 ** Math.min(Math.max(r, 0), 16))
      }
    }
  }
}

export function formulaUsesB(node: AluNode): boolean {
  switch (node.kind) {
    case 'var': return node.name === 'B'
    case 'num': return false
    case 'unary': return formulaUsesB(node.arg)
    case 'binary': return formulaUsesB(node.left) || formulaUsesB(node.right)
  }
}

/** Returns null when the formula is valid, otherwise the error message. */
export function validateAluFormula(src: string): string | null {
  try { parseAluFormula(src); return null } catch (e) { return (e as Error).message }
}
