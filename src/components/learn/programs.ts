import { PROGRAMS } from '../../content/course'
import { TASKS, solutionSource, taskStart, type Task } from '../../content/tasks'
import { useLab } from '../../stores/labStore'
import { getDraft } from './drafts'

/** A solution opens as a program of its own, so that it never replaces the student's work. */
export const solutionId = (t: Task) => `solution-${t.id}`
export const solutionTask = (id: string) => TASKS.find((t) => solutionId(t) === id)

/** The text a program starts with. "My own idea" starts empty: no code, so no cycles either. */
export function originalOf(id: string): string | null {
  const solved = solutionTask(id)
  if (solved) return solutionSource(solved)
  const task = TASKS.find((t) => t.id === id)
  return task ? taskStart(task) : PROGRAMS.find((p) => p.id === id)?.source ?? (id === 'mine' ? '' : null)
}

export function openById(id: string) {
  const name = PROGRAMS.find((p) => p.id === id)?.name ?? (TASKS.find((t) => t.id === id) ?? solutionTask(id))?.name ?? 'My program'
  useLab.getState().openProgram({ id, name, source: getDraft(id) ?? originalOf(id)! })
}
