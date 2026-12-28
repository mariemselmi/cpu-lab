import { useEffect, useState } from 'react'

export type Route = 'laboratory' | 'breadboard' | 'bench' | 'architecture' | 'instructions' | 'exercises'

export const ROUTES: { id: Route; label: string }[] = [
  { id: 'laboratory', label: 'Simulator' },
  { id: 'breadboard', label: 'Breadboard' },
  { id: 'exercises', label: 'Exercises' },
  { id: 'instructions', label: 'Reference' },
  { id: 'architecture', label: 'Parts of the CPU' },
  { id: 'bench', label: 'Advanced bench' },
]

function parse(hash: string): { route: Route; anchor: string | null } {
  const [path, anchor] = hash.replace(/^#\/?/, '').split('/')
  const route = ROUTES.find((r) => r.id === path)?.id ?? 'laboratory'
  return { route, anchor: anchor ?? null }
}

/** Minimal hash router: "#/breadboard", "#/exercises/load-a". */
export function useHashRoute(): { route: Route; anchor: string | null } {
  const [state, setState] = useState(() => parse(window.location.hash))
  useEffect(() => {
    const onChange = () => setState(parse(window.location.hash))
    window.addEventListener('hashchange', onChange)
    return () => window.removeEventListener('hashchange', onChange)
  }, [])
  return state
}

export function navigate(route: Route, anchor?: string): void {
  window.location.hash = anchor ? `/${route}/${anchor}` : `/${route}`
}
