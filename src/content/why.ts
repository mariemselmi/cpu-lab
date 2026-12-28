/** The reason for each move, in words a beginner can use, on top of the engine's account of the step. */
import { explainStep as engineExplain, type StepExplanation } from '../cpu/explain'
import { FETCH_STATES, stateBits } from './course'
import { SIG, type CPUState, type Evaluation } from '../cpu/types'

const { SU, RI, J, MI, RO, IO, II, AI, AO, EO, BI, OI, CE, CO } = SIG

const REASONS = new Map<number, string>([
  [MI | CO, 'Memory opens the address that the MAR holds. The PC knows where the next command is, so its value goes there first.'],
  [RO | II, 'The IR keeps the command while it is carried out. The control unit reads its opcode there.'],
  [CE, 'The PC now holds the address of the next command, ready for when this one is finished.'],
  [IO | MI, 'The number in this command is an address. The MAR must hold it before memory can open it.'],
  [RO | AI, 'This is what the command is for: the number from memory is now in A.'],
  [RO | BI, 'The ALU works with A and B. Both numbers must be in place first.'],
  [EO | AI, 'The ALU has added A and B. The result goes back into A.'],
  [EO | SU | AI, 'SU selects A − B. EO and AI return the difference to A.'],
  [AO | RI, 'The MAR selects the cell. RI stores the byte from A.'],
  [IO | AI, 'LDI uses the operand directly, without a second RAM read.'],
  [IO | J, 'J replaces the sequential address in the PC with the operand.'],
  [AO | OI, 'The display shows what OUT holds, so A is copied there.'],
])

const TITLES = new Map<number, string>([
  [RO | II, 'Load the command in the instruction register'],
  [CE, 'Increment the program counter'],
  [EO | AI, 'Load the sum A + B in register A'],
])

export function explainStep(state: CPUState, ev: Evaluation, manual: boolean): StepExplanation {
  const e = engineExplain(state, ev, manual)
  const own = TITLES.get(ev.word)
  const title = own ? `T${state.microstep} — ${own}` : e.title
  return {
    ...e,
    lines: e.lines.map(line => line.startsWith('SU selects') ? 'SU selects subtraction (A − B).' : line),
    phase: manual || e.phase === 'halt' ? e.phase : state.microstep < FETCH_STATES ? 'fetch' : 'execute',
    title: manual ? e.title : title.replace(/^T(\d)/, (_, t) => `State ${stateBits(Number(t))}`),
    why: REASONS.get(ev.word) ?? (ev.word === 0 && !manual ? 'All outputs are 0 in this state.' : e.why),
  }
}
