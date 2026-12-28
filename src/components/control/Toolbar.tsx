import { programEnded, stateBits } from '../../content/course'
import { MAX_FREQUENCY, MIN_FREQUENCY } from '../../cpu/clock'
import { toBinSpaced } from '../../cpu/registers'
import { useView } from '../../hooks/useView'
import { useLab } from '../../stores/labStore'

/** Logarithmic slider mapping: position 0..100 <-> frequency. */
const toPos = (hz: number) => (Math.log(hz / MIN_FREQUENCY) / Math.log(MAX_FREQUENCY / MIN_FREQUENCY)) * 100
const toHz = (pos: number) => {
  const hz = MIN_FREQUENCY * (MAX_FREQUENCY / MIN_FREQUENCY) ** (pos / 100)
  return hz < 10 ? Math.round(hz * 2) / 2 : Math.round(hz)
}

export function Toolbar() {
  const lab = useLab()
  const view = useView()
  const { state, ev } = view
  const manual = lab.controlMode === 'manual'
  const inspecting = !view.live
  const halted = lab.controlMode === 'auto' && programEnded(lab.cpu, lab.cellKinds)

  return (
    <div className="flex flex-none flex-wrap items-center gap-x-4 gap-y-1.5 border-b border-rule bg-panel px-3 py-1.5" role="toolbar" aria-label="Execution controls">
      <div className="flex items-center gap-1.5">
        <span className="label">Control</span>
        <div className="seg" role="group" aria-label="Control source">
          <button aria-pressed={!manual} onClick={() => lab.setControlMode('auto')} data-testid="mode-auto" title="The microcode ROM generates the control signals">Automatic</button>
          <button aria-pressed={manual} onClick={() => lab.setControlMode('manual')} data-testid="mode-manual" title="You set the control signals with the switches (M)">Manual</button>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-1">
        <button className="btn" onClick={lab.clockStep} disabled={halted || inspecting} data-testid="btn-clock-step" title="Execute one clock cycle: rising edge, then falling edge">
          Clock Step <span className="kbd">C</span>
        </button>
        {lab.running ? (
          <button className="btn btn-primary" onClick={lab.pause} data-testid="btn-pause">Pause <span className="kbd">Space</span></button>
        ) : (
          <button className="btn" onClick={lab.run} disabled={halted || inspecting} data-testid="btn-run" title="Run the clock continuously">Run <span className="kbd">Space</span></button>
        )}
        <button className="btn" onClick={lab.halfStep} disabled={halted || inspecting} data-testid="btn-half-step" title="Apply a single clock edge">
          {lab.cpu.clk === 0 ? 'Rising Edge' : 'Falling Edge'} <span className="kbd">E</span>
        </button>
        <button className="btn" onClick={lab.stepInstruction} disabled={halted || manual || inspecting} data-testid="btn-instr-step" title={manual ? 'Not available in manual mode: there is no step counter' : 'Run to the start of the next instruction'}>
          Instruction Step <span className="kbd">I</span>
        </button>
        <button className="btn" onClick={lab.stepBack} disabled={lab.history.length === 0} data-testid="btn-step-back" title="Undo the last clock cycle">
          Step Back <span className="kbd">B</span>
        </button>
        <button className="btn" onClick={lab.reset} data-testid="btn-reset" title="Clear all registers and the step counter. Memory is kept.">
          Reset <span className="kbd">R</span>
        </button>
      </div>

      <label className="flex items-center gap-1.5">
        <span className="label">Clock</span>
        <input
          type="range" min={0} max={100} step={1} value={toPos(lab.frequency)}
          onChange={(e) => lab.setFrequency(toHz(Number(e.target.value)))}
          className="w-24 accent-[#15171a]" data-testid="freq-slider" aria-label="Clock frequency"
        />
        <span className="mono w-14 text-[12.5px]" data-testid="freq-value">{lab.frequency} Hz</span>
      </label>

      <div className="ml-auto flex items-center gap-3 text-[12.5px]" aria-live="off">
        <Status label="State" value={view.manual ? 'manual' : stateBits(state.microstep)} testId="status-step" />
        <Status
          label="Bus"
          value={ev.bus.status === 'driven' ? toBinSpaced(ev.bus.value!) : ev.bus.status === 'undriven' ? 'undriven' : 'conflict'}
          testId="status-bus" bad={ev.bus.status === 'contention' || ev.bus.status === 'invalid'}
        />
        <Status label="Cycle" value={String(state.cycle)} testId="status-cycle" />
        <span
          className={`rounded-sm border px-1.5 py-0.5 text-[12px] ${halted ? 'border-go bg-go-bg text-go-dark' : lab.running ? 'border-accent bg-select text-accent-dark' : 'border-rule text-ink-2'}`}
          data-testid="status-run"
        >
          {halted ? 'Finished' : lab.running ? 'Running' : inspecting ? 'Snapshot' : 'Stopped'}
        </span>
      </div>
    </div>
  )
}

function Status({ label, value, testId, bad }: { label: string; value: string; testId: string; bad?: boolean }) {
  return (
    <span className="whitespace-nowrap">
      <span className="label mr-1">{label}</span>
      <span className={`mono ${bad ? 'text-fault' : ''}`} data-testid={testId}>{value}</span>
    </span>
  )
}
