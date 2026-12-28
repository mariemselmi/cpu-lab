import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { ControlStrip } from '../components/control/ControlStrip'
import { Toolbar } from '../components/control/Toolbar'
import { TracePanel } from '../components/control/TracePanel'
import { ProgramPanel } from '../components/editor/ProgramPanel'
import { Inspector } from '../components/inspectors/Inspector'
import { StateTable } from '../components/inspectors/StateTable'
import { StepPanel } from '../components/inspectors/StepPanel'
import { RamTable } from '../components/memory/RamTable'
import { Workspace } from '../components/workspace/Workspace'
import { useKeyboardShortcuts } from '../hooks/useKeyboardShortcuts'
import { useLab } from '../stores/labStore'

function useIsWide(): boolean {
  const query = '(min-width: 1100px)'
  const [wide, setWide] = useState(() => window.matchMedia(query).matches)
  useEffect(() => {
    const mq = window.matchMedia(query)
    const on = () => setWide(mq.matches)
    mq.addEventListener('change', on)
    return () => mq.removeEventListener('change', on)
  }, [])
  return wide
}

/** Collapsible section with a plain heading; the body keeps its state while collapsed. */
function Section(props: { title: string; children: ReactNode; defaultOpen?: boolean; testId?: string; aside?: ReactNode }) {
  const [open, setOpen] = useState(props.defaultOpen ?? true)
  return (
    <section className="border-b border-rule-soft last:border-b-0" data-testid={props.testId}>
      <h2 className="flex items-center">
        <button
          className="flex flex-1 items-center gap-1.5 px-3 py-2 text-left text-[14px] font-semibold hover:bg-[#edf4fc]"
          aria-expanded={open} onClick={() => setOpen(!open)}
        >
          <svg width={9} height={9} viewBox="0 0 10 10" aria-hidden="true" style={{ transform: open ? 'rotate(90deg)' : undefined }}>
            <path d="M 2 1 L 8 5 L 2 9 z" fill="#5a626b" />
          </svg>
          {props.title}
        </button>
        {props.aside}
      </h2>
      <div className={open ? 'px-3 pb-3' : 'hidden'}>{props.children}</div>
    </section>
  )
}

/** Drag handle that resizes a neighbouring panel. */
function Splitter(props: { axis: 'x' | 'y'; onDrag: (delta: number) => void; label: string; onStep: (delta: number) => void }) {
  const [active, setActive] = useState(false)
  const last = useRef(0)
  return (
    <div
      role="separator" tabIndex={0} aria-label={props.label} aria-orientation={props.axis === 'x' ? 'vertical' : 'horizontal'}
      className={`splitter ${props.axis === 'x' ? 'splitter-v' : 'splitter-h'}`} data-active={active}
      onPointerDown={(e) => { last.current = props.axis === 'x' ? e.clientX : e.clientY; setActive(true); e.currentTarget.setPointerCapture(e.pointerId) }}
      onPointerMove={(e) => {
        if (!active) return
        const pos = props.axis === 'x' ? e.clientX : e.clientY
        props.onDrag(pos - last.current)
        last.current = pos
      }}
      onPointerUp={(e) => { setActive(false); e.currentTarget.releasePointerCapture(e.pointerId) }}
      onKeyDown={(e) => {
        const step = e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -16 : e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 16 : 0
        if (step) { e.preventDefault(); props.onStep(step) }
      }}
    />
  )
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))

