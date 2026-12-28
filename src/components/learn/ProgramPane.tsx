import { useEffect, useRef, useState } from 'react'
import { PROGRAMS as COURSE_PROGRAMS } from '../../content/course'
import { navigate } from '../../hooks/useHashRoute'
import { LESSONS, sourceOf, valuesOf, type Lesson } from '../../content/lessons'
import { parseByte } from '../../cpu/memory'
import { useLab } from '../../stores/labStore'
import { CodeEditor } from './CodeEditor'
import { checkProgram, type CheckResult } from './checkProgram'
import { getDraft, saveDraft } from './drafts'
import { useProgram } from './useProgram'

const STARTER = `LDA 14    ; number at address 14 in A
OUT       ; show A

14: 5
`

const originalOf = (id: string) => COURSE_PROGRAMS.find((p) => p.id === id)?.source ?? (id === 'mine' ? STARTER : null)

function openById(id: string) {
  const example = COURSE_PROGRAMS.find((p) => p.id === id)
  useLab.getState().openProgram({ id, name: example?.name ?? 'My program', source: getDraft(id) ?? originalOf(id)! })
}

/** Left side of the simple page: choose a program, read or change it, check its answer. */
export function ProgramPane() {
  const source = useLab((s) => s.source)
  const programId = useLab((s) => s.programId)
  const { asm, activeLine, dataLine } = useProgram()
  const [help, setHelp] = useState(false)
  const input = useRef<HTMLTextAreaElement>(null)
  const original = originalOf(programId)
  const example = COURSE_PROGRAMS.find((p) => p.id === programId)
  const lesson = LESSONS.find((l) => l.id === programId)

  // Reopen the user's own version of the program that is on screen.
  useEffect(() => {
    const lab = useLab.getState()
    const draft = getDraft(lab.programId)
    if (draft !== null && lab.source === originalOf(lab.programId) && draft !== lab.source) openById(lab.programId)
  }, [])

  const edit = (text: string) => {
    useLab.getState().setSource(text)
    if (original !== null) saveDraft(programId, text === original ? null : text)
  }

  /** Add a command on its own line after the cursor. */
  const insert = (command: string) => {
    const at = input.current?.selectionEnd ?? source.length
    const end = source.indexOf('\n', at)
    const pos = end === -1 ? source.length : end
    const line = command
    const text = source.trim() === '' ? line : `${source.slice(0, pos)}\n${line}${source.slice(pos)}`
    edit(text)
    const caret = source.trim() === '' ? line.length : pos + 1 + line.length
    requestAnimationFrame(() => { input.current?.focus(); input.current?.setSelectionRange(caret, caret) })
  }

  const chip = (id: string, label: string, title: string, active: boolean, run: () => void) => (
    <button
      key={id} onClick={run} aria-pressed={active} title={title} data-testid={`example-${id}`}
      className={`h-8 truncate rounded-md border px-1.5 text-[13px] ${active ? 'border-accent bg-accent font-medium text-white' : 'border-[#b9d2de] bg-[#edf5f9] text-accent-dark hover:border-accent hover:bg-select'}`}
    >
      {label}
    </button>
  )

  return (
    <div className="flex min-h-full flex-col gap-4 p-4" data-testid="section-program">
      <section aria-labelledby="choose-title" data-testid="program-chooser">
        <h2 id="choose-title" className="mb-2 flex items-center gap-2 text-[15px] font-semibold"><span className="badge">1</span>Program</h2>
        <div className="grid grid-cols-2 gap-1.5">
          {COURSE_PROGRAMS.map((p) => chip(p.id, LESSONS.find((l) => l.id === p.id)!.short, p.description, programId === p.id, () => openById(p.id)))}
        </div>
        <div className="mt-1.5 grid">
          {chip('mine', 'My own program', 'An empty page for your own commands. It is kept in this browser.', programId === 'mine', () => openById('mine'))}
        </div>
        {lesson ? <Goal key={lesson.id} lesson={lesson} source={source} /> : <p className="mt-3 text-[14px]" data-testid="goal">Write your own commands below. LDA, ADD and OUT are all this CPU knows.</p>}
      </section>

      <section className="flex min-h-0 flex-1 flex-col" aria-labelledby="edit-title">
        <div className="mb-2 flex items-center gap-3">
          <h2 id="edit-title" className="flex items-center gap-2 text-[15px] font-semibold"><span className="badge">2</span>Code</h2>
          {example && source !== original && (
            <button className="link ml-auto" onClick={() => { saveDraft(programId, null); openById(programId) }} data-testid="btn-restore">Restore original</button>
          )}
        </div>
        <div className="flex min-h-[200px] flex-1" data-testid="code-editor">
          <CodeEditor
            source={source} onChange={edit} inputRef={input}
            onSubmit={() => useLab.getState().assembleAndLoad()}
            addresses={new Map(asm.listing.map((l) => [l.line, l.address]))}
            errorLines={new Set(asm.errors.map((e) => e.line))}
            activeLine={activeLine} dataLine={dataLine}
          />
        </div>
        <Verdict />
        <div className="mt-2 flex items-center gap-4">
          <button className="link" aria-expanded={help} onClick={() => setHelp(!help)} data-testid="btn-commands">{help ? 'Hide commands' : 'Commands'}</button>
          <Files />
        </div>
        {help && <Commands onInsert={insert} />}
        {asm.ok && <AnswerCheck />}
      </section>
    </div>
  )
}

