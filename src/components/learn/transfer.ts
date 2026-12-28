import { useEffect, useState } from 'react'
import type { Transfer } from '../../stores/labStore'

export type Pt = [number, number]

/** The point a fraction `f` of the way along a polyline, and the part already travelled. */
export function along(points: Pt[], f: number): { at: Pt; done: Pt[] } {
  const lengths = points.slice(1).map((p, i) => Math.hypot(p[0] - points[i][0], p[1] - points[i][1]))
  const total = lengths.reduce((a, b) => a + b, 0)
  let remaining = Math.min(1, Math.max(0, f)) * total
  const done: Pt[] = [points[0]]
  for (let i = 0; i < lengths.length; i++) {
    if (remaining <= lengths[i] || i === lengths.length - 1) {
      const t = lengths[i] === 0 ? 1 : Math.min(1, remaining / lengths[i])
      const at: Pt = [points[i][0] + (points[i + 1][0] - points[i][0]) * t, points[i][1] + (points[i + 1][1] - points[i][1]) * t]
      done.push(at)
      return { at, done }
    }
    remaining -= lengths[i]
    done.push(points[i + 1])
  }
  return { at: points[points.length - 1], done }
}

export const ease = (t: number) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2)

/** How far the current transfer has travelled, 0 to 1. */
export function useTransferProgress(transfer: Transfer | null): number {
  const [progress, setProgress] = useState({ id: -1, value: 0 })
  const id = transfer?.id
  const duration = transfer?.duration ?? 0

  useEffect(() => {
    if (id === undefined) return
    const start = performance.now()
    let frame = 0
    const tick = (now: number) => {
      const p = Math.min(1, (now - start) / duration)
      setProgress({ id, value: p })
      if (p < 1) frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [id, duration])
  // Until the first frame of a new transfer, the stored progress still belongs to the previous one.
  return progress.id === id ? progress.value : 0
}
