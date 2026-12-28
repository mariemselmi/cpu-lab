import { useState } from 'react'
import { executeAlu } from '../../cpu/alu'
import { parseByte } from '../../cpu/memory'
import { aluBenchProgram } from '../../content/course'
import { ALU_BENCH_OPS, ALU_BENCH_UNARY } from '../../cpu/programs'
import { toBinSpaced } from '../../cpu/registers'
import { useLab } from '../../stores/labStore'

/**
 * Try an ALU operation: choose the operation and operands, and a short
 * program (load, operate, output) is assembled and loaded so the
 * operation can be watched one clock cycle at a time.
 */
export function AluBench({ compact = false }: { compact?: boolean }) {
  const extConfig = useLab((s) => s.extConfig)
  const applySetup = useLab((s) => s.applySetup)
  const [op, setOp] = useState<string>('ADD')
  const [aText, setAText] = useState('28')
  const [bText, setBText] = useState('14')
  const a = parseByte(aText)
  const b = parseByte(bText)
  const unary = ALU_BENCH_UNARY.has(op)
  const available = ALU_BENCH_OPS.filter((m) => extConfig.instructions.some((d) => d.mnemonic === m))
  const def = extConfig.aluOps.find((o) => o.name === op)
  const valid = a !== null && (unary || b !== null)
  const preview = valid && def ? executeAlu(def, a!, b ?? 0) : null
  const original = op === 'ADD' || op === 'SUB'

  const load = () => {
    if (!valid) return
    applySetup({
      cpuMode: original ? undefined : 'extended',
      controlMode: 'auto',
      source: aluBenchProgram(op, a!, b ?? 0),
      programName: `ALU bench: ${op}`,
      programId: 'op',
    })
  }

  return (
    <div className="flex flex-col gap-1.5 text-[13px]" data-testid="alu-bench">
      <div className="flex flex-wrap items-end gap-1.5">
        <label className="flex flex-col"><span className="label">A</span>
          <input className={`field mono w-[68px] ${a === null ? 'border-fault' : ''}`} value={aText} onChange={(e) => setAText(e.target.value)} aria-label="Operand A" data-testid="bench-a" /></label>
        <label className="flex flex-col"><span className="label">Operation</span>
          <select className="field mono" value={op} onChange={(e) => setOp(e.target.value)} aria-label="ALU operation" data-testid="bench-op">
            {available.map((m) => <option key={m} value={m}>{m}</option>)}
          </select></label>
        <label className="flex flex-col"><span className="label">B</span>
          <input className={`field mono w-[68px] ${!unary && b === null ? 'border-fault' : ''}`} value={unary ? '' : bText} disabled={unary} onChange={(e) => setBText(e.target.value)} aria-label="Operand B" data-testid="bench-b" /></label>
        <button className="btn btn-primary btn-sm h-[26px]" onClick={load} disabled={!valid} data-testid="bench-load">Load</button>
      </div>
      <p className="text-[12px] text-ink-2" data-testid="bench-preview">
        {!valid ? 'Operands are 0–255 (decimal, 0x.. or 0b..).'
          : preview && def ? <>{def.expression}: expect <span className="mono text-ink">{preview.result}</span>{!compact && <> (<span className="mono">{toBinSpaced(preview.result)}</span>), carry {preview.carry ? 1 : 0}, zero {preview.zero ? 1 : 0}.{original ? '' : ' Uses extended mode.'}</>}</>
          : 'This operation is not defined in the extended configuration.'}
      </p>
      {!compact && <p className="text-[12px] text-ink-2">Loads <span className="mono">LDA 14 / {op}{unary ? '' : ' 15'} / OUT</span>. Then step the clock to watch each transfer.</p>}
    </div>
  )
}
