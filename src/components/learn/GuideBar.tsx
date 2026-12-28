import { programEnded } from '../../content/course'
import { commandEffect, guideStep } from '../../content/guide'
import { disassemble } from '../../cpu/instructionSet'
import { useView } from '../../hooks/useView'
import { useLab } from '../../stores/labStore'
import { useProgram } from './useProgram'

/** Above the circuit: what this clock cycle does, and why the command needs it. */
export function GuideBar() {
  const lab = useLab()
  const view = useView()
  const { asm, dirty, address } = useProgram()
  if (!asm.ok || dirty || !lab.cellKinds.includes('instruction')) return null
  const last = view.live && view.state.clk === 1 ? lab.history.at(-1) : undefined
  const s = last?.before ?? view.state
  const word = (last?.evaluation ?? view.ev).word
  const over = view.live && programEnded(view.state, lab.cellKinds)
  const shown = lab.history.some((h) => h.evaluation.loads.some((l) => l.signal === 'OI'))
  const command = s.microstep < 2 ? s.ram[address] : s.ir
  const step = over
    ? { title: 'The program is over.', why: shown ? `There is no command after the last one. The display keeps ${view.state.out}.` : 'There was no OUT, so nothing was shown.' }
    : guideStep(s, word, lab.config)
  if (!step) return null
  return (
    <div className="guide-bar" data-testid="guide-bar" aria-live={lab.running ? 'off' : 'polite'}>
      {!over && <p className="guide-goal"><b className="mono">{disassemble(command, lab.config)}</b> → {commandEffect(s, command)}</p>}
      <p className="guide-step"><strong data-testid="step-title">{step.title}</strong> <span data-testid="step-why">{step.why}</span></p>
    </div>
  )
}
