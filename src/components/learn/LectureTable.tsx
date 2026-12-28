import { SIG } from '../../cpu/types'
import { D0_EQUATION, FETCH_STATES, TABLE_SIGNALS, stateBits, stateTable } from '../../content/course'
import { useView } from '../../hooks/useView'
import { useLab } from '../../stores/labStore'

/** The state table of the lecture, with the row the machine is in now marked. */
export function LectureTable() {
  const config = useLab((s) => s.config)
  const { state, manual } = useView()
  const rows = stateTable(config)
  const opcode = (state.ir >> 4).toString(2).padStart(4, '0')
  const spaced = (bits: string) => bits.split('').join(' ')
  return (
    <div className="absolute inset-0 overflow-auto rounded-md border border-rule-soft bg-white" data-testid="lecture-table">
      <table className="w-full border-collapse text-center text-[15px]">
        <thead className="sticky top-0 bg-[#f3f5f7] text-[13px] text-ink-2">
          <tr>
            <th className="px-3 py-1.5" /><th className="px-3 py-1.5 font-medium">Opcode</th><th className="px-3 py-1.5 font-medium">Present state</th><th className="px-3 py-1.5 font-medium">Next state</th>
            <th className="border-l border-rule px-3 py-1.5 font-medium" colSpan={TABLE_SIGNALS.length}>Output</th>
          </tr>
          <tr className="mono">
            <th /><th className="px-3 pb-1.5 font-medium">S3 S2 S1 S0</th><th className="px-3 pb-1.5 font-medium">Q2 Q1 Q0</th><th className="px-3 pb-1.5 font-medium">Q2 Q1 Q0</th>
            {TABLE_SIGNALS.map((s, i) => <th key={s} className={`px-1.5 pb-1.5 font-medium ${i === 0 ? 'border-l border-rule' : ''}`}>{s}</th>)}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => {
            const on = !manual && r.step === state.microstep && (r.step < FETCH_STATES || r.opcode === opcode)
            const first = i === 0 || rows[i - 1].command !== r.command
            return (
              <tr key={i} className={`${first ? 'border-t-2 border-rule' : ''} ${on ? 'bg-accent text-white' : ''}`} data-testid={`state-${r.command ?? 'fetch'}-${stateBits(r.step)}`} data-current={on ? '1' : '0'}>
                <th className="px-3 py-1 text-left font-semibold">{first ? r.command ?? 'Fetch' : ''}</th>
                <td className="mono px-3 py-1">{spaced(r.opcode)}</td>
                <td className="mono px-3 py-1">{spaced(stateBits(r.step))}</td>
                <td className="mono px-3 py-1">{spaced(stateBits(r.next))}</td>
                {TABLE_SIGNALS.map((s, k) => {
                  const one = s !== 'BO' && (r.word & SIG[s]) !== 0
                  return <td key={s} className={`mono px-1.5 py-1 ${k === 0 ? 'border-l border-rule' : ''} ${one ? `font-semibold ${on ? '' : 'bg-select text-accent-dark'}` : on ? 'opacity-60' : 'text-[#7a838b]'}`}>{one ? 1 : 0}</td>
                })}
              </tr>
            )
          })}
        </tbody>
      </table>
      <p className="border-t-2 border-rule px-3 py-2 text-[14px]"><span className="mono" data-testid="d0">{D0_EQUATION}</span> <span className="ml-2 text-ink-2">When it is 1, the next Q0 is 1.</span></p>
    </div>
  )
}
