/**
 * Acts out the transfer of the current microstep: the value leaves the module
 * that drives the bus, travels along the bus, and arrives at each register
 * that will capture it. The route and the value come from the evaluation of
 * the machine state; this layer only moves a label along that route. The
 * registers themselves change afterwards, at the clock edge.
 */
import { useEffect, useState } from 'react'
import { toBin, toBinSpaced } from '../../cpu/registers'
import type { Transfer } from '../../stores/labStore'
import { COMPONENT_NAMES, MODULES, WIRE_COLORS, type ModuleId } from './layout'

export type Pt = [number, number]
interface Token { points: Pt[]; text: string; color: string; from: number; to: number; key: string; caption: string }

const BUS_CENTER = 546
const port = (id: ModuleId): Pt => {
  const m = MODULES[id]
  return [m.side === 'L' ? m.x + m.w - 52 : m.x + 52, m.y + 55]
}

/** The point a fraction `f` of the way along a polyline, and the part already travelled. */
export function along(points: Pt[], f: number): { at: Pt; done: Pt[] } {
  const lengths = points.slice(1).map((p, i) => Math.hypot(p[0] - points[i][0], p[1] - points[i][1]))
  const total = lengths.reduce((a, b) => a + b, 0)
  let remaining = Math.min(1, Math.max(0, f)) * total
  const done: Pt[] = [points[0]]
  for (let i = 0; i < lengths.length; i++) {
    if (remaining <= lengths[i] || i === lengths.length - 1) {
      const t = lengths[i] === 0 ? 1 : Math.min(1, remaining / lengths[i])
      const at: Pt = [points[i][0] + (points[i + 1][0] - points[i][0]) * t, points[i][1] + (points[i + 1][1] - points[i][1]) * t]
      done.push(at)
      return { at, done }
    }
    remaining -= lengths[i]
    done.push(points[i + 1])
  }
  return { at: points[points.length - 1], done }
}

function buildTokens(tr: Transfer): { tokens: Token[]; increment: boolean } {
  const { ev, state } = tr
  const tokens: Token[] = []
  const driver = ev.bus.status === 'driven' ? ev.bus.drivers[0] : null
  const viaAlu = driver?.source === 'ALU'
  const busFrom = viaAlu ? 0.42 : 0

  if (viaAlu) {
    // Operands reach the ALU over the direct connections, not the bus.
    const { A, B, ALU } = MODULES
    const end = 0.4
    tokens.push({ key: 'opA', points: [[A.x + 80, A.y + A.h - 14], [A.x + 80, ALU.y + 36]], text: `A ${state.a}`, color: WIRE_COLORS.direct, from: 0, to: end, caption: 'into the ALU' })
    if (ev.alu.expression.includes('B')) {
      tokens.push({ key: 'opB', points: [[B.x + 80, B.y + 14], [B.x + 80, ALU.y + ALU.h - 36]], text: `B ${state.b}`, color: WIRE_COLORS.direct, from: 0, to: end, caption: 'into the ALU' })
    }
  }
  if (driver) {
    const source = driver.source as ModuleId
    const s = port(source)
    for (const load of ev.loads) {
      if (load.value === null || load.signal === 'CE') continue
      const target = load.target as ModuleId
      if (target === source) continue
      const d = port(target)
      const nibble = driver.mask === 0x0f && (target === 'MAR' || target === 'PC')
      tokens.push({
        key: `bus-${target}`,
        points: [s, [BUS_CENTER, s[1]], [BUS_CENTER, d[1]], d],
        text: nibble ? toBin(load.value, 4) : toBinSpaced(target === 'MAR' || target === 'PC' ? load.value : driver.value),
        color: WIRE_COLORS.out, from: busFrom, to: 1,
        caption: `to ${/^(Register|RAM)/.test(COMPONENT_NAMES[target]) ? COMPONENT_NAMES[target].replace(/^Register/, 'register') : `the ${COMPONENT_NAMES[target].toLowerCase()}`}`,
      })
    }
  }
  return { tokens, increment: ev.loads.some((l) => l.signal === 'CE') }
}

export const ease = (t: number) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2)

/** How far the current transfer has travelled, 0 to 1. */
export function useTransferProgress(transfer: Transfer | null): number {
  const [progress, setProgress] = useState({ id: -1, value: 0 })
  const id = transfer?.id
  const duration = transfer?.duration ?? 0

  useEffect(() => {
    if (id === undefined) return
    const start = performance.now()
    let frame = 0
    const tick = (now: number) => {
      const p = Math.min(1, (now - start) / duration)
      setProgress({ id, value: p })
      if (p < 1) frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [id, duration])
  // Until the first frame of a new transfer, the stored progress still belongs to the previous one.
  return progress.id === id ? progress.value : 0
}

export function TransferLayer({ transfer }: { transfer: Transfer | null }) {
  const progress = useTransferProgress(transfer)
  if (!transfer) return null
  const { tokens, increment } = buildTokens(transfer)
  const pc = MODULES.PC

  return (
    <g data-testid="transfer-layer" data-tokens={tokens.length} pointerEvents="none">
      {tokens.map((tk) => {
        const local = (progress - tk.from) / (tk.to - tk.from)
        if (local <= 0) return null
        const { at, done } = along(tk.points, ease(Math.min(1, local)))
        const w = tk.text.length * 7.5 + 12
        return (
          <g key={tk.key} data-testid={`token-${tk.key}`}>
            <polyline points={done.map((p) => p.join(',')).join(' ')} fill="none" stroke={tk.color} strokeWidth={4} strokeLinecap="round" strokeLinejoin="round" opacity={0.45} />
            <g transform={`translate(${at[0]} ${at[1]})`}>
              <rect x={-w / 2} y={-10} width={w} height={20} rx={3} fill={tk.color} stroke="#fff" strokeWidth={1.2} />
              <text y={4.2} textAnchor="middle" style={{ fontFamily: 'var(--font-mono)', fontSize: 12, fontWeight: 500, fill: '#fff' }}>{tk.text}</text>
              <text
                y={25} textAnchor="middle" data-testid={`token-caption-${tk.key}`}
                style={{ fontFamily: 'var(--font-sans)', fontSize: 12, fontWeight: 600, fill: tk.color, paintOrder: 'stroke', stroke: '#fff', strokeWidth: 4, strokeLinejoin: 'round' }}
              >
                {tk.caption}
              </text>
            </g>
          </g>
        )
      })}
      {increment && (
        <g transform={`translate(${pc.x + 268} ${pc.y + 58})`} data-testid="token-increment">
          <rect x={-22} y={-10} width={44} height={20} rx={3} fill={WIRE_COLORS.controlActive} stroke="#fff" strokeWidth={1.2} />
          <text y={4.2} textAnchor="middle" style={{ fontFamily: 'var(--font-mono)', fontSize: 12, fontWeight: 500, fill: '#fff' }}>
            {transfer.state.pc}+1
          </text>
        </g>
      )}
    </g>
  )
}
