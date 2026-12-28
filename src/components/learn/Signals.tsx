import type { PartId } from '../../content/components'
import { PARTS } from '../../content/components'
import { labSignalInfo, type TableSignal } from '../../content/course'

const color = (s: TableSignal) => {
  const kind = s === 'BO' ? 'control' : labSignalInfo[s].kind
  return kind === 'bus-out' ? 'var(--color-src)' : kind === 'bus-in' ? 'var(--color-dst)' : 'var(--color-ink-2)'
}
/** A signal as it looks in the circuit when it is on. */
export const SignalMark = ({ name }: { name: TableSignal }) => <span className="signal" style={{ background: color(name) }}>{name}</span>

export function PartSignals({ id }: { id: PartId }) {
  if (PARTS[id].signals.length === 0) return null
  return <ul className="signals">{PARTS[id].signals.map(([name, does]) => <li key={name}><SignalMark name={name} /> {does}</li>)}</ul>
}
