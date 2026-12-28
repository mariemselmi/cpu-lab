/**
 * The block diagram of the lecture: the data bus down the middle, the program
 * counter, MAR, RAM, instruction register and control unit on its left, the
 * registers, the ALU and the display on its right, and the control signals of
 * each part entering from outside. The value of the present state travels from
 * the part that sends it (orange) to the part that stores it (green).
 */
import type { ReactNode } from 'react'
import { labSignalInfo as SIGNAL_INFO } from '../../content/course'
import { disassemble } from '../../cpu/instructionSet'
import { toBinSpaced } from '../../cpu/registers'
import type { ComponentId, Evaluation } from '../../cpu/types'
import { useLab, type MachineView } from '../../stores/labStore'
import { stateBits, type TableSignal } from '../../content/course'
import { SevenSegmentDigit, displayText } from '../workspace/parts'
import { along, ease, useTransferProgress, type Pt } from '../workspace/TransferLayer'

const W = 1120
const H = 520
const BUS = { x: 510, w: 100 }
const BUS_MID = BUS.x + BUS.w / 2
const SRC = 'var(--color-src)'
const DST = 'var(--color-dst)'
const INK = 'var(--color-ink)'
const INK2 = 'var(--color-ink-2)'
const RULE = 'var(--color-rule)'

type Part = Exclude<ComponentId, 'BUS' | 'CLOCK' | 'FLAGS'>
interface Box { x: number; y: number; w: number; h: number }
const LEFT = 84
const RIGHT = 654
const CARD = 382
const BOX: Record<Part, Box> = {
  PC: { x: LEFT, y: 8, w: CARD, h: 78 },
  MAR: { x: LEFT, y: 104, w: CARD, h: 78 },
  RAM: { x: LEFT, y: 208, w: CARD, h: 122 },
  IR: { x: LEFT, y: 348, w: CARD, h: 78 },
  CONTROL: { x: LEFT, y: 452, w: CARD, h: 60 },
  A: { x: RIGHT, y: 8, w: CARD, h: 88 },
  ALU: { x: RIGHT, y: 124, w: CARD, h: 100 },
  B: { x: RIGHT, y: 252, w: CARD, h: 88 },
  OUT: { x: RIGHT, y: 368, w: 190, h: 112 },
}
const DISPLAY: Box = { x: 880, y: 368, w: 226, h: 112 }
const NAMES: Record<Part, [string, string]> = {
  PC: ['PC', 'Program counter'], MAR: ['MAR', 'Memory address register'], RAM: ['RAM', 'Memory, 16 addresses'],
  IR: ['IR', 'Instruction register'], CONTROL: ['Control unit', '3 FF (flip-flops)'], A: ['A', 'Register A'], B: ['B', 'Register B'],
  ALU: ['ALU', 'Add / subtract'], OUT: ['OUT', 'Output register'],
}
/** The signals that enter each part, as on the slide. BO is drawn there, but no command uses it. */
const PINS: Partial<Record<Part, TableSignal[]>> = {
  PC: ['CE', 'CO', 'J'], MAR: ['MI'], RAM: ['RI', 'RO'], IR: ['II', 'IO'], A: ['AI', 'AO'], ALU: ['EO', 'SU'], B: ['BI', 'BO'], OUT: ['OI'],
}
const ON_BUS: Part[] = ['PC', 'MAR', 'RAM', 'IR', 'A', 'ALU', 'B', 'OUT']
const isLeft = (id: Part) => BOX[id].x === LEFT
const midY = (id: Part) => BOX[id].y + BOX[id].h / 2
/** Where the value stands in a part. */
const valueX = (id: Part) => id === 'OUT' ? BOX.OUT.x + 116 : BOX[id].x + 292
/** Where a part's bus connection meets the part, and where it meets the bus. */
const edge = (id: Part) => isLeft(id) ? BOX[id].x + BOX[id].w : BOX[id].x
const busEdge = (id: Part) => isLeft(id) ? BUS.x + 12 : BUS.x + BUS.w - 12
/** The wires from A and B down and up into the ALU. */
const ALU_WIRE = RIGHT + 165

const CELL = { x: BOX.RAM.x + 8, y: BOX.RAM.y + 28, w: 91.5, h: 22 }
const cellCentre = (a: number): Pt => [CELL.x + (a % 4) * CELL.w + CELL.w / 2, CELL.y + Math.floor(a / 4) * CELL.h + CELL.h / 2]

