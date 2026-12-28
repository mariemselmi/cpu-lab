import { programEnded } from '../../content/course'
import { commandPurpose, guideStep } from '../../content/guide'
import { LESSONS, valuesOf } from '../../content/lessons'
import { explainStep } from '../../content/why'
import { disassemble } from '../../cpu/instructionSet'
import { useView } from '../../hooks/useView'
import { useLab } from '../../stores/labStore'
import { describeDone, describeNext } from './narrate'
import { SpeedSelect } from './PlayControls'
import { useProgram } from './useProgram'

/** The guide: what the program is doing, what this cycle is for, and the buttons that make it happen. */
export function Dock() {
  const lab = useLab()
  const view = useView()
  const { asm, dirty, address } = useProgram()
  const { state, ev } = view
  const last = lab.history[lab.history.length - 1]
  const high = state.clk === 1
  const moving = lab.transfer !== null

  const commands = asm.listing.filter((l) => l.kind === 'instruction')
  const lesson = LESSONS.find((l) => l.id === lab.programId)
  const values = lesson ? valuesOf(lesson, lab.source) : null
  /** While a value is being stored, the cycle on show is the one that stored it. */
  const shown = high && view.live && last ? last.before : state
  const word = high && view.live && last ? last.evaluation.word : ev.word

  const step = () => guideStep(shown, word, lab.config) ?? { title: explainStep(state, ev, view.manual).title, text: describeNext(view, lab.config) }

  /** The end of the program: the answer to what was asked, when it is known. */
  const conclusion = () => {
    const cycles = `It took ${state.cycle} clock cycles.`
    if (!commands.some((l) => asm.image[l.address] >> 4 === 2)) return { title: 'The program never uses OUT.', text: `So the display still shows ${state.out}. Add OUT to show register A.` }
    if (!lesson || !values) return { title: `The display shows ${state.out}.`, text: cycles }
    const answer = lesson.answer(values)
    return answer > 255
      ? { title: `${lesson.question(values)} = ${answer} does not fit.`, text: `The display shows ${state.out}. Eight bits can hold 255 at most, so counting starts again from 0. ${cycles}` }
      : { title: `${lesson.question(values)} = ${answer}`, text: `The display shows ${state.out}. ${cycles} Try other numbers on the left.` }
  }

  let title: string
  let heading = ''
  let text: string
  let tone = 'border-l-accent bg-white'
  let primary = { label: 'Next cycle', key: 'C', run: lab.clockStep, disabled: false }
  /** Stepping and playing make sense only when the program on screen is the one in memory. */
  let blocked = false
  const over = programEnded(state, lab.cellKinds)

  if (!asm.ok) {
    title = 'The program has a mistake.'
    text = `Fix line ${asm.errors[0].line} on the left, then load the program.`
    tone = 'border-l-fault bg-fault-bg'
    primary = { label: 'Load program', key: 'Ctrl Enter', run: () => lab.assembleAndLoad(), disabled: true }
    blocked = true
  } else if (dirty) {
    title = 'You changed the program.'
    text = 'Load it into memory to run it from the start.'
    primary = { label: 'Load program', key: 'Ctrl Enter', run: () => lab.assembleAndLoad(), disabled: false }
    blocked = true
  } else if (!asm.listing.some((l) => l.kind === 'instruction')) {
    title = 'No commands yet.'
    text = 'Type a command in the code on the left.'
    primary = { ...primary, disabled: true }
    blocked = true
  } else if (!view.live) {
    heading = `Looking back at cycle ${state.cycle + 1}`
    ;({ title, text } = step())
    tone = 'border-l-[#8a6d1f] bg-[#fdf8e8]'
    primary = { label: 'Return to now', key: 'Esc', run: () => lab.inspect(null), disabled: false }
    blocked = true
  } else if (over) {
    heading = 'The program is finished'
    ;({ title, text } = conclusion())
    tone = 'border-l-go bg-go-bg'
    primary = { label: 'Start again', key: 'R', run: () => lab.assembleAndLoad(), disabled: false }
    blocked = true
  } else if (ev.faults.length > 0 && !high) {
    title = ev.faults[0].message
    text = ev.faults[0].detail
    tone = 'border-l-fault bg-fault-bg'
  } else if (high && last) {
    heading = `Cycle ${last.before.cycle + 1}: stored`
    title = step().title
    text = `Done. ${describeDone(last, lab.config)}`
  } else {
    heading = moving ? `Cycle ${state.cycle + 1}: moving` : state.cycle === 0 ? 'Ready to start' : `Next, cycle ${state.cycle + 1}`
    ;({ title, text } = step())
  }
  const start = state.cycle === 0 && !moving && !lab.running && !blocked
  // Looking back or finished: only going back a cycle still applies.
  const showDone = view.live && !dirty && asm.ok && !high && last !== undefined && !lab.running && !over

  const index = commands.findIndex((l) => l.address === address)
  const command = over || dirty || index < 0 ? null : state.ram[address]
  const progress = lesson && values ? lesson.progress?.(index, values) : null

  return (
    <section className={`flex-none rounded-md border border-l-4 border-rule-soft ${tone}`} aria-label="Guide" data-testid="dock">
      <div className="min-h-[88px] px-4 pb-2 pt-2" data-testid="narration">
        <p className="flex flex-wrap items-baseline gap-x-4 text-[14px]">
          {command !== null && (
            <span data-testid="guide-command">
              <span className="text-ink-2">Command {index + 1} of {commands.length}</span>{' '}
              <span className="mono mx-1 rounded bg-select px-1.5 py-0.5 font-medium text-accent-dark">{disassemble(command, lab.config)}</span>{' '}
              {commandPurpose(command, shown.a, state)}{progress ? ` ${progress}` : ''}
            </span>
          )}
          <span className="ml-auto flex flex-wrap gap-x-3 text-[13px] text-ink-2">
            {showDone && <span className="text-[#174f83]" data-testid="dock-done">✓ Cycle {last.before.cycle + 1}: {describeDone(last, lab.config)}</span>}
            {heading && <span data-testid="dock-heading">{heading}</span>}
          </span>
        </p>
        <h2 className="mt-0.5 text-[21px] font-semibold leading-snug" data-testid="guide-title">{title}</h2>
        <p className="text-[16px] leading-snug" data-testid="dock-text">{text}</p>
      </div>
      <div className="flex flex-wrap items-center gap-2 border-t border-rule-soft px-4 py-2 short:py-1.5" role="toolbar" aria-label="Clock controls">
        <span className="mr-1 flex items-center gap-2 text-[15px] font-semibold"><span className="badge">3</span>Run</span>
        <button className={`btn btn-primary btn-lg min-w-[168px] justify-center ${start ? 'btn-attn' : ''}`} onClick={primary.run} disabled={primary.disabled || (lab.running && !blocked)} data-testid="btn-primary">
          {primary.label} <span className="kbd">{primary.key}</span>
        </button>
        {lab.running
          ? <button className="btn btn-lg btn-play" onClick={lab.pause} title="Pause (Space)" data-testid="btn-pause"><span aria-hidden="true">❚❚</span> Pause</button>
          : <button className="btn btn-lg btn-play" onClick={lab.run} disabled={blocked} title="Run cycle after cycle (Space)" data-testid="btn-run"><span aria-hidden="true">▶</span> Play</button>}
        <SpeedSelect />
        {!lab.animate && <button className="link ml-1" onClick={() => lab.setAnimate(true)} data-testid="btn-animate">Show values moving</button>}
        <span className="ml-auto flex items-center gap-2">
          <button className="btn btn-lg btn-quiet" onClick={lab.stepBack} disabled={lab.history.length === 0 || dirty || !view.live} title="Undo one cycle (B)" data-testid="btn-step-back">Back one</button>
          {!(over && view.live && !dirty) && <button className="btn btn-lg btn-quiet" onClick={() => lab.assembleAndLoad()} disabled={lab.history.length === 0 || !asm.ok} title="Start the program over (R)" data-testid="btn-reset">Restart</button>}
        </span>
      </div>
    </section>
  )
}
