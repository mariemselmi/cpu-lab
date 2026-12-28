import { assemble, programEnded } from '../../content/course'
import { commandEffect } from '../../content/guide'
import { TASKS, type Task } from '../../content/tasks'
import { clockCycle } from '../../cpu/CPU'
import { disassemble } from '../../cpu/instructionSet'
import { createState } from '../../cpu/registers'
import type { MachineConfig } from '../../cpu/types'

export interface RunRow { address: number; code: string; effect: string }
export interface DryRun { rows: RunRow[]; warnings: string[]; outputs: number[]; ended: boolean }

/** Commands carried out before a program counts as endless. */
const LIMIT = 200

/** Runs a program on a copy of the machine, one command at a time, and says what each one did. null: it has mistakes. */
export function dryRun(source: string, config: MachineConfig, data: Record<number, number> = {}): DryRun | null {
  const asm = assemble(source, config)
  if (!asm.ok) return null
  const image = Uint8Array.from(asm.image)
  const kinds = [...asm.cellKinds]
  for (const [a, v] of Object.entries(data)) { image[Number(a)] = v; kinds[Number(a)] = 'data' }
  let s = createState(image)
  const rows: RunRow[] = [], outputs: number[] = [], warnings = new Set<string>()
  const filled = new Set(kinds.flatMap((k, a) => k === null ? [] : [a]))
  let ended = !kinds.includes('instruction')
  while (!ended && rows.length < LIMIT) {
    const command = s.ram[s.pc], op = command >> 4, n = command & 15, code = disassemble(command, config)
    rows.push({ address: s.pc, code, effect: commandEffect(s, command) })
    if ([0, 1, 3].includes(op)) {
      if (!filled.has(n)) warnings.add(`${code} reads address ${n}, but nothing is there. Add a line such as ${n}: 5`)
      else if (kinds[n] === 'instruction') warnings.add(`${code} reads address ${n}, which holds a command, not a number.`)
    }
    if (op === 4) {
      if (kinds[n] === 'instruction') warnings.add(`${code} writes over the command at address ${n}.`)
      filled.add(n)
    }
    if (op === 2) outputs.push(s.a)
    do {
      const r = clockCycle(s, { config, control: { source: 'auto' } })
      if (!r.applied) return { rows, warnings: [...warnings], outputs, ended }
      s = r.state
    } while (s.microstep !== 0)
    ended = programEnded(s, kinds)
  }
  if (rows.length > 0 && outputs.length === 0) warnings.add('Nothing is shown. Add OUT after the result is in A.')
  return { rows, warnings: [...warnings], outputs, ended }
}

export interface TaskTest { values: number[]; expected: number[]; shown: number[]; ok: boolean; /** The values match, whatever comes after them. */ sameValues: boolean }

/** Runs the program with several sets of numbers, so that a lucky answer does not pass. */
export function testTask(task: Task, source: string, config: MachineConfig): { problem: string } | { tests: TaskTest[] } {
  const asm = assemble(source, config)
  if (!asm.ok) return { problem: `Line ${asm.errors[0].line} has a mistake.` }
  if (!asm.cellKinds.includes('instruction')) return { problem: 'There is no command yet.' }
  const length = asm.cellKinds.filter((k) => k === 'instruction').length
  if (task.most && length > task.most) return { problem: `Your program has ${length} commands. Use at most ${task.most}.` }
  const taken = task.at.find((a) => asm.cellKinds[a] === 'instruction')
  if (taken !== undefined) return { problem: `Address ${taken} must keep its number, but a command is there.` }
  return {
    tests: task.sets.map((values) => {
      const r = dryRun(source, config, Object.fromEntries(task.at.map((a, i) => [a, values[i]])))!
      const expected = task.expect(values)
      const shown = task.endless ? r.outputs.slice(0, expected.length) : r.outputs
      const sameValues = shown.join() === expected.join()
      return { values, expected, shown, sameValues, ok: sameValues && r.ended === !task.endless }
    }),
  }
}

export const taskOf = (id: string) => TASKS.find((t) => t.id === id)
