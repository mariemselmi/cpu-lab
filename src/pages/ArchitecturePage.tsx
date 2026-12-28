import { useEffect, useState } from 'react'
import { SCH, SchematicView } from '../components/workspace/SchematicView'
import { COMPONENT_INFO } from '../content/components'
import { SIGNAL_INFO } from '../cpu/controlUnit'
import { courseSignals } from '../content/course'
import type { ComponentId } from '../cpu/types'
import { navigate } from '../hooks/useHashRoute'
import { useView } from '../hooks/useView'
import { useLab } from '../stores/labStore'

const ORDER: ComponentId[] = ['BUS', 'CLOCK', 'PC', 'MAR', 'RAM', 'IR', 'A', 'B', 'ALU', 'OUT', 'CONTROL']

export function ArchitecturePage({ anchor }: { anchor: string | null }) {
  const view = useView()
  const config = useLab((s) => s.config)
  const select = useLab((s) => s.select)
  const [hover, setHover] = useState<string | null>(null)
  const available = new Set(courseSignals(config))

  useEffect(() => {
    if (anchor) document.getElementById(`component-${anchor}`)?.scrollIntoView()
  }, [anchor])

  return (
    <article className="notes" style={{ maxWidth: 1040 }}>
      <h1>Parts of the CPU</h1>
      <nav className="part-index" aria-label="Component index">{ORDER.map(id =>
        <button className="link" key={id} onClick={() => document.getElementById('component-' + id)?.scrollIntoView()}>{COMPONENT_INFO[id].name}</button>)}</nav>
      <p>
        The computer is a single-bus, accumulator-based machine with a 4-bit address space and an 8-bit data path.
        All transfers between modules go over one shared bus, one transfer per clock cycle; the exceptions are the
        fixed connections drawn without a control signal in the diagram below. The diagram shows the live state of
        the machine in the laboratory, and is the same schematic as on the advanced bench.
      </p>

      <figure className="my-3 border border-rule bg-panel">
        <svg viewBox={`0 0 ${SCH.w} ${SCH.h}`} className="block w-full" role="img" aria-label="Architecture schematic showing live machine state">
          <SchematicView view={view} onHover={setHover} />
        </svg>
        <figcaption className="border-t border-rule-soft px-3 py-1 text-[12.5px] text-ink-2">
          Figure 1. Datapath and control. {hover ?? 'Point at a connection to identify it; click a block to select it for the laboratory inspector.'}
        </figcaption>
      </figure>

      <h2>1. Register-transfer view</h2>
      <p>
        Every state is described by a control word. Signals of the first kind enable one module to drive the bus;
        signals of the second kind enable modules to capture the bus at the next rising clock edge. A transfer
        <span className="mono"> X ← Y</span> is therefore the pair "Y out, X in" asserted in the same step:
      </p>
      <table>
        <thead><tr><th>Drives the bus</th><th>Captures the bus</th><th>Other</th></tr></thead>
        <tbody>
          <tr>
            <td className="mono">{[...available].filter((s) => SIGNAL_INFO[s].kind === 'bus-out').join(' ')}</td>
            <td className="mono">{[...available].filter((s) => SIGNAL_INFO[s].kind === 'bus-in').join(' ')}</td>
            <td className="mono">{[...available].filter((s) => SIGNAL_INFO[s].kind === 'control').join(' ')}</td>
          </tr>
        </tbody>
      </table>
      <p>
        For example <span className="mono">RO AI</span> is A ← RAM[MAR], and <span className="mono">CO MI</span> is
        MAR ← PC. 
      </p>

      <h2>2. Components</h2>
      {ORDER.map((id, i) => {
        const c = COMPONENT_INFO[id]
        const sigs = c.signals.filter((s) => available.has(s.name))
        return (
          <section key={id} id={`component-${id}`}>
            <h3>2.{i + 1} {c.name}</h3>
            <p className="mono text-[12.5px] text-ink-2">{c.chips}</p>
            <p><span className="font-semibold">What it is.</span> {c.what}</p>
            <p><span className="font-semibold">Why it exists.</span> {c.why}</p>
            {sigs.length > 0 && (
              <table>
                <thead><tr><th>Signal</th><th>Function</th></tr></thead>
                <tbody>{sigs.map((s) => <tr key={s.name}><td className="mono font-medium">{s.name}</td><td>{s.role}</td></tr>)}</tbody>
              </table>
            )}
            <p><span className="font-semibold">Connections.</span></p>
            <ul>{c.connections.map((x) => <li key={x}>{x}</li>)}</ul>
            <p><span className="font-semibold">In instruction execution.</span> {c.participation}</p>
            <p className="text-[13.5px]">
              See also:{' '}
              {c.related.map((r, k) => (
                <span key={r}>{k > 0 && ', '}<span className="ref" onClick={() => document.getElementById(`component-${r}`)?.scrollIntoView()}>{COMPONENT_INFO[r].name}</span></span>
              ))}
              {' · '}
              <span className="ref" onClick={() => { select({ component: id }); navigate('laboratory') }}>Inspect in the laboratory</span>
            </p>
          </section>
        )
      })}
    </article>
  )
}