type Style = { size: number; weight?: number; fill?: string; mono?: boolean }
function T(p: { x: number; y: number; anchor?: 'start' | 'middle' | 'end'; testId?: string; children: ReactNode } & Style) {
  return (
    <text x={p.x} y={p.y} textAnchor={p.anchor ?? 'start'} data-testid={p.testId}
      style={{ fontFamily: p.mono ? 'var(--font-mono)' : 'var(--font-sans)', fontSize: p.size, fontWeight: p.weight ?? 400, fill: p.fill ?? INK }}>
      {p.children}
    </text>
  )
}

/** The eight wires of the bus, bit 7 on the left. */
const WIRES = Array.from({ length: 8 }, (_, i) => BUS.x + 15 + i * 10)

/** A register as its flip-flops, a filled one holding 1. Pointing at the part shows what each bit is worth. */
function Bits({ x, y, v, bits, halves, sent }: { x: number; y: number; v: number; bits: 4 | 8; /** What the two halves of a command are, instead of the weights. */ halves?: [string, string]; /** Only the right half goes on the bus. */ sent?: boolean }) {
  const w = 17, gap = bits === 8 ? 5 : 0, left = x - (bits * w + gap) / 2
  return (
    <g>
      {Array.from({ length: bits }, (_, i) => {
        const one = (v >> (bits - 1 - i)) & 1, ink = sent && i > 3 ? SRC : INK, cx = left + i * w + (i > 3 ? gap : 0)
        return (
          <g key={i}>
            <rect x={cx} y={y} width={w} height={19} fill={one ? ink : '#fff'} stroke={ink} />
            <T x={cx + w / 2} y={y + 14.5} size={14} mono weight={600} anchor="middle" fill={one ? '#fff' : INK2}>{one}</T>
            {!halves && <g className="weight"><T x={cx + w / 2} y={y + 30} size={9.5} anchor="middle" weight={one ? 700 : 400} fill={one ? INK : INK2}>{2 ** (bits - 1 - i)}</T></g>}
          </g>
        )
      })}
      {halves?.map((text, i) => <T key={text} x={left + 2 * w + i * (4 * w + gap)} y={y + 32} size={13} anchor="middle" weight={sent && i ? 700 : 400} fill={sent && i ? SRC : INK2}>{text}</T>)}
    </g>
  )
}

interface Token {
  key: string; points: Pt[]; text: string; color: string; from: number; to: number
  /** The first or last stretch lies inside the memory grid, where a trail would cross other cells. */
  hideFirst?: boolean; hideLast?: boolean
}

/** The values that move in one cycle and the route each one takes. */
function tokensFor(ev: Evaluation, mar: number, irText: (v: number) => string): Token[] {
  const tokens: Token[] = []
  const driver = ev.bus.status === 'driven' ? ev.bus.drivers[0] : null
  const viaAlu = driver?.source === 'ALU'
  if (viaAlu) {
    tokens.push({ key: 'opA', points: [[ALU_WIRE, BOX.A.y + BOX.A.h - 16], [ALU_WIRE, BOX.ALU.y + 26]], text: String(ev.alu.a), color: SRC, from: 0, to: 0.38 })
    if (/\bB\b/.test(ev.alu.expression)) tokens.push({ key: 'opB', points: [[ALU_WIRE, BOX.B.y + 16], [ALU_WIRE, BOX.ALU.y + BOX.ALU.h - 26]], text: String(ev.alu.b), color: SRC, from: 0, to: 0.38 })
  }
  if (driver) {
    const s = driver.source as Part
    for (const load of ev.loads) {
      if (load.value === null || load.signal === 'CE') continue
      const t = load.target as Part
      const start: Pt[] = s === 'RAM' ? [cellCentre(mar), [edge(s), midY(s)]] : [[valueX(s), midY(s)]]
      const end: Pt[] = t === 'RAM' ? [[edge(t), midY(t)], cellCentre(mar)] : [[valueX(t), midY(t)]]
      tokens.push({
        key: `bus-${t}`, points: [...start, [BUS_MID, midY(s)], [BUS_MID, midY(t)], ...end],
        text: t === 'IR' ? irText(load.value) : String(load.value), color: SRC, from: viaAlu ? 0.42 : 0, to: 1,
        hideFirst: s === 'RAM', hideLast: t === 'RAM',
      })
    }
  }
  return tokens
}

