import { signalText, stateBits, stateTable } from '../content/course'
import { useLab } from '../stores/labStore'

/** Keep each question beside the object students are reasoning about. */
export function ExerciseFocus({ id }: { id: string }) {
  const { config, cpu, ev } = useLab()
  if (id === 'signals') return (
    <table className="focus-table">
      <caption>State table · compare state 100</caption>
      <thead><tr><th>Opcode</th><th>State</th><th>Next</th><th>Signals</th></tr></thead>
      <tbody>{stateTable(config).filter(row => row.step === 4 && (row.command === 'LDA' || row.command === 'ADD')).map(row =>
        <tr key={row.opcode}><th>{row.command} {row.opcode}</th><td>100</td>
          <td>{stateBits(row.next)}</td><td>{row.command === 'ADD' ? '?' : signalText(row.word)}</td></tr>)}</tbody>
    </table>
  )
  if (id === 'machine-code') return <div className="focus-object">
    <span>Opcode<b>ADD</b></span><span>Address<b>15</b></span>
  </div>
  if (id === 'add-three') return <div className="focus-object">
    <span>After ADD 14<b>A = {cpu.ram[13] + cpu.ram[14]}</b></span><span>RAM[15]<b>{cpu.ram[15]}</b></span>
  </div>
  if (id === 'add') return <div className="focus-object"><span>First run<b>44</b></span><span>Target<b>100</b></span></div>
  if (id === 'contention') return <div className="focus-object">
    <span>RAM<b>{cpu.ram[cpu.mar]}</b></span><span>Bus<b>{ev.bus.status === 'contention' ? 'Conflict' : ev.bus.value ?? 'Free'}</b></span><span>A<b>{cpu.a}</b></span>
  </div>
  if (id === 'a-to-out') return <div className="focus-object"><span>Register A<b>{cpu.a}</b></span><span>Output<b>{cpu.out}</b></span></div>
  if (id === 'add-by-hand') return <div className="focus-object">
    <span>A<b>{cpu.a}</b></span><span>B<b>{cpu.b}</b></span><span>ALU<b>{ev.alu.result}</b></span>
  </div>
  return <div className="focus-object"><span>PC<b>{cpu.pc}</b></span><span>MAR<b>{cpu.mar}</b></span><span>A<b>{cpu.a}</b></span></div>
}
