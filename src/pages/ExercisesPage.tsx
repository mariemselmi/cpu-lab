import { EXERCISES, finishedExercises } from '../exercises/exercises'
import { navigate } from '../hooks/useHashRoute'

/** All exercises at a glance: finished ones ticked, the next one marked in green. */
export function ExercisesPage() {
  const finished = finishedExercises()
  const next = EXERCISES.find((e) => !finished.includes(e.id))
  return (
    <div className="mx-auto max-w-[980px]" data-testid="exercise-list">
      <h1 className="text-[24px] font-semibold">Exercises</h1>
      <p className="mt-1 text-[15px] text-ink-2" data-testid="exercise-progress">{finished.length === 0 ? 'Start with number 1. The green box always says what to do.' : `${finished.length} of ${EXERCISES.length} done`}</p>
      <ol className="mt-5 grid gap-3 md:grid-cols-2">
        {EXERCISES.map((ex, i) => {
          const done = finished.includes(ex.id)
          const isNext = ex === next
          return (
            <li key={ex.id}>
              <button onClick={() => navigate('exercises', ex.id)} data-testid={`start-${ex.id}`}
                className={`flex h-full w-full cursor-pointer items-center gap-4 rounded-lg border-2 px-4 py-3.5 text-left ${isNext ? 'border-go bg-go-bg' : 'border-rule-soft bg-white hover:border-accent hover:bg-select'}`}>
                <span aria-hidden="true" className={`flex h-10 w-10 flex-none items-center justify-center rounded-full text-[17px] font-semibold ${done || isNext ? 'bg-go text-white' : 'bg-select text-accent-dark'}`}>{done ? '✓' : i + 1}</span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[16px] font-semibold">{ex.title}{done && <span className="sr-only"> (done)</span>}</span>
                  <span className="block text-[14px] text-ink-2">{ex.goal}</span>
                </span>
                {isNext && <span className="btn btn-primary btn-lg flex-none">Start</span>}
              </button>
            </li>
          )
        })}
      </ol>
    </div>
  )
}
