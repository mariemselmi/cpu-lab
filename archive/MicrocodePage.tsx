import { useState } from 'react'
import { selectorBits } from '../cpu/alu'
import { SIGNAL_INFO, flagIndex, formatWord } from '../cpu/controlUnit'
import { courseSignals } from '../content/course'
import { findInstruction, instructionKey, keyForIr } from '../cpu/instructionSet'
import { FLAG_CONDITIONS, microProgramFor } from '../cpu/microcode'
import { toBin } from '../cpu/registers'
import { SIG, STEPS_PER_INSTRUCTION, type MachineConfig, type OperandKind } from '../cpu/types'
import { navigate } from '../hooks/useHashRoute'
import { useLab } from '../stores/labStore'

interface Row { key: string; encoding: string; mnemonic: string; defined: boolean; original: boolean }

function rowsFor(config: MachineConfig): Row[] {
  const rows: Row[] = []
  for (let op = 0; op < 16; op++) {
    if (op === config.extPrefix) continue
    const def = findInstruction(config, `op:${op}`)
    rows.push({ key: `op:${op}`, encoding: `${toBin(op, 4)} aaaa`, mnemonic: def?.mnemonic ?? '(unassigned)', defined: !!def, original: !!def?.original })
  }
  if (config.extPrefix !== null) {
    for (const def of config.instructions.filter((d) => d.subOpcode !== undefined).sort((a, b) => a.subOpcode! - b.subOpcode!)) {
      rows.push({ key: instructionKey(def), encoding: `${toBin(config.extPrefix, 4)} ${toBin(def.subOpcode!, 4)}`, mnemonic: def.mnemonic, defined: true, original: false })
    }
  }
  return rows
}

