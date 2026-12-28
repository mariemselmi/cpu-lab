import { useEffect, useRef, useState } from 'react'
import { LAB_COMMANDS } from '../../content/commands'
import { LAB_INSTRUCTIONS, programEnded } from '../../content/course'
import { GROUPS, LESSONS, outcome, sourceOf, valuesOf, type Lesson } from '../../content/lessons'
import { TASKS, finishedTasks } from '../../content/tasks'
import { useView } from '../../hooks/useView'
import { useLab } from '../../stores/labStore'
import { CodeEditor } from './CodeEditor'
import { getDraft, saveDraft } from './drafts'
import { Exercise, LineByLine, OwnIdea } from './OwnProgram'
import { openById, originalOf, solutionTask } from './programs'
import { SolutionNote } from './Solution'
import { useProgram } from './useProgram'

function ProgramPicker() {
  const programId = useLab(s => s.programId)
  const solved = solutionTask(programId)
  return (
        <select className="field program-select" aria-label="Program" data-testid="program-select"
          value={programId} onChange={e => openById(e.target.value)}>
          {GROUPS.map(g => <optgroup key={g} label={g}>{LESSONS.filter(l => l.group === g).map(l => <option key={l.id} value={l.id}>{l.name}</option>)}</optgroup>)}
          <optgroup label="Exercises">
            {TASKS.map((t, i) => <option key={t.id} value={t.id}>{i + 1}. {t.name}{finishedTasks().includes(t.id) ? ' ✓' : ''}</option>)}
            <option value="mine">My own idea{getDraft('mine') ? ' (saved)' : ''}</option>
          </optgroup>
          {solved && <option disabled value={programId}>Solution: {solved.name}</option>}
        </select>
  )
}

const operations: Record<string, string> = {
  LDA: 'Memory → A', ADD: 'A + memory → A', OUT: 'A → display',
  SUB: 'A − memory → A', STA: 'A → memory',
  LDI: 'Number → A', JMP: 'Address → PC',
}

export function ProgramPane() {
  const source = useLab((s) => s.source)
  const programId = useLab((s) => s.programId)
  const { asm, activeLine, dataLine, address, dirty } = useProgram()
  const { state } = useView()
  const opcode = (state.microstep < 2 ? state.ram[address] : state.ir) >> 4
  const input = useRef<HTMLTextAreaElement>(null)
  const original = originalOf(programId)
  const lesson = LESSONS.find((l) => l.id === programId)
  const task = TASKS.find((t) => t.id === programId)
  const solved = solutionTask(programId)

  // Reopen the user's own version of the program that is on screen.
  useEffect(() => {
    const lab = useLab.getState()
    const draft = getDraft(lab.programId)
    if (draft !== null && lab.source === originalOf(lab.programId) && draft !== lab.source) openById(lab.programId)
  }, [])

  // An exercise starts with the cursor on the first empty line.
  useEffect(() => {
    if (!task || !input.current) return
    input.current.focus({ preventScroll: true })
    input.current.setSelectionRange(0, 0)
  }, [task])

  const edit = (text: string) => {
    const lab = useLab.getState()
    lab.setSource(text)
    // The circuit follows the code: a program without mistakes is loaded as it is typed.
    lab.assembleAndLoad()
    if (original !== null && !solved) saveDraft(programId, text === original ? null : text)
  }

  return (
    <div className="program-stack flex min-h-full flex-col gap-3 p-4" data-testid="section-program">
      <div className="program-actions" data-testid="program-chooser">
        <ProgramPicker />
        <button className="link" data-testid="write-code" onClick={() => {
          if (programId !== 'mine') openById('mine')
          requestAnimationFrame(() => { input.current?.focus() })
        }}>Write my own</button>
      </div>
      <section aria-label="Program inputs">
        {lesson ? <Goal key={lesson.id} lesson={lesson} source={source} /> : task ? <Exercise key={task.id} task={task} /> : solved ? <SolutionNote task={solved} /> : <OwnIdea />}
        {lesson && <Result lesson={lesson} source={source} />}
      </section>

      <section className="flex flex-col" aria-labelledby="edit-title">
        <div className="mb-2 flex items-center gap-3">
          <h2 id="edit-title">{lesson || solved ? 'Code' : 'Your code'}</h2>
          {original !== null && source !== original && (
            <button className="link ml-auto" onClick={() => { saveDraft(programId, null); openById(programId) }} data-testid="btn-restore">{lesson || solved ? 'Restore original' : 'Clear'}</button>
          )}
        </div>
        <div className="flex min-h-[160px] flex-1" data-testid="code-editor">
          <CodeEditor
            source={source} onChange={edit} inputRef={input}
            onSubmit={() => useLab.getState().assembleAndLoad()}
            addresses={new Map(asm.listing.map((l) => [l.line, l.address]))}
            errorLines={new Set(asm.errors.map((e) => e.line))}
            activeLine={activeLine} dataLine={dataLine}
          />
        </div>
        {!asm.ok && <p role="alert" className="mt-2 text-fault" data-testid="asm-errors">Line {asm.errors[0].line}: {asm.errors[0].message.replace(' (extended instructions require extended mode)', '')}</p>}

        <p className="mt-1 text-[13px] text-ink-2">The numbers on the left are memory addresses.</p>
      </section>
      {(!lesson || !valuesOf(lesson, source)) && <LineByLine title={solved ? 'What the program does' : 'What your program does'} />}
      <p className="-mb-1 text-[13px] text-ink-2">Point at a command to see what it is for.</p>
      <table className="opcode-key" data-testid="opcode-key">
        <thead><tr><th>Code</th><th>Opcode</th><th>Operation</th></tr></thead>
        <tbody>{LAB_INSTRUCTIONS.map((def, i) => (
          <tr key={def.mnemonic} tabIndex={0} className="cmd" data-up={i > 3 ? '1' : undefined} data-testid={`cmd-${def.mnemonic}`} aria-current={!dirty && activeLine && def.opcode === opcode ? 'true' : undefined}>
            <th>{def.mnemonic}{def.operand === 'none' ? '' : def.operand === 'immediate' ? ' number' : ' address'}</th>
            <td className="mono">{def.opcode.toString(2).padStart(4, '0')}</td>
            <td>{operations[def.mnemonic]}<Tip mnemonic={def.mnemonic} /></td>
          </tr>
        ))}</tbody>
      </table>
      <p className="text-[13px] text-ink-2">Addresses and LDI numbers: 0 to 15</p>
    </div>
  )
}

