import { Fragment } from 'react'
import { openById } from '../components/learn/programs'
import { TASKS, finishedTasks } from '../content/tasks'
import { navigate } from '../hooks/useHashRoute'

/** The programs to write, as a problem sheet: what goes in, what must come out. */
export function ExercisesPage() {
  const finished = finishedTasks()
  const next = TASKS.find((t) => !finished.includes(t.id))
  return (
    <div className="sheet" data-testid="exercise-list">
      <h1>Exercises</h1>
      <p className="lead" data-testid="exercise-progress">{finished.length === 0 ? 'Write each program yourself. It is then run with three sets of numbers.' : `${finished.length} of ${TASKS.length} solved`}</p>
      <table className="problems">
        <thead><tr><th>No.</th><th>Write a program</th><th>In memory</th><th>Display</th><th><span className="sr-only">Open</span></th></tr></thead>
        <tbody>
          {TASKS.map((task, i) => {
            const done = finished.includes(task.id)
            const shows = task.expect(task.sets[0])
            return (
              <Fragment key={task.id}>
                {task.group !== TASKS[i - 1]?.group && <tr className="needs"><th colSpan={5}>{i > 0 && 'With '}{task.group}</th></tr>}
                <tr className="problem" data-next={task === next ? '1' : undefined} onClick={() => { openById(task.id); navigate('laboratory') }}>
                  <td className="mono">{i + 1}</td>
                  <td><b>{task.name}</b><span>{task.goal}</span></td>
                  <td className="mono">{task.at.map((a, k) => <span key={a}>{a}: {task.sets[0][k]}</span>)}</td>
                  <td className="mono display-value">{shows.slice(0, 3).join(', ')}{task.endless ? '…' : ''}</td>
                  <td><button className={`btn ${task === next ? 'btn-primary' : ''}`} data-testid={`open-${task.id}`} aria-label={`${done ? 'Solved. Open' : 'Start'}: ${task.name}`}>{done ? '✓ Solved' : 'Start'}</button></td>
                </tr>
              </Fragment>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}
