import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { CycleTable } from '../components/learn/CycleTable'
import { CycleTrack } from '../components/learn/CycleTrack'
import { Dock } from '../components/learn/Dock'
import { FlowView } from '../components/learn/FlowView'
import { LectureTable } from '../components/learn/LectureTable'
import { ProgramPane } from '../components/learn/ProgramPane'
import { PartCard } from '../components/learn/PartCard'
import { StageHandle, savedStripHeight } from '../components/learn/StageHandle'
import { StateDiagram } from '../components/learn/StateDiagram'
import { Tour } from '../components/Tour'
import { Workspace } from '../components/workspace/Workspace'
import { useKeyboardShortcuts } from '../hooks/useKeyboardShortcuts'
import { PreviewContext, useView } from '../hooks/useView'
import { clockCycle, evaluate } from '../cpu/CPU'
import { cloneState } from '../cpu/registers'
import { TRANSFER_MS, useLab, type MachineView } from '../stores/labStore'

/**
 * The program on the left, the machine carrying it out one clock cycle at a
 * time on the right: as a simplified diagram, or as the breadboard computer.
 */
export function LearnPage({ circuit }: { circuit: 'diagram' | 'breadboard' }) {
  const live = useView()
  const lab = useLab()
  const [preview, setPreview] = useState<{ base: typeof lab.cpu; view: MachineView } | null>(null)
  const showing = preview && preview.base === lab.cpu && !lab.running && lab.source === lab.loadedSource && live.live ? preview.view : null
  const view = showing ?? live
  useKeyboardShortcuts(!showing)

  const resume = () => { setPreview(null); lab.inspect(null) }
  useEffect(() => {
    if (!showing) return
    const escape = (event: KeyboardEvent) => { if (event.key === 'Escape') setPreview(null) }
    window.addEventListener('keydown', escape)
    const timer = showing.transfer && window.setTimeout(() => {
      setPreview(prev => prev && { ...prev, view: { ...prev.view, transfer: null } })
    }, TRANSFER_MS)
    return () => {
      window.removeEventListener('keydown', escape)
      if (timer) window.clearTimeout(timer)
    }
  }, [showing])
  useEffect(() => { if (!showing && preview) setPreview(null) }, [showing, preview])

  // Only the active card clocks the machine. Earlier states come from history,
  // later ones from at most five cycles on a private copy of the data path.
  const chooseCycle = (cycle: number) => {
    setTab('flow')
    lab.select(null)
    if (view.live && cycle === lab.cpu.cycle) { lab.clockStep(); return }
    const ctx = { config: lab.config, control: { source: 'auto' as const } }
    const past = lab.history[lab.history.length - (lab.cpu.cycle - cycle)]
    const state = past?.before ?? cloneState(lab.cpu)
    let before = state
    if (cycle < before.cycle || cycle > before.cycle + 5) return
    for (let i = before.cycle; i < cycle; i++) before = clockCycle(before, ctx).state
    const ev = past?.evaluation ?? evaluate(before, ctx)
    lab.inspect(null)
    const transfer = lab.animate ? { id: -performance.now(), state: before, ev, duration: TRANSFER_MS } : null
    setPreview({ base: lab.cpu, view: { state: before, ev, transfer, live: false, manual: false, lastEdge: null } })
  }
  const selected = useLab((s) => s.selected)
  const [tab, setTab] = useState<'flow' | 'diagram' | 'states' | 'table'>('flow')
  const breadboard = circuit === 'breadboard'
  const grid = useRef<HTMLDivElement>(null)
  /** Height of the clock cycles, once the line above the circuit has been moved. */
  const [strip, setStrip] = useState(savedStripHeight)

  // Coming from the advanced bench: put away manual control, and show the breadboard rather than the schematic.
  useEffect(() => {
    const lab = useLab.getState()
    if (lab.layout === 'full') lab.setLayout('guided')
    if (lab.view !== 'breadboard') lab.setView('breadboard')
  }, [])

  return (
    <PreviewContext.Provider value={showing}>
    <div className="learn simulator" data-testid="learn-page">
      <button className="skip-clock" onClick={() => document.querySelector<HTMLButtonElement>('[aria-label="Clock controls"] button:enabled')?.focus()}>Skip to clock controls</button>
      <aside id="program-pane" className="flex-none border-b border-rule-soft bg-panel lg:w-[356px] min-[87.5rem]:w-[400px] lg:overflow-y-auto lg:border-b-0 lg:border-r" aria-label="Program">
        <ProgramPane />
      </aside>
      <main className="sim-main">
        <div className="sim-grid" ref={grid} data-strip={strip === null ? undefined : strip === 0 ? 'closed' : 'sized'} style={strip === null ? undefined : { '--strip': `${strip}px` } as CSSProperties}>
        <div className="view-line">
          <div className="seg flex-none" role="group" aria-label="What to show">
            <button aria-pressed={tab === 'flow'} onClick={() => setTab('flow')} data-testid="tab-flow">{breadboard ? 'Breadboard' : 'Data path'}</button>
            <button aria-pressed={tab === 'diagram'} onClick={() => setTab('diagram')} data-testid="tab-fsm">State diagram</button>
            <button aria-pressed={tab === 'states'} onClick={() => setTab('states')} data-testid="tab-states">State table</button>
            <button aria-pressed={tab === 'table'} onClick={() => setTab('table')} data-testid="tab-table">History</button>
          </div>
        </div>
        <Dock onResume={resume} />
        <CycleTrack onChoose={chooseCycle} />
        <StageHandle grid={grid} height={strip} onChange={setStrip} />
        <div className="machine-stage" data-view={tab}>
          {tab === 'flow' ? <div className="machine-canvas">{breadboard ? <Workspace bare /> : <FlowView view={view} />}</div> : tab === 'diagram' ? <StateDiagram /> : tab === 'states' ? <LectureTable /> : <CycleTable onOpen={() => setTab('flow')} />}
          {selected && tab === 'flow' && (
            <PartCard circuit={circuit} />
          )}
        </div>
        </div>
      </main>
      <Tour />
    </div>
    </PreviewContext.Provider>
  )
}
