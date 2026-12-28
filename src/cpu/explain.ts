/**
 * Plain-language explanation of the current microstep.
 *
 * Every sentence is generated from the evaluated machine state (control word,
 * resolved bus, pending register loads), never from a script, so the text
 * stays correct for edited RAM, edited microcode and manual control words.
 */
import { toBinSpaced } from './registers'
import { SIG, type CPUState, type Evaluation, type SignalName } from './types'

export interface StepExplanation {
  /** e.g. "T3 — Load A from memory". */
  title: string
  phase: 'fetch' | 'execute' | 'idle' | 'halt' | 'manual'
  /** Which component drives the bus, e.g. "RAM (RO)". */
  driver: string | null
  /** Which components capture at the clock edge, e.g. ["Register A (AI)"]. */
  receivers: string[]
  signals: SignalName[]
  /** What the active signals do, one sentence per item. */
  lines: string[]
  /** What will be different after the clock edge. */
  after: string[]
  /** Why the operation is needed. */
  why: string
}

const SOURCE_LABEL: Record<string, string> = {
  PC: 'Program counter', RAM: 'RAM', IR: 'Instruction register', A: 'Register A', ALU: 'ALU',
}
const TARGET_LABEL: Record<string, string> = {
  MAR: 'Memory address register', RAM: 'RAM', IR: 'Instruction register', A: 'Register A',
  B: 'Register B', OUT: 'Output register', PC: 'Program counter', FLAGS: 'Flags register',
}

const { HLT, MI, RI, RO, IO, II, AI, AO, EO, SU, BI, OI, CE, CO, J, FI, X0, X1, X2 } = SIG
const SELECT = SU | X0 | X1 | X2

interface Pattern {
  match: (word: number) => boolean
  title: (ev: Evaluation) => string
  why: (ev: Evaluation, state: CPUState) => string
}

const PATTERNS: Pattern[] = [
  {
    match: (w) => w === (MI | CO),
    title: () => 'Address the next instruction',
    why: () =>
      'RAM can only output the cell that the MAR selects. Before an instruction can be read, its address — held in the program counter — must be copied into the MAR.',
  },
  {
    match: (w) => w === (RO | II | CE),
    title: () => 'Load the instruction register, advance the program counter',
    why: () =>
      'The instruction must stay in the instruction register for the rest of the cycle so that the control unit can decode it. Incrementing the program counter in the same step makes it point at the following instruction.',
  },
  {
    match: (w) => w === (IO | MI),
    title: () => 'Address the operand',
    why: () =>
      'The low four bits of this instruction are a memory address. Copying them into the MAR makes RAM select the cell the instruction refers to.',
  },
  {
    match: (w) => w === (RO | AI),
    title: () => 'Load A from memory',
    why: () => 'This is the transfer the instruction exists for: the addressed memory cell is copied into the accumulator.',
  },
  {
    match: (w) => w === (RO | BI),
    title: () => 'Load B from memory',
    why: () =>
      'The ALU takes its second operand directly from register B. The memory operand must be placed in B before the ALU can combine it with A.',
  },
  {
    match: (w) => (w & ~SELECT) === (EO | AI | FI),
    title: (ev) => `Compute ${ev.alu.expression} and store the result in A`,
    why: () =>
      'The ALU result is always available combinationally; EO puts it on the bus and AI captures it into A at the clock edge. FI records the carry and zero outputs so that a later JC or JZ can test them.',
  },
  {
    match: (w) => w === (AO | RI),
    title: () => 'Store A in memory',
    why: () => 'A drives the bus and RAM writes the bus value into the cell that the MAR selected in the previous step.',
  },
  {
    match: (w) => w === (IO | AI),
    title: () => 'Load the immediate operand into A',
    why: () =>
      'For an immediate instruction the operand is the data itself, not an address. The instruction register drives bus bits 3..0; bits 7..4 are held low by the pull-down resistors, so A receives a value from 0 to 15.',
  },
  {
    match: (w) => w === (IO | J),
    title: (ev) =>
      ev.decoded.mnemonic === 'JC' || ev.decoded.mnemonic === 'JZ'
        ? 'Condition true: load the jump address into the program counter'
        : 'Load the jump address into the program counter',
    why: (ev) =>
      ev.decoded.mnemonic === 'JC' || ev.decoded.mnemonic === 'JZ'
        ? `The flags register is part of the microcode ROM address. With the ${ev.decoded.mnemonic === 'JC' ? 'carry' : 'zero'} flag set, the ROM row for this instruction contains IO J at T2, which turns the instruction into a jump.`
        : 'Loading the program counter changes which instruction the next fetch cycle reads; that is all a jump is.',
  },
  {
    match: (w) => w === (AO | OI),
    title: () => 'Copy A to the output register',
    why: () =>
      'The display is wired to the output register, not to A. The value must be latched there so that it stays visible while A goes on to hold other results.',
  },
  {
    match: (w) => (w & HLT) !== 0,
    title: () => 'Halt the clock',
    why: () => 'HLT gates the clock signal off. With no further clock edges, no register can change and the step counter stops. Reset releases the halt.',
  },
]

