import { useRef, type RefObject } from 'react'

const KEY = 'cpu-lab:strip-height'
/** The circuit never gets lower than this. */
const MIN_STAGE = 220

export function savedStripHeight(): number | null {
  try {
    const v = localStorage.getItem(KEY)
    return v === null || !Number.isFinite(Number(v)) ? null : Math.max(0, Number(v))
  } catch { return null }
}

/**
 * The line above the circuit. Dragged up, the clock cycles fold away and the
 * circuit grows; dragged down, it shrinks. A double click puts it back.
 */
export function StageHandle({ grid, height, onChange }: { grid: RefObject<HTMLDivElement | null>; height: number | null; onChange: (height: number | null) => void }) {
  const drag = useRef<{ y: number; from: number; most: number } | null>(null)
  const measure = () => {
    const strip = grid.current!.querySelector('.state-strip')!.getBoundingClientRect().height
    const stage = grid.current!.querySelector('.machine-stage')!.getBoundingClientRect().height
    return { from: strip, most: Math.max(strip, strip + stage - MIN_STAGE) }
  }
  const set = (v: number | null) => {
    onChange(v)
    try { if (v === null) localStorage.removeItem(KEY); else localStorage.setItem(KEY, String(v)) } catch { /* storage unavailable */ }
  }
  /** Too low to show a whole line: fold it away completely. */
  const to = (v: number, most: number) => set(v < 24 ? 0 : Math.round(Math.min(v, most)))
  return (
    <div className="stage-handle" role="separator" aria-orientation="horizontal" aria-label="Resize the circuit" aria-valuenow={height ?? undefined} tabIndex={0}
      title="Drag up for a larger circuit, down for a smaller one. Double-click to reset." data-testid="stage-handle"
      onPointerDown={(e) => { if (e.button !== 0) return; e.preventDefault(); e.currentTarget.setPointerCapture(e.pointerId); drag.current = { y: e.clientY, ...measure() } }}
      onPointerMove={(e) => { const d = drag.current; if (d) to(d.from + e.clientY - d.y, d.most) }}
      onPointerUp={() => { drag.current = null }} onPointerCancel={() => { drag.current = null }}
      onDoubleClick={() => set(null)}
      onKeyDown={(e) => {
        if (e.key === 'Home') { e.preventDefault(); set(null) }
        if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return
        e.preventDefault()
        const m = measure()
        to(m.from + (e.key === 'ArrowUp' ? -24 : 24), m.most)
      }}><span aria-hidden="true" /></div>
  )
}
