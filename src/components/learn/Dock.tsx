import { programEnded, signalText, stateBits } from '../../content/course'
import { transferLabel } from '../../content/guide'
import { disassemble } from '../../cpu/instructionSet'
import { useView } from '../../hooks/useView'
import { useLab } from '../../stores/labStore'
import { GuideBar } from './GuideBar'
import { SpeedSelect } from './PlayControls'
import { useProgram } from './useProgram'

export function Dock({ onResume }: { onResume: () => void }) {
  const lab = useLab()
  const view = useView()
  const { asm, dirty, address } = useProgram()
  const high = view.state.clk === 1
  const last = high && view.live ? lab.history.at(-1) : undefined
  const state = last?.before ?? view.state
  const ev = last?.evaluation ?? view.ev
  const over = view.live && programEnded(view.state, lab.cellKinds)
  const empty = !asm.listing.some(l => l.kind === 'instruction')
  const blocked = !asm.ok || empty || dirty || !view.live || over
  const primary = dirty || empty || !asm.ok
    ? { label: 'Next cycle', key: 'C', run: () => {}, disabled: true }
    : !view.live ? { label: 'Return to live', key: 'Esc', run: onResume, disabled: false }
    : over ? { label: 'Start again', key: 'R', run: () => lab.assembleAndLoad(), disabled: false }
    : { label: 'Next cycle', key: 'C', run: lab.clockStep, disabled: false }
  const moving = !!view.transfer
  const instruction = state.microstep < 2 ? state.ram[address] : state.ir
  const title = !asm.ok ? 'Check line ' + asm.errors[0].line : empty ? 'Empty program'
    : dirty ? 'Edited' : over ? `Finished · ${state.cycle} cycles`
    : `${!view.live ? 'Before ' : ''}Cycle ${state.cycle + 1}`
  const output = over && lab.history.some(h => h.evaluation.loads.some(l => l.signal === 'OI'))
  return (
    <section className="clock-bar" aria-label="Simulation" data-testid="dock">
      {/* The cards and the diagram show this; the guide above the circuit is what is announced. */}
      <div className="sr-only" data-testid="narration">
        <span data-testid="dock-heading">{title}</span>{' '}
        {over && !dirty && <span data-testid="guide-title">{output ? 'OUT = ' + state.out : 'No OUT · display unchanged'}</span>}
        {!dirty && !over && asm.ok && !empty && <>
          <span data-testid="guide-command">{disassemble(instruction, lab.config)}</span>{' '}
          <span data-testid="active-state">{stateBits(state.microstep)} · {signalText(ev.word)}</span>{' '}
          <span data-testid="guide-title">{transferLabel(state, ev, lab.config)}</span>
        </>}
      </div>
      <GuideBar />
      <div className="flex flex-wrap items-center gap-2 " role="toolbar" aria-label="Clock controls">

        <button className="btn btn-primary btn-lg justify-center" onClick={primary.run} disabled={primary.disabled || ((lab.running || high || moving) && !blocked)} data-testid="btn-primary">
          {primary.label} <span className="kbd">{primary.key}</span>
        </button>
        {lab.running
          ? <button className="btn btn-lg btn-play" onClick={lab.pause} title="Pause (Space)" data-testid="btn-pause"><span aria-hidden="true">❚❚</span> Pause</button>
          : <button className="btn btn-lg btn-play" onClick={lab.run} disabled={blocked} title="Run cycle after cycle (Space)" data-testid="btn-run"><span aria-hidden="true">▶</span> Play</button>}
        <SpeedSelect />
        {!lab.animate && <button className="link ml-1" onClick={() => lab.setAnimate(true)} title="Animate transfers" data-testid="btn-animate">Motion</button>}
        <span className="flex items-center gap-2">
          <button className="btn btn-lg btn-quiet" onClick={lab.stepBack} disabled={lab.history.length === 0 || dirty || !view.live} title="Undo one cycle (B)" data-testid="btn-step-back">Back one</button>
          {!(over && view.live && !dirty) && <button className="btn btn-lg btn-quiet" onClick={() => lab.assembleAndLoad()} disabled={lab.history.length === 0 || !asm.ok} title="Start the program over (R)" data-testid="btn-reset">Restart</button>}
        </span>
      </div>
    </section>
  )
}
