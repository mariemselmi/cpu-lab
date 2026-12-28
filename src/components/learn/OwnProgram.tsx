import { useMemo, useState } from 'react'
import { TASKS, finishedTasks, markTask, type Task } from '../../content/tasks'
import { navigate } from '../../hooks/useHashRoute'
import { useLab } from '../../stores/labStore'
import { dryRun, testTask } from './dryRun'
import { openById } from './programs'
import { Solution } from './Solution'

const PLAN: [string, string][] = [
  ['Put your numbers at the end of memory.', '14: 30\n15: 14'],
  ['Load the first one in A.', 'LDA 14'],
  ['Change A until it holds the answer.', 'ADD 15'],
  ['Show A.', 'OUT'],
]

/** An empty page: how to think about it, and a box to say what should come out. */
export function OwnIdea() {
  const source = useLab((s) => s.source)
  const config = useLab((s) => s.config)
  const [expected, setExpected] = useState('')
  const run = useMemo(() => dryRun(source, config), [source, config])
  const first = TASKS.find((t) => !finishedTasks().includes(t.id)) ?? TASKS[0]
  const wanted = /^\d+$/.test(expected) ? Number(expected) : null
  const right = wanted !== null && !!run && (run.ended ? run.outputs.at(-1) === wanted : run.outputs.includes(wanted))
  const verdict = wanted === null || !run || run.rows.length === 0 ? null
    : wanted > 255 ? 'The display only goes up to 255.'
    : right ? `Yes. Your program shows ${wanted}.`
    : run.outputs.length === 0 ? 'Not yet. Your program shows nothing.'
    : `Not yet. It shows ${run.outputs.slice(-3).join(', ')}. Look below for the line where A goes wrong.`
  return (
    <div className="own" data-testid="goal">
      <h2>How to think</h2>
      <ol className="plan">{PLAN.map(([text, code]) => <li key={code}><span>{text}</span><code>{code}</code></li>)}</ol>
      <label className="mt-2 flex items-center gap-2 text-[14px] font-medium">It should show
        <input className="field mono h-[30px] w-16 text-center" inputMode="numeric" value={expected} onChange={(e) => setExpected(e.target.value.trim())} data-testid="expected" />
      </label>
      {verdict && <p className={`verdict ${right ? 'right' : ''}`} role="status" data-testid="verdict">{verdict}</p>}
      <p className="mt-2 text-[14px]">New to this? <button className="link" onClick={() => openById(first.id)} data-testid="try-task">Start with an exercise</button></p>
    </div>
  )
}

/** An exercise: the goal, hidden hints, and a test with several sets of numbers. */
export function Exercise({ task }: { task: Task }) {
  const source = useLab((s) => s.source)
  const config = useLab((s) => s.config)
  const [tested, setTested] = useState<{ source: string; result: ReturnType<typeof testTask> } | null>(null)
  const result = tested?.source === source ? tested.result : null
  const passed = !!result && 'tests' in result && result.tests.every((t) => t.ok)
  const number = TASKS.indexOf(task) + 1
  const next = TASKS[number]
  const test = () => {
    const r = testTask(task, source, config)
    if ('tests' in r && r.tests.every((t) => t.ok)) markTask(task.id)
    setTested({ source, result: r })
  }
  return (
    <div className="own" data-testid="goal">
      <p>Exercise {number} of {TASKS.length}. <button className="link" onClick={() => navigate('exercises')} data-testid="all-exercises">See all</button></p>
      <p className="task-goal">{task.goal}</p>
      <div data-testid="think">
        {task.think.map(([question, hint]) => <details key={question}><summary>{question}</summary><code>{hint}</code></details>)}
      </div>
      <details className="answer" data-testid="answer"><summary>Show the solution</summary><Solution task={task} /></details>
      {!passed && <button className="btn btn-primary btn-lg mt-3 w-full justify-center" onClick={test} data-testid="btn-test">Test my program</button>}
      {result && 'problem' in result && <p className="verdict" role="status" data-testid="verdict">{result.problem}</p>}
      {result && 'tests' in result && (
        <div role="status" data-testid="verdict">
          <table className="tests">
            <thead><tr><th>In memory</th><th>Should show</th><th>Shows</th></tr></thead>
            <tbody>{result.tests.map((t) => (
              <tr key={t.values.join()} data-ok={t.ok ? '1' : '0'}>
                <td>{t.values.join(', ')}</td><td>{t.expected.join(', ')}{task.endless ? '…' : ''}</td>
                <td><b>{t.ok ? '✓' : '✗'}</b> {t.shown.slice(0, t.expected.length + 1).join(', ') || 'nothing'}</td>
              </tr>
            ))}</tbody>
          </table>
          <p className={`verdict ${passed ? 'right' : ''}`}>{passed ? 'Correct with all three sets of numbers.' : result.tests.every((t) => t.sameValues) ? 'The values are right, but the program ends. It must jump back.' : 'Read the list under your code and find the line where A goes wrong.'}</p>
        </div>
      )}
      {passed && <button className="btn btn-primary btn-lg mt-2 w-full justify-center" onClick={() => openById(next?.id ?? 'mine')} data-testid="next-task">{next ? 'Next exercise' : 'Write my own idea'}</button>}
    </div>
  )
}

const SHOWN = 12
/** What every command of the program does, worked out while it is typed. */
export function LineByLine({ title }: { title: string }) {
  const source = useLab((s) => s.source)
  const config = useLab((s) => s.config)
  const run = useMemo(() => dryRun(source, config), [source, config])
  if (!run || run.rows.length === 0) return null
  return (
    <section aria-label={title} data-testid="line-by-line">
      <h2>{title}</h2>
      <ol className="effects">
        {run.rows.slice(0, SHOWN).map((r, i) => <li key={i}><code>{r.code}</code><span>{r.effect}</span></li>)}
        {run.rows.length > SHOWN && <li><span>{run.ended ? 'and so on' : 'It never ends: a jump repeats it.'}</span></li>}
      </ol>
      {run.warnings.map((w) => <p key={w} className="verdict" data-testid="warning">{w}</p>)}
    </section>
  )
}
