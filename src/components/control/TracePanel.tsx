import { FETCH_STATES, stateBits } from '../../content/course'
import { useEffect, useRef } from 'react'
import { toBinSpaced } from '../../cpu/registers'
import type { StateChange } from '../../cpu/types'
import { useLab, type HistoryEntry } from '../../stores/labStore'

const MAX_ROWS = 400

function describe(c: StateChange): string {
  return `${c.label} ${c.from}→${c.to}`
}

/** Execution trace: one row per clock cycle. Selecting a row shows that snapshot in the circuit. */
export function TracePanel() {
  const history = useLab((s) => s.history)
  const inspectIndex = useLab((s) => s.inspectIndex)
  const inspect = useLab((s) => s.inspect)
  const running = useLab((s) => s.running)
  const scroller = useRef<HTMLDivElement>(null)
  const start = Math.max(0, history.length - MAX_ROWS)
  const rows = history.slice(start)

  useEffect(() => {
    if (inspectIndex === null && scroller.current) scroller.current.scrollTop = scroller.current.scrollHeight
  }, [history.length, inspectIndex])

  const row = (h: HistoryEntry, index: number) => {
    const { before, evaluation: ev } = h
    const sel = inspectIndex === index
    return (
      <tr
        key={index} data-testid={`trace-row-${index}`}
        className={`cursor-pointer ${sel ? 'bg-select' : 'hover:bg-[#edf4fc]'}`}
        onClick={() => inspect(sel ? null : index)}
        tabIndex={0}
        onKeyDown={(e) => { if (e.key === 'Enter') inspect(sel ? null : index) }}
        aria-selected={sel}
      >
        <td className="mono text-ink-2">{before.cycle + 1}</td>
        <td className="mono">{h.manual ? '—' : before.instrAddr}</td>
        <td className="mono">{h.manual ? 'manual' : before.microstep < FETCH_STATES ? '(fetch)' : ev.decoded.text}</td>
        <td className="mono">{h.manual ? '—' : stateBits(before.microstep)}</td>
        <td className="mono">{ev.signals.join(' ') || '—'}</td>
        <td className={ev.bus.status === 'contention' ? 'text-fault' : ''}>{ev.bus.drivers.map((d) => d.source).join(' + ') || '—'}</td>
        <td className="mono">{ev.bus.status === 'driven' ? `${toBinSpaced(ev.bus.value!)} (${ev.bus.value})` : ev.bus.status === 'undriven' ? '—' : 'conflict'}</td>
        <td className="mono">{h.changes.map(describe).join(', ') || '—'}</td>
      </tr>
    )
  }

  return (
    <div ref={scroller} className="h-full overflow-auto" data-testid="trace-panel">
      <table className="tbl">
        <thead className="sticky top-0">
          <tr>
            <th>Cycle</th><th>Addr</th><th>Instruction</th><th>Step</th><th>Control signals</th>
            <th>Bus source</th><th>Bus value</th><th>Register changes</th>
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 && (
            <tr><td colSpan={8} className="py-2 text-ink-2">No clock cycles executed yet. Each cycle adds a row; select a row to view that moment in the circuit.</td></tr>
          )}
          {start > 0 && <tr><td colSpan={8} className="text-ink-2">{start} earlier cycles not listed.</td></tr>}
          {/* While the clock is free-running only the tail is rendered. */}
          {(running ? rows.slice(-60) : rows).map((h, i) => row(h, start + (running ? Math.max(0, rows.length - 60) : 0) + i))}
        </tbody>
      </table>
    </div>
  )
}
