/**
 * View B — architecture schematic.
 *
 * A block diagram of the same machine state shown by the breadboard view:
 * orthogonal connections, arrowheads for direction, one lane per control
 * signal. Colour is used only for "asserted" (accent) and "fault" (red).
 */
import { stateBits } from '../../content/course'
import type { ReactNode } from 'react'
import { signalsFor } from '../../cpu/controlUnit'
import { toBinSpaced, toHex } from '../../cpu/registers'
import { SIG, type SignalName } from '../../cpu/types'
import { useLab, type MachineView } from '../../stores/labStore'
import { COMPONENT_NAMES, involvedModules, type ModuleId } from './layout'
import { displayText } from './parts'

export const SCH = { w: 1000, h: 680 }

const BUS_X = 500
const INK = '#20252b'
const DIM = '#9aa1a7'
const ACCENT = '#15171a'
const FAULT = '#9f2a1c'

interface BlockGeom { x: number; y: number; w: number; h: number }
const LEFT = 130
const RIGHT = 630
const BW = 240
const BLOCKS: Record<ModuleId, BlockGeom> = {
  CLOCK: { x: LEFT, y: 40, w: BW, h: 64 },
  MAR: { x: LEFT, y: 146, w: BW, h: 64 },
  RAM: { x: LEFT, y: 252, w: BW, h: 84 },
  IR: { x: LEFT, y: 378, w: BW, h: 84 },
  CONTROL: { x: LEFT, y: 504, w: BW, h: 130 },
  PC: { x: RIGHT, y: 40, w: BW, h: 64 },
  A: { x: RIGHT, y: 146, w: BW, h: 64 },
  ALU: { x: RIGHT, y: 252, w: BW, h: 84 },
  B: { x: RIGHT, y: 378, w: BW, h: 64 },
  OUT: { x: RIGHT, y: 504, w: BW, h: 100 },
}

interface Props { view: MachineView; onHover: (text: string | null) => void }

