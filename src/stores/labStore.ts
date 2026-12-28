/**
 * Application state. The store owns the CPU state and calls the pure engine
 * functions in src/cpu; React components only read from it and dispatch
 * actions. No simulation logic lives in components.
 */
import { create } from 'zustand'
import { evaluate, fallingEdge, risingEdge } from '../cpu/CPU'
import type { AsmError } from '../cpu/assembler'
import { ClockGenerator, clampFrequency, halfPeriodMs } from '../cpu/clock'
import { DEFAULT_PROGRAM, LAB_INSTRUCTIONS, assemble, courseCompatConfig, programEnded } from '../content/course'
import { cloneState, createState } from '../cpu/registers'
import type { PartId } from '../content/components'
import type { CPUState, Evaluation, ExecContext, MachineConfig, StateChange } from '../cpu/types'

export interface HistoryEntry {
  /** State before the rising edge of this microstep (clock low, signals asserted). */
  before: CPUState
  evaluation: Evaluation
  changes: StateChange[]
}

export interface Selection {
  component: PartId
  /** Bit index of a selected LED, if any. */
  bit?: number
  /** RAM address, if a memory cell is selected. */
  address?: number
}

export type CellKind = 'instruction' | 'data' | null

const HISTORY_LIMIT = 4000
/** How long the clock stays high during a single manual "Clock Step", so the two edges can be told apart. */
export const PULSE_HOLD_MS = 260
/** The same hold when movement is shown: long enough to see the value arrive. */
export const ARRIVE_HOLD_MS = 550
/** How long a value takes to travel from its source to its destination before the clock edge captures it. */
export const TRANSFER_MS = 1400
/** Playing speed the simple page starts with: slow enough to follow every transfer by eye. */
const GUIDED_FREQUENCY = 0.5
/** Playing slowly pauses before and after every move, long enough to read what happens. */
const READ_BEFORE_MS = 2600
const READ_AFTER_MS = 1600
const IDLE_MS = 450
const ANIMATE_KEY = 'cpu-lab:animate'

/** A data movement being acted out in the circuit: the pending transfer of one microstep. */
export interface Transfer {
  id: number
  state: CPUState
  ev: Evaluation
  /** Travel time in milliseconds. */
  duration: number
}

function initialAnimate(): boolean {
  try {
    const param = new URLSearchParams(window.location.search).get('animate')
    if (param !== null) return param !== '0'
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return false
    return localStorage.getItem(ANIMATE_KEY) !== '0'
  } catch {
    return false
  }
}

/** The tour opens only when asked for: from the Help button, or with `?tour=1`. */
function initialTour(): number | null {
  try {
    return new URLSearchParams(window.location.search).get('tour') === '1' ? 0 : null
  } catch {
    return null
  }
}

/** More states than any command has: a stop for the loop that runs one command. */
const stepCountLimit = 16

const COMPAT_CONFIG = courseCompatConfig(LAB_INSTRUCTIONS)

export interface LabState {
  cpu: CPUState
  ev: Evaluation
  config: MachineConfig
  running: boolean
  frequency: number
  history: HistoryEntry[]
  /** Index of the history entry being inspected, or null for the live machine. */
  inspectIndex: number | null
  /** What the most recent rising edge changed; cleared by the falling edge. */
  lastEdge: { changes: StateChange[]; cycle: number } | null
  source: string
  /** The source text that was last assembled into RAM; differs from `source` while edits are not loaded. */
  loadedSource: string
  /** Where the program came from: an example id, 'op' (single operation), 'mine', or 'other'. */
  programId: string
  programName: string
  cellKinds: CellKind[]
  asmErrors: AsmError[]
  selected: Selection | null
  /** Whether clock steps act out the data movement before the edge captures it. */
  animate: boolean
  transfer: Transfer | null
  setAnimate: (on: boolean) => void
  /** Index of the open step of the tour, or null when closed. */
  tourStep: number | null
  setTourStep: (step: number | null) => void

  clockStep: () => void
  stepInstruction: () => void
  stepBack: () => void
  run: () => void
  pause: () => void
  setFrequency: (hz: number) => void
  setSource: (source: string) => void
  assembleAndLoad: () => boolean
  /** Put a program in the editor and, if it assembles, into RAM. Returns whether it was loaded. */
  openProgram: (program: { id: string; name: string; source: string }) => boolean
  select: (selection: Selection | null) => void
  inspect: (index: number | null) => void
}

