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
/** One signal that moves nothing over the bus: a single button. */
export interface PulseStep extends Common { kind: 'pulse'; button: string; signals: SignalName[] }
/** Choose the command that replaces a note in the code. */
export interface PickStep extends Common { kind: 'pick'; note: string; options: { code: string; label?: string; wrong?: string }[] }
/** Change the code. */
export interface EditStep extends Common { kind: 'edit'; ok: (s: LabState) => boolean }
/** Play the program and watch. */
export interface RunStep extends Common { kind: 'run'; until: (s: LabState) => boolean; wrong: (s: LabState) => string }
/** Set some signals to see what they do. */
export interface ShowStep extends Common { kind: 'show'; button: string; signals: SignalName[] }
export type Step = MoveStep | PulseStep | PickStep | EditStep | RunStep | ShowStep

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
  MI: 'MAR', II: 'IR', AI: 'Register A', BI: 'Register B', OI: 'Display',
}

const byHand: LabSetup = { controlMode: 'manual', manualWord: 0, programName: 'Exercise' }
const byProgram: LabSetup = { controlMode: 'auto', programName: 'Exercise' }

const ended = (s: LabState) => programEnded(s.cpu, s.cellKinds)
const play = (task: string, why: string, done: string, until: (s: LabState) => boolean, wrong: (s: LabState) => string): RunStep =>
  ({ kind: 'run', task, why, done, until, wrong })

