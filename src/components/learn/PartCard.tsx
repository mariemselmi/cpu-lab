import { PARTS, type PartId } from '../../content/components'
import { toBinSpaced, toHex } from '../../cpu/registers'
import { navigate } from '../../hooks/useHashRoute'
import { useView } from '../../hooks/useView'
import { useLab } from '../../stores/labStore'
import { PartSignals } from './Signals'

/** Parts drawn on the right: their card opens on the left, so that it never covers them. */
const ON_RIGHT: PartId[] = ['A', 'ALU', 'B', 'OUT']

/** The selected part in a few words: what it holds, what it does and its signals. */
export function PartCard() {
  const selected = useLab((s) => s.selected)
  const select = useLab((s) => s.select)
  const { state, ev } = useView()
  if (!selected) return null
  const id = selected.component
  const info = PARTS[id]
  const address = selected.address ?? state.mar
  const values: Partial<Record<PartId, [number, 4 | 8] | null>> = {
    PC: [state.pc, 4], MAR: [state.mar, 4], RAM: [state.ram[address], 8], IR: [state.ir, 8], A: [state.a, 8], B: [state.b, 8], OUT: [state.out, 8],
    ALU: ev.alu.result === null ? null : [ev.alu.result, 8], BUS: ev.bus.value === null ? null : [ev.bus.value, 8],
  }
  const v = values[id]
  return (
    <aside className={`absolute top-2 z-10 w-[300px] max-w-[calc(100%-16px)] border-[1.5px] border-ink bg-white p-4 ${ON_RIGHT.includes(id) ? 'left-2' : 'right-2'}`} aria-label="About this part" data-testid="part-drawer">
      <div className="flex items-start justify-between gap-2">
        <h3 className="text-[18px] font-bold leading-snug" data-testid="part-title">{info.name || info.short}{id === 'RAM' ? `, address ${address}` : ''}</h3>
        <button className="btn btn-sm" onClick={() => select(null)}>Close</button>
      </div>
      {v && <p className="mono mt-1.5 text-[15px]">{v[0]} <span className="text-ink-2">= {toBinSpaced(v[0], v[1])} = 0x{toHex(v[0], v[1])}</span></p>}
      <p className="mt-1.5 text-[16px]">{info.what}</p>
      <PartSignals id={id} />
      <button className="link mt-3 text-[15px]" onClick={() => navigate('architecture', id)}>All CPU parts</button>
    </aside>
  )
}
