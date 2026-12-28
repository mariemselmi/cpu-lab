import { useEffect, useRef, useState } from 'react'
import { Caption } from '../components/learn/Caption'
import { CodeEditor } from '../components/learn/CodeEditor'
import { CycleTrack } from '../components/learn/CycleTrack'
import { FlowView } from '../components/learn/FlowView'
import { PartCard } from '../components/learn/PartCard'
import { PlayControls } from '../components/learn/PlayControls'
import { useProgram } from '../components/learn/useProgram'
import { programEnded } from '../content/course'
import { SIG, type SignalName } from '../cpu/types'
import { useBorrowedMachine } from '../hooks/useBorrowedMachine'
import { navigate } from '../hooks/useHashRoute'
import { useView } from '../hooks/useView'
import { useLab } from '../stores/labStore'
import {
  EXERCISES, PART_OF, markFinished,
  type Exercise, type MoveStep, type PickStep, type PulseStep, type RunStep, type ShowStep,
} from './exercises'

const wordOf = (signals: SignalName[]) => signals.reduce((w, s) => w | SIG[s], 0)

function begin(ex: Exercise) {
  const lab = useLab.getState()
  lab.select(null)
  lab.applySetup(ex.setup)
  lab.setFrequency(0.5)
}

/** One exercise. On the left, the one thing to do now, in a green box; on the right, the CPU to watch. */
export function ExercisePlayer({ exercise: ex }: { exercise: Exercise }) {
  const ready = useBorrowedMachine(ex.id, () => begin(ex))
  const lab = useLab()
  const view = useView()
  const [step, setStep] = useState(0)
  const number = EXERCISES.indexOf(ex) + 1
  const next = EXERCISES[number]
  const finished = step >= ex.steps.length
  const now = finished ? null : ex.steps[step]
  const code = ex.setup.controlMode === 'auto'

  const advance = () => {
    const l = useLab.getState()
    l.pause()
    if (l.controlMode === 'manual') l.setManualWord(0)
    if (step + 1 >= ex.steps.length) markFinished(ex.id)
    setStep(step + 1)
  }
  const restart = () => { begin(ex); setStep(0) }

  // Changing the code and playing are judged by looking at the machine.
  const met = ready && now !== null && (now.kind === 'edit' ? now.ok(lab)
    : now.kind === 'pick' ? !lab.source.includes(now.note) && lab.asmErrors.length === 0
    : now.kind === 'run' ? lab.cpu.clk === 0 && lab.source === lab.loadedSource && lab.history.length > 0 && now.until(lab) : false)
  useEffect(() => { if (met) advance() }, [met])

  return (
    <div className="learn exercise flex min-h-0 flex-1 flex-col overflow-y-auto lg:flex-row lg:overflow-hidden" data-testid="exercise-player">
      <aside className="flex flex-none flex-col gap-3 border-b border-rule-soft bg-panel p-4 lg:w-[380px] lg:overflow-y-auto lg:border-b-0 lg:border-r" aria-label="Exercise">
        <div>
          <button className="link" onClick={() => navigate('exercises')} data-testid="btn-all-exercises">← All exercises</button>
          <h2 className="mt-1.5 text-[20px] font-semibold leading-tight">{number}. {ex.title}</h2>
          <p className="mt-1 text-[15px]" data-testid="exercise-goal">{ex.goal}</p>
        </div>

        {step > 0 && (
          <ul className="flex flex-col gap-1.5 text-[14px]" data-testid="exercise-done">
            {ex.steps.slice(0, step).map((s) => (
              <li key={s.task} className="flex gap-2"><span aria-hidden="true" className="font-semibold text-go">✓</span>{s.done}</li>
            ))}
          </ul>
        )}

        {now && ready && (
          <section key={step} className="rounded-lg border-2 border-go bg-go-bg p-4" aria-label="Do this now" data-testid="now" data-step={step + 1} data-kind={now.kind}>
            <p className="text-[13px] font-medium text-go-dark">Step {step + 1} of {ex.steps.length}</p>
            <p className="text-[18px] font-semibold leading-snug" role="status" data-testid="do-now">{now.task}</p>
            <p className="mb-3 mt-1 text-[14px]">{now.why}</p>
            {now.kind === 'move' && <Move step={now} exercise={ex} onDone={advance} />}
            {now.kind === 'pulse' && <Pulse step={now} onDone={advance} />}
            {now.kind === 'pick' && <Pick step={now} />}
            {now.kind === 'run' && <Run step={now} onRestart={restart} />}
            {now.kind === 'show' && <Show step={now} onDone={advance} />}
            {now.kind === 'edit' && <p className="text-[14px] font-medium text-go-dark"><span aria-hidden="true">↓</span> The code is below</p>}
          </section>
        )}

        {finished && (
          <section className="rounded-lg border-2 border-go bg-go-bg p-4" role="status" data-testid="exercise-finished">
            <p className="text-[18px] font-semibold text-go-dark">Well done</p>
            <p className="mt-1 text-[15px]">{ex.learned}</p>
            <button className="btn btn-primary btn-lg btn-attn mt-3 w-full justify-center" onClick={() => navigate('exercises', next?.id)} data-testid="btn-next-exercise">
              {next ? 'Next exercise' : 'Back to all exercises'}
            </button>
          </section>
        )}

        {code && ready && <ExerciseCode glow={now?.kind === 'edit'} />}
        {step > 0 && <button className="link self-start" onClick={restart} data-testid="btn-restart-exercise">Start this exercise over</button>}
      </aside>

      <main className="flex min-w-0 flex-1 flex-col gap-3 p-4 short:gap-2 short:py-2.5">
        {code && ready && <CycleTrack />}
        <div className="relative min-h-[240px] flex-1 max-lg:h-[360px] max-lg:flex-none max-lg:overflow-x-auto">
          <div className="relative h-full max-lg:min-w-[780px]">{ready && <FlowView view={view} />}</div>
          {lab.selected && <PartCard circuit="diagram" />}
        </div>
        {ready && !(finished && !code) && <Caption waiting={now?.kind === 'pulse' ? 'Click the green button on the left.' : !code ? (lab.ev.signals.length < 2 ? 'Choose on the left who sends and who stores.' : 'Now click "Move the value".')
          : now?.kind === 'pick' ? 'Choose a command on the left.' : now?.kind === 'edit' ? 'Change the code on the left.' : 'Click Play on the left.'} />}
      </main>
    </div>
  )
}

