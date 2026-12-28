import { programEnded, signalText } from '../../content/course'
import { transferLabel } from '../../content/guide'
import { useView } from '../../hooks/useView'
import { useLab } from '../../stores/labStore'

export function Caption() {
  const lab = useLab()
  const view = useView()
  const last = view.live && view.state.clk ? lab.history.at(-1) : undefined
  const state = last?.before ?? view.state
  const ev = last?.evaluation ?? view.ev
  const over = view.live && !view.manual && programEnded(state, lab.cellKinds)
  const conflict = ev.bus.status === 'contention'
  const title = conflict ? 'Two parts are sending at once' : over ? 'Finished'
    : (view.live ? 'Cycle ' : 'Before cycle ') + (state.cycle + 1)
  return (
    <section className="flex flex-wrap items-center gap-4 rounded-md border border-rule-soft bg-white px-4 py-2" data-testid="caption">
      <span data-testid="caption-heading">{title}</span>
      {!over && <span className="mono">{signalText(ev.word)}</span>}
      <strong data-testid="caption-text">{over ? 'OUT = ' + state.out : transferLabel(state, ev, lab.config)}</strong>
      {!view.live && <button className="btn btn-primary" onClick={() => lab.inspect(null)} data-testid="btn-now">Return to live</button>}
    </section>
  )
}
