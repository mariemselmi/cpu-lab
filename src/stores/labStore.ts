/**
 * Application state. The store owns the CPU state and calls the pure engine
 * functions in src/cpu; React components only read from it and dispatch
 * actions. No simulation logic lives in components.
 */
import { create } from 'zustand'
import { evaluate, fallingEdge, risingEdge } from '../cpu/CPU'
import type { AsmError } from '../cpu/assembler'
import { validateAluFormula, formulaUsesB, parseAluFormula } from '../cpu/aluExpression'
import { ClockGenerator, DEFAULT_FREQUENCY, clampFrequency, halfPeriodMs } from '../cpu/clock'
import { decode, instructionKey } from '../cpu/instructionSet'
import { parseProgramFile, serializeProgram } from '../cpu/memory'
import {
  FETCH_T0, FETCH_T1, cloneConfig, uniformProgram,
} from '../cpu/microcode'
import {
  DEFAULT_PROGRAM, LAB_INSTRUCTIONS, PROGRAMS, assemble, courseCompatConfig, courseExtendedConfig, programEnded, withoutHalt,
} from '../content/course'
import { cloneState, createState, resetState } from '../cpu/registers'
import {
  BASE_MASK, RAM_SIZE, SIG, STEPS_PER_INSTRUCTION,
  type CPUState, type ComponentId, type CpuMode, type Evaluation, type ExecContext, type FaultKind,
  type InstructionDef, type MachineConfig, type OperandKind, type SignalName, type StateChange,
} from '../cpu/types'

export interface HistoryEntry {
  /** State before the rising edge of this microstep (clock low, signals asserted). */
  before: CPUState
  evaluation: Evaluation
  changes: StateChange[]
  manual: boolean
}

export interface Stats {
  /** Instructions fetched, by mnemonic. */
  executed: Record<string, number>
  /** Jumps actually taken (PC loaded through J), by mnemonic. */
  jumpsTaken: Record<string, number>
  faultsSeen: Partial<Record<FaultKind, boolean>>
  manualEdges: number
  autoEdges: number
}

export interface Selection {
  component: ComponentId
  /** Bit index of a selected LED, if any. */
  bit?: number
  /** RAM address, if a memory cell is selected. */
  address?: number
}

export type ViewMode = 'breadboard' | 'schematic'
/** Guided: program, clock cycles and circuit. Full: the advanced bench with every instrument. */
export type LayoutMode = 'guided' | 'full'
export type DisplayMode = 'unsigned' | 'signed' | 'hex'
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

