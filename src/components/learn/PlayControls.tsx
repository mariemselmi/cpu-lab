import { programEnded } from '../../content/course'
import { useLab } from '../../stores/labStore'

export const SPEEDS = [
  { hz: 0.5, label: 'Slow' }, { hz: 1, label: 'Medium' }, { hz: 4, label: 'Fast' }, { hz: 100, label: 'Fastest' },
]

export function SpeedSelect() {
  const frequency = useLab((s) => s.frequency)
  const setFrequency = useLab((s) => s.setFrequency)
  const speed = SPEEDS.reduce((a, b) => Math.abs(Math.log(b.hz / frequency)) < Math.abs(Math.log(a.hz / frequency)) ? b : a)
  return (
    <label className="flex items-center gap-1.5 text-[13px]">
      <span className="sr-only">Playing speed</span>
      <select className="field h-[38px] px-2 text-[14px]" value={speed.hz} onChange={(e) => setFrequency(Number(e.target.value))} title="Slow stops at every cycle so that you can read" data-testid="speed">
        {SPEEDS.map((s) => <option key={s.hz} value={s.hz}>{s.label}</option>)}
      </select>
    </label>
  )
}

/** Play as the one green button, with single cycles and the speed beside it. */
export function PlayControls({ disabled = false }: { disabled?: boolean }) {
  const lab = useLab()
  const started = lab.history.length > 0
  const over = programEnded(lab.cpu, lab.cellKinds)
  const moving = lab.transfer !== null || lab.cpu.clk === 1
  const play = () => {
    if (over || lab.source !== lab.loadedSource) lab.assembleAndLoad()
    useLab.getState().run()
  }
  return (
    <div className="flex flex-wrap items-center gap-2">
      {lab.running
        ? <button className="btn btn-lg btn-play" onClick={lab.pause} data-testid="btn-pause"><span aria-hidden="true">❚❚</span> Pause</button>
        : <button className={`btn btn-primary btn-lg min-w-[104px] justify-center ${started ? '' : 'btn-attn'}`} onClick={play} disabled={disabled} data-testid="btn-run"><span aria-hidden="true">▶</span> {over ? 'Play again' : started ? 'Continue' : 'Play'}</button>}
      {started && !over && !lab.running && <button className="btn btn-lg btn-quiet" onClick={lab.clockStep} disabled={disabled || moving} data-testid="btn-next">Next cycle</button>}
      <SpeedSelect />
    </div>
  )
}
