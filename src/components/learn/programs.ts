import { PROGRAMS } from '../../content/course'
import { TASKS, taskStart } from '../../content/tasks'
import { useLab } from '../../stores/labStore'
import { getDraft } from './drafts'

/** The text a program starts with. "My own idea" starts empty: no code, so no cycles either. */
export function originalOf(id: string): string | null {
  const task = TASKS.find((t) => t.id === id)
  return task ? taskStart(task) : PROGRAMS.find((p) => p.id === id)?.source ?? (id === 'mine' ? '' : null)
}

export function openById(id: string) {
  const name = PROGRAMS.find((p) => p.id === id)?.name ?? TASKS.find((t) => t.id === id)?.name ?? 'My program'
  useLab.getState().openProgram({ id, name, source: getDraft(id) ?? originalOf(id)! })
}
