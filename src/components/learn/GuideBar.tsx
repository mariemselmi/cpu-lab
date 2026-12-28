import { programEnded } from '../../content/course'
import { guideStep } from '../../content/guide'
import { useView } from '../../hooks/useView'
import { useLab } from '../../stores/labStore'
import { useProgram } from './useProgram'

/** Above the circuit: what this clock cycle is for, in one line. */
export function GuideBar() {
  const lab = useLab()
  const view = useView()
  const { asm, dirty } = useProgram()
  if (!asm.ok || dirty || !lab.cellKinds.includes('instruction')) return null
  const last = view.live && view.state.clk === 1 ? lab.history.at(-1) : undefined
  const s = last?.before ?? view.state
  const word = (last?.evaluation ?? view.ev).word
  const over = view.live && programEnded(view.state, lab.cellKinds)
  const shown = lab.history.some((h) => h.evaluation.loads.some((l) => l.signal === 'OI'))
  const step = over
    ? { title: 'The program is over.', why: shown ? `The display shows ${view.state.out}.` : 'There was no OUT, so nothing was shown.' }
    : guideStep(s, word, lab.config)
  if (!step) return null
  return (
    <div className="guide-bar" data-testid="guide-bar" aria-live={lab.running ? 'off' : 'polite'}>
      <p><strong data-testid="step-title">{step.title}</strong> <span data-testid="step-why">{step.why}</span></p>
    </div>
  )
}