export function MicrocodePage() {
  const cpuMode = useLab((s) => s.cpuMode)
  const config = useLab((s) => s.config)
  const cpu = useLab((s) => s.cpu)
  const controlMode = useLab((s) => s.controlMode)
  const setCpuMode = useLab((s) => s.setCpuMode)
  const setMicroWord = useLab((s) => s.setMicroWord)
  const resetExtConfig = useLab((s) => s.resetExtConfig)
  const editable = cpuMode === 'extended'
  const liveFlag = flagIndex(cpu)
  const [flag, setFlag] = useState<number | 'live'>('live')
  const [cell, setCell] = useState<{ key: string; step: number } | null>(null)
  const [allFlags, setAllFlags] = useState(true)
  const shownFlag = flag === 'live' ? liveFlag : flag
  const liveKey = keyForIr(cpu.ir, config)
  const signals = courseSignals(config)
  const rows = rowsFor(config)
  const selectedWord = cell ? microProgramFor(config, cell.key)[shownFlag][cell.step] : 0
  const selectedRow = cell ? rows.find((r) => r.key === cell.key) : null

  const toggle = (name: (typeof signals)[number]) => {
    if (!cell || !editable) return
    setMicroWord(cell.key, allFlags ? 'all' : shownFlag, cell.step, selectedWord ^ SIG[name])
  }

  return (
    <article className="notes" style={{ maxWidth: 1120 }}>
      <h1>Microcode</h1>
      <p>
        The control unit is a lookup table. Its address is formed from the flags, the opcode in the instruction
        register and the microstep counter; the word stored there lists the control signals to assert during that
        step. This page shows the table the simulator is using. The row and step now being executed by the machine
        in the laboratory are outlined.
      </p>
      <div className="aside" data-testid="microcode-mode-note">
        {editable ? (
          <>Extended mode: every cell can be edited, and instructions and ALU functions can be added below. Edits apply to
            the extended configuration only and are saved in this browser. Compatibility mode always uses the original ROM.{' '}
            <button className="btn btn-sm" onClick={() => { if (window.confirm('Discard all microcode edits, custom instructions and custom ALU operations?')) resetExtConfig() }} data-testid="btn-reset-ext">Restore default extended configuration</button></>
        ) : (
          <>Compatibility mode: this is the original ROM, transcribed from the published EEPROM programming sketch. It is read-only.{' '}
            <button className="btn btn-sm" onClick={() => setCpuMode('extended')} data-testid="btn-enable-ext">Switch to extended mode to edit</button></>
        )}
      </div>

      <h2>1. Microcode ROM</h2>
      <div className="flex flex-wrap items-center gap-2 text-[13px]">
        <span className="label">Flag condition (ROM address bits ZF, CF)</span>
        <div className="seg" role="group" aria-label="Flag condition">
          <button aria-pressed={flag === 'live'} onClick={() => setFlag('live')}>Current ({FLAG_CONDITIONS[liveFlag].label})</button>
          {FLAG_CONDITIONS.map((f) => (
            <button key={f.index} aria-pressed={flag === f.index} onClick={() => setFlag(f.index)} data-testid={`flag-cond-${f.index}`}>{f.label}</button>
          ))}
        </div>
      </div>
      <div className="overflow-x-auto">
        <table className="tbl mt-2" data-testid="microcode-table" style={{ fontSize: 12.5 }}>
          <thead>
            <tr>
              <th>Encoding</th><th>Instruction</th>
              {Array.from({ length: STEPS_PER_INSTRUCTION }, (_, t) => <th key={t}>T{t}{t < 2 ? ' (fetch)' : ''}</th>)}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => {
              const prog = microProgramFor(config, r.key)
              const isLiveRow = controlMode === 'auto' && r.key === liveKey
              return (
                <tr key={r.key} data-testid={`mc-row-${r.key}`} className={isLiveRow ? 'bg-[#f1f5f7]' : ''}>
                  <td className="mono whitespace-nowrap">{r.encoding}</td>
                  <td className={`mono ${r.defined ? 'font-medium' : 'text-ink-2'}`}>{r.mnemonic}</td>
                  {prog[shownFlag].map((word, t) => {
                    const differs = [0, 1, 2, 3].some((f) => prog[f][t] !== word)
                    const live = isLiveRow && cpu.microstep === t && shownFlag === liveFlag
                    const sel = cell?.key === r.key && cell.step === t
                    return (
                      <td key={t} className="p-0">
                        <button
                          className={`mono block w-full whitespace-nowrap px-1.5 py-1 text-left ${sel ? 'bg-select' : 'hover:bg-[#f0f2f1]'} ${live ? 'outline outline-2 -outline-offset-2 outline-accent' : ''}`}
                          onClick={() => setCell(sel ? null : { key: r.key, step: t })}
                          data-testid={`mc-${r.key}-${t}`}
                          aria-pressed={sel}
                          title={differs ? 'This step differs between flag conditions' : undefined}
                        >
                          {formatWord(word)}{differs && <span className="ml-1 text-accent" aria-label="depends on flags">*</span>}
                        </button>
                      </td>
                    )
                  })}
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      <p className="text-[13px] text-ink-2">
        * differs between flag conditions. Encoding <span className="mono">aaaa</span> is the 4-bit operand.
        {config.extPrefix !== null && <> Opcode <span className="mono">{toBin(config.extPrefix, 4)}</span> is the extension prefix: the low four bits select a second-level instruction instead of carrying an operand.</>}
      </p>

      {cell && selectedRow && (
        <div className="mt-2 border border-rule bg-panel p-3 text-[13px]" data-testid="mc-editor">
          <div className="flex flex-wrap items-baseline gap-x-3">
            <span className="font-semibold">{selectedRow.mnemonic} · T{cell.step} · {FLAG_CONDITIONS[shownFlag].label}</span>
            <span className="mono" data-testid="mc-editor-word">{formatWord(selectedWord)}</span>
            <span className="mono text-ink-2">{toBin(selectedWord & 0xffff, 16).replace(/(.{4})/g, '$1 ')}</span>
          </div>
          <div className="mt-2 flex flex-wrap gap-1">
            {signals.map((s) => {
              const on = (selectedWord & SIG[s]) !== 0
              return (
                <button
                  key={s} aria-pressed={on} disabled={!editable} onClick={() => toggle(s)} data-testid={`mc-toggle-${s}`}
                  title={`${SIGNAL_INFO[s].title}: ${SIGNAL_INFO[s].effect}`}
                  className={`mono h-[26px] min-w-[40px] rounded-sm border px-1.5 text-[12px] ${on ? 'border-[#143f78] bg-sig text-white' : 'border-rule bg-white'} ${editable ? 'cursor-pointer' : 'cursor-not-allowed opacity-70'}`}
                >
                  {s}
                </button>
              )
            })}
          </div>
          {editable ? (
            <label className="mt-2 flex items-center gap-1.5">
              <input type="checkbox" checked={allFlags} onChange={(e) => setAllFlags(e.target.checked)} data-testid="mc-all-flags" />
              Apply the change to all four flag conditions (clear to edit only {FLAG_CONDITIONS[shownFlag].label})
            </label>
          ) : (
            <p className="mt-2 text-ink-2">Read-only in compatibility mode.</p>
          )}
          {cell.step < 2 && editable && <p className="mt-1 text-fault">T0 and T1 are the fetch cycle. Changing them alters how every later step of this instruction is reached.</p>}
        </div>
      )}

      <h2>2. Control signals</h2>
      <p>
        Bits are listed in control-word order, most significant first. The ROM stores every signal active-high.
        Several chip inputs are active-low; on the breadboard those lines pass through inverters. The simulator
        works with the logical value throughout: "asserted" always means the described effect takes place.
      </p>
      <table>
        <thead><tr><th>Signal</th><th>Name</th><th>Effect when asserted</th><th>Type</th><th>Level at the chip</th></tr></thead>
        <tbody>
          {signals.map((s) => {
            const i = SIGNAL_INFO[s]
            return (
              <tr key={s}>
                <td className="mono font-medium">{s}</td><td>{i.title}</td><td>{i.effect}</td>
                <td>{i.kind === 'bus-out' ? 'drives bus' : i.kind === 'bus-in' ? 'captures bus' : 'control'}</td>
                <td>{i.extended ? 'simulator only' : i.activeLow ? 'active low' : 'active high'}</td>
              </tr>
            )
          })}
        </tbody>
      </table>

      <h2>3. ALU function table</h2>
      <AluSection />

      <h2>4. Instructions</h2>
      <InstructionSection />
    </article>
  )
}

function AluSection() {
  const cpuMode = useLab((s) => s.cpuMode)
  const config = useLab((s) => s.config)
  const setAluSelect = useLab((s) => s.setAluSelect)
  const addAluOp = useLab((s) => s.addAluOp)
  const removeAluOp = useLab((s) => s.removeAluOp)
  const editable = cpuMode === 'extended'
  const [name, setName] = useState('')
  const [formula, setFormula] = useState('')
  const [description, setDescription] = useState('')
  const [error, setError] = useState<string | null>(null)

  const submit = () => {
    const err = addAluOp({ name, formula, description })
    setError(err)
    if (!err) { setName(''); setFormula(''); setDescription('') }
  }
  const codes = editable ? Array.from({ length: 16 }, (_, i) => i) : [0, 1]

  return (
    <>
      <p>
        The ALU is told what to compute by a function selector, not by the opcode. {editable
          ? <>In extended mode the selector has four bits, <span className="mono">X2 X1 X0 SU</span>. Microcode asserts selector lines; this table decides which operation each code performs. Codes 0000 and 0001 are the original adder and are fixed.</>
          : <>In compatibility mode the only selector line is <span className="mono">SU</span>: 0 selects addition, 1 selects subtraction.</>}
      </p>
      <table data-testid="alu-table">
        <thead><tr><th>Selector</th><th>Operation</th><th>Result</th><th>Carry output</th></tr></thead>
        <tbody>
          {codes.map((sel) => {
            const id = config.aluSelect[sel]
            const op = config.aluOps.find((o) => o.id === id)
            return (
              <tr key={sel}>
                <td className="mono">{editable ? selectorBits(sel) : `SU=${sel}`}</td>
                <td>
                  {editable && sel >= 2 ? (
                    <select className="field" value={id ?? ''} onChange={(e) => setAluSelect(sel, e.target.value || null)} data-testid={`alu-select-${sel}`} aria-label={`Operation for selector ${selectorBits(sel)}`}>
                      <option value="">(unassigned)</option>
                      {config.aluOps.map((o) => <option key={o.id} value={o.id}>{o.name}{o.builtin ? '' : ' (custom)'}</option>)}
                    </select>
                  ) : <span className="mono font-medium">{op?.name}</span>}
                </td>
                <td className="mono">{op?.expression ?? '—'}</td>
                <td>{op?.carryRule ?? '—'}</td>
              </tr>
            )
          })}
        </tbody>
      </table>

      {editable && (
        <>
          <h3>Custom operations</h3>
          <p>
            A custom operation is a formula over <span className="mono">A</span> and <span className="mono">B</span> using
            {' '}<span className="mono">+ - &amp; | ^ ~ &lt;&lt; &gt;&gt;</span>, parentheses and constants 0–255 (decimal, <span className="mono">0x</span> or <span className="mono">0b</span>).
            The formula is parsed and interpreted by the simulator; it is not executed as program code. The result is the low
            eight bits; the carry output is 1 when the unwrapped value lies outside 0–255.
          </p>
          <div className="flex flex-wrap items-end gap-2 text-[13px]">
            <label className="flex flex-col"><span className="label">Name</span>
              <input className="field mono w-24" value={name} onChange={(e) => setName(e.target.value)} placeholder="NAND" data-testid="alu-name" maxLength={8} /></label>
            <label className="flex flex-col"><span className="label">Formula</span>
              <input className="field mono w-56" value={formula} onChange={(e) => setFormula(e.target.value)} placeholder="~(A & B)" data-testid="alu-formula" maxLength={80} spellCheck={false} /></label>
            <label className="flex flex-col"><span className="label">Description (optional)</span>
              <input className="field w-64" value={description} onChange={(e) => setDescription(e.target.value)} maxLength={120} /></label>
            <button className="btn btn-primary" onClick={submit} data-testid="alu-add">Add operation</button>
          </div>
          {error && <p className="text-[13px] text-fault" role="alert" data-testid="alu-error">{error}</p>}
          {config.aluOps.some((o) => !o.builtin) && (
            <table>
              <thead><tr><th>Name</th><th>Formula</th><th>Selector</th><th></th></tr></thead>
              <tbody>
                {config.aluOps.filter((o) => !o.builtin).map((o) => {
                  const sel = config.aluSelect.indexOf(o.id)
                  return (
                    <tr key={o.id}>
                      <td className="mono font-medium">{o.name}</td><td className="mono">{o.formula}</td>
                      <td className="mono">{sel >= 0 ? selectorBits(sel) : 'not assigned'}</td>
                      <td><button className="btn btn-sm" onClick={() => removeAluOp(o.id)}>Remove</button></td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          )}
        </>
      )}
    </>
  )
}

function InstructionSection() {
  const cpuMode = useLab((s) => s.cpuMode)
  const config = useLab((s) => s.config)
  const addInstruction = useLab((s) => s.addInstruction)
  const removeInstruction = useLab((s) => s.removeInstruction)
  const editable = cpuMode === 'extended'
  const [mnemonic, setMnemonic] = useState('')
  const [encoding, setEncoding] = useState('')
  const [operand, setOperand] = useState<OperandKind>('address')
  const [summary, setSummary] = useState('')
  const [error, setError] = useState<string | null>(null)

  const used = new Set(config.instructions.map(instructionKey))
  const freeOps = Array.from({ length: 16 }, (_, i) => i).filter((op) => op !== config.extPrefix && !used.has(`op:${op}`))
  const freeSubs = config.extPrefix === null ? [] : Array.from({ length: 16 }, (_, i) => i).filter((s) => !used.has(`ext:${s}`))

  const submit = () => {
    if (!encoding) { setError('Choose an encoding.'); return }
    const [kind, n] = encoding.split(':')
    const err = addInstruction(kind === 'op'
      ? { mnemonic, opcode: Number(n), operand, summary }
      : { mnemonic, opcode: config.extPrefix!, subOpcode: Number(n), operand: 'none', summary })
    setError(err)
    if (!err) { setMnemonic(''); setEncoding(''); setSummary('') }
  }

  if (!editable) {
    return (
      <p>
        Compatibility mode has the eleven original instructions; the five unassigned opcodes (1001–1101) perform
        only the fetch cycle. The complete list with encodings is on the{' '}
        <span className="ref" onClick={() => navigate('instructions')}>Instruction Set</span> page. Instructions can
        be added in extended mode.
      </p>
    )
  }
  return (
    <>
      <p>
        A new instruction is an encoding plus a row of microcode. Four-bit opcodes leave room for sixteen
        instructions with an operand; {freeOps.length} primary opcode{freeOps.length === 1 ? ' is' : 's are'} still free.
        Rather than widening the opcode, further instructions use the two-level encoding
        {' '}<span className="mono">{config.extPrefix !== null ? toBin(config.extPrefix, 4) : ''} ssss</span>, where the low four bits are a secondary opcode;
        such instructions have no operand. A new instruction starts with only the fetch cycle: select its T2–T4 cells
        in the ROM table above to give it behaviour.
      </p>
      <div className="flex flex-wrap items-end gap-2 text-[13px]">
        <label className="flex flex-col"><span className="label">Mnemonic</span>
          <input className="field mono w-24" value={mnemonic} onChange={(e) => setMnemonic(e.target.value)} placeholder="NAND" maxLength={6} data-testid="instr-mnemonic" /></label>
        <label className="flex flex-col"><span className="label">Encoding</span>
          <select className="field mono" value={encoding} onChange={(e) => setEncoding(e.target.value)} data-testid="instr-encoding">
            <option value="">choose…</option>
            {freeOps.map((op) => <option key={`op:${op}`} value={`op:${op}`}>{toBin(op, 4)} aaaa (primary opcode)</option>)}
            {freeSubs.map((s) => <option key={`ext:${s}`} value={`ext:${s}`}>{toBin(config.extPrefix!, 4)} {toBin(s, 4)} (extended, no operand)</option>)}
          </select></label>
        <label className="flex flex-col"><span className="label">Operand</span>
          <select className="field" value={encoding.startsWith('ext') ? 'none' : operand} disabled={encoding.startsWith('ext')} onChange={(e) => setOperand(e.target.value as OperandKind)} data-testid="instr-operand">
            <option value="address">memory address</option><option value="immediate">immediate value</option><option value="none">none</option>
          </select></label>
        <label className="flex flex-col"><span className="label">Summary (optional)</span>
          <input className="field w-64" value={summary} onChange={(e) => setSummary(e.target.value)} maxLength={120} /></label>
        <button className="btn btn-primary" onClick={submit} data-testid="instr-add">Add instruction</button>
      </div>
      {error && <p className="text-[13px] text-fault" role="alert" data-testid="instr-error">{error}</p>}
      <table>
        <thead><tr><th>Mnemonic</th><th>Encoding</th><th>Operand</th><th>Summary</th><th></th></tr></thead>
        <tbody>
          {config.instructions.filter((d) => !d.original).map((d) => (
            <tr key={instructionKey(d)}>
              <td className="mono font-medium">{d.mnemonic}</td>
              <td className="mono">{toBin(d.opcode, 4)} {d.subOpcode !== undefined ? toBin(d.subOpcode, 4) : 'aaaa'}</td>
              <td>{d.operand}</td><td>{d.summary}</td>
              <td><button className="btn btn-sm" onClick={() => removeInstruction(instructionKey(d))} data-testid={`instr-remove-${d.mnemonic}`}>Remove</button></td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  )
}
