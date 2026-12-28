import { labSignalInfo as SIGNAL_INFO } from '../../content/course'
import { courseSignals } from '../../content/course'
import { SIG } from '../../cpu/types'
import { useView } from '../../hooks/useView'
import { useLab } from '../../stores/labStore'

const KIND_LABEL = { 'bus-out': 'drives bus', 'bus-in': 'captures bus', control: 'control' } as const

/**
 * The control word, one indicator per signal. In automatic mode the
 * indicators show what the microcode ROM asserts; in manual mode they are
 * the switches that set the control word. Faults are reported directly below.
 */
export function ControlStrip() {
  const view = useView()
  const controlMode = useLab((s) => s.controlMode)
  const toggleSignal = useLab((s) => s.toggleSignal)
  const setManualWord = useLab((s) => s.setManualWord)
  const config = useLab((s) => s.config)
  const notice = useLab((s) => s.notice)
  const dismissNotice = useLab((s) => s.dismissNotice)
  const inspectIndex = useLab((s) => s.inspectIndex)
  const inspect = useLab((s) => s.inspect)
  const rewind = useLab((s) => s.rewindToInspected)
  const manual = controlMode === 'manual' && view.live
  const { ev } = view
  const signals = courseSignals(config)

  return (
    <div className="flex-none border-b border-rule bg-paper">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-1.5">
        <span className="panel-title w-[104px]">Control signals</span>
        <div className="flex flex-wrap gap-1" role="group" aria-label={manual ? 'Control signal switches' : 'Control signal indicators'}>
          {signals.map((s) => {
            const active = (ev.word & SIG[s]) !== 0
            const info = SIGNAL_INFO[s]
            const faulty = active && ev.faults.some((f) => f.signals.includes(s))
            return (
              <button
                key={s}
                type="button"
                aria-pressed={active}
                aria-disabled={!manual}
                tabIndex={manual ? 0 : -1}
                onClick={() => manual && toggleSignal(s)}
                title={`${s} — ${info.title} (${KIND_LABEL[info.kind]}). ${info.effect}${manual ? '' : ' Indicator only: switch to manual mode to set signals by hand.'}`}
                data-testid={`sig-${s}`}
                data-active={active ? '1' : '0'}
                className={[
                  'mono flex h-[26px] min-w-[38px] items-center justify-center gap-1 rounded-sm border px-1.5 text-[12px]',
                  manual ? 'cursor-pointer' : 'cursor-default',
                  faulty ? 'border-fault bg-fault text-white'
                    : active ? ({ 'bus-out': 'border-src bg-src text-white', 'bus-in': 'border-dst bg-dst text-white', control: 'border-ink-2 bg-ink-2 text-white' })[info.kind]
                    : manual ? 'border-rule bg-white text-ink hover:bg-[#edf4fc]' : 'border-rule-soft bg-transparent text-[#8a9198]',
                ].join(' ')}
              >
                <span aria-hidden="true" className={`inline-block h-[7px] w-[7px] rounded-full border ${active ? 'border-white bg-white' : 'border-[#a3a9ae] bg-transparent'}`} />
                {s}
              </button>
            )
          })}
        </div>
        {manual && (
          <button className="btn btn-sm" onClick={() => setManualWord(0)} data-testid="btn-clear-signals">Clear all</button>
        )}
        <span className="text-[12.5px] text-ink-2">
          {manual ? 'Manual: click signals to set the control word, then pulse the clock.'
            : view.live ? 'Automatic: asserted by the microcode ROM.' : ''}
        </span>
      </div>

      {inspectIndex !== null && (
        <div className="flex flex-wrap items-center gap-2 border-t border-rule-soft bg-select px-3 py-1 text-[12.5px]" data-testid="snapshot-bar">
          <span>
            Viewing trace entry {inspectIndex + 1}: the machine as it was before the clock edge of cycle {view.state.cycle + 1}. The live machine is unchanged.
          </span>
          <button className="btn btn-sm" onClick={() => inspect(null)} data-testid="btn-return-live">Return to live state <span className="kbd">Esc</span></button>
          <button className="btn btn-sm" onClick={rewind} data-testid="btn-rewind" title="Discard everything after this entry and continue from here">Rewind to this point</button>
        </div>
      )}

      {ev.faults.map((f) => (
        <div key={f.kind} role="alert" className="flex gap-2 border-t border-fault/40 bg-fault-bg px-3 py-1.5 text-[12.5px] text-fault" data-testid={`fault-${f.kind}`}>
          <span className="mono mt-px flex-none rounded-sm border border-fault px-1 text-[11px] font-medium">FAULT</span>
          <span><span className="font-semibold">{f.message}</span> <span className="text-ink">{f.detail}</span></span>
        </div>
      ))}

      {notice && (
        <div className="flex items-start gap-2 border-t border-rule-soft bg-note-bg px-3 py-1 text-[12.5px]" data-testid="notice">
          <span className="flex-1">{notice}</span>
          <button className="btn btn-sm" onClick={dismissNotice} aria-label="Dismiss">Dismiss</button>
        </div>
      )}
    </div>
  )
}
