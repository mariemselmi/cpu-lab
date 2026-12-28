/** Plain sentences about the machine, built from its evaluated state so they hold for any program. */
import { disassemble } from '../../cpu/instructionSet'
import type { MachineConfig, StateChange } from '../../cpu/types'
import type { HistoryEntry, MachineView } from '../../stores/labStore'

const NAME: Record<string, string> = {
  PC: 'the program counter (PC)', MAR: 'the memory address register (MAR)', RAM: 'memory (RAM)',
  IR: 'the instruction register (IR)', A: 'register A', B: 'register B', ALU: 'the ALU', OUT: 'the output register (OUT)',
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)
const list = (items: string[]) => items.length <= 1 ? items.join('') : `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`

/** What the coming clock cycle will do. */
export function describeNext(view: MachineView, config: MachineConfig): string {
  const { state, ev } = view
  const value = ev.bus.status === 'driven' ? ev.bus.value : null
  const driver = ev.bus.drivers[0]?.source
  const receivers = ev.loads.filter((l) => l.signal !== 'CE')
  const parts: string[] = []
  if (driver && value !== null) {
    const names = list(receivers.map((r) => r.target === 'RAM' ? `memory address ${state.mar}` : NAME[r.target]))
    const what = receivers.some((r) => r.target === 'IR') ? `the instruction ${disassemble(value, config)}`
      : driver === 'ALU' ? `the result ${value}`
      : String(value)
    const from = driver === 'RAM' ? `Memory address ${state.mar}` : cap(NAME[driver])
    parts.push(receivers.length ? `${from} sends ${what} over the bus to ${names}.` : `${from} puts ${what} on the bus, but nothing stores it.`)
  }
  if (ev.loads.some((l) => l.signal === 'CE')) parts.push('The program counter moves on by one.')
  return parts.join(' ') || 'No signal is on, so nothing moves.'
}

function describeChange(c: StateChange, config: MachineConfig): string {
  if (c.target === 'IR') return `IR holds ${disassemble(c.to, config)}`
  const label = c.target === 'RAM' ? `memory address ${c.address}` : c.label
  return c.from === c.to ? `${label} is still ${c.to}` : `${label} changed from ${c.from} to ${c.to}`
}

/** What a finished clock cycle did. */
export function describeDone(entry: HistoryEntry, config: MachineConfig): string {
  return entry.changes.length ? `${cap(list(entry.changes.map((c) => describeChange(c, config))))}.` : 'Nothing changed.'
}
