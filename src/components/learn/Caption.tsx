import type { ReactNode } from 'react'
import { programEnded, stateBits, stateLetter } from '../../content/course'
import { explainStep } from '../../content/why'
import { useView } from '../../hooks/useView'
import { useLab } from '../../stores/labStore'
import { describeDone, describeNext } from './narrate'

/** Says what the machine is doing, and why, under the picture of it. `waiting` is what to do while the machine stands still. */
export function Caption({ waiting, children }: { waiting?: string; children?: ReactNode }) {
  const lab = useLab()
  const view = useView()
  const { state, ev } = view
  const last = lab.history[lab.history.length - 1]
  const high = state.clk === 1
  const fault = ev.faults.find((f) => f.kind === 'BUS_CONTENTION')

  let heading: string
  let text: string
  let why: string | null = null
  let tone = 'border-l-accent bg-white'
  if (!view.live) {
    heading = `Looking back at cycle ${state.cycle + 1}`
    text = describeNext(view, lab.config)
    why = explainStep(state, ev, view.manual).why
    tone = 'border-l-[#8a6d1f] bg-[#fdf8e8]'
  } else if (fault) {
    heading = 'Two parts are sending at once'
    text = `${ev.bus.drivers.map((d) => `${d.source} sends ${d.value}`).join(' and ')}. The bus cannot carry both, so nothing can be stored.`
    tone = 'border-l-fault bg-fault-bg'
  } else if (high && last) {
    heading = 'Stored'
    text = describeDone(last, lab.config)
    why = explainStep(last.before, last.evaluation, last.manual).why
  } else if (view.manual || (waiting && last === undefined && !lab.transfer)) {
    heading = lab.transfer ? 'Moving' : 'Your move'
    text = lab.transfer ? describeNext(view, lab.config) : waiting ?? ''
  } else if (programEnded(state, lab.cellKinds)) {
    heading = 'Finished'
    text = 'There are no more commands.'
    tone = 'border-l-go bg-go-bg'
  } else {
    heading = lab.transfer ? 'Moving' : `State ${stateLetter(state.microstep)} (${stateBits(state.microstep)})`
    text = describeNext(view, lab.config)
    why = explainStep(state, ev, false).why
  }
  return (
    <section className={`flex min-h-[92px] flex-none flex-wrap items-center gap-x-6 gap-y-2 rounded-md border border-l-4 border-rule-soft px-4 py-2.5 ${tone}`} aria-label="What is happening" data-testid="caption">
      <div className="min-w-[260px] flex-1">
        <p className="text-[13px] font-semibold text-ink-2" data-testid="caption-heading">{heading}</p>
        <p className="text-[16px] font-medium leading-snug" data-testid="caption-text">{text}</p>
        {why && <p className="mt-0.5 text-[14px] text-ink-2" data-testid="caption-why">{why}</p>}
      </div>
      {!view.live ? <button className="btn btn-primary btn-lg" onClick={() => lab.inspect(null)} data-testid="btn-now">Return to now</button> : children}
    </section>
  )
}
