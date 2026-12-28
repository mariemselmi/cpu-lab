import { SIG } from '../../cpu/types'
import { FETCH_STATES, LAB_SIGNALS, programEnded, stateBits, stateTable } from '../../content/course'
import { useView } from '../../hooks/useView'
import { useLab } from '../../stores/labStore'

/** The state table of the lecture, with the row the machine is in now marked. */
export function LectureTable() {
  const config = useLab((s) => s.config)
  const { state, manual, live } = useView()
  const over = useLab((s) => live && programEnded(s.cpu, s.cellKinds))
  const rows = stateTable(config)
  const opcode = (state.ir >> 4).toString(2).padStart(4, '0')
  const spaced = (bits: string) => bits.split('').join(' ')
  return (
    <div className="absolute inset-0 overflow-auto bg-white" data-testid="lecture-table">
      <table className="w-full border-collapse text-center text-[15px]">
        <thead className="sticky top-0 bg-white text-[13px]">
          <tr>
            <th className="px-3 py-1.5" /><th className="px-3 py-1.5 font-medium">Opcode</th><th className="px-3 py-1.5 font-medium">Present state</th><th className="px-3 py-1.5 font-medium">Next state</th>
            <th className="border-l border-rule px-3 py-1.5 font-medium" colSpan={LAB_SIGNALS.length}>Output</th>
          </tr>
          <tr className="mono">
            <th /><th className="px-3 pb-1.5 font-medium">S3 S2 S1 S0</th><th className="px-3 pb-1.5 font-medium">Q2 Q1 Q0</th><th className="px-3 pb-1.5 font-medium">Q2 Q1 Q0</th>
            {LAB_SIGNALS.map((s, i) => <th key={s} className={`px-1.5 pb-1.5 font-medium ${i === 0 ? 'border-l border-rule' : ''}`}>{s}</th>)}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => {
            const on = !manual && !over && r.step === state.microstep && (r.step < FETCH_STATES || r.opcode === opcode)
            const first = i === 0 || rows[i - 1].command !== r.command
            return (
              <tr key={i} className={`${first ? 'border-t-2 border-rule' : ''} ${on ? 'bg-go' : ''}`} data-testid={`state-${r.command ?? 'fetch'}-${stateBits(r.step)}`} data-current={on ? '1' : '0'}>
                <th className="px-3 py-1 text-left font-semibold">{first ? r.command ?? 'Fetch' : ''}</th>
                <td className="mono px-3 py-1">{spaced(r.opcode)}</td>
                <td className="mono px-3 py-1">{spaced(stateBits(r.step))}</td>
                <td className="mono px-3 py-1">{spaced(stateBits(r.next))}</td>
                {LAB_SIGNALS.map((s, k) => {
                  const one = s !== 'BO' && (r.word & SIG[s]) !== 0
                  return <td key={s} className={`mono px-1.5 py-1 ${k === 0 ? 'border-l border-rule' : ''} ${one ? `font-semibold ${on ? '' : 'bg-bench'}` : 'text-ink-2'}`}>{one ? 1 : 0}</td>
                })}
              </tr>
            )
          })}
        </tbody>
      </table>
      <p className="border-t-2 border-rule px-3 py-2 text-[14px]"><span className="mono" data-testid="d0">D0 = 1</span> for states 000 and 010, or state 100 with ADD or SUB. X = any opcode.</p>
    </div>
  )
}
