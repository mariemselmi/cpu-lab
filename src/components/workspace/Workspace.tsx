import { useCallback, useEffect, useRef, useState } from 'react'
import { useView } from '../../hooks/useView'
import { useLab } from '../../stores/labStore'
import { MicrostepTimeline } from '../control/MicrostepTimeline'
import { BreadboardView } from './BreadboardView'
import { SchematicView, SCH } from './SchematicView'
import { BB, WIRE_COLORS } from './layout'

interface Transform { k: number; x: number; y: number }
const IDENTITY: Transform = { k: 1, x: 0, y: 0 }
const MIN_K = 0.6
const MAX_K = 5

/**
 * The circuit workspace: one of the two views of the same machine, with
 * zooming (wheel, buttons, + / −) and panning (drag). "Fit" always restores
 * the full circuit, so the workspace cannot be lost. `bare` shows only the
 * circuit, for the page that has its own cycle track and controls.
 */
export function Workspace({ bare = false }: { bare?: boolean }) {
  const view = useView()
  const mode = useLab((s) => s.view)
  const setView = useLab((s) => s.setView)
  const select = useLab((s) => s.select)
  const animate = useLab((s) => s.animate)
  const setAnimate = useLab((s) => s.setAnimate)
  const focus = useLab((s) => s.focus)
  const setFocus = useLab((s) => s.setFocus)
  const [t, setT] = useState<Transform>(IDENTITY)
  const [timeline, setTimeline] = useState(false)
  const [hover, setHover] = useState<string | null>(null)
  const svgRef = useRef<SVGSVGElement>(null)
  const drag = useRef<{ id: number; sx: number; sy: number; ox: number; oy: number; moved: boolean } | null>(null)
  const suppressClick = useRef(false)
  const size = mode === 'breadboard' ? BB : SCH

  const toSvg = useCallback((clientX: number, clientY: number) => {
    const svg = svgRef.current!
    const ctm = svg.getScreenCTM()
    if (!ctm) return { x: 0, y: 0, scale: 1 }
    const p = new DOMPoint(clientX, clientY).matrixTransform(ctm.inverse())
    return { x: p.x, y: p.y, scale: ctm.a }
  }, [])

  const zoomAt = useCallback((factor: number, cx: number, cy: number) => {
    setT((prev) => {
      const k = Math.min(MAX_K, Math.max(MIN_K, prev.k * factor))
      const f = k / prev.k
      return { k, x: cx - (cx - prev.x) * f, y: cy - (cy - prev.y) * f }
    })
  }, [])

  useEffect(() => {
    const svg = svgRef.current
    if (!svg) return
    const onWheel = (e: WheelEvent) => {
      e.preventDefault()
      const p = toSvg(e.clientX, e.clientY)
      zoomAt(e.deltaY < 0 ? 1.15 : 1 / 1.15, p.x, p.y)
    }
    svg.addEventListener('wheel', onWheel, { passive: false })
    return () => svg.removeEventListener('wheel', onWheel)
  }, [toSvg, zoomAt])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null
      if (el && ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName)) return
      if (e.ctrlKey || e.metaKey || e.altKey) return
      if (e.key === '+' || e.key === '=') zoomAt(1.2, size.w / 2, size.h / 2)
      else if (e.key === '-' || e.key === '_') zoomAt(1 / 1.2, size.w / 2, size.h / 2)
      else if (e.key === '0') setT(IDENTITY)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [zoomAt, size.w, size.h])

  useEffect(() => { setT(IDENTITY) }, [mode])

  const onPointerDown = (e: React.PointerEvent) => {
    if (e.button !== 0) return
    drag.current = { id: e.pointerId, sx: e.clientX, sy: e.clientY, ox: t.x, oy: t.y, moved: false }
  }
  const onPointerMove = (e: React.PointerEvent) => {
    const d = drag.current
    if (!d || d.id !== e.pointerId) return
    const dx = e.clientX - d.sx
    const dy = e.clientY - d.sy
    if (!d.moved && Math.hypot(dx, dy) < 5) return
    if (!d.moved) { d.moved = true; svgRef.current?.setPointerCapture(e.pointerId) }
    const { scale } = toSvg(e.clientX, e.clientY)
    setT((prev) => ({ ...prev, x: d.ox + dx / scale, y: d.oy + dy / scale }))
  }
  const onPointerUp = (e: React.PointerEvent) => {
    const d = drag.current
    if (d?.moved) {
      suppressClick.current = true
      svgRef.current?.releasePointerCapture(e.pointerId)
      setTimeout(() => { suppressClick.current = false }, 0)
    }
    drag.current = null
  }

  return (
    <div className={`flex h-full min-h-0 flex-col bg-bench ${bare ? 'overflow-hidden rounded-md border border-rule-soft' : ''}`}>
      {!bare && <div className="flex flex-none flex-wrap items-center gap-x-3 gap-y-1 border-b border-rule-soft bg-panel px-2 py-1">
        <div className="seg" role="group" aria-label="Circuit view">
          <button aria-pressed={mode === 'breadboard'} onClick={() => setView('breadboard')} data-testid="view-breadboard">Breadboard</button>
          <button aria-pressed={mode === 'schematic'} onClick={() => setView('schematic')} data-testid="view-schematic">Schematic</button>
        </div>
        {mode === 'breadboard' && (
          <label className="flex items-center gap-1 text-[12.5px]" title="Act out each transfer along the bus before the clock edge captures it">
            <input type="checkbox" checked={animate} onChange={(e) => setAnimate(e.target.checked)} data-testid="toggle-animate" />
            Motion
          </label>
        )}
        <label className="flex items-center gap-1 text-[12.5px]" title="Fade the parts that take no part in the current step">
          <input type="checkbox" checked={focus} onChange={(e) => setFocus(e.target.checked)} data-testid="toggle-focus" />
          Highlight
        </label>
        <label className="flex items-center gap-1 text-[12.5px]">
          <input type="checkbox" checked={timeline} onChange={e => setTimeline(e.target.checked)} data-testid="toggle-timeline" />
          Timeline
        </label>
        <div className="ml-auto flex items-center gap-1">
          <span className="label mono mr-1">{Math.round(t.k * 100)}%</span>
          <button className="btn btn-sm" onClick={() => zoomAt(1 / 1.25, size.w / 2, size.h / 2)} aria-label="Zoom out" title="Zoom out (−)">−</button>
          <button className="btn btn-sm" onClick={() => zoomAt(1.25, size.w / 2, size.h / 2)} aria-label="Zoom in" title="Zoom in (+)">+</button>
          <button className="btn btn-sm" onClick={() => setT(IDENTITY)} title="Fit the circuit to the window (0)">Fit</button>
        </div>
      </div>}
      {!bare && timeline && <MicrostepTimeline />}
      <div className="relative min-h-0 flex-1">
        <svg
          ref={svgRef}
          viewBox={`0 0 ${size.w} ${size.h}`}
          preserveAspectRatio="xMidYMid meet"
          className="absolute inset-0 h-full w-full touch-none"
          style={{ cursor: drag.current?.moved ? 'grabbing' : 'default', background: mode === 'breadboard' ? '#e4e5e0' : '#fbfbf9' }}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
          onClickCapture={(e) => { if (suppressClick.current) { e.stopPropagation(); e.preventDefault() } }}
          onClick={() => select(null)}
          data-testid="workspace-svg"
          role="img"
          aria-label={mode === 'breadboard' ? 'Breadboard view of the 8-bit CPU' : 'Architecture schematic of the 8-bit CPU'}
        >
          <g transform={`translate(${t.x} ${t.y}) scale(${t.k})`}>
            {mode === 'breadboard'
              ? <BreadboardView view={view} onHover={setHover} />
              : <SchematicView view={view} onHover={setHover} />}
          </g>
        </svg>
        {bare && (
          <div className="absolute bottom-2 right-2 flex flex-col gap-1" role="group" aria-label="Zoom">
            <button className="btn btn-sm w-8 justify-center" onClick={() => zoomAt(1.25, size.w / 2, size.h / 2)} aria-label="Zoom in" title="Zoom in (+)">+</button>
            <button className="btn btn-sm w-8 justify-center" onClick={() => zoomAt(1 / 1.25, size.w / 2, size.h / 2)} aria-label="Zoom out" title="Zoom out (−)">−</button>
            {t !== IDENTITY && <button className="btn btn-sm w-8 justify-center" onClick={() => setT(IDENTITY)} title="Show the whole circuit (0)">Fit</button>}
          </div>
        )}
      </div>
      {!bare && <div className="flex min-h-6 flex-none items-center gap-3 border-t border-rule-soft bg-panel px-2 text-[12px] text-ink-2">
        <span className="min-w-0 flex-1 truncate" data-testid="hover-info">
          {hover ?? 'Click a component, LED or memory cell to inspect it. Point at a connection to identify it. Drag to pan, scroll to zoom.'}
        </span>
        {mode === 'breadboard' && <Legend />}
      </div>}
    </div>
  )
}

function Legend() {
  const item = (color: string, label: string, dash?: string, width = 2.4) => (
    <span className="inline-flex items-center gap-1 whitespace-nowrap">
      <svg width={22} height={8} aria-hidden="true"><line x1={1} y1={4} x2={21} y2={4} stroke={color} strokeWidth={width} strokeDasharray={dash} /></svg>
      {label}
    </span>
  )
  return (
    <div className="hidden flex-none items-center gap-x-3 text-[11.5px] text-ink-2 xl:flex" aria-label="Legend">
      {item(WIRE_COLORS.out, 'drives bus')}
      {item(WIRE_COLORS.in, 'captures at clock edge')}
      {item(WIRE_COLORS.idle, 'idle bus jumper', undefined, 1.6)}
      {item(WIRE_COLORS.direct, 'direct connection')}
      {item(WIRE_COLORS.control, 'control lines (bundled)', '3 3', 1.4)}
    </div>
  )
}
