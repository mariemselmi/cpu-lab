import { toBinSpaced, toHex } from '../../cpu/registers'
import type { ComponentId } from '../../cpu/types'
import { useView } from '../../hooks/useView'
import { useLab } from '../../stores/labStore'

/** All register values as a table: the text alternative to the circuit views. */
export function StateTable() {
  const { state, ev, lastEdge } = useView()
  const select = useLab((s) => s.select)
  const selected = useLab((s) => s.selected)
  const changed = (t: string) => !!lastEdge && state.clk === 1 && lastEdge.changes.some((c) => c.target === t)

  const rows: { id: ComponentId; key: string; name: string; value: number; width: 4 | 8; note?: string }[] = [
    { id: 'PC', key: 'PC', name: 'PC', value: state.pc, width: 4 },
    { id: 'MAR', key: 'MAR', name: 'MAR', value: state.mar, width: 4 },
    { id: 'RAM', key: 'RAM', name: `RAM[${state.mar}]`, value: state.ram[state.mar], width: 8 },
    { id: 'IR', key: 'IR', name: 'IR', value: state.ir, width: 8, note: state.ir === 0 ? 'empty' : ev.decoded.text },
    { id: 'A', key: 'A', name: 'A', value: state.a, width: 8 },
    { id: 'B', key: 'B', name: 'B', value: state.b, width: 8 },
    { id: 'ALU', key: 'ALU', name: 'ALU', value: ev.alu.result ?? 0, width: 8, note: ev.alu.expression },
    { id: 'OUT', key: 'OUT', name: 'OUT', value: state.out, width: 8 },
  ]

  return (
    <table className="tbl" data-testid="state-table">
      <thead>
        <tr><th>Register</th><th>Binary</th><th>Hex</th><th>Dec</th><th></th></tr>
      </thead>
      <tbody>
        {rows.map((r) => (
          <tr
            key={r.key}
            onClick={() => select({ component: r.id })}
            className={`cursor-pointer ${selected?.component === r.id ? 'bg-select' : changed(r.key) ? 'bg-[#e8f0f7]' : ''}`}
          >
            <td className="font-medium">{r.name}</td>
            <td className="mono" data-testid={`state-${r.key}-bin`}>{toBinSpaced(r.value, r.width)}</td>
            <td className="mono">{toHex(r.value, r.width)}</td>
            <td className="mono" data-testid={`state-${r.key}-dec`}>{r.value}</td>
            <td className="text-[11.5px] text-ink-2">{changed(r.key) ? 'captured' : r.note ?? ''}</td>
          </tr>
        ))}
        <tr onClick={() => select({ component: 'BUS' })} className={`cursor-pointer ${selected?.component === 'BUS' ? 'bg-select' : ''}`}>
          <td className="font-medium">Bus</td>
          <td className="mono" colSpan={3} data-testid="state-bus">
            {ev.bus.status === 'driven' ? `${toBinSpaced(ev.bus.value!)}  ${ev.bus.value}` : ev.bus.status === 'undriven' ? 'undriven' : 'undefined (conflict)'}
          </td>
          <td className="text-[11.5px] text-ink-2">{ev.bus.drivers.map((d) => d.source).join(' + ')}</td>
        </tr>
      </tbody>
    </table>
  )
}
