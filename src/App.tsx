import { useEffect, useRef } from 'react'
import { ROUTES, navigate, useHashRoute, type Route } from './hooks/useHashRoute'
import { ArchitecturePage } from './pages/ArchitecturePage'
import { ExercisesPage } from './pages/ExercisesPage'
import { InstructionSetPage } from './pages/InstructionSetPage'
import { BenchPage } from './pages/LaboratoryPage'
import { LearnPage } from './pages/LearnPage'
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
      <summary className="cursor-pointer list-none [&::-webkit-details-marker]:hidden" aria-current={here ? 'page' : undefined} data-testid="nav-reference">
        More <span aria-hidden="true">▾</span>
      </summary>
      <div className="absolute right-0 z-40 w-48 border-[1.5px] border-ink bg-white">
        {items.map((r) => (
          <a key={r.id} href={`#/${r.id}`} data-testid={`nav-${r.id}`} aria-current={route === r.id ? 'page' : undefined}
            onClick={(e) => { e.preventDefault(); ref.current?.removeAttribute('open'); navigate(r.id) }}
            className="block px-3 py-2 text-[15px] text-ink no-underline hover:bg-select">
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

  return (
    <div className="flex h-full flex-col">
      <header className="lab-header">
        <h1>CPU Lab</h1>
        <nav className="flex flex-wrap items-stretch" aria-label="Sections">
          {ROUTES.filter((r) => MAIN.includes(r.id)).map((r) => (
            <a
              key={r.id}
              href={`#/${r.id}`}
              onClick={(e) => { e.preventDefault(); navigate(r.id) }}
              aria-current={route === r.id ? 'page' : undefined}
              data-testid={`nav-${r.id}`}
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
