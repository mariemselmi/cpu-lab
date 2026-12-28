/**
 * CPU execution pipeline.
 *
 * One clock cycle is modelled as two edges, as in the hardware:
 *
 *   evaluate()     combinational: the control unit produces the control word,
 *                  the ALU computes, enabled tri-state outputs drive the bus,
 *                  the bus is resolved and checked, and the register updates
 *                  that the next edge will commit are worked out.
 *   risingEdge()   every enabled register captures simultaneously. All new
 *                  values are computed from the state before the edge.
 *   fallingEdge()  the microstep counter advances (it is clocked by the
 *                  inverted clock), which selects the next control word.
 *
 * The same functions serve automatic mode (control word from the microcode
 * ROM) and manual mode (control word from the operator's switches), so both
 * modes necessarily produce identical results for identical control words.
 */
import { evaluateAlu } from './alu'
import { resolveBus } from './bus'
import { activeControlWord, flagIndex, signalsOf, stepCount } from './controlUnit'
import { decode } from './instructionSet'
import { cloneState, createState, resetState, toBinSpaced } from './registers'
import {
  SIG,
  type CPUState, type Evaluation, type ExecContext, type Fault, type MachineConfig,
  type PendingLoad, type SignalName, type StateChange,
} from './types'

const LOAD_SIGNALS: SignalName[] = ['MI', 'RI', 'II', 'AI', 'BI', 'OI', 'J']
const SOURCE_NAME: Record<string, string> = { PC: 'program counter', RAM: 'RAM', IR: 'instruction register', A: 'register A', ALU: 'ALU' }

/** Steps 1-5 of the pipeline: everything that is true before the next clock edge. */
export function evaluate(state: CPUState, ctx: ExecContext): Evaluation {
  const word = activeControlWord(state, ctx)
  const signals = signalsOf(word)
  const decoded = decode(state.ir, ctx.config)
  const alu = evaluateAlu(state.a, state.b, word, ctx.config)
  const bus = resolveBus(state, word, alu)
  const faults: Fault[] = []

  const activeLoads = LOAD_SIGNALS.filter((s) => word & SIG[s])

  if (bus.status === 'contention') {
    const names = bus.drivers.map((d) => `${SOURCE_NAME[d.source]} (${d.signal})`)
    faults.push({
      kind: 'BUS_CONTENTION',
      message: `Bus contention: ${bus.drivers.map((d) => d.signal).join(' and ')} are asserted together.`,
      detail:
        `${names.join(' and ')} drive the bus at the same time ` +
        `(${bus.drivers.map((d) => `${d.source} = ${toBinSpaced(d.value)}`).join(', ')}). ` +
        'Two outputs on one wire short against each other wherever they disagree, so the bus value is undefined. ' +
        'Register loads from the bus are inhibited until exactly one output is enabled.',
      components: ['BUS', ...bus.drivers.map((d) => d.source)],
      signals: bus.drivers.map((d) => d.signal),
    })
  }
  if (bus.status === 'invalid' || (alu.result === null && word & SIG.FI)) {
    faults.push({
      kind: 'ALU_UNASSIGNED',
      message: `ALU function selector ${alu.selector.toString(2).padStart(4, '0')} has no operation assigned.`,
      detail:
        'The control word selects an ALU function code that is not in the function table, so the ALU output is undefined. ' +
        'Assign an operation to this selector code or change the X2 X1 X0 SU bits of the microinstruction.',
      components: ['ALU'],
      signals: signals.filter((s) => ['EO', 'FI', 'SU', 'X0', 'X1', 'X2'].includes(s)),
    })
  }
  if (bus.status === 'undriven' && activeLoads.length > 0) {
    faults.push({
      kind: 'UNDRIVEN_LOAD',
      message: `Load from an undriven bus: ${activeLoads.join(', ')} asserted with no output enabled.`,
      detail:
        'No component is driving the bus, so there is no defined value to capture. ' +
        'Enable exactly one output (CO, RO, IO, AO or EO) before loading a register. ' +
        'The load is inhibited; on the real board the pull-down resistors would make the register read 0.',
      components: ['BUS'],
      signals: activeLoads,
    })
  }

  const busValue = bus.status === 'driven' ? bus.value : null
  const loads: PendingLoad[] = []
  const add = (target: PendingLoad['target'], signal: SignalName, value: number | null, description: string) =>
    loads.push({ target, signal, value, description })

  if (word & SIG.MI) add('MAR', 'MI', busValue === null ? null : busValue & 0x0f, 'MAR captures bus bits 3..0')
  if (word & SIG.RI) add('RAM', 'RI', busValue, `RAM[${state.mar}] captures the bus`)
  if (word & SIG.II) add('IR', 'II', busValue, 'Instruction register captures the bus')
  if (word & SIG.AI) add('A', 'AI', busValue, 'Register A captures the bus')
  if (word & SIG.BI) add('B', 'BI', busValue, 'Register B captures the bus')
  if (word & SIG.OI) add('OUT', 'OI', busValue, 'Output register captures the bus')
  if (word & SIG.J) {
    // 74LS161: a synchronous load takes priority over counting.
    add('PC', 'J', busValue === null ? null : busValue & 0x0f, 'Program counter loads bus bits 3..0')
  } else if (word & SIG.CE) {
    add('PC', 'CE', (state.pc + 1) & 0x0f, 'Program counter increments')
  }
  if (word & SIG.FI) {
    const v = alu.result === null ? null : (alu.zero ? 2 : 0) | (alu.carry ? 1 : 0)
    add('FLAGS', 'FI', v, 'Flags register captures the ALU carry and zero outputs')
  }

  return {
    word, signals, decoded, alu, bus, loads, faults,
    halted: (word & SIG.HLT) !== 0,
    flagIndex: flagIndex(state),
  }
}