function describeIdle(ev: Evaluation, state: CPUState): { title: string; why: string } {
  const m = ev.decoded.mnemonic
  if (state.microstep === 2 && (m === 'JC' || m === 'JZ')) {
    const flag = m === 'JC' ? 'carry' : 'zero'
    return {
      title: 'Condition false: no jump',
      why: `The ${flag} flag is 0, so the microcode ROM row selected by the flags holds no IO J for this step. The program counter keeps the address of the next instruction.`,
    }
  }
  return {
    title: 'Unused microstep',
    why: `${ev.decoded.defined ? m : 'This encoding'} needs no further work. The step counter is reset only when it reaches 5, so every instruction occupies five clock cycles and the remaining steps pass with no control signal asserted.`,
  }
}

export function explainStep(state: CPUState, ev: Evaluation, manual: boolean): StepExplanation {
  const word = ev.word
  const lines: string[] = []
  const after: string[] = []

  // --- bus source(s)
  for (const d of ev.bus.drivers) {
    switch (d.source) {
      case 'PC':
        lines.push(`CO places the program counter (${state.pc}) on bus bits 3..0: ${toBinSpaced(d.value)}.`)
        break
      case 'RAM':
        lines.push(`RAM address ${state.mar} contains ${d.value}. RO places ${toBinSpaced(d.value)} on the bus.`)
        break
      case 'IR':
        lines.push(`IO places the operand field of the instruction register (${d.value}) on bus bits 3..0: ${toBinSpaced(d.value)}.`)
        break
      case 'A':
        lines.push(`AO places register A (${state.a}) on the bus: ${toBinSpaced(d.value)}.`)
        break
      case 'ALU':
        if (ev.alu.result === null) {
          lines.push('EO enables the ALU output, but no operation is assigned to the selected function code.')
        } else {
          lines.push(
            `The ALU computes ${ev.alu.expression} with A = ${ev.alu.a}` +
            `${ev.alu.expression.includes('B') ? ` and B = ${ev.alu.b}` : ''}: the result is ${ev.alu.result}. ` +
            `EO places ${toBinSpaced(ev.alu.result)} on the bus.`,
          )
        }
        break
    }
  }
  if (word & SU && !(word & (X0 | X1 | X2))) {
    lines.push('SU selects subtraction: B is inverted and the adder carry input is set, giving A + NOT(B) + 1.')
  } else if (word & (X0 | X1 | X2)) {
    lines.push(`The function-select lines choose ALU function ${ev.alu.selector.toString(2).padStart(4, '0')} (${ev.alu.opName}).`)
  }

  // --- loads
  const receivers: string[] = []
  for (const load of ev.loads) {
    if (load.signal === 'CE') {
      lines.push('CE enables the program counter to increment at the clock edge.')
      after.push(`PC = ${load.value} (was ${state.pc}).`)
      continue
    }
    receivers.push(`${TARGET_LABEL[load.target]} (${load.signal})`)
    const inhibited = load.value === null
    switch (load.target) {
      case 'MAR':
        lines.push('MI enables the MAR to capture bus bits 3..0 at the clock edge.')
        if (!inhibited) after.push(`MAR = ${load.value}; RAM now selects address ${load.value}.`)
        break
      case 'RAM':
        lines.push(`RI enables RAM to write the bus value into address ${state.mar} at the clock edge.`)
        if (!inhibited) after.push(`RAM[${state.mar}] = ${load.value}.`)
        break
      case 'IR':
        lines.push('II enables the instruction register to capture the bus at the clock edge.')
        if (!inhibited) after.push(`IR = ${toBinSpaced(load.value!)}: opcode ${toBinSpaced(load.value!).slice(0, 4)}, operand ${load.value! & 15}.`)
        break
      case 'A':
        lines.push('AI enables register A to capture the bus value at the clock edge.')
        if (!inhibited) after.push(`A = ${load.value}.`)
        break
      case 'B':
        lines.push('BI enables register B to capture the bus value at the clock edge.')
        if (!inhibited) after.push(`B = ${load.value}.`)
        break
      case 'OUT':
        lines.push('OI enables the output register to capture the bus value at the clock edge.')
        if (!inhibited) after.push(`Output register = ${load.value}; the display shows ${String(load.value).padStart(3, '0')}.`)
        break
      case 'PC':
        lines.push('J makes the program counter load bus bits 3..0 at the clock edge instead of counting.')
        if (!inhibited) after.push(`PC = ${load.value}: the next instruction is fetched from address ${load.value}.`)
        break
      case 'FLAGS':
        lines.push('FI enables the flags register to capture the ALU carry and zero outputs at the clock edge.')
        if (!inhibited) after.push(`CF = ${load.value! & 1}, ZF = ${(load.value! >> 1) & 1}.`)
        break
    }
    if (inhibited) after.push(`${TARGET_LABEL[load.target]} keeps its value: the load is inhibited by the fault shown above.`)
  }

  if (word & HLT) {
    lines.push('HLT is asserted: the clock is gated off.')
    after.push('Nothing changes. Clock pulses have no effect until the machine is reset.')
  }

  const driver =
    ev.bus.drivers.length === 0 ? null : ev.bus.drivers.map((d) => `${SOURCE_LABEL[d.source]} (${d.signal})`).join(' and ')

  // --- title, phase and rationale
  const prefix = manual ? 'Manual' : `T${state.microstep}`
  let title: string
  let why: string
  let phase: StepExplanation['phase']

  const pattern = PATTERNS.find((p) => p.match(word))
  if (word === 0 || (ev.signals.length > 0 && ev.signals.every((s) => s === 'SU' || s === 'X0' || s === 'X1' || s === 'X2'))) {
    if (manual) {
      title = 'No transfer selected'
      why = 'Select one output signal to drive the bus and one or more input signals to capture it, then pulse the clock.'
      phase = 'manual'
    } else {
      ({ title, why } = describeIdle(ev, state))
      phase = 'idle'
    }
    if (lines.length === 0) lines.push('No control signal is asserted. The bus is undriven and no register is enabled.')
    if (after.length === 0) after.push(manual ? 'No register changes.' : 'No register changes; only the step counter advances.')
  } else if (pattern) {
    title = pattern.title(ev)
    why = pattern.why(ev, state)
    phase = word & HLT ? 'halt' : manual ? 'manual' : state.microstep < 2 ? 'fetch' : 'execute'
  } else {
    title = manual ? 'Operator-selected control word' : 'Custom microinstruction'
    why = manual
      ? 'In manual mode the control word comes from the switches instead of the microcode ROM. The datapath reacts to it in exactly the same way.'
      : 'This control word does not match one of the original microinstructions; its effect follows from the individual signals listed above.'
    phase = manual ? 'manual' : state.microstep < 2 ? 'fetch' : 'execute'
  }
  if (after.length === 0) after.push('No register changes.')

  return { title: `${prefix} — ${title}`, phase, driver, receivers, signals: ev.signals, lines, after, why }
}