export function SchematicView({ view, onHover }: Props) {
  const { state, ev } = view
  const selected = useLab((s) => s.selected)
  const select = useLab((s) => s.select)
  const toggleSignal = useLab((s) => s.toggleSignal)
  const controlMode = useLab((s) => s.controlMode)
  const config = useLab((s) => s.config)
  const displayMode = useLab((s) => s.displayMode)
  const interactive = view.live && controlMode === 'manual'
  const on = (s: SignalName) => (ev.word & SIG[s]) !== 0
  const conflict = ev.bus.status === 'contention' || ev.bus.status === 'invalid'
  const isDriver = (c: string) => ev.bus.drivers.some((d) => d.source === c)
  const focus = useLab((s) => s.focus)
  const involved = involvedModules(ev)

  /** A bus connection lane: arrow between a block edge and the bus, labelled with its control signal. */
  const lane = (id: ModuleId, signal: SignalName, dy: number, dir: 'toBus' | 'fromBus', width: 4 | 8) => {
    const b = BLOCKS[id]
    const left = b.x < BUS_X
    const edge = left ? b.x + b.w : b.x
    const busEdge = left ? BUS_X - 7 : BUS_X + 7
    const y = b.y + dy
    const active = on(signal)
    const bad = active && conflict && dir === 'toBus' && isDriver(id)
    const color = bad ? FAULT : active ? ACCENT : DIM
    const [x1, x2] = dir === 'toBus' ? [edge, busEdge] : [busEdge, edge]
    const mid = (edge + busEdge) / 2
    const text = `${signal}: ${COMPONENT_NAMES[id]} ${dir === 'toBus' ? '→ bus' : '← bus'} (${width} bits)${active ? ' — asserted' : ''}`
    return (
      <g
        key={signal} data-testid={`sch-lane-${signal}`} data-active={active ? '1' : '0'}
        className={interactive ? 'ws-clickable' : undefined}
        onClick={(e) => { if (interactive) { e.stopPropagation(); toggleSignal(signal) } }}
        onMouseEnter={() => onHover(text)} onMouseLeave={() => onHover(null)}
      >
        <title>{text}</title>
        <rect x={Math.min(edge, busEdge)} y={y - 12} width={Math.abs(busEdge - edge)} height={18} fill="transparent" />
        <line x1={x1} y1={y} x2={x2} y2={y} stroke={color} strokeWidth={active ? 2.6 : 1.2} strokeDasharray={bad ? '5 3' : undefined} markerEnd={`url(#arrow-${bad ? 'fault' : active ? 'on' : 'off'})`} />
        <line x1={mid + 16} y1={y + 4} x2={mid + 22} y2={y - 4} stroke={color} strokeWidth={1} />
        <text x={mid + 26} y={y - 4} style={{ fontFamily: 'var(--font-mono)', fontSize: 9, fill: color }}>{width}</text>
        <text x={mid - 6} y={y - 5} textAnchor="end" style={{ fontFamily: 'var(--font-mono)', fontSize: 12, fontWeight: active ? 600 : 400, fill: color }}>{signal}</text>
      </g>
    )
  }

  /** A control input drawn as a small flag on the block edge (signals that do not move bus data). */
  const pin = (id: ModuleId, signal: SignalName, i: number) => {
    const b = BLOCKS[id]
    const active = on(signal)
    const x = b.x + 8 + i * 34
    const y = b.y + b.h
    return (
      <g
        key={signal} data-testid={`sch-pin-${signal}`} data-active={active ? '1' : '0'}
        className={interactive ? 'ws-clickable' : undefined}
        onClick={(e) => { if (interactive) { e.stopPropagation(); toggleSignal(signal) } }}
      >
        <title>{`${signal}${active ? ' — asserted' : ''}`}</title>
        <line x1={x + 14} y1={y} x2={x + 14} y2={y + 8} stroke={active ? ACCENT : DIM} strokeWidth={active ? 2 : 1} />
        <rect x={x} y={y + 8} width={28} height={15} fill={active ? ACCENT : '#fff'} stroke={active ? ACCENT : DIM} />
        <text x={x + 14} y={y + 19.5} textAnchor="middle" style={{ fontFamily: 'var(--font-mono)', fontSize: 10.5, fill: active ? '#fff' : '#5a626b' }}>{signal}</text>
      </g>
    )
  }

  const block = (id: ModuleId, title: string, lines: ReactNode) => {
    const b = BLOCKS[id]
    const sel = selected?.component === id
    return (
      <g
        key={id} className="ws-clickable" data-testid={`sch-block-${id}`}
        opacity={focus && involved.size > 0 && !involved.has(id) && !sel ? 0.35 : 1} style={{ transition: 'opacity 250ms' }}
        onClick={(e) => { e.stopPropagation(); select({ component: id }) }}
        role="button" tabIndex={0} aria-label={title}
        onKeyDown={(e) => { if (e.key === 'Enter') select({ component: id }) }}
      >
        <rect x={b.x} y={b.y} width={b.w} height={b.h} fill={sel ? '#edf4fc' : '#fff'} stroke={sel ? ACCENT : INK} strokeWidth={sel ? 2 : 1.2} />
        <text x={b.x + 10} y={b.y + 19} style={{ fontFamily: 'var(--font-sans)', fontSize: 13, fontWeight: 600, fill: INK }}>{title}</text>
        {lines}
      </g>
    )
  }

  const mono = (id: ModuleId, row: number, text: string, testId?: string, dim = false) => {
    const b = BLOCKS[id]
    return <text key={row} x={b.x + 10} y={b.y + 38 + row * 17} data-testid={testId} style={{ fontFamily: 'var(--font-mono)', fontSize: 12.5, fill: dim ? '#5a626b' : INK }} xmlSpace="preserve">{text}</text>
  }

  const v8 = (v: number) => `${toBinSpaced(v)}  0x${toHex(v)}  ${v}`
  const v4 = (v: number) => `${toBinSpaced(v, 4)}  ${v}`
  const direct = (d: string, label: string, lx: number, ly: number, hint: string, anchor: 'start' | 'end' = 'start') => (
    <g onMouseEnter={() => onHover(hint)} onMouseLeave={() => onHover(null)}>
      <title>{hint}</title>
      <path d={d} fill="none" stroke={INK} strokeWidth={1.2} markerEnd="url(#arrow-ink)" />
      <path d={d} fill="none" stroke="transparent" strokeWidth={10} />
      <text x={lx} y={ly} textAnchor={anchor} style={{ fontFamily: 'var(--font-sans)', fontSize: 10.5, fill: '#5a626b' }}>{label}</text>
    </g>
  )

  const { A, ALU, B, MAR, RAM, IR, CONTROL, OUT } = BLOCKS
  const irText = state.ir === 0 ? 'empty' : ev.decoded.text
  const busText = ev.bus.status === 'driven' ? toBinSpaced(ev.bus.value!) : ev.bus.status === 'undriven' ? 'undriven' : 'conflict'
  const busSub =
    ev.bus.status === 'driven' ? `from ${ev.bus.drivers[0].source} (${ev.bus.drivers[0].signal})` :
    ev.bus.status === 'undriven' ? 'no output enabled' : ev.bus.drivers.map((d) => d.signal).join(' + ')
  const ext = config.mode === 'extended'
  const extra = signalsFor(config).filter((s) => s.startsWith('X')) as SignalName[]

  return (
    <g>
      <defs>
        {[['on', ACCENT], ['off', DIM], ['fault', FAULT], ['ink', INK]].map(([id, color]) => (
          <marker key={id} id={`arrow-${id}`} viewBox="0 0 10 10" refX={9} refY={5} markerWidth={7} markerHeight={7} orient="auto-start-reverse">
            <path d="M 0 0 L 10 5 L 0 10 z" fill={color} />
          </marker>
        ))}
      </defs>
      <rect width={SCH.w} height={SCH.h} fill="#fbfbf9" />

      {/* bus */}
      <g className="ws-clickable" data-testid="sch-bus" data-status={ev.bus.status} onClick={(e) => { e.stopPropagation(); select({ component: 'BUS' }) }}>
        <title>8-bit data bus</title>
        <rect x={BUS_X - 7} y={30} width={14} height={618} fill={conflict ? '#f7e6e2' : ev.bus.status === 'driven' ? '#edf4fc' : '#fff'} stroke={conflict ? FAULT : selected?.component === 'BUS' ? ACCENT : INK} strokeWidth={selected?.component === 'BUS' ? 2 : 1.2} strokeDasharray={conflict ? '5 3' : undefined} />
        <text x={BUS_X - 14} y={22} textAnchor="end" style={{ fontFamily: 'var(--font-sans)', fontSize: 12, fontWeight: 600, fill: INK }}>Data bus (8 bits)</text>
        <text x={BUS_X + 14} y={22} data-testid="sch-bus-value" style={{ fontFamily: 'var(--font-mono)', fontSize: 13, fontWeight: 500, fill: conflict ? FAULT : INK }}>{busText}</text>
        <text x={BUS_X + 14 + busText.length * 8 + 8} y={22} style={{ fontFamily: 'var(--font-sans)', fontSize: 10.5, fill: '#5a626b' }}>{busSub}</text>
      </g>

      {/* direct (non-bus) connections */}
      {direct(`M ${A.x + 60} ${A.y + A.h} V ${ALU.y}`, 'A operand', A.x + 66, ALU.y - 16, 'Direct connection: register A feeds the ALU continuously, without using the bus.')}
      {direct(`M ${B.x + 60} ${B.y} V ${ALU.y + ALU.h}`, 'B operand', B.x + 54, B.y - 16, 'Direct connection: register B feeds the ALU continuously, without using the bus.', 'end')}
      {direct(`M ${MAR.x + 60} ${MAR.y + MAR.h} V ${RAM.y}`, 'address (4)', MAR.x + 66, RAM.y - 16, 'Direct connection: the MAR outputs are the RAM address inputs.')}
      {direct(`M ${IR.x + 60} ${IR.y + IR.h} V ${CONTROL.y}`, 'opcode (4)', IR.x + 66, CONTROL.y - 16, 'Direct connection: IR bits 7..4 are address inputs of the microcode ROM.')}

      {block('CLOCK', 'Clock', [
        mono('CLOCK', 0, `CLK ${state.clk ? 'high' : 'low'}   cycle ${state.cycle}`),
        mono('CLOCK', 1, ev.halted ? 'halted' : 'to all registers', undefined, true),
      ])}
      {block('PC', 'Program counter', mono('PC', 0, v4(state.pc), 'sch-PC'))}
      {block('MAR', 'Memory address register', mono('MAR', 0, v4(state.mar), 'sch-MAR'))}
      {block('A', 'Register A', mono('A', 0, v8(state.a), 'sch-A'))}
      {block('RAM', 'RAM  16 × 8', [
        mono('RAM', 0, `address ${state.mar}`, undefined, true),
        mono('RAM', 1, v8(state.ram[state.mar]), 'sch-RAM'),
      ])}
      {block('ALU', 'ALU', [
        mono('ALU', 0, ev.alu.expression, 'sch-ALU-op'),
        mono('ALU', 1, ev.alu.result === null ? 'undefined' : `= ${v8(ev.alu.result)}`, 'sch-ALU'),
      ])}
      {block('IR', 'Instruction register', [
        mono('IR', 0, toBinSpaced(state.ir), 'sch-IR'),
        mono('IR', 1, irText, 'sch-IR-text', true),
      ])}
      {block('B', 'Register B', mono('B', 0, v8(state.b), 'sch-B'))}
      {block('CONTROL', 'Control unit', [
        mono('CONTROL', 0, view.manual ? 'manual control word' : `state ${stateBits(state.microstep)}   ${irText}`, 'sch-step'),
        mono('CONTROL', 1, `ROM address: opcode, state`, undefined, true),
        mono('CONTROL', 2, view.manual ? '(ROM disconnected)' : `  ${toBinSpaced(state.ir).slice(0, 4)}  ${state.microstep.toString(2).padStart(3, '0')}`),
        mono('CONTROL', 3, 'control word:', undefined, true),
        mono('CONTROL', 4, ev.signals.length ? ev.signals.join(' ') : '(none asserted)', 'sch-word'),
      ])}
      {block('OUT', 'Output register', [
        mono('OUT', 0, v8(state.out), 'sch-OUT'),
        mono('OUT', 1, 'display:', undefined, true),
        <text key="d" x={OUT.x + 84} y={OUT.y + 80} data-testid="sch-display" style={{ fontFamily: 'var(--font-mono)', fontSize: 22, fontWeight: 500, fill: INK }} xmlSpace="preserve">{displayText(state.out, displayMode).trim()}</text>,
      ])}

      {/* bus lanes */}
      {lane('PC', 'CO', 20, 'toBus', 4)}
      {lane('PC', 'J', 46, 'fromBus', 4)}
      {lane('MAR', 'MI', 32, 'fromBus', 4)}
      {lane('A', 'AO', 20, 'toBus', 8)}
      {lane('A', 'AI', 46, 'fromBus', 8)}
      {lane('RAM', 'RO', 26, 'toBus', 8)}
      {lane('RAM', 'RI', 58, 'fromBus', 8)}
      {lane('ALU', 'EO', 42, 'toBus', 8)}
      {lane('IR', 'IO', 26, 'toBus', 4)}
      {lane('IR', 'II', 58, 'fromBus', 8)}
      {lane('B', 'BI', 32, 'fromBus', 8)}
      {lane('OUT', 'OI', 50, 'fromBus', 8)}

      {/* control inputs that do not move bus data */}
      {pin('PC', 'CE', 0)}
      {pin('ALU', 'SU', 3)}
      {ext && extra.map((s, i) => pin('ALU', s, 4 + i))}
    </g>
  )
}
