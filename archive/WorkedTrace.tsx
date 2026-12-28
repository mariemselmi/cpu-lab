import { useMemo } from 'react'
import { CPU } from '../../cpu/CPU'
import { assemble } from '../../cpu/assembler'
import { explainStep } from '../../cpu/explain'
import { toBinSpaced } from '../../cpu/registers'
import type { MachineConfig } from '../../cpu/types'
import { navigate } from '../../hooks/useHashRoute'
import { useLab } from '../../stores/labStore'

interface Props {
  source: string
  config: MachineConfig
  /** Show only the n-th executed instruction (0-based); omit to show all. */
  only?: number
  maxCycles?: number
  /** Hide microsteps in which no control signal is asserted. */
  hideIdle?: boolean
  loadLabel?: string
}

/**
 * A worked example. The table is produced by executing the program on a
 * fresh instance of the simulation engine each time it is rendered, so it
 * always agrees with what the laboratory will do, including under edited
 * microcode.
 */
export function WorkedTrace({ source, config, only, maxCycles = 40, hideIdle, loadLabel = 'Load this example into the laboratory' }: Props) {
  const rows = useMemo(() => {
    const asm = assemble(source, config)
    if (!asm.ok) return null
    const cpu = new CPU(config, asm.image)
    const out: { n: number; addr: number; step: number; instr: string; signals: string; bus: string; title: string; changes: string }[] = []
    let instr = -1
    for (let i = 0; i < maxCycles && !cpu.halted; i++) {
      if (cpu.state.microstep === 0) instr++
      const before = cpu.state
      const ev = cpu.evaluation
      const title = explainStep(before, ev, false).title.replace(/^T\d — /, '')
      const r = cpu.clock()
      if (only !== undefined && instr !== only) { if (instr > only) break; continue }
      if (hideIdle && ev.signals.length === 0) continue
      out.push({
        n: i + 1,
        addr: before.microstep === 0 ? before.pc : before.instrAddr,
        step: before.microstep,
        instr: before.microstep < 2 ? '(fetch)' : ev.decoded.text,
        signals: ev.signals.join(' ') || '—',
        bus: ev.bus.status === 'driven' ? `${toBinSpaced(ev.bus.value!)} from ${ev.bus.drivers[0].source}` : '—',
        title,
        changes: r.changes.map((c) => c.target === 'FLAGS' ? `CF=${c.to & 1} ZF=${(c.to >> 1) & 1}` : `${c.label}=${c.to}`).join(', ') || '—',
      })
    }
    return out
  }, [source, config, only, maxCycles, hideIdle])

  const load = () => {
    useLab.getState().applySetup({ source, cpuMode: config.mode, controlMode: 'auto', programName: 'Worked example' })
    navigate('laboratory')
  }

  if (!rows) return <p className="text-fault">This example does not assemble under the current instruction set.</p>
  return (
    <div>
      <div className="overflow-x-auto">
        <table style={{ fontSize: 12.5 }}>
          <thead>
            <tr><th>Cycle</th><th>Addr</th><th>Step</th><th>Instruction</th><th>Control signals</th><th>Bus</th><th>Operation</th><th>After the clock edge</th></tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.n}>
                <td className="mono">{r.n}</td><td className="mono">{r.addr}</td><td className="mono">T{r.step}</td>
                <td className="mono">{r.instr}</td><td className="mono" style={{ whiteSpace: 'nowrap' }}>{r.signals}</td>
                <td className="mono" style={{ whiteSpace: 'nowrap' }}>{r.bus}</td><td>{r.title}</td><td className="mono">{r.changes}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <button className="btn btn-sm" onClick={load}>{loadLabel}</button>
    </div>
  )
}
