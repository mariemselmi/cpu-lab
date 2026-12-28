/** The user's own version of each program, kept in this browser so that opening another program never loses work. */
const KEY = 'cpu-lab:drafts'

function read(): Record<string, string> {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(KEY) ?? '{}')
    return value && typeof value === 'object' ? value as Record<string, string> : {}
  } catch {
    return {}
  }
}

export function getDraft(id: string): string | null {
  const text = read()[id]
  return typeof text === 'string' ? text : null
}

export function saveDraft(id: string, source: string | null): void {
  const all = read()
  if (source === null) delete all[id]
  else all[id] = source
  try { localStorage.setItem(KEY, JSON.stringify(all)) } catch { /* storage unavailable */ }
}