/** What a command is for, shown when its row is pointed at, focused or tapped. */
function Tip({ mnemonic }: { mnemonic: string }) {
  const c = LAB_COMMANDS.find((x) => x.mnemonic === mnemonic)!
  return <span role="tooltip" className="cmd-tip" data-testid={`tip-${mnemonic}`}><b>{mnemonic}</b> {c.use} <i>{c.example}</i></span>
}

/** Once the program is over: what came out, and why when it is not the answer one expects. */
function Result({ lesson, source }: { lesson: Lesson | undefined; source: string }) {
  const cpu = useLab((s) => s.cpu)
  const over = useLab((s) => s.inspectIndex === null && s.source === s.loadedSource && programEnded(s.cpu, s.cellKinds))
  const shown = useLab((s) => s.history.some((h) => h.evaluation.loads.some((l) => l.signal === 'OI')))
  if (!over) return null
  const values = lesson ? valuesOf(lesson, source) : null
  const text = !shown ? 'No OUT in this program, so the display did not change.'
    : (lesson && values && outcome(lesson, values, cpu.out)) ?? `The display shows ${cpu.out}.`
  return <p className="result" role="status" data-testid="result">{text}</p>
}

/** What the program is for, with its numbers in boxes. A new number rewrites the code and starts it over. */
function Goal({ lesson, source }: { lesson: Lesson; source: string }) {
  const values = valuesOf(lesson, source)
  const [typing, setTyping] = useState<{ i: number; text: string } | null>(null)
  if (!values) return <p className="mt-3 text-[14px]" data-testid="goal">Custom code</p>

  const accept = (i: number, text: string) => {
    const { min, max } = lesson.fields[i]
    return /^\d+$/.test(text) && Number(text) >= min && Number(text) <= max
  }
  const type = (i: number, text: string) => {
    setTyping({ i, text })
    if (!accept(i, text)) return
    const next = sourceOf(lesson, values.map((v, k) => k === i ? Number(text) : v))
    if (next === source) return
    saveDraft(lesson.id, next === sourceOf(lesson) ? null : next)
    useLab.getState().openProgram({ id: lesson.id, name: lesson.name, source: next })
  }
  const wrong = typing && !accept(typing.i, typing.text) ? lesson.fields[typing.i] : null
  return (
    <div className="goal" data-testid="goal">
      <p className="mb-1.5 text-[14px]" data-testid="about">{lesson.description}</p>
      <p className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-[16px] font-semibold">
        {lesson.words.map((word, i) => (
          <span key={i} className="contents">
            {word}
            {i < lesson.fields.length && (
              <input className={`field mono h-[30px] w-14 text-center text-[16px] ${wrong && typing!.i === i ? 'border-fault' : ''}`} inputMode="numeric" aria-label={lesson.fields[i].label} aria-invalid={wrong !== null && typing!.i === i}
                value={typing?.i === i ? typing.text : values[i]} onChange={(e) => type(i, e.target.value.trim())} onBlur={() => setTyping(null)} data-testid={`value-${i}`} />
            )}
          </span>
        ))}
      </p>
      {wrong
        ? <p className="mt-1.5 text-[14px] text-fault" role="alert" data-testid="value-error">Type a number from {wrong.min} to {wrong.max}.{wrong.max < 100 ? ' More would not fit in memory.' : ''}</p>
        : <p className="mt-1.5 text-[14px]" data-testid="goal-how">{lesson.how(values)}</p>}
    </div>
  )
}
