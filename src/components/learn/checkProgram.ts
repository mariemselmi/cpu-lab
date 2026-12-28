import { clockCycle } from '../../cpu/CPU'
import { assemble, programEnded } from '../../content/course'
import { createState } from '../../cpu/registers'
import type { ExecContext, MachineConfig } from '../../cpu/types'

/** Enough for the longest multiplication by repeated addition; endless loops stop here. */
export const CHECK_LIMIT = 20_000

export interface CheckResult {
  /** True when the display showed the expected value (at the end, or at any time if the program never ends). */
  correct: boolean
  /** False for an endless loop. */
  ended: boolean
  cycles: number
  /** Every value sent to the display, in order. */
  outputs: number[]
}

/**
 * Runs a program on a separate copy of the machine, using the same engine as
 * the live one, and compares what it displays with the expected value.
 * Returns null when the program does not assemble.
 */
export function checkProgram(source: string, config: MachineConfig, expected: number): CheckResult | null {
  const asm = assemble(source, config)
  if (!asm.ok) return null
  const ctx: ExecContext = { config, control: { source: 'auto' } }
  let state = createState(asm.image)
  const outputs: number[] = []
  let ended = false
  while (state.cycle < CHECK_LIMIT) {
    if (programEnded(state, asm.cellKinds)) { ended = true; break }
    const r = clockCycle(state, ctx)
    if (!r.applied) break
    const shown = r.changes.find((c) => c.target === 'OUT')
    if (shown) outputs.push(shown.to)
    state = r.state
  }
  const correct = ended ? outputs.length > 0 && outputs[outputs.length - 1] === expected : outputs.includes(expected)
  return { correct, ended, cycles: state.cycle, outputs }
}