export const EXERCISES: Exercise[] = [
  {
    id: 'a-to-out', title: 'Move a value', goal: 'Register A holds 42. Get it onto the display.',
    setup: { ...byHand, source: '', registers: { a: 42 } },
    senders: ['AO', 'RO'], receivers: ['OI', 'BI'],
    steps: [{
      kind: 'move', from: 'AO', to: 'OI',
      task: 'Send register A to the display.',
      why: 'One part puts its value on the bus. Another part stores it from there.',
      done: '42 went from register A to the display.',
    }],
    learned: 'Everything the CPU does is made of moves like this: one part sends, another stores.',
  },
  {
    id: 'load-a', title: 'Be the control unit', goal: 'LDA 14 takes five states, one after the other. This time, you decide what happens in each.',
    setup: { ...byHand, source: 'LDA 14\n14: 30\n' },
    senders: ['CO', 'RO', 'IO'], receivers: ['MI', 'II', 'AI'],
    steps: [
      {
        kind: 'move', from: 'CO', to: 'MI',
        task: 'Send the program counter to the MAR.',
        why: 'The program counter says where the next command is: address 0. The MAR tells memory which address to open.',
        done: 'State 000 (CO, MI): memory has opened address 0.',
      },
      {
        kind: 'move', from: 'RO', to: 'II',
        task: 'Send memory to the IR.',
        why: 'Address 0 holds the command LDA 14. The IR is where the CPU reads commands.',
        done: 'State 001 (RO, II): the IR holds LDA 14.',
      },
      {
        kind: 'pulse', button: 'Count up (CE)', signals: ['CE'],
        task: 'Add 1 to the program counter.',
        why: 'The next command is at address 1. Nothing uses the bus in this state.',
        done: 'State 010 (CE): the program counter holds 1.',
      },
      {
        kind: 'move', from: 'IO', to: 'MI',
        task: 'Send the IR to the MAR.',
        why: 'The 14 in LDA 14 is an address. Memory must open it.',
        done: 'State 011 (IO, MI): memory has opened address 14.',
      },
      {
        kind: 'move', from: 'RO', to: 'AI',
        task: 'Send memory to register A.',
        why: 'Address 14 holds 30, the number we want.',
        done: 'State 100 (RO, AI): register A holds 30.',
      },
    ],
    learned: 'Those five states are LDA. The control unit goes through them by itself, one in each clock cycle.',
  },
  {
    id: 'add-by-hand', title: 'Add by hand', goal: 'A holds 30, and the command ADD 15 is already in the IR. Finish it.',
    setup: { ...byHand, source: 'ADD 15\n15: 14\n', registers: { a: 30, ir: 0x1f, pc: 1 } },
    senders: ['IO', 'RO', 'EO'], receivers: ['MI', 'BI', 'AI'],
    steps: [
      {
        kind: 'move', from: 'IO', to: 'MI',
        task: 'Send the IR to the MAR.',
        why: 'The number to add is at address 15. Memory must open it.',
        done: 'State 011 (IO, MI): memory has opened address 15.',
      },
      {
        kind: 'move', from: 'RO', to: 'BI',
        task: 'Send memory to register B.',
        why: 'The ALU always works with A and B, so the second number goes into B.',
        done: 'State 100 (RO, BI): B holds 14. The ALU already shows 30 + 14 = 44.',
      },
      {
        kind: 'move', from: 'EO', to: 'AI',
        task: 'Send the ALU to register A.',
        why: 'The result goes back into A.',
        done: 'State 101 (EO, AI): register A holds 44.',
      },
    ],
    learned: 'ADD needs one state more than LDA, because the number has to pass through B and the ALU.',
  },
  {
    id: 'add', title: 'Add two numbers', goal: 'Watch the program of the lecture add 30 and 14. Then make it show 100.',
    setup: { ...byProgram, source: 'LDA 14\nADD 15\nOUT\n\n14: 30\n15: 14\n' },
    steps: [
      play('Click Play and watch.', 'Under the picture you can read what each state does.', 'The display shows 44.',
        (s) => ended(s) && s.cpu.out === 44, () => 'The code was changed. Start over to see 30 + 14.'),
      {
        kind: 'edit',
        task: 'In the code, change 30 to 86.',
        why: '86 + 14 is 100. The commands can stay as they are.',
        done: 'The numbers now add up to 100.',
        ok: (s) => { const { ok, image } = assemble(s.source, s.config); return ok && image[14] + image[15] === 100 },
      },
      play('Click Play again.', 'The same commands work with the new number.', 'The display shows 100.',
        (s) => ended(s) && s.cpu.out === 100, (s) => `The display shows ${s.cpu.out}, not 100.`),
    ],
    learned: 'The commands stayed the same. Only a number in memory changed.',
  },
  {
    id: 'add-three', title: 'Add three numbers', goal: 'Finish the program so that it shows 10 + 20 + 30.',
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
      play('Click Play and watch.', 'In state 101 of ADD, the sum goes into A.', 'The display shows 60.',
        (s) => ended(s) && s.cpu.out === 60, (s) => `The display shows ${s.cpu.out}, not 60.`),
    ],
    learned: 'A keeps the running sum, so ADD can be repeated.',
  },
  {
    id: 'machine-code', title: 'Write it in binary', goal: 'Memory holds bits, not words. Find the bits of ADD 15.',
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
      play('Click Play and watch the IR.', 'It receives these bits in state 001, at the second command.', 'The display shows 44.',
        (s) => ended(s) && s.cpu.out === 44, (s) => `The display shows ${s.cpu.out}, not 44.`),
    ],
    learned: 'The control unit looks only at the opcode. The address goes to the MAR.',
  },
  {
    id: 'signals', title: 'Read the state table', goal: 'ADD has a different signal from LDA in state 100. Find it.',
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
      play('Click Play and watch state 100 of ADD.', 'It is the second command. RO and BI light up.', 'The display shows 44.',
        (s) => ended(s) && s.cpu.out === 44, (s) => `The display shows ${s.cpu.out}, not 44.`),
    ],
    learned: 'The opcode and the state together decide which signals are on. That is the state table.',
  },
  {
    id: 'contention', title: 'Two senders at once', goal: 'See why only one part may use the bus at a time.',
    setup: { ...byHand, source: '0: 240\n', registers: { a: 15 } },
    senders: ['RO', 'AO'], receivers: ['BI'],
    steps: [
      {
        kind: 'show', button: 'Let both send', signals: ['RO', 'AO', 'BI'],
        task: 'Let memory and register A send at the same time.',
        why: 'Memory holds 240 and A holds 15. The bus has only one set of wires.',
        done: 'With two senders, nothing could be stored.',
      },
      {
        kind: 'move', from: 'RO', to: 'BI',
        task: 'Now send only memory, to register B.',
        why: 'With one sender, the bus carries a clear value.',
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
