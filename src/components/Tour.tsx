import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useLab } from '../stores/labStore'

interface TourStep {
  /** data-testid of the element to point at; null centres the card on the page. */
  target: string | null
  title: string
  body: string
  /** Moves on by itself once the clock has stepped (the reader did what the step asks). */
  advanceOnStep?: boolean
}

const STEPS: TourStep[] = [
  {
    target: 'program-chooser',
    title: 'Choose a program',
    body: 'Click one, then change its numbers if you like. Or start your own.',
  },
  {
    target: 'code-editor',
    title: 'Read or change the code',
    body: 'The numbers on the left are memory addresses. Mistakes are marked as you type.',
  },
  {
    target: 'btn-primary',
    title: 'Run one clock cycle',
    body: 'Green is always the next thing to click. The title says what this cycle is for. Press Next cycle and watch the value travel from orange (sends) to blue (stores).',
    advanceOnStep: true,
  },
  {
    target: 'cycle-track',
    title: 'Follow the states',
    body: 'States a, b and c fetch a command. The others carry it out: two for LDA, three for ADD, one for OUT. Click a finished state to see it again.',
  },
]

interface Box { top: number; left: number; width: number; height: number }
const PAD = 6
const CARD_W = 340

function measure(target: string | null): Box | null {
  if (!target) return null
  const el = document.querySelector(`[data-testid="${target}"]`)
  if (!el) return null
  const r = el.getBoundingClientRect()
  if (r.width === 0 && r.height === 0) return null
  // Clip to the viewport so a large target (the circuit) still leaves room for the card.
  const top = Math.max(r.top, 4)
  const left = Math.max(r.left, 4)
  const bottom = Math.min(r.bottom, window.innerHeight - 4)
  const right = Math.min(r.right, window.innerWidth - 4)
  return { top: top - PAD, left: left - PAD, width: right - left + 2 * PAD, height: bottom - top + 2 * PAD }
}

/** Where the card goes: below, above, right or left of the target, whichever fits; inside it as a last resort. */
function place(box: Box, cardH: number): { top: number; left: number } {
  const vw = window.innerWidth
  const vh = window.innerHeight
  const gap = 12
  const clampX = (x: number) => Math.min(Math.max(x, 12), vw - CARD_W - 12)
  const clampY = (y: number) => Math.min(Math.max(y, 12), vh - cardH - 12)
  if (box.top + box.height + gap + cardH < vh) return { top: box.top + box.height + gap, left: clampX(box.left) }
  if (box.top - gap - cardH > 0) return { top: box.top - gap - cardH, left: clampX(box.left) }
  if (box.left + box.width + gap + CARD_W < vw) return { top: clampY(box.top), left: box.left + box.width + gap }
  if (box.left - gap - CARD_W > 0) return { top: clampY(box.top), left: box.left - gap - CARD_W }
  return { top: clampY(box.top + 24), left: clampX(box.left + 24) }
}

/** A short introduction, opened from Help, that points at the few things a newcomer needs. */
export function Tour() {
  const step = useLab((s) => s.tourStep)
  const setStep = useLab((s) => s.setTourStep)
  const layout = useLab((s) => s.layout)
  const setLayout = useLab((s) => s.setLayout)
  const cycle = useLab((s) => s.cpu.cycle)
  const [box, setBox] = useState<Box | null>(null)
  const [cardH, setCardH] = useState(180)
  const cardRef = useRef<HTMLDivElement>(null)
  const startCycle = useRef(cycle)
  const current = step === null ? null : STEPS[step]

  // The tour describes the guided view.
  useEffect(() => { if (step !== null && layout !== 'guided') setLayout('guided') }, [step, layout, setLayout])

  useEffect(() => { startCycle.current = cycle }, [step])
  useEffect(() => {
    if (current?.advanceOnStep && cycle > startCycle.current) setStep(step! + 1)
  }, [cycle, current, step, setStep])

  // Follow the target while the layout moves (panels opening, window resizing).
  useEffect(() => {
    if (!current) return
    const update = () => setBox(measure(current.target))
    update()
    const id = window.setInterval(update, 250)
    window.addEventListener('resize', update)
    return () => { window.clearInterval(id); window.removeEventListener('resize', update) }
  }, [current])

  useLayoutEffect(() => { if (cardRef.current) setCardH(cardRef.current.offsetHeight) }, [step, box])

  useEffect(() => {
    if (step === null) return
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopImmediatePropagation(); setStep(null) } }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [step, setStep])

  if (step === null || !current) return null
  const last = step === STEPS.length - 1
  const pos = box ? place(box, cardH) : { top: Math.max(12, window.innerHeight / 2 - cardH / 2), left: Math.max(12, window.innerWidth / 2 - CARD_W / 2) }

  return (
    <div className="pointer-events-none fixed inset-0 z-50" data-testid="tour" data-step={step}>
      {box ? (
        <div
          className="absolute rounded-md ring-2 ring-accent transition-all duration-200"
          style={{ top: box.top, left: box.left, width: box.width, height: box.height, boxShadow: '0 0 0 9999px rgba(20, 26, 32, 0.45)' }}
        />
      ) : (
        <div className="absolute inset-0 bg-[rgba(20,26,32,0.45)]" />
      )}
      <div
        ref={cardRef} role="dialog" aria-modal="false" aria-labelledby="tour-title"
        className="pointer-events-auto absolute rounded-md border border-rule bg-panel p-4 shadow-xl"
        style={{ top: pos.top, left: pos.left, width: CARD_W }}
      >
        <p className="text-[12px] font-medium text-ink-2">Step {step + 1} of {STEPS.length}</p>
        <h2 id="tour-title" className="mt-0.5 text-[17px] font-semibold leading-snug">{current.title}</h2>
        <p className="mt-1.5 text-[14px] leading-relaxed">{current.body}</p>
        <div className="mt-3 flex items-center gap-2">
          <button className="text-[13px] text-ink-2 underline underline-offset-2 hover:text-ink" onClick={() => setStep(null)} data-testid="tour-skip">
            Close
          </button>
          <div className="ml-auto flex gap-1.5">
            {step > 0 && <button className="btn" onClick={() => setStep(step - 1)} data-testid="tour-back">Back</button>}
            <button className="btn btn-primary" onClick={() => setStep(last ? null : step + 1)} data-testid="tour-next" autoFocus>
              {last ? 'Done' : 'Next'}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
