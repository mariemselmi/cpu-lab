import { useLab } from '../../stores/labStore'

export const SPEEDS = [
  { hz: 0.5, label: 'Slow' }, { hz: 1, label: 'Medium' }, { hz: 4, label: 'Fast' }, { hz: 100, label: 'Fastest' },
]

export function SpeedSelect() {
  const frequency = useLab((s) => s.frequency)
  const setFrequency = useLab((s) => s.setFrequency)
  const speed = SPEEDS.reduce((a, b) => Math.abs(Math.log(b.hz / frequency)) < Math.abs(Math.log(a.hz / frequency)) ? b : a)
  return (
    <label className="flex items-center">
      <span className="sr-only">Playing speed</span>
      <select className="field px-2 text-[15px]" value={speed.hz} onChange={(e) => setFrequency(Number(e.target.value))} title="Slow stops at every cycle so that you can read" data-testid="speed">
        {SPEEDS.map((s) => <option key={s.hz} value={s.hz}>{s.label}</option>)}
      </select>
    </label>
  )
}
