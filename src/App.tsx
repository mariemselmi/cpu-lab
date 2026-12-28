import { ROUTES, navigate, useHashRoute } from './hooks/useHashRoute'
import { ArchitecturePage } from './pages/ArchitecturePage'
import { ExercisesPage } from './pages/ExercisesPage'
import { InstructionSetPage } from './pages/InstructionSetPage'
import { LearnPage } from './pages/LearnPage'
import { useLab } from './stores/labStore'

export function App() {
  const { route, anchor } = useHashRoute()
  const setTourStep = useLab((s) => s.setTourStep)

  return (
    <div className="flex h-full flex-col">
      <header className="lab-header">
        <h1>CPU Lab</h1>
        <nav className="flex flex-wrap items-stretch" aria-label="Sections">
          {ROUTES.map((r) => (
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
        </nav>
        {route === 'laboratory' && (
          <button className="link ml-auto" onClick={() => setTourStep(0)} data-testid="btn-tour">Help</button>
        )}
      </header>

      {route === 'laboratory' ? (
        <LearnPage />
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
