/**
 * Guided exercises. Each is a few steps, and each step asks for one thing in
 * plain words: move a value from one part to another, pick a command, change
 * a number, or play the program. A wrong pick is answered at once.
 */
import { assemble, programEnded } from '../content/course'
import type { SignalName } from '../cpu/types'
import type { LabSetup, LabState } from '../stores/labStore'

interface Common {
  /** The one thing to do now. */
  task: string
  /** Why, in a sentence. */
  why: string
  /** What happened, shown once the step is done. */
  done: string
}
/** Choose who sends and who stores, then move the value. */
export interface MoveStep extends Common { kind: 'move'; from: SignalName; to: SignalName }
export interface PredictStep extends Common {
  kind: 'predict'
  cycle: number
  register: 'a' | 'b' | 'pc' | 'mar' | 'ir' | 'out'
  options: number[]
}
/** Choose the command that replaces a note in the code. */
export interface PickStep extends Common { kind: 'pick'; note: string; options: { code: string; label?: string; wrong?: string }[] }
/** Change the code. */
export interface EditStep extends Common { kind: 'edit'; ok: (s: LabState) => boolean }
/** Play the program and watch. */
export interface RunStep extends Common { kind: 'run'; until: (s: LabState) => boolean; wrong: (s: LabState) => string }
/** Set some signals to see what they do. */
export interface ShowStep extends Common { kind: 'show'; button: string; signals: SignalName[] }
export type Step = MoveStep | PredictStep | PickStep | EditStep | RunStep | ShowStep

export interface Exercise {
  id: string
  title: string
  goal: string
  setup: LabSetup
  /** The parts offered in exercises where you move the values yourself. */
  senders?: SignalName[]
  receivers?: SignalName[]
  steps: Step[]
  /** One sentence to take away, shown at the end. */
  learned: string
}

/** What a part is called on the buttons. */
export const PART_OF: Partial<Record<SignalName, string>> = {
  CO: 'Program counter', RO: 'Memory', IO: 'IR', AO: 'Register A', EO: 'ALU',
  MI: 'MAR', II: 'IR', AI: 'Register A', BI: 'Register B', OI: 'Output register',
}

const byHand: LabSetup = { controlMode: 'manual', manualWord: 0, programName: 'Exercise' }
const byProgram: LabSetup = { controlMode: 'auto', programName: 'Exercise' }

// Compare the requested edit, ignoring comments and whitespace.
export function correctAddEdit(s: LabState) {
  const { ok, image, listing } = assemble(s.source, s.config)
  return ok && listing.length === 5 && listing.filter(l => l.kind === 'instruction').length === 3 &&
    listing.filter(l => l.kind === 'instruction').every((l, i) => l.address === i) &&
    image[0] === 0x0e && image[1] === 0x1f && image[2] === 0x20 && image[14] === 86 && image[15] === 14
}

const ended = (s: LabState) => programEnded(s.cpu, s.cellKinds)
const play = (task: string, why: string, done: string, until: (s: LabState) => boolean, wrong: (s: LabState) => string): RunStep =>
  ({ kind: 'run', task, why, done, until, wrong })

