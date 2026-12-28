import { useEffect, useRef } from 'react'
import { ROUTES, navigate, useHashRoute, type Route } from './hooks/useHashRoute'
import { ArchitecturePage } from './pages/ArchitecturePage'
import { ExercisesPage } from './pages/ExercisesPage'
import { InstructionSetPage } from './pages/InstructionSetPage'
import { BenchPage } from './pages/LaboratoryPage'
import { LearnPage } from './pages/LearnPage'
import { ExercisePlayer } from './exercises/ExercisePlayer'
import { EXERCISES } from './exercises/exercises'
import { useLab } from './stores/labStore'

const MAIN: Route[] = ['laboratory', 'breadboard', 'instructions', 'exercises']

/** The reference pages, folded into one menu so that the header shows only the places where you work. */
function ReferenceMenu({ route }: { route: Route }) {
  const ref = useRef<HTMLDetailsElement>(null)
  useEffect(() => {
    const close = (e: Event) => {
      if (e instanceof KeyboardEvent ? e.key === 'Escape' : !ref.current?.contains(e.target as Node)) ref.current?.removeAttribute('open')
    }
    window.addEventListener('pointerdown', close)
    window.addEventListener('keydown', close)
    return () => { window.removeEventListener('pointerdown', close); window.removeEventListener('keydown', close) }
  }, [])
  const items = ROUTES.filter((r) => !MAIN.includes(r.id))
  const here = items.find((r) => r.id === route)
  return (
    <details ref={ref} className="relative">
      <summary className={`cursor-pointer list-none border-b-2 px-2.5 py-1 text-[14px] [&::-webkit-details-marker]:hidden ${here ? 'border-accent font-medium text-ink' : 'border-transparent text-ink-2 hover:text-ink'}`} data-testid="nav-reference">
        {here ? here.label : 'More'} <span aria-hidden="true">▾</span>
      </summary>
      <div className="absolute right-0 z-40 mt-1 w-48 rounded-md border border-rule bg-white py-1 shadow-lg">
        {items.map((r) => (
          <a key={r.id} href={`#/${r.id}`} data-testid={`nav-${r.id}`} aria-current={route === r.id ? 'page' : undefined}
            onClick={(e) => { e.preventDefault(); ref.current?.removeAttribute('open'); navigate(r.id) }}
            className="block px-3 py-1.5 text-[14px] text-ink no-underline hover:bg-select">
            {r.label}
          </a>
        ))}
      </div>
    </details>
  )
}

export function App() {
  const { route, anchor } = useHashRoute()
  const setTourStep = useLab((s) => s.setTourStep)
  const exercise = route === 'exercises' ? EXERCISES.find((e) => e.id === anchor) : undefined

  return (
    <div className="flex h-full flex-col">
      <header className="flex flex-none flex-wrap items-center gap-x-6 gap-y-1 border-b border-rule bg-panel px-4 py-2">
        <h1 className="text-[19px] font-semibold leading-none tracking-[-0.01em]">8-bit CPU Laboratory</h1>
        <nav className="flex flex-wrap items-center" aria-label="Sections">
          {ROUTES.filter((r) => MAIN.includes(r.id)).map((r) => (
            <a
              key={r.id}
              href={`#/${r.id}`}
              onClick={(e) => { e.preventDefault(); navigate(r.id) }}
              aria-current={route === r.id ? 'page' : undefined}
              data-testid={`nav-${r.id}`}
              className={`border-b-2 px-2.5 py-1 text-[14px] no-underline ${route === r.id ? 'border-accent font-medium text-ink' : 'border-transparent text-ink-2 hover:text-ink'}`}
            >
              {r.label}
            </a>
          ))}
          <ReferenceMenu route={route} />
        </nav>
        {(route === 'laboratory' || route === 'breadboard') && (
          <button className="link ml-auto" onClick={() => setTourStep(0)} data-testid="btn-tour">Help</button>
        )}
      </header>

      {route === 'laboratory' ? (
        <LearnPage key="diagram" circuit="diagram" />
      ) : route === 'breadboard' ? (
        <LearnPage key="breadboard" circuit="breadboard" />
      ) : route === 'bench' ? (
        <BenchPage />
      ) : exercise ? (
        <ExercisePlayer key={exercise.id} exercise={exercise} />
      ) : (
        <main className="min-h-0 flex-1 overflow-y-auto bg-paper">
          <div className="mx-auto max-w-[1180px] px-6 py-6">
            {route === 'architecture' && <ArchitecturePage anchor={anchor} />}
            {route === 'exercises' && <ExercisesPage />}
            {route === 'instructions' && <InstructionSetPage />}
          </div>
        </main>
      )}
    </div>
  )
}
