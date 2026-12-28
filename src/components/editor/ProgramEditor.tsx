import { useRef, useState } from 'react'
import { useLab } from '../../stores/labStore'

/** Assembly source editor with assembler diagnostics and program import / export. */
export function ProgramEditor() {
  const source = useLab((s) => s.source)
  const setSource = useLab((s) => s.setSource)
  const errors = useLab((s) => s.asmErrors)
  const assembleAndLoad = useLab((s) => s.assembleAndLoad)
  const programName = useLab((s) => s.programName)
  const clearRam = useLab((s) => s.clearRam)
  const [message, setMessage] = useState<{ text: string; bad: boolean } | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const gutterRef = useRef<HTMLDivElement>(null)
  const lines = source.split('\n').length
  const errorLines = new Set(errors.map((e) => e.line))

  const load = () => {
    const ok = assembleAndLoad()
    setMessage(ok
      ? { text: 'Assembled and loaded into RAM. The CPU was reset.', bad: false }
      : { text: 'Not loaded: correct the errors below.', bad: true })
  }

  const exportFile = () => {
    const text = useLab.getState().exportProgram()
    const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }))
    const a = document.createElement('a')
    a.href = url
    a.download = `${programName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'program'}.cpulab.json`
    a.click()
    URL.revokeObjectURL(url)
  }

  const importFile = async (file: File) => {
    try {
      useLab.getState().importProgram(await file.text())
      setMessage({ text: `Imported "${useLab.getState().programName}".`, bad: false })
    } catch (e) {
      setMessage({ text: `Import failed: ${(e as Error).message}`, bad: true })
    }
  }

  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex h-[236px] overflow-hidden rounded-sm border border-rule bg-white focus-within:border-accent">
        <div ref={gutterRef} className="mono w-8 flex-none select-none overflow-hidden border-r border-rule-soft bg-panel py-1 text-right text-[12.5px] leading-[18px] text-ink-2" aria-hidden="true">
          {Array.from({ length: lines }, (_, i) => (
            <div key={i} className={`pr-1 ${errorLines.has(i + 1) ? 'bg-fault-bg font-medium text-fault' : ''}`}>{i + 1}</div>
          ))}
        </div>
        <textarea
          className="mono min-w-0 flex-1 resize-none whitespace-pre px-1.5 py-1 text-[12.5px] leading-[18px] outline-none"
          value={source} spellCheck={false} wrap="off" aria-label="Assembly source" data-testid="asm-source"
          onChange={(e) => { setSource(e.target.value); setMessage(null) }}
          onScroll={(e) => { if (gutterRef.current) gutterRef.current.scrollTop = e.currentTarget.scrollTop }}
          onKeyDown={(e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); load() } }}
        />
      </div>

      <div className="flex flex-wrap items-center gap-1">
        <button className="btn btn-primary btn-sm" onClick={load} data-testid="btn-assemble" title="Assemble the source and load it into RAM (Ctrl+Enter)">Assemble and load</button>
        <button className="btn btn-sm" onClick={exportFile} data-testid="btn-export">Export</button>
        <button className="btn btn-sm" onClick={() => fileRef.current?.click()} data-testid="btn-import">Import</button>
        <button className="btn btn-sm" onClick={clearRam} data-testid="btn-clear-ram" title="Set all sixteen memory cells to zero and reset the CPU">Clear RAM</button>
        <input ref={fileRef} type="file" accept=".json,application/json" className="hidden" data-testid="import-file"
          onChange={(e) => { const f = e.target.files?.[0]; if (f) void importFile(f); e.target.value = '' }} />
      </div>

      {message && <p className={`text-[12.5px] ${message.bad ? 'text-fault' : 'text-ink-2'}`} data-testid="asm-message">{message.text}</p>}
      {errors.length > 0 && (
        <ul className="text-[12.5px] text-fault" data-testid="asm-errors">
          {errors.map((e, i) => <li key={i}><span className="mono">line {e.line}:</span> {e.message}</li>)}
        </ul>
      )}
      <p className="text-[11.5px] text-ink-2">
        <span className="mono">14: 28</span> puts 28 at address 14.
      </p>
    </div>
  )
}