/** 1 who sends, 2 who stores, 3 move. Only a right pick is taken; a wrong one says what to look for. */
function Move({ step, exercise, onDone }: { step: MoveStep; exercise: Exercise; onDone: () => void }) {
  const lab = useLab()
  const [from, setFrom] = useState<SignalName | null>(null)
  const [to, setTo] = useState<SignalName | null>(null)
  const [wrong, setWrong] = useState<string | null>(null)
  const [moving, setMoving] = useState(false)
  const at = from === null ? 1 : to === null ? 2 : 3

  // The last falling edge ends the move.
  const over = moving && lab.cpu.clk === 0 && lab.transfer === null && lab.lastEdge !== null
  useEffect(() => { if (over) onDone() }, [over])

  const pick = (signal: SignalName, side: 'from' | 'to') => {
    if (signal !== step[side]) {
      setWrong(side === 'from' ? `Not ${PART_OF[signal]}. ${PART_OF[step.from]} has to send.` : `Not ${PART_OF[signal]}. ${PART_OF[step.to]} has to store.`)
      return
    }
    setWrong(null)
    if (side === 'from') setFrom(signal)
    else setTo(signal)
    const chosen = [side === 'from' ? signal : from, side === 'to' ? signal : to].filter((x): x is SignalName => x !== null)
    lab.setManualWord(wordOf(chosen))
  }
  const go = () => {
    lab.setManualWord(wordOf([step.from, step.to]))
    lab.clockStep()
    setMoving(true)
  }
  const column = (n: 1 | 2, title: string, side: 'from' | 'to', signals: SignalName[], chosen: SignalName | null) => (
    <div role="group" aria-label={title} className={`rounded-md border-2 bg-white p-2 ${at === n ? 'btn-attn border-go' : 'border-transparent'}`} data-testid={`pick-${side}`} data-now={at === n ? '1' : '0'}>
      <p className={`mb-1.5 text-[14px] font-semibold ${side === 'from' ? 'text-src' : 'text-dst'}`}>{n}. {title}</p>
      <div className="flex flex-col gap-1.5">
        {signals.map((s) => {
          const on = s === chosen
          const color = side === 'from'
            ? on ? 'border-src bg-src text-white' : 'border-[#e3b9a6] bg-[#fdf4f0] hover:bg-[#fae6dd]'
            : on ? 'border-dst bg-dst text-white' : 'border-[#a9c6e0] bg-[#f1f7fc] hover:bg-[#deecf8]'
          return (
            <button key={s} onClick={() => pick(s, side)} disabled={moving} aria-pressed={on} data-testid={`${side}-${s}`}
              className={`flex cursor-pointer items-baseline justify-between gap-1 rounded-md border-2 px-2 py-1.5 text-left text-[14px] font-medium ${color}`}>
              {PART_OF[s]}<span className="mono text-[12px] font-normal">{s}</span>
            </button>
          )
        })}
      </div>
    </div>
  )
  return (
    <>
      <div className="grid grid-cols-2 gap-2">
        {column(1, 'Who sends?', 'from', exercise.senders ?? [], from)}
        {column(2, 'Who stores?', 'to', exercise.receivers ?? [], to)}
      </div>
      {wrong && <p className="mt-2 rounded-md bg-fault-bg px-3 py-2 text-[14px] text-fault" role="alert" data-testid="wrong">{wrong}</p>}
      <button className={`btn btn-primary btn-lg mt-2 w-full justify-center ${at === 3 && !moving ? 'btn-attn' : ''}`} onClick={go} disabled={at < 3 || moving} data-testid="btn-move">
        {moving ? 'Watch it move' : '3. Move the value'}
      </button>
    </>
  )
}

