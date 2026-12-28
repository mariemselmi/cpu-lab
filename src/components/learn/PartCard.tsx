import { COMPONENT_INFO } from '../../content/components'
import { toBinSpaced, toHex } from '../../cpu/registers'
import type { ComponentId } from '../../cpu/types'
import { navigate } from '../../hooks/useHashRoute'
import { useView } from '../../hooks/useView'
import { useLab } from '../../stores/labStore'

/** Parts drawn on the right of each circuit: their card opens on the left, so that it never covers them. */
const ON_RIGHT: Record<'diagram' | 'breadboard', ComponentId[]> = {
  diagram: ['A', 'ALU', 'B', 'OUT'],
  breadboard: ['PC', 'A', 'ALU', 'B', 'OUT'],
}

/** The selected part in a few words: what it holds and what it does. The full notes are one click away. */
export function PartCard({ circuit }: { circuit: 'diagram' | 'breadboard' }) {
  const selected = useLab((s) => s.selected)
  const select = useLab((s) => s.select)
  const { state, ev } = useView()
  if (!selected) return null
  const id = selected.component
  const info = COMPONENT_INFO[id]
  const address = selected.address ?? state.mar
  const values: Partial<Record<ComponentId, [number, 4 | 8] | null>> = {
    PC: [state.pc, 4], MAR: [state.mar, 4], RAM: [state.ram[address], 8], IR: [state.ir, 8], A: [state.a, 8], B: [state.b, 8], OUT: [state.out, 8],
    ALU: ev.alu.result === null ? null : [ev.alu.result, 8], BUS: ev.bus.value === null ? null : [ev.bus.value, 8],
  }
  const v = values[id]
  return (
    <aside className={`absolute top-2 z-10 w-[300px] max-w-[calc(100%-16px)] rounded-md border border-rule bg-panel p-4 shadow-xl ${ON_RIGHT[circuit].includes(id) ? 'left-2' : 'right-2'}`} aria-label="About this part" data-testid="part-drawer">
      <div className="flex items-start justify-between gap-2">
        <h3 className="text-[15px] font-semibold leading-snug" data-testid="part-title">{info.name}{id === 'RAM' ? `, address ${address}` : ''}</h3>
        <button className="btn btn-sm" onClick={() => select(null)}>Close</button>
      </div>
      {v && <p className="mono mt-1.5 text-[14px]">{v[0]} <span className="text-ink-2">= {toBinSpaced(v[0], v[1])} = 0x{toHex(v[0], v[1])}</span></p>}
      <p className="mt-1.5 text-[14px]">{info.what}</p>
      <button className="link mt-2" onClick={() => navigate('architecture', id)}>Read more</button>
    </aside>
  )
}
