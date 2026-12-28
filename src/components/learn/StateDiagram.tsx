import { FETCH_STATES, programEnded, signalText, stateBits, stateLetter } from '../../content/course'
import { useView } from '../../hooks/useView'
import { useLab } from '../../stores/labStore'

/** Where the lecture draws each state. */
const AT: [number, number][] = [[804, 198], [1162, 401], [973, 729], [804, 478], [415, 690], [415, 352]]
interface Edge { from: number; to: number; commands: string[] | null; path: string; label: [number, number] }
/** The arrows of the lecture's state diagram. null: taken whatever the command (X). */
export const EDGES: Edge[] = [
  { from: 0, to: 1, commands: null, path: 'M 864 212 C 1010 215 1115 250 1140 344', label: [1078, 190] },
  { from: 1, to: 2, commands: null, path: 'M 1151 459 C 1135 580 1090 680 1033 708', label: [1235, 604] },
  { from: 2, to: 3, commands: null, path: 'M 940 679 L 839 529', label: [965, 585] },
  { from: 3, to: 0, commands: ['OUT'], path: 'M 804 418 L 804 260', label: [928, 348] },
  { from: 3, to: 4, commands: ['LDA', 'ADD'], path: 'M 753 511 C 680 610 590 690 479 693', label: [664, 752] },
  { from: 4, to: 0, commands: ['LDA'], path: 'M 458 646 C 480 450 560 240 744 218', label: [622, 493] },
  { from: 4, to: 5, commands: ['ADD'], path: 'M 415 630 L 415 414', label: [298, 530] },
  { from: 5, to: 0, commands: ['ADD'], path: 'M 463 315 C 530 230 620 170 742 176', label: [590, 145] },
]

/** The state diagram of the lecture. The present state is filled, and the arrow it leaves by is marked. */
export function StateDiagram() {
  const config = useLab((s) => s.config)
  const { state, ev, manual, live } = useView()
  const over = useLab((s) => live && s.controlMode === 'auto' && programEnded(s.cpu, s.cellKinds))
  const command = ev.decoded.mnemonic
  /** The opcode reaches the control unit only when state b is over. */
  const known = !manual && (over || state.microstep >= 2) && config.instructions.some((d) => d.mnemonic === command)
  // Same six nodes, with the edge labels resolved for the current instruction.
  const route = config.instructions.find(i => i.mnemonic === command)
  const takes = (e: Edge) => {
    if (!known || !route) return false
    const length = config.microcode[`op:${route.opcode}`][0].length
    return e.from < length && (e.from + 1) % length === e.to
  }
  const routes = config.instructions.map((d) => ({ name: d.mnemonic, path: config.microcode[`op:${d.opcode}`][0].map((_, i) => stateLetter(i)) }))
  const signals = (e: Edge) => {
    const d = takes(e) && route ? route : config.instructions.find((i) => e.commands === null || e.commands.includes(i.mnemonic))!
    return signalText(config.microcode[`op:${d.opcode}`][0][e.from])
  }
  const ACCENT = 'var(--color-accent)'
  const INK = '#5a626b'
  return (
    <div className="absolute inset-0 flex flex-col gap-1">
    <div className="flex flex-none flex-wrap items-center gap-x-5 gap-y-1.5 text-[14px]" data-testid="routes">
      <p className="min-w-[260px] flex-1">X means any opcode. The filled state is the present one.</p>
      <ul className="flex flex-wrap gap-x-4 gap-y-1">
        {routes.map((r) => {
          const on = known && r.name === command
          return <li key={r.name} className={`mono px-1.5 py-0.5 text-[14px] ${on ? 'bg-go' : ''}`} data-testid={`route-${r.name}`} data-on={on ? '1' : '0'}><strong className="font-semibold">{r.name}</strong> {r.path.join(' ')}</li>
        })}
      </ul>
    </div>
    <svg viewBox="190 100 1160 700" className="min-h-0 w-full flex-1" role="img" aria-label={`State diagram. Present state: ${stateLetter(state.microstep)}`} data-testid="state-diagram">
      <defs>
        {[['on', ACCENT], ['off', INK]].map(([id, color]) => (
          <marker key={id} id={`fsm-${id}`} viewBox="0 0 10 10" refX={9} refY={5} markerUnits="userSpaceOnUse" markerWidth={18} markerHeight={18} orient="auto"><path d="M 0 0 L 10 5 L 0 10 z" style={{ fill: color }} /></marker>
        ))}
      </defs>
      {EDGES.map((e) => {
        const on = !manual && !over && e.from === state.microstep && (e.from < FETCH_STATES || takes(e))
        const name = e.commands === null ? 'X' : takes(e) ? command : e.commands.join(' or ')
        return (
          <g key={`${e.from}-${e.to}`} data-testid={`edge-${stateLetter(e.from)}-${stateLetter(e.to)}`} data-on={on ? '1' : '0'} data-route={takes(e) ? '1' : '0'} opacity={known && !takes(e) ? 0.4 : 1}>
            <path d={e.path} fill="none" style={{ stroke: on || takes(e) ? ACCENT : INK }} strokeWidth={on ? 8 : takes(e) ? 4 : 2.5} markerEnd={`url(#fsm-${on || takes(e) ? 'on' : 'off'})`} />
            <text x={e.label[0]} y={e.label[1]} textAnchor="middle" style={{ fontFamily: 'var(--font-mono)', fontSize: 27, fontWeight: on ? 600 : 400, fill: on ? 'var(--color-accent-dark)' : INK }}>{name} / {signals(e)}</text>
          </g>
        )
      })}
      {AT.map(([x, y], step) => {
        const on = !manual && step === state.microstep
        return (
          <g key={step} data-testid={`node-${stateLetter(step)}`} data-current={on ? '1' : '0'}>
            <circle cx={x} cy={y} r={58} style={{ fill: on ? 'var(--color-go)' : '#fff', stroke: ACCENT }} strokeWidth={3} />
            <text x={x} y={y - 2} textAnchor="middle" style={{ fontFamily: 'var(--font-sans)', fontSize: 40, fontWeight: 700, fill: ACCENT }}>{stateLetter(step)}</text>
            <text x={x} y={y + 30} textAnchor="middle" style={{ fontFamily: 'var(--font-mono)', fontSize: 25, fill: on ? ACCENT : INK }}>{stateBits(step)}</text>
          </g>
        )
      })}
    </svg>
    </div>
  )
}
