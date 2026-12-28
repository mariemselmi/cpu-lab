import { FETCH_STATES, signalText, stateBits, stateLetter } from '../../content/course'
import { useEffect, useRef } from 'react'
import { describeTransfers } from '../../cpu/explain'
import { disassemble } from '../../cpu/instructionSet'
import type { CPUState } from '../../cpu/types'
import { useLab } from '../../stores/labStore'

const MAX_ROWS = 300
const COLUMNS: { id: string; read: (s: CPUState) => number }[] = [
  { id: 'PC', read: (s) => s.pc }, { id: 'MAR', read: (s) => s.mar }, { id: 'IR', read: (s) => s.ir },
  { id: 'A', read: (s) => s.a }, { id: 'B', read: (s) => s.b }, { id: 'OUT', read: (s) => s.out },
]

/** Every cycle so far, one row each: what moved, and what each register held afterwards. */
export function CycleTable({ onOpen }: { onOpen: () => void }) {
  const history = useLab((s) => s.history)
  const cpu = useLab((s) => s.cpu)
  const config = useLab((s) => s.config)
  const inspectIndex = useLab((s) => s.inspectIndex)
  const inspect = useLab((s) => s.inspect)
  const scroller = useRef<HTMLDivElement>(null)
  const start = Math.max(0, history.length - MAX_ROWS)

  useEffect(() => {
    if (inspectIndex === null && scroller.current) scroller.current.scrollTop = scroller.current.scrollHeight
  }, [history.length, inspectIndex])

  if (history.length === 0) {
    return <p className="p-6 text-[15px] text-ink-2" data-testid="cycle-table">No cycles yet. Press Next cycle or Play, and each one adds a row here.</p>
  }
  return (
    <div ref={scroller} className="absolute inset-0 overflow-auto rounded-md border border-rule-soft bg-white" data-testid="cycle-table">
      <table className="w-full border-collapse text-[14px]">
        <thead className="sticky top-0 bg-[#f3f5f7] text-left text-[13px] text-ink-2">
          <tr>
            <th className="px-3 py-2 font-medium">Cycle</th><th className="px-3 py-2 font-medium">Command</th><th className="px-3 py-2 font-medium">State</th>
            <th className="px-3 py-2 font-medium">Signals</th><th className="px-3 py-2 font-medium">What moved</th>
            {COLUMNS.map((c) => <th key={c.id} className="px-3 py-2 text-right font-medium">{c.id}</th>)}
          </tr>
        </thead>
        <tbody>
          {start > 0 && <tr><td colSpan={11} className="px-3 py-1.5 text-ink-2">The first {start} cycles are not listed.</td></tr>}
          {history.slice(start).map((h, i) => {
            const index = start + i
            const after = history[index + 1]?.before ?? cpu
            const first = h.before.microstep === 0
            return (
              <tr key={index} className={`cursor-pointer hover:bg-select ${first ? 'border-t border-rule' : 'border-t border-rule-soft'}`} onClick={() => { inspect(index); onOpen() }} data-testid={`cycle-row-${index}`}>
                <td className="mono px-3 py-1.5">
                  <button className="link" onClick={(e) => { e.stopPropagation(); inspect(index); onOpen() }} aria-label={`Look at cycle ${index + 1}`}>{h.before.cycle + 1}</button>
                </td>
                <td className="mono px-3 py-1.5">{h.manual ? 'by hand' : h.before.microstep < FETCH_STATES ? <span className="text-ink-2">fetch</span> : disassemble(h.before.ir, config)}</td>
                <td className="mono px-3 py-1.5">{h.manual ? '' : `${stateLetter(h.before.microstep)} ${stateBits(h.before.microstep)}`}</td>
                <td className="mono px-3 py-1.5">{signalText(h.evaluation.word)}</td>
                <td className="px-3 py-1.5">{h.evaluation.word === 0 ? <span className="text-ink-2">nothing</span> : describeTransfers(h.evaluation.word)}</td>
                {COLUMNS.map((c) => {
                  const captured = h.changes.some((x) => x.target === c.id)
                  const v = c.read(after)
                  return <td key={c.id} className={`mono px-3 py-1.5 text-right ${captured ? 'bg-[#dcebf8] font-medium text-[#174f83]' : 'text-ink-2'}`}>{c.id === 'IR' ? (v === 0 && after.cycle < 2 ? '' : disassemble(v, config)) : v}</td>
                })}
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}
