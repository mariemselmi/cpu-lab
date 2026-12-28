import { SIGNAL_INFO } from '../../cpu/controlUnit'
import { SIG, type BusSourceId, type ComponentId, type Evaluation, type LoadTargetId, type SignalName } from '../../cpu/types'

/**
 * Geometry of the breadboard view. The arrangement follows the physical
 * computer: clock, MAR, RAM, instruction register and control logic down the
 * left side; program counter, A, ALU, B and output down the right side; the
 * bus between them.
 */
export const BB = { w: 1092, h: 806 }

export interface ModuleGeom { x: number; y: number; w: number; h: number; side: 'L' | 'R' }

const L = 28
const R = 624
const W = 440

/** The parts on the board. The course's computer has no flags register. */
export type ModuleId = Exclude<ComponentId, 'BUS' | 'FLAGS'>

export const MODULES: Record<ModuleId, ModuleGeom> = {
  CLOCK: { x: L, y: 20, w: W, h: 124, side: 'L' },
  PC: { x: R, y: 20, w: W, h: 124, side: 'R' },
  MAR: { x: L, y: 158, w: W, h: 124, side: 'L' },
  A: { x: R, y: 158, w: W, h: 124, side: 'R' },
  RAM: { x: L, y: 296, w: W, h: 164, side: 'L' },
  ALU: { x: R, y: 296, w: W, h: 164, side: 'R' },
  IR: { x: L, y: 474, w: W, h: 124, side: 'L' },
  B: { x: R, y: 474, w: W, h: 124, side: 'R' },
  CONTROL: { x: L, y: 612, w: W, h: 164, side: 'L' },
  OUT: { x: R, y: 612, w: W, h: 164, side: 'R' },
}

export const BUS_TOP = 46
export const BUS_BOTTOM = 742
export const BUS_PITCH = 13
/** x coordinate of a bus line; bit 7 is the leftmost line. */
export const busX = (bit: number) => 500.5 + (7 - bit) * BUS_PITCH

/** y coordinate of the jumper that connects a module to bus line `bit`. */
export const wireY = (m: ModuleGeom, bit: number) => m.y + 34 + (7 - bit) * 6

/** Modules wired to the bus, and how many of the eight lines each uses. */
export const BUS_LINKS: { component: ComponentId; bits: 4 | 8 }[] = [
  { component: 'PC', bits: 4 },
  { component: 'MAR', bits: 4 },
  { component: 'RAM', bits: 8 },
  { component: 'IR', bits: 8 },
  { component: 'A', bits: 8 },
  { component: 'B', bits: 8 },
  { component: 'ALU', bits: 8 },
  { component: 'OUT', bits: 8 },
]

export const COMPONENT_SIGNALS: Record<ComponentId, SignalName[]> = {
  CLOCK: [],
  PC: ['CO', 'CE', 'J'],
  MAR: ['MI'],
  RAM: ['RO', 'RI'],
  IR: ['II', 'IO'],
  A: ['AI', 'AO'],
  B: ['BI'],
  ALU: ['EO', 'SU', 'X2', 'X1', 'X0'],
  FLAGS: ['FI'],
  OUT: ['OI'],
  CONTROL: [],
  BUS: [],
}

export const COMPONENT_NAMES: Record<ComponentId, string> = {
  CLOCK: 'Clock',
  PC: 'Program counter',
  MAR: 'Memory address register',
  RAM: 'RAM',
  IR: 'Instruction register',
  A: 'Register A',
  B: 'Register B',
  ALU: 'ALU',
  FLAGS: 'Flags register',
  OUT: 'Output register',
  CONTROL: 'Control logic',
  BUS: 'Data bus',
}

export type LinkMode = 'idle' | 'out' | 'in' | 'both' | 'conflict'

export interface LinkState {
  mode: LinkMode
  /** Lines carrying the transfer. */
  mask: number
  /** True when a load is pending but inhibited by a fault. */
  inhibited: boolean
  description: string
}

const SOURCES: Partial<Record<ComponentId, BusSourceId>> = { PC: 'PC', RAM: 'RAM', IR: 'IR', A: 'A', ALU: 'ALU' }
const TARGETS: Partial<Record<ComponentId, LoadTargetId>> = { PC: 'PC', MAR: 'MAR', RAM: 'RAM', IR: 'IR', A: 'A', B: 'B', OUT: 'OUT' }

/** What a module's bus connection is doing in the current evaluation. */
export function linkState(component: ComponentId, ev: Evaluation): LinkState {
  const name = COMPONENT_NAMES[component]
  const driver = ev.bus.drivers.find((d) => d.source === SOURCES[component])
  const load = ev.loads.find((l) => l.target === TARGETS[component] && l.signal !== 'CE')
  const inMask = component === 'MAR' || component === 'PC' ? 0x0f : 0xff
  if (driver && ev.bus.status === 'contention') {
    return { mode: 'conflict', mask: driver.mask, inhibited: false, description: `${name} drives the bus (${driver.signal}) in conflict with another output` }
  }
  if (driver && load) {
    return { mode: 'both', mask: driver.mask | inMask, inhibited: load.value === null, description: `${name} drives the bus (${driver.signal}) and captures it (${load.signal})` }
  }
  if (driver) {
    return { mode: 'out', mask: driver.mask, inhibited: false, description: `${name} drives the bus (${driver.signal})` }
  }
  if (load) {
    return {
      mode: 'in', mask: inMask, inhibited: load.value === null,
      description: load.value === null
        ? `${name} is enabled to capture the bus (${load.signal}), but the load is inhibited`
        : `${name} captures the bus at the next clock edge (${load.signal})`,
    }
  }
  return { mode: 'idle', mask: 0, inhibited: false, description: `${name}: bus connection idle (outputs in high impedance, load disabled)` }
}

/**
 * The modules that take part in a microstep: whoever drives the bus, whoever
 * captures at the clock edge, and the ALU with its operand registers when the
 * ALU result is used. Empty when nothing happens (e.g. an unused step).
 */
export function involvedModules(ev: Evaluation): Set<ComponentId> {
  const s = new Set<ComponentId>()
  for (const d of ev.bus.drivers) s.add(d.source as ComponentId)
  for (const l of ev.loads) s.add(l.target as ComponentId)
  if (ev.word & SIG.EO) { s.add('ALU'); s.add('A'); s.add('B') }
  if (s.has('RAM')) s.add('MAR')
  if (ev.word & SIG.HLT) s.add('CLOCK')
  return s
}

export const WIRE_COLORS = {
  idle: '#929ba3',
  out: '#b9451c',
  in: '#14713f',
  conflict: '#b3261e',
  direct: '#6a5a9c',
  control: '#7d8fae',
  /** A signal that neither sends nor stores: CE, SU. */
  other: '#4d5660',
}

/** Orange sends, green stores, as in the diagram. */
export const signalColor = (s: SignalName) =>
  ({ 'bus-out': WIRE_COLORS.out, 'bus-in': WIRE_COLORS.in, control: WIRE_COLORS.other })[SIGNAL_INFO[s].kind]
