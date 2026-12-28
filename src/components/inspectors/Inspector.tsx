import { COMPONENT_INFO } from '../../content/components'
import { selectorBits } from '../../cpu/alu'
import { SIGNAL_INFO } from '../../cpu/controlUnit'
import { courseSignals, stateBits } from '../../content/course'
import { toBinSpaced, toHex, toSigned } from '../../cpu/registers'
import { SIG, type ComponentId } from '../../cpu/types'
import { navigate } from '../../hooks/useHashRoute'
import { useView } from '../../hooks/useView'
import { useLab } from '../../stores/labStore'
import { linkState } from '../workspace/layout'

/** Property panel for the selected component, LED or memory cell. */
export function Inspector() {
  const selected = useLab((s) => s.selected)
  const select = useLab((s) => s.select)
  const config = useLab((s) => s.config)
  const displayMode = useLab((s) => s.displayMode)
  const setDisplayMode = useLab((s) => s.setDisplayMode)
  const { state, ev } = useView()

  if (!selected) {
    return <p className="text-[13px] text-ink-2" data-testid="inspector-empty">Nothing selected. Click a module, an LED, a memory cell or the bus in the circuit.</p>
  }
  const id = selected.component
  const info = COMPONENT_INFO[id]
  const available = new Set(courseSignals(config))

  const values: Partial<Record<ComponentId, { value: number; width: 4 | 8 }>> = {
    PC: { value: state.pc, width: 4 },
    MAR: { value: state.mar, width: 4 },
    RAM: { value: state.ram[selected.address ?? state.mar], width: 8 },
    IR: { value: state.ir, width: 8 },
    A: { value: state.a, width: 8 },
    B: { value: state.b, width: 8 },
    OUT: { value: state.out, width: 8 },
    ALU: ev.alu.result === null ? undefined : { value: ev.alu.result, width: 8 },
    BUS: ev.bus.value === null ? undefined : { value: ev.bus.value, width: 8 },
  }
  const v = values[id]
  const link = id !== 'BUS' && id !== 'CLOCK' && id !== 'CONTROL' && id !== 'FLAGS' ? linkState(id, ev) : null

  return (
    <div data-testid="inspector" className="text-[13px]">
      <div className="flex items-baseline justify-between gap-2">
        <h3 className="text-[14px] font-semibold" data-testid="inspector-title">
          {info.name}{id === 'RAM' && selected.address !== undefined ? ` — cell ${selected.address}` : ''}
        </h3>
        <button className="btn btn-sm" onClick={() => select(null)}>Close</button>
      </div>
      <p className="mono mt-0.5 text-[11.5px] text-ink-2">{info.chips}</p>

      {selected.bit !== undefined && (
        <p className="mt-2 border-l-[3px] border-accent bg-select px-2 py-1" data-testid="inspector-bit">
          Bit {selected.bit} (weight 2<sup>{selected.bit}</sup> = {1 << selected.bit}):{' '}
          <span className="mono font-medium">{v ? (v.value >> selected.bit) & 1 : '—'}</span>
          {v ? ((v.value >> selected.bit) & 1 ? ' — LED lit' : ' — LED dark') : ' — no defined value'}
        </p>
      )}

      {v && (
        <table className="tbl mt-2">
          <tbody>
            <tr><td className="label w-24">Binary</td><td className="mono" data-testid="inspector-bin">{toBinSpaced(v.value, v.width)}</td></tr>
            <tr><td className="label">Hexadecimal</td><td className="mono">0x{toHex(v.value, v.width)}</td></tr>
            <tr><td className="label">Decimal</td><td className="mono">{v.value}{v.width === 8 && v.value > 127 ? ` (signed ${toSigned(v.value)})` : ''}</td></tr>
            {id === 'IR' && <tr><td className="label">Decoded</td><td className="mono">{ev.decoded.text} (opcode {toBinSpaced(state.ir).slice(0, 4)}, operand {state.ir & 15})</td></tr>}
            {id === 'RAM' && <tr><td className="label">As instruction</td><td className="mono">{toBinSpaced(v.value).slice(0, 4)} {v.value & 15}</td></tr>}
          </tbody>
        </table>
      )}

      {id === 'ALU' && (
        <table className="tbl mt-2">
          <tbody>
            <tr><td className="label w-24">Function</td><td><span className="mono">{selectorBits(ev.alu.selector)}</span> {ev.alu.opName}: {ev.alu.expression}</td></tr>
            <tr><td className="label">Operand A</td><td className="mono">{ev.alu.a}</td></tr>
            <tr><td className="label">Operand B</td><td className="mono">{ev.alu.b}</td></tr>
          </tbody>
        </table>
      )}
      {id === 'BUS' && (
        <table className="tbl mt-2">
          <tbody>
            <tr><td className="label w-24">State</td><td data-testid="inspector-bus-status">{ev.bus.status}</td></tr>
            <tr><td className="label">Driven by</td><td>{ev.bus.drivers.length ? ev.bus.drivers.map((d) => `${d.source} (${d.signal}) = ${toBinSpaced(d.value)}`).join('; ') : 'no output enabled'}</td></tr>
            <tr><td className="label">Captured by</td><td>{ev.loads.filter((l) => l.signal !== 'CE').map((l) => `${l.target} (${l.signal})`).join(', ') || 'no register'}</td></tr>
          </tbody>
        </table>
      )}
      {id === 'CONTROL' && (
        <table className="tbl mt-2">
          <tbody>
            <tr><td className="label w-24">State</td><td className="mono">{stateBits(state.microstep)}</td></tr>
            <tr><td className="label">Instruction</td><td className="mono">{ev.decoded.text}</td></tr>
            <tr><td className="label">Control word</td><td className="mono">{ev.signals.join(' ') || 'none'}</td></tr>
          </tbody>
        </table>
      )}
      {id === 'OUT' && (
        <div className="mt-2 flex items-center gap-2">
          <span className="label">Display mode</span>
          <div className="seg">
            {(['unsigned', 'signed', 'hex'] as const).map((m) => (
              <button key={m} aria-pressed={displayMode === m} onClick={() => setDisplayMode(m)}>{m}</button>
            ))}
          </div>
        </div>
      )}

      {link && <p className="mt-2"><span className="label">Bus connection now: </span>{link.description}.</p>}

      <h4 className="label mt-3">Function</h4>
      <p>{info.what}</p>
      <h4 className="label mt-2">Purpose</h4>
      <p>{info.why}</p>

      {info.signals.filter((s) => available.has(s.name)).length > 0 && (
        <>
          <h4 className="label mt-2">Control signals</h4>
          <table className="tbl">
            <tbody>
              {info.signals.filter((s) => available.has(s.name)).map((s) => {
                const active = (ev.word & SIG[s.name]) !== 0
                return (
                  <tr key={s.name}>
                    <td className="mono w-10 font-medium">{s.name}</td>
                    <td className="w-16 text-[11.5px]">{active ? <span className="font-semibold text-sig">asserted</span> : <span className="text-ink-2">inactive</span>}</td>
                    <td>{s.role}{SIGNAL_INFO[s.name].activeLow ? ' Active-low at the chip.' : ''}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </>
      )}

      <h4 className="label mt-2">Connections</h4>
      <ul className="list-disc pl-4">{info.connections.map((c) => <li key={c}>{c}</li>)}</ul>
      <h4 className="label mt-2">Role in instruction execution</h4>
      <p>{info.participation}</p>
      <p className="mt-2">
        <span className="label">Related: </span>
        {info.related.map((r, i) => (
          <span key={r}>
            {i > 0 && ', '}
            <button className="text-accent underline underline-offset-2" onClick={() => select({ component: r })}>{COMPONENT_INFO[r].name}</button>
          </span>
        ))}
        {' · '}
        <button className="text-accent underline underline-offset-2" onClick={() => navigate('architecture', id)}>Architecture notes</button>
      </p>
    </div>
  )
}