const initialAsm = assemble(DEFAULT_PROGRAM.source, COMPAT_CONFIG)
const initialCpu = createState(initialAsm.image)

let pendingFall: ReturnType<typeof setTimeout> | null = null
let pendingRise: ReturnType<typeof setTimeout> | null = null
let playTimer: ReturnType<typeof setTimeout> | null = null
let transferId = 0

export const useLab = create<LabState>()((set, get) => {
  const ctx: ExecContext = { config: COMPAT_CONFIG, control: { source: 'auto' } }

  /** Re-evaluate the combinational state. */
  const derive = (partial: Partial<LabState>): Partial<LabState> => ({ ...partial, ev: evaluate(partial.cpu ?? get().cpu, ctx) })

  const doRising = (): boolean => {
    const s = get()
    const r = risingEdge(s.cpu, ctx)
    if (!r.applied) return false
    const entry: HistoryEntry = { before: s.cpu, evaluation: r.evaluation, changes: r.changes }
    const history = s.history.length >= HISTORY_LIMIT ? [...s.history.slice(1), entry] : [...s.history, entry]
    set(derive({ cpu: r.state, history, lastEdge: { changes: r.changes, cycle: r.state.cycle }, inspectIndex: null, transfer: null }))
    return true
  }

  const doFalling = (): void => {
    const s = get()
    if (s.cpu.clk === 0) return
    set(derive({ cpu: fallingEdge(s.cpu, ctx) }))
  }

  /** Complete a manual pulse whose falling edge is still pending. */
  const flush = (): void => {
    if (pendingRise !== null) {
      clearTimeout(pendingRise)
      pendingRise = null
      if (doRising()) doFalling()
    }
    if (get().transfer) set({ transfer: null })
    if (pendingFall !== null) {
      clearTimeout(pendingFall)
      pendingFall = null
      doFalling()
    }
  }

  /** The program has run its last command: nothing more to step or play. */
  const ended = () => programEnded(get().cpu, get().cellKinds)

  const moves = (ev: Evaluation) => ev.loads.some((l) => l.value !== null)

  /**
   * One clock cycle at viewing pace: the pending transfer is acted out, then
   * the rising edge captures it, then (after a short hold) the falling edge
   * advances the step counter.
   */
  const beginStep = (onDone?: () => void, holdMs?: number): void => {
    const s = get()
    const finish = () => {
      const hold = holdMs ?? (get().animate ? ARRIVE_HOLD_MS : PULSE_HOLD_MS)
      pendingFall = setTimeout(() => { pendingFall = null; doFalling(); onDone?.() }, hold)
    }
    if (s.animate && !s.ev.halted && moves(s.ev)) {
      set({ transfer: { id: ++transferId, state: s.cpu, ev: s.ev, duration: TRANSFER_MS } })
      pendingRise = setTimeout(() => { pendingRise = null; if (doRising()) finish() }, TRANSFER_MS)
    } else if (doRising()) {
      finish()
    }
  }

  /** Playing at reading speed: one cycle, a pause to read, the next cycle, until the program ends or a fault. */
  const slow = () => get().frequency <= 2 * GUIDED_FREQUENCY
  const playNext = (): void => {
    if (!get().running) return
    if (ended() || get().ev.halted || get().ev.faults.length > 0) { set({ running: false }); return }
    const idle = !moves(get().ev)
    // Medium speed keeps the pauses, but halves them.
    const pace = Math.min(1, GUIDED_FREQUENCY / get().frequency)
    playTimer = setTimeout(() => { playTimer = null; beginStep(playNext, idle ? IDLE_MS : READ_AFTER_MS * pace) }, idle ? IDLE_MS : READ_BEFORE_MS * pace)
  }

  /** While free-running slowly, act out each transfer during the low half of the clock. */
  const showRunTransfer = (): void => {
    const s = get()
    const half = halfPeriodMs(s.frequency)
    if (s.animate && half >= 180 && moves(s.ev) && !s.ev.halted) {
      set({ transfer: { id: ++transferId, state: s.cpu, ev: s.ev, duration: half * 0.92 } })
    }
  }

  const clock = new ClockGenerator(() => {
    const s = get()
    if (s.cpu.clk === 0) {
      if (!doRising()) { set({ running: false }); return false }
    } else {
      doFalling()
      // Stop at the first fault so that it can be examined.
      if (get().ev.faults.length > 0 || get().ev.halted || ended()) { set({ running: false }); return false }
      showRunTransfer()
    }
    return true
  })

  const stop = (): void => {
    clock.stop()
    if (playTimer !== null) { clearTimeout(playTimer); playTimer = null }
    if (get().running || get().transfer) set({ running: false, transfer: null })
  }

  const loadImage = (image: ArrayLike<number>, cellKinds: CellKind[], extra: Partial<LabState> = {}): void => {
    flush(); stop()
    set(derive({
      cpu: createState(image), cellKinds, history: [], inspectIndex: null, lastEdge: null, ...extra,
    }))
  }

  return {
    cpu: initialCpu,
    ev: evaluate(initialCpu, ctx),
    config: COMPAT_CONFIG,
    running: false,
    frequency: GUIDED_FREQUENCY,
    history: [],
    inspectIndex: null,
    lastEdge: null,
    source: DEFAULT_PROGRAM.source,
    loadedSource: DEFAULT_PROGRAM.source,
    programId: DEFAULT_PROGRAM.id,
    programName: DEFAULT_PROGRAM.name,
    cellKinds: initialAsm.cellKinds,
    asmErrors: [],
    selected: null,
    animate: initialAnimate(),
    transfer: null,
    tourStep: initialTour(),

    setTourStep: (step) => set({ tourStep: step }),

    setAnimate: (on) => {
      flush()
      try { localStorage.setItem(ANIMATE_KEY, on ? '1' : '0') } catch { /* storage unavailable */ }
      set({ animate: on, transfer: null })
    },

    clockStep: () => {
      flush(); stop()
      if (get().cpu.clk === 1) doFalling()
      if (!ended()) beginStep()
    },

    stepInstruction: () => {
      flush(); stop()
      if (get().cpu.clk === 1) doFalling()
      if (ended()) return
      if (get().animate) {
        // Act the instruction out one microstep after another until state 000.
        const next = () => { if (get().cpu.microstep !== 0 && !get().ev.halted) beginStep(next) }
        beginStep(next)
        return
      }
      for (let i = stepCountLimit; i > 0; i--) {
        if (!doRising()) break
        doFalling()
        if (get().cpu.microstep === 0) break
      }
    },

    stepBack: () => {
      flush(); stop()
      const { history } = get()
      if (history.length === 0) return
      const entry = history[history.length - 1]
      set(derive({ cpu: cloneState(entry.before), history: history.slice(0, -1), lastEdge: null, inspectIndex: null }))
    },

    run: () => {
      flush()
      const s = get()
      if (s.running || s.ev.halted || ended()) return
      set({ running: true, inspectIndex: null })
      if (slow()) {
        if (get().cpu.clk === 1) doFalling()
        playNext()
        return
      }
      clock.setFrequency(s.frequency)
      clock.start()
      if (s.cpu.clk === 0) showRunTransfer()
    },

    pause: () => {
      // A value still on its way has not been stored: it starts its journey again.
      if (pendingRise !== null) { clearTimeout(pendingRise); pendingRise = null }
      stop()
    },

    setFrequency: (hz) => {
      const frequency = clampFrequency(hz)
      const playing = get().running
      if (playing) get().pause()
      set({ frequency })
      clock.setFrequency(frequency)
      if (playing) get().run()
    },

    setSource: (source) => {
      set({ source, asmErrors: assemble(source, get().config).errors })
    },

    assembleAndLoad: () => {
      const asm = assemble(get().source, get().config)
      set({ asmErrors: asm.errors })
      if (!asm.ok) return false
      loadImage(asm.image, asm.cellKinds, { loadedSource: get().source })
      return true
    },

    openProgram: ({ id, name, source }) => {
      flush(); stop()
      set({ source, programId: id, programName: name })
      return get().assembleAndLoad()
    },

    select: (selection) => set({ selected: selection }),
    inspect: (index) => {
      if (index !== null) { flush(); stop() }
      const n = get().history.length
      set({ inspectIndex: index === null || index < 0 || index >= n ? null : index })
    },
  }
})

/** The machine view the UI renders: the live state, or a snapshot selected in the execution trace. */
export interface MachineView {
  state: CPUState
  ev: Evaluation
  live: boolean
  lastEdge: LabState['lastEdge']
  transfer: Transfer | null
}

export function selectView(s: LabState): MachineView {
  if (s.inspectIndex !== null && s.history[s.inspectIndex]) {
    const entry = s.history[s.inspectIndex]
    return { state: entry.before, ev: entry.evaluation, live: false, lastEdge: null, transfer: null }
  }
  return { state: s.cpu, ev: s.ev, live: true, lastEdge: s.lastEdge, transfer: s.transfer }
}