/** What the program is for, with its numbers in boxes. A new number rewrites the code and starts it over. */
function Goal({ lesson, source }: { lesson: Lesson; source: string }) {
  const values = valuesOf(lesson, source)
  const [typing, setTyping] = useState<{ i: number; text: string } | null>(null)
  if (!values) return <p className="mt-3 text-[14px]" data-testid="goal">You changed the commands of this program, so it does what your code says. <strong className="font-semibold">Restore original</strong> brings it back.</p>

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
    <div className="mt-3 rounded-md border border-[#b9d2de] bg-white px-3 py-2.5" data-testid="goal">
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

/** Live answer to "is what I typed valid?" */
function Verdict() {
  const { asm } = useProgram()
  if (!asm.ok) {
    return (
      <div className="mt-2 rounded-md bg-fault-bg px-3 py-2 text-[13px] text-fault" role="status" data-testid="asm-errors">
        <ul>{asm.errors.map((e, i) => <li key={i}><strong className="font-semibold">Line {e.line}:</strong> {e.message}</li>)}</ul>
      </div>
    )
  }
  const code = asm.listing.filter((l) => l.kind === 'instruction')
  return (
    <div className="mt-2 text-[13px]" role="status" data-testid="asm-ok">
      {code.length === 0
        ? <p className="text-ink-2">No commands yet.</p>
        : <p className="font-medium text-[#1c6b2d]">✓ Valid, {asm.listing.length} of 16 bytes used</p>}
    </div>
  )
}

/** The instruction set as a pick list. */
function Commands({ onInsert }: { onInsert: (command: string) => void }) {
  const config = useLab((s) => s.config)
  return (
    <div className="mt-2 rounded-md border border-rule-soft bg-white" data-testid="command-list">
      <ul className="max-h-60 overflow-y-auto py-1">
        {config.instructions.map((d) => (
          <li key={d.mnemonic}>
            <button className="flex w-full gap-3 px-3 py-1 text-left text-[13px] hover:bg-select" title="Add to the program" onClick={() => onInsert(d.operand === 'none' ? d.mnemonic : `${d.mnemonic} 14`)} data-testid={`cmd-${d.mnemonic}`}>
              <span className="mono w-14 flex-none font-medium">{d.mnemonic}{d.operand === 'none' ? '' : ' a'}</span>
              <span className="text-ink-2">{d.summary}</span>
            </button>
          </li>
        ))}
      </ul>
      <p className="border-t border-rule-soft px-3 py-1.5 text-[13px] text-ink-2">
        <span className="mono text-ink">a</span> is an address, 0 to 15. <span className="mono text-ink">14: 30</span> puts 30 at address 14.
      </p>
      <p className="border-t border-rule-soft px-3 py-1.5"><button className="link" onClick={() => navigate('instructions')} data-testid="link-instructions">Open the reference</button></p>
    </div>
  )
}

/** Runs the program in the background and compares the display with the value the user expects. */
function AnswerCheck() {
  const source = useLab((s) => s.source)
  const config = useLab((s) => s.config)
  const [text, setText] = useState('')
  const [result, setResult] = useState<(CheckResult & { expected: number }) | null>(null)
  const expected = parseByte(text)
  useEffect(() => setResult(null), [source, config])

  const check = () => {
    if (expected === null) return
    const r = checkProgram(source, config, expected)
    setResult(r && { ...r, expected })
  }
  const shown = result?.outputs ?? []
  return (
    <form className="mt-3 border-t border-rule-soft pt-3" onSubmit={(e) => { e.preventDefault(); check() }}>
      <div className="flex items-center gap-2 text-[13px]">
        <label htmlFor="expected">Expected result</label>
        <input id="expected" className="field mono w-16" inputMode="numeric" placeholder="0–255" value={text} onChange={(e) => { setText(e.target.value); setResult(null) }} data-testid="check-expected" />
        <button className="btn btn-sm" disabled={expected === null} data-testid="btn-check">Check</button>
      </div>
      {result && (
        <p className={`mt-2 rounded-md px-3 py-2 text-[13px] ${result.correct ? 'bg-note-bg text-[#1c6b2d]' : 'bg-fault-bg text-fault'}`} role="status" data-testid="check-result">
          <strong className="font-semibold">{result.correct ? '✓ Correct.' : '✗ Not yet.'}</strong>{' '}
          {shown.length === 0 ? 'The program never sends anything to the display. Use OUT to show register A.'
            : result.correct ? `The display shows ${result.expected}${result.ended ? ` after ${result.cycles} cycles` : ''}.`
            : result.ended ? `You expected ${result.expected}, but the display ends on ${shown[shown.length - 1]}.`
            : `The display never shows ${result.expected}. It starts with ${shown.slice(0, 5).join(', ')}.`}
          {!result.ended && ' The program loops forever.'}
        </p>
      )}
    </form>
  )
}

/** Save and open program files, for handing work in or sharing it with a class. */
function Files() {
  const file = useRef<HTMLInputElement>(null)
  const [error, setError] = useState<string | null>(null)
  const save = () => {
    // The file holds the memory image as well as the text: bring them in line first.
    if (useLab.getState().source !== useLab.getState().loadedSource) useLab.getState().assembleAndLoad()
    const lab = useLab.getState()
    const url = URL.createObjectURL(new Blob([lab.exportProgram()], { type: 'application/json' }))
    const a = document.createElement('a')
    a.href = url
    a.download = `${lab.programName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'program'}.cpulab.json`
    a.click()
    URL.revokeObjectURL(url)
  }
  const open = async (f: File) => {
    try {
      useLab.getState().importProgram(await f.text())
      setError(null)
    } catch (e) {
      setError((e as Error).message)
    }
  }
  return (
    <>
      <button className="link ml-auto" onClick={() => file.current?.click()} data-testid="btn-import">Open</button>
      <button className="link" onClick={save} data-testid="btn-export">Save</button>
      <input ref={file} type="file" accept=".json,application/json" className="hidden" data-testid="import-file"
        onChange={(e) => { const f = e.target.files?.[0]; if (f) void open(f); e.target.value = '' }} />
      {error && <span className="text-[13px] text-fault" role="alert">Could not open the file: {error}</span>}
    </>
  )
}
