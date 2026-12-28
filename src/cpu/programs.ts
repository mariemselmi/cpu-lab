import type { CpuMode } from './types'

export interface ExampleProgram {
  id: string
  name: string
  mode: CpuMode
  description: string
  source: string
}

/** The mandatory demonstration program: 28 + 14 = 42. */
export const DEFAULT_PROGRAM: ExampleProgram = {
  id: 'add',
  name: 'Add two numbers (28 + 14)',
  mode: 'compat',
  description: 'Loads RAM[14] into A, adds RAM[15] and sends the sum to the output register.',
  source: `; Add two numbers and display the sum
        LDA 14      ; A <- RAM[14]
        ADD 15      ; A <- A + RAM[15]
        OUT         ; output register <- A

        .org 14
        .byte 28    ; first operand
        .byte 14    ; second operand
`,
}

export const EXAMPLE_PROGRAMS: ExampleProgram[] = [
  DEFAULT_PROGRAM,
  {
    id: 'sub',
    name: 'Subtract (28 - 14)',
    mode: 'compat',
    description: 'Subtracts RAM[15] from RAM[14]. The carry flag is set because no borrow occurs.',
    source: `; Subtract two numbers
        LDA 14
        SUB 15
        OUT
        HLT

        .org 14
        .byte 28
        .byte 14
`,
  },
  {
    id: 'count3',
    name: 'Count by threes (JMP loop)',
    mode: 'compat',
    description: 'An endless loop that adds 3 to A and displays every result.',
    source: `; Count upward in steps of three
        LDI 3
        STA 15      ; RAM[15] <- 3
        LDI 0
loop:   ADD 15
        OUT
        JMP loop
`,
  },
  {
    id: 'updown',
    name: 'Count up and down (JC / JZ)',
    mode: 'compat',
    description: 'Counts up until the addition carries, then down until the result is zero, and repeats.',
    source: `; Count up to 255, then down to 0, forever
up:     OUT
        ADD one
        JC down     ; carry: 255 + 1 wrapped to 0
        JMP up
down:   SUB one
        OUT
        JZ up       ; zero: start counting up again
        JMP down

        .org 15
one:    .byte 1
`,
  },
  {
    id: 'multiply',
    name: 'Multiply (7 x 6)',
    mode: 'compat',
    description: 'Multiplies by repeated addition. Uses conditional jumps and all sixteen bytes of memory.',
    source: `; product = x * y by repeated addition
top:    LDA x
        SUB one
        JC  more    ; no borrow: x was at least 1
        LDA product
        OUT
        HLT
more:   STA x       ; x <- x - 1
        LDA product
        ADD y
        STA product
        JMP top

        .org 12
one:     .byte 1
product: .byte 0
x:       .byte 7
y:       .byte 6
`,
  },
  {
    id: 'fibonacci',
    name: 'Fibonacci sequence',
    mode: 'compat',
    description: 'Displays Fibonacci numbers until the sum no longer fits in eight bits, then starts over.',
    source: `; Fibonacci numbers: 1 1 2 3 5 8 13 ... 233
start:  LDI 1
        STA x
        LDI 0
loop:   STA y
        OUT
        LDA x
        ADD y
        STA x
        OUT
        LDA y
        ADD x
        JC  start   ; overflow: restart
        JMP loop

        .org 14
x:      .byte 0
y:      .byte 0
`,
  },
  {
    id: 'ext-logic',
    name: 'Bit masking (extended mode)',
    mode: 'extended',
    description: 'Uses the extended ALU operations AND, SHL and XOR. Requires extended mode.',
    source: `; Extended mode: isolate the low nibble, double it, flip all bits
        LDA value
        AND mask    ; A <- A AND 0000 1111
        OUT
        SHL         ; A <- A << 1
        OUT
        XOR ones    ; A <- A XOR 1111 1111
        OUT
        HLT

        .org 13
value:  .byte 0b10110110
mask:   .byte 0b00001111
ones:   .byte 0b11111111
`,
  },
  {
    id: 'ext-countdown',
    name: 'Countdown with DEC (extended mode)',
    mode: 'extended',
    description: 'Counts down from 10 to 0 using DEC and JZ, then halts. Requires extended mode.',
    source: `; Extended mode: count down from 10
        LDI 10
loop:   OUT
        DEC
        JZ done
        JMP loop
done:   OUT
        HLT
`,
  },
]

/** Mnemonics offered by the ALU bench, in display order. Unary operations ignore operand B. */
export const ALU_BENCH_OPS = ['ADD', 'SUB', 'MUL', 'AND', 'OR', 'XOR', 'NOT', 'INC', 'DEC', 'SHL', 'SHR'] as const
export const ALU_BENCH_UNARY = new Set(['NOT', 'INC', 'DEC', 'SHL', 'SHR'])

/** A four-instruction program that applies one ALU operation to two operands and displays the result. */
export function aluBenchProgram(mnemonic: string, a: number, b: number): string {
  const unary = ALU_BENCH_UNARY.has(mnemonic)
  return `; ALU bench: ${mnemonic}
        LDA 14      ; A <- first operand
        ${unary ? mnemonic.padEnd(12) : `${mnemonic} 15`.padEnd(12)}; A <- ALU result
        OUT
        HLT

        .org 14
        .byte ${a & 0xff}
${unary ? '' : `        .byte ${b & 0xff}\n`}`
}