export function FlowView({ view }: { view: MachineView }) {
  const { state } = view
  const config = useLab((s) => s.config)
  const cellKinds = useLab((s) => s.cellKinds)
  const displayMode = useLab((s) => s.displayMode)
  const selected = useLab((s) => s.selected)
  const select = useLab((s) => s.select)
  const lastEntry = useLab((s) => s.history[s.history.length - 1])
  const progress = useTransferProgress(view.transfer)

  // While the clock is high the registers have just captured: keep showing the transfer that did it.
  const landed = view.live && state.clk === 1 && lastEntry !== undefined
  // Like the physical board, keep the prepared control word visible with the clock stopped (useView clears it once the program is over).
  const ev: Evaluation = landed ? lastEntry.evaluation : view.ev
  const mar = landed ? lastEntry.before.mar : state.mar
  const moving = view.transfer !== null
  const conflict = ev.bus.status === 'contention' || ev.bus.status === 'invalid'

  const sends = new Set<Part>(ev.bus.drivers.map((d) => d.source as Part))
  const loads = ev.loads.filter((l) => l.value !== null)
  const stores = new Set<Part>(loads.filter((l) => l.signal !== 'CE').map((l) => l.target as Part))
  const counts = loads.some((l) => l.signal === 'CE')
  const alu = sends.has('ALU')
  const addressed = sends.has('RAM') || stores.has('RAM')
  const tokens = moving ? tokensFor(ev, mar, (v) => disassemble(v, config)) : []

  const role = (id: Part): 'send' | 'store' | 'both' | 'help' | null => {
    if (sends.has(id) && stores.has(id)) return 'both'
    if (sends.has(id)) return 'send'
    if (stores.has(id) || (id === 'PC' && counts)) return 'store'
    if ((alu && (id === 'A' || id === 'B' || id === 'ALU')) || (addressed && id === 'MAR')) return 'help'
    return null
  }

  const card = (id: Part, body: ReactNode) => {
    const b = BOX[id]
    const r = role(id)
    const sel = selected?.component === id
    const color = r === 'send' ? SRC : r === 'store' || r === 'both' ? DST : r === 'help' ? INK2 : RULE
    const label = landed && (r === 'store' || r === 'both') ? (stores.has(id) ? 'stored' : 'counted')
      : r === 'both' ? 'sends, stores' : r === 'send' ? 'sends' : r === 'store' ? (stores.has(id) ? 'stores' : 'counts') : null
    const [abbr, title] = NAMES[id]
    const name = id === 'CONTROL' && !view.manual ? `3 FF, state ${stateBits(state.microstep)}` : title
    const stored = landed && (r === 'store' || r === 'both')
    return (
      <g key={id} className="flow-part" role="button" tabIndex={0} aria-label={`${NAMES[id][1] || abbr}: explain this part`}
        data-testid={`part-${id}`} data-role={r ?? 'idle'}
        onClick={(e) => { e.stopPropagation(); select({ component: id }) }}
        onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); select({ component: id }) } }}
      >
        <rect className="flow-box" x={b.x} y={b.y} width={b.w} height={b.h}
          fill={stored ? '#dff1e6' : '#fff'}
          stroke={r === null || r === 'help' ? INK : color} strokeWidth={sel || r === 'send' || r === 'store' || r === 'both' ? 4 : 1.25} />
        <T x={b.x + 12} y={b.y + 22} size={17} weight={700}>{abbr}</T>
        {id === 'RAM'
          ? <T x={b.x + 54} y={b.y + 22} size={15} fill={INK2}>{name}</T>
          : <T x={b.x + 12} y={b.y + 40} size={15} fill={INK2}>{name}</T>}
        {label && (
          id === 'RAM' ? <T x={b.x + b.w - 10} y={b.y + 21} size={16} weight={700} fill={color} anchor="end">{label}</T>
            : id === 'OUT' ? <T x={b.x + b.w - 10} y={b.y + 22} size={16} weight={700} fill={color} anchor="end">{label}</T>
              : <T x={b.x + 12} y={b.y + b.h - 13} size={16} weight={700} fill={color}>{label}</T>
        )}
        {body}
      </g>
    )
  }

  /** Large decimal value with its bits underneath. */
  const value = (id: Part, v: number, bits: 4 | 8) => (
    <>
      <T x={valueX(id)} y={midY(id) + (id === 'OUT' ? 14 : -4)} size={id === 'OUT' ? 26 : 32} weight={600} mono anchor="middle" testId={`flow-${id}`}>{v}</T>
      <Bits x={valueX(id)} y={midY(id) + (id === 'OUT' ? 20 : 3)} v={v} bits={bits} />
    </>
  )

  const connector = (id: Part) => {
    const y = midY(id)
    const [x1, x2] = [edge(id), busEdge(id)]
    const out = sends.has(id)
    if (!out && !stores.has(id)) return <line key={id} x1={x1} y1={y} x2={x2} y2={y} stroke={RULE} strokeWidth={2} />
    const color = conflict ? 'var(--color-fault)' : out ? SRC : DST
    return (
      <g key={id} data-testid={`flow-link-${id}`}>
        <line x1={out ? x1 : x2} y1={y} x2={out ? x2 : x1} y2={y} stroke={color} strokeWidth={5} markerEnd={`url(#flow-${conflict ? 'fault' : out ? 'src' : 'dst'})`} />
      </g>
    )
  }

  /** The control signals entering a part; those that are on are filled. */
  const pins = (id: Part) => PINS[id]!.map((s, i, all) => {
    const on = s !== 'BO' && ev.signals.includes(s)
    const kind = s === 'BO' ? 'bus-out' : SIGNAL_INFO[s].kind
    const color = kind === 'bus-out' ? SRC : kind === 'bus-in' ? DST : INK2
    const below = id === 'OUT'
    const y = below ? 508 : midY(id) + (i - (all.length - 1) / 2) * 26
    const x = below ? BOX.OUT.x + 95 : isLeft(id) ? 34 : W - 34
    const wire = below ? `M ${x} 495 V ${BOX.OUT.y + BOX.OUT.h}` : isLeft(id) ? `M 55 ${y} H ${LEFT}` : `M ${W - 55} ${y} H ${RIGHT + CARD}`
    return (
      <g key={s} data-testid={`pin-${s}`} data-on={on ? '1' : '0'}>
        <title>{s === 'BO' ? 'BO, B register out: no command of the course uses it.' : `${s}, ${SIGNAL_INFO[s].title}: ${SIGNAL_INFO[s].effect}`}</title>
        <path d={wire} fill="none" stroke={on ? color : RULE} strokeWidth={on ? 3 : 1.5} markerEnd={`url(#flow-${!on ? 'idle' : kind === 'bus-out' ? 'src' : kind === 'bus-in' ? 'dst' : 'help'})`} />
        <rect x={x - 21} y={y - 12} width={42} height={24} fill={on ? color : '#fff'} stroke={on ? color : RULE} />
        <T x={x} y={y + 5} size={14} mono weight={on ? 600 : 400} anchor="middle" fill={on ? '#fff' : INK2}>{s}</T>
      </g>
    )
  })

  const link = (d: string, on: boolean) => (
    <path d={d} fill="none" stroke={on ? INK2 : RULE} strokeWidth={on ? 3 : 1.5} markerEnd={`url(#flow-${on ? 'help' : 'idle'})`} />
  )
  const expression = ev.alu.expression.replace(/\bA\b/, String(landed ? ev.alu.a : view.ev.alu.a)).replace(/\bB\b/, String(landed ? ev.alu.b : view.ev.alu.b))
  const c = BOX.CONTROL
  const irEmpty = state.cycle < 2 && state.ir === 0

  return (
    <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMid meet" className="absolute inset-0 h-full w-full"
      data-testid="flow-view" data-phase={moving ? 'moving' : landed ? 'stored' : 'ready'} role="group" aria-label="Data path of the CPU"
      onClick={() => select(null)}>
      <defs>
        {[['src', SRC], ['dst', DST], ['fault', 'var(--color-fault)'], ['help', INK2], ['idle', RULE]].map(([id, color]) => (
          <marker key={id} id={`flow-${id}`} viewBox="0 0 10 10" refX={9} refY={5} markerUnits="userSpaceOnUse" markerWidth={15} markerHeight={15} orient="auto">
            <path d="M 0 0 L 10 5 L 0 10 z" style={{ fill: color }} />
          </marker>
        ))}
      </defs>

      {/* the bus */}
      <g className="flow-part" onClick={(e) => { e.stopPropagation(); select({ component: 'BUS' }) }} role="button" tabIndex={0} aria-label="Bus: explain this part"
        onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); select({ component: 'BUS' }) } }} data-testid="part-BUS">
        <title>The bus: eight shared wires. One part sends at a time. Click to learn more.</title>
        <rect className="flow-box" x={BUS.x} y={8} width={BUS.w} height={H - 16} fill={conflict ? 'var(--color-fault-bg)' : '#fff'} stroke="none" />
        {WIRES.map((x, i) => {
          const one = ev.bus.value !== null && ((ev.bus.value >> (7 - i)) & 1) === 1
          return <line key={i} x1={x} x2={x} y1={42} y2={H - 42} data-testid={`wire-${7 - i}`} data-one={one ? '1' : '0'} stroke={conflict ? 'var(--color-fault)' : one ? SRC : ev.bus.value === null ? RULE : INK2} strokeWidth={one ? 5 : 1.5} />
        })}
        <T x={BUS_MID} y={26} size={17} weight={700} anchor="middle">Data bus</T>
        <T x={BUS_MID} y={H - 22} size={15} mono weight={600} anchor="middle" testId="flow-bus" fill={conflict ? 'var(--color-fault)' : ev.bus.value === null ? INK2 : INK}>
          {conflict ? 'conflict' : ev.bus.value === null ? 'empty' : toBinSpaced(ev.bus.value)}
        </T>
      </g>
      {ON_BUS.map(connector)}
      {ON_BUS.flatMap(pins)}

      {/* direct wires that do not use the bus */}
      {link(`M 275 ${BOX.MAR.y + BOX.MAR.h} V ${BOX.RAM.y}`, addressed)}
      {link(`M 275 ${BOX.IR.y + BOX.IR.h} V ${BOX.CONTROL.y}`, false)}
      <T x={287} y={443} size={12} fill={INK2}>Opcode S3–S0</T>
      {link(`M ${ALU_WIRE} ${BOX.A.y + BOX.A.h} V ${BOX.ALU.y}`, alu)}
      {link(`M ${ALU_WIRE} ${BOX.B.y} V ${BOX.ALU.y + BOX.ALU.h}`, alu)}
      {link(`M ${BOX.OUT.x + BOX.OUT.w} ${midY('OUT')} H ${DISPLAY.x}`, landed && stores.has('OUT'))}

      {card('PC', value('PC', state.pc, 4))}
      {card('MAR', value('MAR', state.mar, 4))}
      {card('RAM', Array.from(state.ram).map((v, a) => {
        const [cx, cy] = cellCentre(a)
        const chosen = a === state.mar
        const hot = addressed && a === mar
        const text = cellKinds[a] === 'instruction' ? disassemble(v, config).slice(0, 7) : String(v)
        return (
          <g key={a} data-testid={`cell-${a}`} data-chosen={chosen ? '1' : '0'}>
            <rect x={cx - CELL.w / 2 + 1} y={cy - CELL.h / 2 + 1} width={CELL.w - 2} height={CELL.h - 2}
              fill={hot ? (stores.has('RAM') ? '#dff1e6' : '#fbe0d5') : '#fff'} stroke={hot ? (stores.has('RAM') ? DST : SRC) : chosen ? INK : 'var(--color-rule-soft)'} strokeWidth={chosen || hot ? 2 : 1} />
            <T x={cx - CELL.w / 2 + 5} y={cy + 5} size={11} fill={INK2}>{a}</T>
            <T x={cx + CELL.w / 2 - 6} y={cy + 5} size={14} mono anchor="end" weight={hot ? 500 : 400} fill={cellKinds[a] === null && v === 0 ? '#7a838b' : INK} testId={`cell-${a}-value`}>{text}</T>
          </g>
        )
      }))}
      {card('IR', (
        <>
          <T x={valueX('IR')} y={midY('IR') - 9} size={25} weight={600} mono anchor="middle" testId="flow-IR">{irEmpty ? 'empty' : ev.decoded.defined || landed ? disassemble(state.ir, config).slice(0, 9) : '?'}</T>
          <Bits x={valueX('IR')} y={midY('IR') - 2} v={state.ir} bits={8} sent={ev.signals.includes('IO')}
            halves={['opcode', irEmpty ? 'address' : state.ir >> 4 === 5 ? 'number' : state.ir >> 4 === 2 ? 'not used' : 'address']} />
        </>
      ))}
      {card('CONTROL', ev.signals.length === 0
        ? <T x={c.x + 160} y={c.y + 35} size={14} fill={INK2}>none</T>
        : ev.signals.map((s, i) => {
          const kind = SIGNAL_INFO[s].kind
          return (
            <g key={s} data-testid={`flow-sig-${s}`} transform={`translate(${c.x + 160 + (i % 4) * 53} ${c.y + 16 + Math.floor(i / 4) * 34})`}>
              <title>{`${s}, ${SIGNAL_INFO[s].title}: ${SIGNAL_INFO[s].effect}`}</title>
              <rect width={47} height={28} fill={kind === 'bus-out' ? SRC : kind === 'bus-in' ? DST : INK2} />
              <T x={23.5} y={19} size={14} mono weight={600} anchor="middle" fill="#fff">{s}</T>
            </g>
          )
        }))}
      {card('A', value('A', state.a, 8))}
      {card('B', value('B', state.b, 8))}
      {card('ALU', (
        <>
          <T x={valueX('ALU')} y={midY('ALU') - 14} size={19} mono anchor="middle" fill={alu ? INK : INK2} testId="flow-ALU-op">{expression}</T>
          <T x={valueX('ALU')} y={midY('ALU') + 28} size={34} mono weight={600} anchor="middle" fill={alu ? INK : INK2} testId="flow-ALU">= {(landed ? ev : view.ev).alu.result ?? '?'}</T>
        </>
      ))}
      {card('OUT', value('OUT', state.out, 8))}
      <g>
        <rect x={DISPLAY.x} y={DISPLAY.y} width={DISPLAY.w} height={DISPLAY.h} fill="#1d1211" />
        {displayText(state.out, displayMode).split('').map((ch, i) => <SevenSegmentDigit key={i} x={DISPLAY.x + 14 + i * 52} y={DISPLAY.y + 14} w={40} h={84} t={8} char={ch} />)}
        <text x={DISPLAY.x} y={DISPLAY.y} style={{ fontSize: 0.1 }} data-testid="display-text">{displayText(state.out, displayMode).trim()}</text>
        <T x={DISPLAY.x + DISPLAY.w / 2} y={DISPLAY.y + DISPLAY.h + 20} size={13} anchor="middle" fill={INK2}>Display</T>
      </g>

      {/* the values on their way */}
      <g data-testid={moving ? 'flow-tokens' : undefined} pointerEvents="none">
        {tokens.map((tk) => {
          const local = (progress - tk.from) / (tk.to - tk.from)
          if (local <= 0) return null
          const { at, done } = along(tk.points, ease(Math.min(1, local)))
          const trail = done.slice(tk.hideFirst ? 1 : 0, tk.hideLast ? tk.points.length - 1 : undefined)
          const w = Math.max(38, tk.text.length * 10.8 + 20)
          return (
            <g key={tk.key} data-testid={`token-${tk.key}`}>
              <polyline points={trail.map((p) => p.join(',')).join(' ')} fill="none" style={{ stroke: tk.color }} strokeWidth={6} opacity={0.5} />
              <g transform={`translate(${at[0]} ${at[1]})`}>
                <rect x={-w / 2} y={-17} width={w} height={34} style={{ fill: tk.color }} stroke="#fff" strokeWidth={2.5} />
                <T x={0} y={6} size={18} mono weight={600} anchor="middle" fill="#fff">{tk.text}</T>
              </g>
            </g>
          )
        })}
        {moving && counts && (
          <g data-testid="token-increment" transform={`translate(${valueX('PC') + 60} ${midY('PC') + 6 - 14 * ease(progress)})`}>
            <rect x={-20} y={-14} width={40} height={28} fill={DST} stroke="#fff" strokeWidth={2.5} />
            <T x={0} y={5.5} size={16} mono weight={600} anchor="middle" fill="#fff">+1</T>
          </g>
        )}
      </g>
    </svg>
  )
}