export interface EdgeResult {
  state: CPUState
  /** Evaluation of the state before the edge (what the edge acted on). */
  evaluation: Evaluation
  changes: StateChange[]
  /** False when the clock is halted or already high: no edge occurred. */
  applied: boolean
}

/** Step 6: commit all pending register updates simultaneously. */
export function risingEdge(state: CPUState, ctx: ExecContext): EdgeResult {
  const evaluation = evaluate(state, ctx)
  if (evaluation.halted || state.clk === 1) {
    return { state, evaluation, changes: [], applied: false }
  }
  const next = cloneState(state)
  next.clk = 1
  next.cycle = state.cycle + 1
  const changes: StateChange[] = []
  // In automatic mode T0 begins a new instruction; remember where it came from.
  if (ctx.control.source === 'auto' && state.microstep === 0) next.instrAddr = state.pc

  for (const load of evaluation.loads) {
    if (load.value === null) continue // inhibited by a bus or ALU fault
    switch (load.target) {
      case 'MAR': changes.push({ target: 'MAR', label: 'MAR', from: state.mar, to: load.value }); next.mar = load.value; break
      case 'RAM':
        changes.push({ target: 'RAM', label: `RAM[${state.mar}]`, from: state.ram[state.mar], to: load.value, address: state.mar })
        next.ram[state.mar] = load.value
        break
      case 'IR': changes.push({ target: 'IR', label: 'IR', from: state.ir, to: load.value }); next.ir = load.value; break
      case 'A': changes.push({ target: 'A', label: 'A', from: state.a, to: load.value }); next.a = load.value; break
      case 'B': changes.push({ target: 'B', label: 'B', from: state.b, to: load.value }); next.b = load.value; break
      case 'OUT': changes.push({ target: 'OUT', label: 'OUT', from: state.out, to: load.value }); next.out = load.value; break
      case 'PC': changes.push({ target: 'PC', label: 'PC', from: state.pc, to: load.value }); next.pc = load.value; break
      case 'FLAGS': {
        const from = (state.zeroFlag ? 2 : 0) | (state.carryFlag ? 1 : 0)
        changes.push({ target: 'FLAGS', label: 'Flags (ZF CF)', from, to: load.value })
        next.zeroFlag = (load.value & 2) !== 0
        next.carryFlag = (load.value & 1) !== 0
        break
      }
    }
  }
  return { state: next, evaluation, changes, applied: true }
}

/** Step 7: the microstep counter advances on the falling edge (automatic mode only). */
export function fallingEdge(state: CPUState, ctx: ExecContext): CPUState {
  if (state.clk === 0) return state
  const next = cloneState(state)
  next.clk = 0
  if (ctx.control.source === 'auto') {
    next.microstep = (state.microstep + 1) % stepCount(state, ctx.config)
  }
  return next
}

/** One full clock cycle: rising edge followed by falling edge. */
export function clockCycle(state: CPUState, ctx: ExecContext): EdgeResult {
  const s = state.clk === 1 ? fallingEdge(state, ctx) : state
  const edge = risingEdge(s, ctx)
  if (!edge.applied) return { ...edge, state: s }
  return { ...edge, state: fallingEdge(edge.state, ctx) }
}

export function isHalted(state: CPUState, ctx: ExecContext): boolean {
  return evaluate(state, ctx).halted
}

/**
 * Object-style wrapper around the pure functions above, convenient for tests
 * and for use outside the UI.
 */
export class CPU {
  state: CPUState
  config: MachineConfig
  /** null = automatic (microcode ROM); a number = manual control word. */
  manualWord: number | null = null

  constructor(config: MachineConfig, ram?: ArrayLike<number>) {
    this.config = config
    this.state = createState(ram)
  }

  get ctx(): ExecContext {
    return {
      config: this.config,
      control: this.manualWord === null ? { source: 'auto' } : { source: 'manual', word: this.manualWord },
    }
  }

  get evaluation(): Evaluation {
    return evaluate(this.state, this.ctx)
  }

  get halted(): boolean {
    return this.evaluation.halted
  }

  reset(): void {
    this.state = resetState(this.state)
  }

  loadRam(ram: ArrayLike<number>): void {
    for (let i = 0; i < this.state.ram.length; i++) this.state.ram[i] = (ram[i] ?? 0) & 0xff
  }

  /** One full clock cycle (one microstep). Returns what the rising edge changed. */
  clock(): EdgeResult {
    const r = clockCycle(this.state, this.ctx)
    this.state = r.state
    return r
  }

  /** Manual mode: apply a control word for exactly one clock cycle. */
  pulse(word: number): EdgeResult {
    const saved = this.manualWord
    this.manualWord = word
    const r = this.clock()
    this.manualWord = saved
    return r
  }

  /** Run to the end of the current instruction (until the step counter returns to T0). */
  stepInstruction(): void {
    do {
      const r = this.clock()
      if (!r.applied) return
    } while (this.state.microstep !== 0)
  }

  /** Run until HLT or until `maxCycles` clock cycles have elapsed. Returns the cycles executed. */
  run(maxCycles = 10000): number {
    let n = 0
    while (n < maxCycles) {
      const r = this.clock()
      if (!r.applied) break
      n++
    }
    return n
  }
}
