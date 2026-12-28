import { useMemo } from 'react'
import { TASKS, solutionSource, type Task } from '../../content/tasks'
import { navigate } from '../../hooks/useHashRoute'
import { useLab } from '../../stores/labStore'
import { dryRun } from './dryRun'
import { openById, solutionId } from './programs'

/** The commands of one right answer, and what each does with the numbers of the exercise. */
export function Solution({ task }: { task: Task }) {
  const config = useLab((s) => s.config)
  const rows = useMemo(() => dryRun(solutionSource(task), config)!.rows.slice(0, task.solution.length), [task, config])
  return (
    <div data-testid={`solution-${task.id}`}>
      <ol className="effects">{rows.map((r) => <li key={r.address}><code>{r.code}</code><span>{r.effect}</span></li>)}</ol>
      {task.endless && <p className="mt-1 text-[14px]">The jump repeats this without end.</p>}
      <button className="btn mt-2" onClick={() => { openById(solutionId(task)); navigate('laboratory') }} data-testid={`run-${task.id}`}>Run it in the Simulator</button>
    </div>
  )
}

/** Beside the code while a solution is open: which exercise it answers, and the way back. */
export function SolutionNote({ task }: { task: Task }) {
  return (
    <div className="own" data-testid="goal">
      <p>Solution of exercise {TASKS.indexOf(task) + 1}</p>
      <p className="task-goal">{task.goal}</p>
      <button className="btn" onClick={() => openById(task.id)} data-testid="back-to-task">Back to my program</button>
    </div>
  )
}