/** The advanced bench: every instrument, including manual control and the breadboard. */
export function BenchPage() {
  useKeyboardShortcuts(true)
  useEffect(() => { useLab.getState().setLayout('full') }, [])
  const wide = useIsWide()
  const historyLength = useLab((s) => s.history.length)
  const [leftW, setLeftW] = useState(() => (window.innerWidth < 1600 ? 276 : 310))
  const [rightW, setRightW] = useState(() => (window.innerWidth < 1600 ? 318 : 360))
  const [traceH, setTraceH] = useState(104)
  const [leftOpen, setLeftOpen] = useState(false)
  const [rightOpen, setRightOpen] = useState(true)
  const [traceOpen, setTraceOpen] = useState(false)
  const growLeft = useCallback((d: number) => setLeftW((w) => clamp(w + d, 250, 520)), [])
  const growRight = useCallback((d: number) => setRightW((w) => clamp(w - d, 280, 560)), [])
  const growTrace = useCallback((d: number) => setTraceH((h) => clamp(h - d, 60, 460)), [])

  const program = (
    <>
      <ProgramPanel />
      <Section defaultOpen={false} title="Memory contents" testId="section-memory">
        <RamTable />
      </Section>
    </>
  )
  const side = (
    <>
      <Section title="Current microstep" testId="section-step"><StepPanel /></Section>
      <Section title="Inspector" testId="section-inspector"><Inspector /></Section>
      <Section defaultOpen={false} title="Machine state" testId="section-state"><StateTable /></Section>
    </>
  )
  const traceHeader = (
    <div className="flex h-7 flex-none items-center gap-2 border-b border-rule-soft bg-panel px-3">
      <button className="flex items-center gap-1.5 text-[13px] font-semibold" aria-expanded={traceOpen} onClick={() => setTraceOpen(!traceOpen)} data-testid="trace-toggle">
        <svg width={9} height={9} viewBox="0 0 10 10" aria-hidden="true" style={{ transform: traceOpen ? 'rotate(90deg)' : undefined }}><path d="M 2 1 L 8 5 L 2 9 z" fill="#5a626b" /></svg>
        Execution trace
      </button>
      <span className="text-[11.5px] text-ink-2">{historyLength} clock cycle{historyLength === 1 ? '' : 's'} recorded · select a row to inspect that moment</span>
    </div>
  )

  if (!wide) {
    // Narrow screens: the same instruments stacked, with the circuit in its own pannable frame.
    return (
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto" data-testid="lab-narrow">
        <Toolbar />
        <ControlStrip />
        <div className="h-[70vh] min-h-[380px] flex-none border-b border-rule"><Workspace /></div>
        {side}
        {program}
        <div className="flex-none">{traceHeader}{traceOpen && <div className="h-64"><TracePanel /></div>}</div>
      </div>
    )
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col" data-testid="lab-wide">
      <Toolbar />
      <ControlStrip />
      <div className="flex min-h-0 flex-1">
        {leftOpen ? (
          <>
            <aside className="flex min-h-0 flex-none flex-col bg-panel" style={{ width: leftW }} aria-label="Program and memory">
              <div className="min-h-0 flex-1 overflow-y-auto">{program}</div>
              <button className="flex-none border-t border-rule-soft py-0.5 text-[11.5px] text-ink-2 hover:bg-[#edf4fc]" onClick={() => setLeftOpen(false)}>Hide panel</button>
            </aside>
            <Splitter axis="x" onDrag={growLeft} onStep={growLeft} label="Resize program panel" />
          </>
        ) : (
          <button className="w-6 flex-none border-r border-rule bg-panel text-[11.5px] text-ink-2 hover:bg-[#edf4fc]" onClick={() => setLeftOpen(true)} aria-label="Show program and memory panel" title="Show program and memory">
            <span style={{ writingMode: 'vertical-rl' }}>Program and memory</span>
          </button>
        )}

        <div className="flex min-w-0 flex-1 flex-col">
          <div className="min-h-0 flex-1"><Workspace /></div>
          {traceOpen && <Splitter axis="y" onDrag={growTrace} onStep={growTrace} label="Resize execution trace" />}
          <div className="flex flex-none flex-col border-t border-rule bg-panel" style={{ height: traceOpen ? traceH : 28 }}>
            {traceHeader}
            {traceOpen && <div className="min-h-0 flex-1"><TracePanel /></div>}
          </div>
        </div>

        {rightOpen ? (
          <>
            <Splitter axis="x" onDrag={growRight} onStep={growRight} label="Resize explanation panel" />
            <aside className="flex min-h-0 flex-none flex-col bg-panel" style={{ width: rightW }} aria-label="Explanation and inspector">
              <div className="min-h-0 flex-1 overflow-y-auto">{side}</div>
              <button className="flex-none border-t border-rule-soft py-0.5 text-[11.5px] text-ink-2 hover:bg-[#edf4fc]" onClick={() => setRightOpen(false)}>Hide panel</button>
            </aside>
          </>
        ) : (
          <button className="w-6 flex-none border-l border-rule bg-panel text-[11.5px] text-ink-2 hover:bg-[#edf4fc]" onClick={() => setRightOpen(true)} aria-label="Show explanation and inspector panel" title="Show explanation and inspector">
            <span style={{ writingMode: 'vertical-rl' }}>Explanation and inspector</span>
          </button>
        )}
      </div>
    </div>
  )
}