/** One clock cycle with the given signals on. */
function Pulse({ step, onDone }: { step: PulseStep; onDone: () => void }) {
  const lab = useLab()
  const [going, setGoing] = useState(false)
  const over = going && lab.cpu.clk === 0 && lab.transfer === null && lab.lastEdge !== null
  useEffect(() => { if (over) onDone() }, [over])
  const go = () => { lab.setManualWord(wordOf(step.signals)); lab.clockStep(); setGoing(true) }
  return <button className={`btn btn-primary btn-lg w-full justify-center ${going ? '' : 'btn-attn'}`} onClick={go} disabled={going} data-testid="btn-pulse">{going ? 'Watch the program counter' : step.button}</button>
}

function Pick({ step }: { step: PickStep }) {
  const [tried, setTried] = useState<string[]>([])
  const wrong = step.options.find((o) => o.code === tried[tried.length - 1])?.wrong
  const choose = (o: PickStep['options'][number]) => {
    if (o.wrong) { setTried([...tried, o.code]); return }
    const lab = useLab.getState()
    lab.setSource(lab.source.replace(step.note, o.code))
    useLab.getState().assembleAndLoad()
  }
  return (
    <>
      <div className="grid grid-cols-3 gap-2">
        {step.options.map((o) => (
          <button key={o.code} onClick={() => choose(o)} disabled={tried.includes(o.code)}
            className="mono h-11 cursor-pointer rounded-md border-2 border-go bg-white text-[15px] font-medium text-go-dark hover:bg-go hover:text-white disabled:cursor-default disabled:border-rule disabled:bg-[#eceeed] disabled:text-ink-2 disabled:line-through" data-testid={`option-${o.code.replace(/\W+/g, '-')}`}>{o.label ?? o.code}</button>
        ))}
      </div>
      {wrong && <p className="mt-2 rounded-md bg-fault-bg px-3 py-2 text-[14px] text-fault" role="alert" data-testid="wrong">{wrong}</p>}
    </>
  )
}

function Run({ step, onRestart }: { step: RunStep; onRestart: () => void }) {
  const lab = useLab()
  const bad = lab.asmErrors[0]
  const missed = lab.history.length > 0 && lab.source === lab.loadedSource && programEnded(lab.cpu, lab.cellKinds) && !step.until(lab)
  return (
    <>
      <PlayControls disabled={bad !== undefined} />
      {(bad || missed) && (
        <p className="mt-2 rounded-md bg-fault-bg px-3 py-2 text-[14px] text-fault" role="alert" data-testid="wrong">
          {bad ? `Line ${bad.line} of the code has a mistake.` : step.wrong(lab)}{' '}
          <button className="link" onClick={onRestart}>Start over</button>
        </p>
      )}
    </>
  )
}

function Show({ step, onDone }: { step: ShowStep; onDone: () => void }) {
  const [shown, setShown] = useState(false)
  if (shown) {
    return (
      <>
        <p className="mb-2 text-[15px] font-medium">The bus turned red. Read why under the picture.</p>
        <button className="btn btn-primary btn-lg btn-attn w-full justify-center" onClick={onDone} data-testid="btn-continue">Continue</button>
      </>
    )
  }
  return <button className="btn btn-primary btn-lg btn-attn w-full justify-center" onClick={() => { useLab.getState().setManualWord(wordOf(step.signals)); setShown(true) }} data-testid="btn-show">{step.button}</button>
}

function ExerciseCode({ glow }: { glow: boolean }) {
  const source = useLab((s) => s.source)
  const { asm, activeLine, dataLine } = useProgram()
  const input = useRef<HTMLTextAreaElement>(null)
  return (
    <div>
      <h3 className="mb-1.5 text-[14px] font-semibold">Code</h3>
      <div className={`flex rounded-md ${glow ? 'btn-attn outline-3 outline-go' : ''}`} style={{ height: Math.min(312, Math.max(140, source.split('\n').length * 22 + 20)) }} data-testid="code-editor">
        <CodeEditor
          source={source} onChange={(text) => useLab.getState().setSource(text)} inputRef={input}
          onSubmit={() => useLab.getState().assembleAndLoad()}
          addresses={new Map(asm.listing.map((l) => [l.line, l.address]))}
          errorLines={new Set(asm.errors.map((e) => e.line))}
          activeLine={activeLine} dataLine={dataLine}
        />
      </div>
      {!asm.ok && <p className="mt-2 text-[13px] text-fault" role="status" data-testid="asm-errors">Line {asm.errors[0].line}: {asm.errors[0].message}</p>}
    </div>
  )
}