const SHORT: Record<string, string> = { PC: 'PC', RAM: 'RAM', IR: 'IR', A: 'A', ALU: 'ALU', MAR: 'MAR', B: 'B', OUT: 'OUT' }

/**
 * One-line register-transfer summary of a control word, e.g. "RAM → IR, PC + 1".
 * Works on the word alone, so it can describe microsteps that have not been reached yet.
 */
export function describeTransfers(word: number, aluName = 'ALU'): string {
  const sources: string[] = []
  if (word & CO) sources.push(SHORT.PC)
  if (word & RO) sources.push(SHORT.RAM)
  if (word & IO) sources.push(SHORT.IR)
  if (word & AO) sources.push(SHORT.A)
  if (word & EO) sources.push(aluName)
  const targets: string[] = []
  if (word & MI) targets.push(SHORT.MAR)
  if (word & RI) targets.push(SHORT.RAM)
  if (word & II) targets.push(SHORT.IR)
  if (word & AI) targets.push(SHORT.A)
  if (word & BI) targets.push(SHORT.B)
  if (word & OI) targets.push(SHORT.OUT)
  if (word & J) targets.push(SHORT.PC)
  const parts: string[] = []
  if (sources.length || targets.length) {
    parts.push(`${sources.join(' + ') || '(nothing)'} → ${targets.join(', ') || '(bus only)'}`)
  }
  if (word & CE && !(word & J)) parts.push('PC + 1')
  if (word & FI) parts.push('flags')
  if (word & HLT) parts.push('halt')
  return parts.join(', ') || 'no operation'
}