function initialLayout(): LayoutMode {
  return typeof window !== 'undefined' && window.location.hash.startsWith('#/bench') ? 'full' : 'guided'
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

const EXT_STORAGE_KEY = 'cpu-lab:extended-config:v2'

const COMPAT_CONFIG = courseCompatConfig(LAB_INSTRUCTIONS)

const emptyStats = (): Stats => ({ executed: {}, jumpsTaken: {}, faultsSeen: {}, manualEdges: 0, autoEdges: 0 })

function loadExtConfig(): MachineConfig {
  try {
    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(EXT_STORAGE_KEY) : null
    if (!raw) return courseExtendedConfig()
    const c = JSON.parse(raw) as MachineConfig
    if (c.mode !== 'extended' || !Array.isArray(c.instructions) || !Array.isArray(c.aluOps) ||
        !Array.isArray(c.aluSelect) || c.aluSelect.length !== 16 || typeof c.microcode !== 'object') {
      return courseExtendedConfig()
    }
    for (const op of c.aluOps) {
      if (!op.builtin && (typeof op.formula !== 'string' || validateAluFormula(op.formula) !== null)) return courseExtendedConfig()
    }
    for (const prog of Object.values(c.microcode)) {
      if (!Array.isArray(prog) || prog.length !== 4 || prog.some((r) => !Array.isArray(r) || r.length !== STEPS_PER_INSTRUCTION)) {
        return courseExtendedConfig()
      }
    }
    return withoutHalt(c)
  } catch {
    return courseExtendedConfig()
  }
}

function saveExtConfig(config: MachineConfig): void {
  try { localStorage.setItem(EXT_STORAGE_KEY, JSON.stringify(config)) } catch { /* storage unavailable */ }
}

export interface LabState {
  cpu: CPUState
  ev: Evaluation
  cpuMode: CpuMode
  config: MachineConfig
  extConfig: MachineConfig
  controlMode: 'auto' | 'manual'
  manualWord: number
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
  view: ViewMode
  displayMode: DisplayMode
  stats: Stats
  exerciseId: string | null
  /** Explanation of the latest mode switch, shown inline. */
  notice: string | null
  /** Whether clock steps act out the data movement before the edge captures it. */
  animate: boolean
  transfer: Transfer | null
  setAnimate: (on: boolean) => void
  layout: LayoutMode
  /** Follows the page: the bench is 'full', every other page 'guided'. */
  setLayout: (layout: LayoutMode) => void
  /** Dim the modules that take no part in the current microstep. */
  focus: boolean
  setFocus: (on: boolean) => void
  /** Index of the open step of the tour, or null when closed. */
  tourStep: number | null
  setTourStep: (step: number | null) => void

  halfStep: () => void
  clockStep: () => void
  stepInstruction: () => void
  stepBack: () => void
  run: () => void
  pause: () => void
  reset: () => void
  setFrequency: (hz: number) => void
  setControlMode: (mode: 'auto' | 'manual') => void
  toggleSignal: (signal: SignalName) => void
  setManualWord: (word: number) => void
  setCpuMode: (mode: CpuMode) => void
  setRamCell: (address: number, value: number) => void
  clearRam: () => void
  setSource: (source: string) => void
  assembleAndLoad: () => boolean
  loadExample: (id: string) => void
  /** Put a program in the editor and, if it assembles, into RAM. Returns whether it was loaded. */
  openProgram: (program: { id: string; name: string; source: string }) => boolean
  importProgram: (text: string) => void
  exportProgram: () => string
  select: (selection: Selection | null) => void
  setView: (view: ViewMode) => void
  setDisplayMode: (mode: DisplayMode) => void
  inspect: (index: number | null) => void
  rewindToInspected: () => void
  dismissNotice: () => void
  /** Replace machine state wholesale (used by guided exercises). */
  applySetup: (setup: LabSetup) => void
  /** While an exercise is open, changes to the extended machine are not saved. */
  setExercise: (id: string | null) => void

  setMicroWord: (key: string, flag: number | 'all', step: number, word: number) => void
  addInstruction: (def: { mnemonic: string; opcode: number; subOpcode?: number; operand: OperandKind; summary: string }) => string | null
  removeInstruction: (key: string) => void
  setAluSelect: (selector: number, opId: string | null) => void
  addAluOp: (op: { name: string; formula: string; description: string }) => string | null
  removeAluOp: (id: string) => void
  resetExtConfig: () => void
}

export interface LabSetup {
  cpuMode?: CpuMode
  controlMode?: 'auto' | 'manual'
  source?: string
  programName?: string
  programId?: string
  ram?: number[]
  registers?: Partial<Pick<CPUState, 'pc' | 'mar' | 'ir' | 'a' | 'b' | 'out' | 'carryFlag' | 'zeroFlag'>>
  manualWord?: number
  resetExtConfig?: boolean
}

const initialAsm = assemble(DEFAULT_PROGRAM.source, COMPAT_CONFIG)
const initialCpu = createState(initialAsm.image)

let pendingFall: ReturnType<typeof setTimeout> | null = null
let pendingRise: ReturnType<typeof setTimeout> | null = null
let playTimer: ReturnType<typeof setTimeout> | null = null
let transferId = 0

export const useLab = create<LabState>()((set, get) => {
  const ctxOf = (s: Pick<LabState, 'config' | 'controlMode' | 'manualWord'>): ExecContext => ({
    config: s.config,
    control: s.controlMode === 'manual' ? { source: 'manual', word: s.manualWord } : { source: 'auto' },
  })

  /** Re-evaluate the combinational state and note any fault for the exercise checks. */
  const derive = (partial: Partial<LabState>): Partial<LabState> => {
    const merged = { ...get(), ...partial }
    const ev = evaluate(merged.cpu, ctxOf(merged))
    let stats = merged.stats
    if (ev.faults.some((f) => !stats.faultsSeen[f.kind])) {
      stats = { ...stats, faultsSeen: { ...stats.faultsSeen } }
      for (const f of ev.faults) stats.faultsSeen[f.kind] = true
    }
    return { ...partial, ev, stats }
  }

  const doRising = (): boolean => {
    const s = get()
    const ctx = ctxOf(s)
    const r = risingEdge(s.cpu, ctx)
    if (!r.applied) return false
    const manual = s.controlMode === 'manual'
    const stats: Stats = {
      ...s.stats,
      executed: { ...s.stats.executed },
      jumpsTaken: { ...s.stats.jumpsTaken },
      manualEdges: s.stats.manualEdges + (manual ? 1 : 0),
      autoEdges: s.stats.autoEdges + (manual ? 0 : 1),
    }
    if (!manual && s.cpu.microstep === 1 && r.changes.some((c) => c.target === 'IR')) {
      const m = decode(r.state.ir, s.config).mnemonic
      stats.executed[m] = (stats.executed[m] ?? 0) + 1
    }
    if (r.evaluation.loads.some((l) => l.signal === 'J' && l.value !== null)) {
      const m = r.evaluation.decoded.mnemonic
      stats.jumpsTaken[m] = (stats.jumpsTaken[m] ?? 0) + 1
    }
    const entry: HistoryEntry = { before: s.cpu, evaluation: r.evaluation, changes: r.changes, manual }
    const history = s.history.length >= HISTORY_LIMIT ? [...s.history.slice(1), entry] : [...s.history, entry]
    set(derive({ cpu: r.state, history, stats, lastEdge: { changes: r.changes, cycle: r.state.cycle }, inspectIndex: null, transfer: null }))
    return true
  }

  const doFalling = (): void => {
    const s = get()
    if (s.cpu.clk === 0) return
    set(derive({ cpu: fallingEdge(s.cpu, ctxOf(s)) }))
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
  const ended = () => get().controlMode === 'auto' && programEnded(get().cpu, get().cellKinds)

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
  const slow = () => get().layout === 'guided' && get().frequency <= 2 * GUIDED_FREQUENCY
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

  const updateExt = (mutate: (c: MachineConfig) => void): void => {
    const next = cloneConfig(get().extConfig)
    mutate(next)
    if (get().exerciseId === null) saveExtConfig(next)
    const patch: Partial<LabState> = { extConfig: next }
    if (get().cpuMode === 'extended') patch.config = next
    const merged = { ...get(), ...patch }
    const asm = assemble(merged.source, merged.config)
    set(derive({ ...patch, asmErrors: asm.errors }))
  }

  const extConfig = loadExtConfig()

  return {
    cpu: initialCpu,
    ev: evaluate(initialCpu, { config: COMPAT_CONFIG, control: { source: 'auto' } }),
    cpuMode: 'compat',
    config: COMPAT_CONFIG,
    extConfig,
    controlMode: 'auto',
    manualWord: 0,
    running: false,
    frequency: initialLayout() === 'guided' ? GUIDED_FREQUENCY : DEFAULT_FREQUENCY,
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
    view: 'breadboard',
    displayMode: 'unsigned',
    stats: emptyStats(),
    exerciseId: null,
    notice: null,
    animate: initialAnimate(),
    transfer: null,
    layout: initialLayout(),
    focus: initialLayout() === 'guided',
    tourStep: initialTour(),

    setLayout: (layout) => {
      // The simple page has no signal switches, so it always runs from the microcode ROM.
      if (layout === 'guided') get().setControlMode('auto')
      set({ layout, focus: layout === 'guided', notice: null })
    },
    setFocus: (on) => set({ focus: on }),
    setTourStep: (step) => set({ tourStep: step }),

    setAnimate: (on) => {
      flush()
      try { localStorage.setItem(ANIMATE_KEY, on ? '1' : '0') } catch { /* storage unavailable */ }
      set({ animate: on, transfer: null })
    },

    halfStep: () => {
      // A queued animated pulse already owns the next edge. Finish it only.
      const pending = pendingRise !== null || pendingFall !== null
      flush(); stop()
      if (pending) return
      if (ended()) return
      if (get().cpu.clk === 0) doRising()
      else doFalling()
    },

    clockStep: () => {
      flush(); stop()
      if (get().cpu.clk === 1) doFalling()
      if (!ended()) beginStep()
    },

    stepInstruction: () => {
      flush(); stop()
      if (get().controlMode === 'manual') return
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

    reset: () => {
      flush(); stop()
      set(derive({ cpu: resetState(get().cpu), history: [], inspectIndex: null, lastEdge: null }))
    },

    setFrequency: (hz) => {
      const frequency = clampFrequency(hz)
      const playing = get().running
      if (playing) get().pause()
      set({ frequency })
      clock.setFrequency(frequency)
      if (playing) get().run()
    },

    setControlMode: (mode) => {
      if (mode === get().controlMode) return
      flush(); stop()
      const cpu = cloneState(get().cpu)
      cpu.clk = 0
      let notice: string
      if (mode === 'auto') {
        cpu.microstep = 0
        notice =
          'Automatic mode. Registers and memory are unchanged. The state was reset to 000, so the control unit begins with a fetch from the address now in the program counter. Switch settings are kept but disconnected.'
      } else {
        notice =
          'Manual mode. Registers and memory are unchanged. The control word now comes from the switches and the step counter is held; the microcode ROM is disconnected.'
      }
      set(derive({ controlMode: mode, cpu, notice, lastEdge: null, inspectIndex: null }))
    },

    toggleSignal: (signal) => {
      if (get().controlMode !== 'manual') return
      flush()
      set(derive({ manualWord: get().manualWord ^ SIG[signal], inspectIndex: null }))
    },

    setManualWord: (word) => { flush(); set(derive({ manualWord: word })) },

    setCpuMode: (mode) => {
      if (mode === get().cpuMode) return
      flush(); stop()
      const config = mode === 'compat' ? COMPAT_CONFIG : get().extConfig
      const asm = assemble(get().source, config)
      set(derive({
        cpuMode: mode, config, asmErrors: asm.errors,
        manualWord: mode === 'compat' ? get().manualWord & BASE_MASK : get().manualWord,
        notice: mode === 'compat'
          ? 'Compatibility mode: the original instruction set, microcode ROM and add/subtract ALU. CPU state is unchanged. Extended definitions are kept but inactive.'
          : 'Extended mode: three ALU function-select lines (X2 X1 X0), additional ALU operations and editable microcode are active. The original instructions keep their opcodes. CPU state is unchanged.',
      }))
    },

    setRamCell: (address, value) => {
      if (address < 0 || address >= RAM_SIZE) return
      flush()
      const cpu = cloneState(get().cpu)
      cpu.ram[address] = value & 0xff
      set(derive({ cpu }))
    },

    clearRam: () => {
      loadImage(new Uint8Array(RAM_SIZE), new Array(RAM_SIZE).fill(null), { programName: 'Empty memory', programId: 'other', loadedSource: '' })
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

    loadExample: (id) => {
      const example = PROGRAMS.find((p) => p.id === id)
      if (!example) return
      const asm = assemble(example.source, get().config)
      set({ source: example.source, asmErrors: asm.errors })
      if (asm.ok) loadImage(asm.image, asm.cellKinds, { programName: example.name, programId: id, loadedSource: example.source })
    },

    openProgram: ({ id, name, source }) => {
      flush(); stop()
      set({ source, programId: id, programName: name })
      return get().assembleAndLoad()
    },

    importProgram: (text) => {
      const file = parseProgramFile(text)
      let kinds: CellKind[] = new Array(RAM_SIZE).fill(null)
      let source = get().source
      let asmErrors = get().asmErrors
      if (file.source !== undefined) {
        source = file.source
        const asm = assemble(file.source, get().config)
        asmErrors = asm.errors
        if (asm.ok && asm.image.every((v, i) => v === file.ram[i])) kinds = asm.cellKinds
      }
      loadImage(file.ram, kinds, { programName: file.name, programId: 'other', source, asmErrors, loadedSource: source })
    },

    exportProgram: () => {
      const s = get()
      return serializeProgram(s.programName, s.cpuMode, s.cpu.ram, s.source)
    },

    select: (selection) => set({ selected: selection }),
    setView: (view) => set({ view }),
    setDisplayMode: (displayMode) => set({ displayMode }),

    inspect: (index) => {
      if (index !== null) { flush(); stop() }
      const n = get().history.length
      set({ inspectIndex: index === null || index < 0 || index >= n ? null : index })
    },

    rewindToInspected: () => {
      const { inspectIndex, history } = get()
      if (inspectIndex === null) return
      const entry = history[inspectIndex]
      set(derive({
        cpu: cloneState(entry.before), history: history.slice(0, inspectIndex), inspectIndex: null, lastEdge: null,
      }))
    },

    dismissNotice: () => set({ notice: null }),

    applySetup: (setup) => {
      flush(); stop()
      if (setup.resetExtConfig) get().resetExtConfig()
      if (setup.cpuMode) get().setCpuMode(setup.cpuMode)
      if (setup.controlMode) get().setControlMode(setup.controlMode)
      const patch: Partial<LabState> = { notice: null }
      let image: ArrayLike<number> = get().cpu.ram
      let kinds = get().cellKinds
      if (setup.source !== undefined) {
        const asm = assemble(setup.source, get().config)
        patch.source = setup.source
        patch.loadedSource = setup.source
        patch.programId = setup.programId ?? 'other'
        patch.asmErrors = asm.errors
        image = asm.image
        kinds = asm.cellKinds
      }
      if (setup.ram) {
        image = setup.ram
        if (setup.source === undefined) { kinds = new Array(RAM_SIZE).fill(null); patch.loadedSource = '' }
      }
      if (setup.programName) patch.programName = setup.programName
      if (setup.manualWord !== undefined) patch.manualWord = setup.manualWord
      const cpu = { ...createState(image), ...setup.registers }
      set(derive({ ...patch, cpu, cellKinds: kinds, history: [], inspectIndex: null, lastEdge: null }))
    },

    setExercise: (id) => {
      const leaving = id === null && get().exerciseId !== null
      set({ exerciseId: id, stats: emptyStats() })
      if (!leaving) return
      const extConfig = loadExtConfig()
      set(derive({ extConfig, ...(get().cpuMode === 'extended' ? { config: extConfig } : {}) }))
    },

    /* ----- extended-mode configuration (never touches the compatibility configuration) ----- */

    setMicroWord: (key, flag, step, word) => {
      updateExt((c) => {
        if (!c.microcode[key]) c.microcode[key] = uniformProgram([FETCH_T0, FETCH_T1])
        const flags = flag === 'all' ? [0, 1, 2, 3] : [flag]
        for (const f of flags) c.microcode[key][f][step] = word
      })
    },

    addInstruction: (def) => {
      const mnemonic = def.mnemonic.trim().toUpperCase()
      const ext = get().extConfig
      if (!/^[A-Z][A-Z0-9]{0,5}$/.test(mnemonic)) return 'The mnemonic must be 1 to 6 letters or digits and start with a letter.'
      if (ext.instructions.some((d) => d.mnemonic === mnemonic)) return `The mnemonic ${mnemonic} is already in use.`
      const full: InstructionDef = {
        mnemonic, opcode: def.opcode, operand: def.subOpcode !== undefined ? 'none' : def.operand,
        summary: def.summary.trim() || 'User-defined instruction.', original: false,
        ...(def.subOpcode !== undefined ? { subOpcode: def.subOpcode } : {}),
      }
      const key = instructionKey(full)
      if (ext.instructions.some((d) => instructionKey(d) === key)) return 'That encoding is already assigned to an instruction.'
      if (full.subOpcode === undefined && full.opcode === ext.extPrefix) return 'That opcode is the prefix of the extended encoding.'
      updateExt((c) => {
        c.instructions.push(full)
        c.microcode[key] = uniformProgram([FETCH_T0, FETCH_T1])
      })
      return null
    },

    removeInstruction: (key) => {
      updateExt((c) => {
        const def = c.instructions.find((d) => instructionKey(d) === key)
        if (!def || def.original) return
        c.instructions = c.instructions.filter((d) => d !== def)
        if (key.startsWith('ext:')) delete c.microcode[key]
        else c.microcode[key] = uniformProgram([FETCH_T0, FETCH_T1])
      })
    },

    setAluSelect: (selector, opId) => {
      // Selector codes 0000 and 0001 are the original add / subtract and stay fixed.
      if (selector < 2 || selector > 15) return
      updateExt((c) => { c.aluSelect[selector] = opId })
    },

    addAluOp: (op) => {
      const name = op.name.trim().toUpperCase()
      if (!/^[A-Z][A-Z0-9]{0,7}$/.test(name)) return 'The name must be 1 to 8 letters or digits and start with a letter.'
      if (get().extConfig.aluOps.some((o) => o.name === name)) return `An operation named ${name} already exists.`
      const error = validateAluFormula(op.formula)
      if (error) return error
      const usesB = formulaUsesB(parseAluFormula(op.formula))
      updateExt((c) => {
        c.aluOps.push({
          id: `custom-${name.toLowerCase()}`, name, expression: op.formula.trim(),
          description: op.description.trim() || 'User-defined operation.', usesB, builtin: false,
          carryRule: '1 when the unwrapped result lies outside 0..255.', formula: op.formula.trim(),
        })
      })
      return null
    },

    removeAluOp: (id) => {
      updateExt((c) => {
        const op = c.aluOps.find((o) => o.id === id)
        if (!op || op.builtin) return
        c.aluOps = c.aluOps.filter((o) => o !== op)
        c.aluSelect = c.aluSelect.map((s) => (s === id ? null : s))
      })
    },

    resetExtConfig: () => {
      const fresh = courseExtendedConfig()
      if (get().exerciseId === null) saveExtConfig(fresh)
      const patch: Partial<LabState> = { extConfig: fresh }
      if (get().cpuMode === 'extended') patch.config = fresh
      set(derive(patch))
    },
  }
})

/** The machine view the UI renders: the live state, or a snapshot selected in the execution trace. */
export interface MachineView {
  state: CPUState
  ev: Evaluation
  live: boolean
  manual: boolean
  lastEdge: LabState['lastEdge']
  transfer: Transfer | null
}

export function selectView(s: LabState): MachineView {
  if (s.inspectIndex !== null && s.history[s.inspectIndex]) {
    const entry = s.history[s.inspectIndex]
    return { state: entry.before, ev: entry.evaluation, live: false, manual: entry.manual, lastEdge: null, transfer: null }
  }
  return { state: s.cpu, ev: s.ev, live: true, manual: s.controlMode === 'manual', lastEdge: s.lastEdge, transfer: s.transfer }
}
