import { useEffect, useState } from 'react'
import { CycleTable } from '../components/learn/CycleTable'
import { CycleTrack } from '../components/learn/CycleTrack'
import { Dock } from '../components/learn/Dock'
import { FlowView } from '../components/learn/FlowView'
import { LectureTable } from '../components/learn/LectureTable'
import { ProgramPane } from '../components/learn/ProgramPane'
import { PartCard } from '../components/learn/PartCard'
import { StateDiagram } from '../components/learn/StateDiagram'
import { Tour } from '../components/Tour'
import { Workspace } from '../components/workspace/Workspace'
import { useKeyboardShortcuts } from '../hooks/useKeyboardShortcuts'
import { useView } from '../hooks/useView'
import { useLab } from '../stores/labStore'

/**
 * The program on the left, the machine carrying it out one clock cycle at a
 * time on the right: as a simplified diagram, or as the breadboard computer.
 */
export function LearnPage({ circuit }: { circuit: 'diagram' | 'breadboard' }) {
  useKeyboardShortcuts(true)
  const view = useView()
  const selected = useLab((s) => s.selected)
  const [tab, setTab] = useState<'flow' | 'diagram' | 'states' | 'table'>('flow')
  const breadboard = circuit === 'breadboard'

  // Coming from the advanced bench: put away manual control, and show the breadboard rather than the schematic.
  useEffect(() => {
    const lab = useLab.getState()
    if (lab.layout === 'full') lab.setLayout('guided')
    if (lab.view !== 'breadboard') lab.setView('breadboard')
  }, [])

  return (
    <div className="learn flex min-h-0 flex-1 flex-col overflow-y-auto lg:flex-row lg:overflow-hidden" data-testid="learn-page">
      <aside className="flex-none border-b border-rule-soft bg-panel lg:w-[356px] min-[87.5rem]:w-[400px] lg:overflow-y-auto lg:border-b-0 lg:border-r" aria-label="Program">
        <ProgramPane />
      </aside>
      <main className="flex min-w-0 flex-1 flex-col gap-3 p-4 short:gap-2 short:py-2.5">
        <Dock />
        <CycleTrack aside={
          <div className="seg flex-none" role="group" aria-label="What to show">
            <button aria-pressed={tab === 'flow'} onClick={() => setTab('flow')} data-testid="tab-flow">{breadboard ? 'Breadboard' : 'Diagram'}</button>
            <button aria-pressed={tab === 'diagram'} onClick={() => setTab('diagram')} data-testid="tab-fsm">State diagram</button>
            <button aria-pressed={tab === 'states'} onClick={() => setTab('states')} data-testid="tab-states">State table</button>
            <button aria-pressed={tab === 'table'} onClick={() => setTab('table')} data-testid="tab-table">History</button>
          </div>
        } />
        <div className="relative min-h-[240px] flex-1 max-lg:h-[360px] max-lg:flex-none max-lg:overflow-x-auto">
          {tab === 'flow' ? <div className="relative h-full max-lg:min-w-[780px]">{breadboard ? <Workspace bare /> : <FlowView view={view} />}</div> : tab === 'diagram' ? <StateDiagram /> : tab === 'states' ? <LectureTable /> : <CycleTable onOpen={() => setTab('flow')} />}
          {selected && tab === 'flow' && (
            <PartCard circuit={circuit} />
          )}
        </div>
      </main>
      <Tour />
    </div>
  )
}
