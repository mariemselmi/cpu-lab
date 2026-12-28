import { explainStep } from '../../content/why'
import { toBinSpaced } from '../../cpu/registers'
import { useView } from '../../hooks/useView'

const PHASES = [
  'Control signals asserted',
  'Bus settles',
  'Rising clock edge',
  'Registers capture',
  'Falling edge: step counter advances',
]

/**
 * What the machine is doing in the current microstep, and where in the clock
 * cycle it is. The five phases are derived from the clock level: while the
 * clock is low, the control word and bus are stable and waiting for the edge;
 * while it is high, the registers have just captured.
 */
export function StepPanel() {
  const view = useView()
  const { state, ev, lastEdge } = view
  const ex = explainStep(state, ev, view.manual)
  const high = state.clk === 1
  const done = high ? 4 : 2
  const fmt = (c: { target: string; label: string; from: number; to: number }) =>
    c.target === 'PC' || c.target === 'MAR'
        ? `${c.label}: ${c.from} → ${c.to}`
        : `${c.label}: ${c.from} → ${c.to} (${toBinSpaced(c.to)})`

  return (
    <section aria-label="Current microstep" data-testid="step-panel">
      <h2 className="text-[15px] font-semibold leading-snug" data-testid="step-title">{ex.title}</h2>



      {high && lastEdge && (
        <div className="mt-2 border-l-[3px] border-dst bg-[#dff1e6] px-2 py-1 text-[12.5px]" data-testid="edge-report">
          <span className="font-semibold">Clock edge of cycle {lastEdge.cycle}: </span>
          {lastEdge.changes.length === 0 ? 'no register captured.' : lastEdge.changes.map(fmt).join('; ') + '.'}
          <span className="text-ink-2"> The step counter advances at the falling edge.</span>
        </div>
      )}

      <dl className="mt-2 grid grid-cols-[92px_1fr] gap-x-2 gap-y-1 text-[13px]">
        <dt className="label pt-px">Active signals</dt>
        <dd className="mono" data-testid="step-signals">{ex.signals.length ? ex.signals.join(' ') : 'none'}</dd>
        <dt className="label pt-px">Bus driven by</dt>
        <dd data-testid="step-driver">{ex.driver ?? 'nothing (bus undriven)'}</dd>
        <dt className="label pt-px">Captured by</dt>
        <dd data-testid="step-receivers">{ex.receivers.length ? ex.receivers.join(', ') : 'no register'}</dd>
      </dl>

      <details className="mt-2">
      <summary className="link">Explain this step</summary>
      <ol className="mt-2 grid grid-cols-1 gap-px overflow-hidden rounded-sm border border-rule bg-rule text-[11.5px] leading-tight" aria-label="Clock cycle phases">
        {PHASES.map((p, i) => {
          const complete = i < done
          const next = i === done
          return (
            <li
              key={p} data-testid={`phase-${i}`} data-state={complete ? 'done' : next ? 'next' : 'pending'}
              className={`px-1 py-1 ${complete ? 'bg-select text-ink' : 'bg-panel text-ink-2'}`}
            >
              <span className="mono mr-0.5">{i + 1}</span>{p}
              <span className="ml-2 text-[11px]">{complete ? 'done' : next ? (state.clk ? 'at next falling edge' : ev.halted ? 'clock halted' : 'at next rising edge') : ''}</span>
            </li>
          )
        })}
      </ol>
      <ul className="mt-2 list-disc space-y-1 pl-4 text-[13px]" data-testid="step-lines">
        {ex.lines.map((l, i) => <li key={i}>{l}</li>)}
      </ul>

      <h3 className="label mt-2.5">{high ? 'Result of this step' : 'After the clock edge'}</h3>
      <ul className="mt-0.5 space-y-0.5 text-[13px]" data-testid="step-after">
        {ex.after.map((l, i) => <li key={i}>{l}</li>)}
      </ul>

      <h3 className="label mt-2.5">Why this step is needed</h3>
      <p className="mt-0.5 text-[13px] text-ink-2">{ex.why}</p>
      </details>
    </section>
  )
}