export const EXERCISES: Exercise[] = [
  {
    id: 'a-to-out', title: 'Does OUT empty A?', goal: 'A = 42 · OUT = 0',
    setup: { ...byProgram, source: 'OUT\n', registers: { a: 42 } },
    steps: [
      { kind: 'predict', cycle: 3, register: 'out', options: [42, 0, 1],
        task: 'Display after fetch?', why: 'Watch IR and the output register.', done: 'Fetch → IR only. Display still 0.' },
      { kind: 'predict', cycle: 4, register: 'a', options: [0, 42, 1],
        task: 'A after execution?', why: 'Which register has its input enabled?', done: 'AO → OI · A and OUT both 42.' },
    ],
    learned: 'OUT copies A. Only the receiving register changes.',
  },
  {
    id: 'load-a', title: 'Address or value?', goal: 'LDA 14 · RAM[14] = 30',
    setup: { ...byProgram, source: 'LDA 14\n14: 30\n' },
    steps: [
      { kind: 'predict', cycle: 2, register: 'ir', options: [30, 14, 0],
        task: 'IR after the first RAM read?', why: 'LDA opcode = 0000. Operand = 1110.', done: 'RAM[0] → IR · 0000 1110 = 14.' },
      { kind: 'predict', cycle: 3, register: 'pc', options: [1, 14, 30],
        task: 'Next instruction address?', why: 'CE increments the program counter.', done: 'PC = 1 · bus idle.' },
      { kind: 'predict', cycle: 4, register: 'mar', options: [1, 30, 14],
        task: 'Address for the second read?', why: 'Which four bits leave IR?', done: 'IR[3:0] → MAR · address 14.' },
      { kind: 'predict', cycle: 5, register: 'a', options: [14, 30, 1],
        task: 'A after LDA?', why: 'Check the selected RAM cell.', done: 'RAM[14] → A · value 30.' },
    ],
    learned: 'Two reads. First the instruction, then its data.',
  },
  {
    id: 'add-by-hand', title: 'When does A change?', goal: 'A = 30 · ADD 15 · RAM[15] = 14',
    setup: { ...byProgram, source: 'ADD 15\n15: 14\n', registers: { a: 30 } },
    steps: [
      { kind: 'predict', cycle: 5, register: 'a', options: [44, 14, 30],
        task: 'A just after the operand read?', why: 'Compare AI and BI.', done: 'RAM → B · A still 30, ALU already 44.' },
      { kind: 'predict', cycle: 6, register: 'a', options: [44, 30, 45],
        task: 'A one cycle later?', why: 'ADD uses the value at address 15.', done: 'EO → AI · A = 44.' },
    ],
    learned: 'The ALU computes continuously. A stores the sum on the clock edge.',
  },
  {
    id: 'jump', title: 'Where does the loop restart?', goal: 'ADD 15 → OUT → JMP 0 · step +5',
    setup: { ...byProgram, source: 'ADD 15\nOUT\nJMP 0\n15: 5\n' },
    steps: [
      { kind: 'predict', cycle: 6, register: 'out', options: [5, 0, 15],
        task: 'Display after ADD?', why: 'Which instruction writes OUT?', done: 'A = 5 · display still 0.' },
      { kind: 'predict', cycle: 10, register: 'out', options: [0, 10, 5],
        task: 'First displayed count?', why: 'OUT copies the current accumulator.', done: 'OUT = 5 · next address 2.' },
      { kind: 'predict', cycle: 13, register: 'pc', options: [0, 2, 3],
        task: 'PC after fetching JMP 0?', why: 'Fetch ends with CE.', done: 'CE · PC advances from 2 to 3.' },
      { kind: 'predict', cycle: 14, register: 'pc', options: [0, 3, 1],
        task: 'PC after executing JMP 0?', why: 'J loads the low four bits from IR.', done: 'IO → J · PC returns to 0.' },
    ],
    learned: 'The loop keeps A. Next pass, 5 + 5 → 10.',
  },
  {
    id: 'add', title: 'Add two numbers', goal: '30 + 14 → 44 · new target 100',
    setup: { ...byProgram, source: 'LDA 14\nADD 15\nOUT\n\n14: 30\n15: 14\n' },
    steps: [
      play('Trace the program', 'Next cycle · one transfer at a time', 'The display shows 44.',
        (s) => ended(s) && s.cpu.out === 44, () => 'The code was changed. Start over to see 30 + 14.'),
      {
        kind: 'edit',
        task: 'What should replace 30 at address 14?',
        why: 'Keep the commands and the 14 at address 15. Find the missing number in □ + 14 = 100.',
        done: 'The numbers now add up to 100.',
        ok: correctAddEdit,
      },
      play('Verify the new output', 'Same commands · new data', 'The display shows 100.',
        (s) => ended(s) && correctAddEdit(s) && s.cpu.out === 100, (s) => `The display shows ${s.cpu.out}, not 100.`),
    ],
    learned: 'The commands stayed the same. Only a number in memory changed.',
  },
  {
    id: 'add-three', title: 'Add three numbers', goal: '10 + 20 + 30 → 60',
    setup: { ...byProgram, source: 'LDA 13\nADD 14\n; add the last number\nOUT\n\n13: 10\n14: 20\n15: 30\n' },
    steps: [
      {
        kind: 'pick', note: '; add the last number',
        task: 'Which command adds the number at address 15?',
        why: 'A already holds 10 + 20.',
        done: 'ADD 15 is in the program.',
        options: [
          { code: 'LDA 15', wrong: 'LDA 15 would replace what is in A, and the sum so far would be lost.' },
          { code: 'ADD 15' },
          { code: 'ADD 30', wrong: 'The number after ADD is an address, 0 to 15. 30 is what address 15 holds.' },
        ],
      },
      play('Trace the program', 'In state 101 of ADD, the sum goes into A.', 'The display shows 60.',
        (s) => ended(s) && s.cpu.out === 60, (s) => `The display shows ${s.cpu.out}, not 60.`),
    ],
    learned: 'A keeps the running sum, so ADD can be repeated.',
  },
  {
    id: 'machine-code', title: 'Write it in binary', goal: 'ADD 15 · opcode and operand',
    setup: { ...byProgram, source: 'LDA 14\n; ADD 15, in binary\nOUT\n\n14: 30\n15: 14\n' },
    steps: [
      {
        kind: 'pick', note: '; ADD 15, in binary',
        task: 'Which bits mean ADD 15?',
        why: 'First four bits: the opcode (LDA 0000, ADD 0001, OUT 0010). Last four: the address.',
        done: '0001 1111 is ADD 15.',
        options: [
          { code: 'LDA 15', label: '0000 1111', wrong: '0000 is the opcode of LDA. This is LDA 15.' },
          { code: 'ADD 14', label: '0001 1110', wrong: '1110 is 14. This is ADD 14.' },
          { code: 'ADD 15', label: '0001 1111' },
        ],
      },
      play('Watch the instruction register.', 'It receives these bits in state 001, at the second command.', 'The display shows 44.',
        (s) => ended(s) && s.cpu.out === 44, (s) => `The display shows ${s.cpu.out}, not 44.`),
    ],
    learned: 'The control unit looks only at the opcode. The address goes to the MAR.',
  },
  {
    id: 'signals', title: 'Read the state table', goal: 'LDA vs ADD · state 100',
    setup: { ...byProgram, source: 'LDA 14   ; 100: RO, AI\nADD 15   ; 100: ?\nOUT\n\n14: 30\n15: 14\n' },
    steps: [
      {
        kind: 'pick', note: '?',
        task: 'Which signals are on in state 100 of ADD?',
        why: 'The number from memory has to reach the ALU next to A, without replacing A.',
        done: 'In state 100 of ADD, RO and BI are on.',
        options: [
          { code: 'RO, AI', wrong: 'That is LDA. The number would replace what is in A.' },
          { code: 'EO, AI', wrong: 'That comes one state later, in 101, once B holds the number.' },
          { code: 'RO, BI' },
        ],
      },
      play('Follow ADD to state 100.', 'It is the second command. RO and BI light up.', 'The display shows 44.',
        (s) => ended(s) && s.cpu.out === 44, (s) => `The display shows ${s.cpu.out}, not 44.`),
    ],
    learned: 'The opcode and the state together decide which signals are on. That is the state table.',
  },
  {
    id: 'contention', title: 'Two senders at once', goal: 'RAM = 240 · A = 15 · one bus',
    setup: { ...byHand, source: '0: 240\n', registers: { a: 15 } },
    senders: ['RO', 'AO'], receivers: ['BI'],
    steps: [
      {
        kind: 'show', button: 'Let both send', signals: ['RO', 'AO', 'BI'],
        task: 'RAM and A on one bus',
        why: 'Different bytes · shared wires',
        done: 'With two senders, nothing could be stored.',
      },
      {
        kind: 'move', from: 'RO', to: 'BI',
        task: 'B = 240 · which sender?',
        why: 'One source · one receiver',
        done: 'Register B holds 240.',
      },
    ],
    learned: 'One sender at a time. On real chips, two senders can even cause a short circuit.',
  },
]

const KEY = 'cpu-lab:exercises-done'
export function finishedExercises(): string[] {
  try {
    const v: unknown = JSON.parse(localStorage.getItem(KEY) ?? '[]')
    return Array.isArray(v) ? EXERCISES.map((e) => e.id).filter((id) => v.includes(id)) : []
  } catch { return [] }
}
export function markFinished(id: string): void {
  try { localStorage.setItem(KEY, JSON.stringify([...new Set([...finishedExercises(), id])])) } catch { /* storage unavailable */ }
}
