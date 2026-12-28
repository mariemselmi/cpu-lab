import { useEffect, useState } from 'react'
import { disassemble } from '../../cpu/instructionSet'
import { parseByte } from '../../cpu/memory'
import { toBin, toHex } from '../../cpu/registers'
import { useView } from '../../hooks/useView'
import { useLab } from '../../stores/labStore'

/** One editable representation of a memory byte. Commits on Enter or when focus leaves. */
function ByteField(props: { address: number; value: number; base: 'bin' | 'hex' | 'dec'; disabled: boolean }) {
  const { address, value, base, disabled } = props
  const setRamCell = useLab((s) => s.setRamCell)
  const format = (v: number) => (base === 'bin' ? toBin(v) : base === 'hex' ? toHex(v) : String(v))
  const [text, setText] = useState(format(value))
  const [invalid, setInvalid] = useState(false)
  useEffect(() => { setText(format(value)); setInvalid(false) }, [value]) // eslint-disable-line react-hooks/exhaustive-deps

  const commit = () => {
    const parsed = parseByte(text, base)
    if (parsed === null) { setInvalid(text.trim() !== ''); if (text.trim() === '') setText(format(value)); return }
    setInvalid(false)
    if (parsed !== value) setRamCell(address, parsed)
    else setText(format(value))
  }
  return (
    <input
      className={`mono h-[21px] rounded-sm border bg-white px-1 text-[12.5px] ${invalid ? 'border-fault bg-fault-bg' : 'border-transparent hover:border-rule focus:border-accent'} ${base === 'bin' ? 'w-[78px]' : base === 'hex' ? 'w-[30px]' : 'w-[38px]'}`}
      value={text}
      disabled={disabled}
      spellCheck={false}
      aria-label={`RAM address ${address}, ${base === 'bin' ? 'binary' : base === 'hex' ? 'hexadecimal' : 'decimal'}`}
      aria-invalid={invalid}
      title={invalid ? `Not a valid ${base === 'bin' ? '8-bit binary' : base === 'hex' ? 'hexadecimal' : 'decimal (0..255)'} value` : undefined}
      data-testid={`ram-${address}-${base}`}
      onChange={(e) => setText(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === 'Enter') { commit(); (e.target as HTMLInputElement).blur() }
        if (e.key === 'Escape') { setText(format(value)); setInvalid(false); (e.target as HTMLInputElement).blur() }
      }}
    />
  )
}

/** Memory contents: sixteen cells, each editable in binary, hexadecimal or decimal. */
export function RamTable() {
  const view = useView()
  const config = useLab((s) => s.config)
  const cellKinds = useLab((s) => s.cellKinds)
  const selected = useLab((s) => s.selected)
  const select = useLab((s) => s.select)
  const { state } = view
  const written = view.lastEdge && state.clk === 1 ? view.lastEdge.changes.find((c) => c.target === 'RAM')?.address : undefined

  return (
    <table className="tbl" data-testid="ram-table">
      <thead>
        <tr><th>Addr</th><th>Binary</th><th>Hex</th><th>Dec</th><th>Meaning</th></tr>
      </thead>
      <tbody>
        {Array.from(state.ram).map((v, i) => {
          const kind = cellKinds[i]
          const isMar = i === state.mar
          const isPc = i === state.pc
          const picked = selected?.component === 'RAM' && selected.address === i
          return (
            <tr
              key={i}
              data-testid={`ram-row-${i}`}
              data-mar={isMar ? '1' : '0'}
              className={isMar ? 'bg-[#f6e7a8]' : picked ? 'bg-select' : written === i ? 'bg-[#e8f0f7]' : ''}
              onClick={() => select({ component: 'RAM', address: i })}
            >
              <td className="mono whitespace-nowrap">
                {String(i).padStart(2, ' ')} <span className="text-ink-2">{toBin(i, 4)}</span>
              </td>
              <td><ByteField address={i} value={v} base="bin" disabled={!view.live} /></td>
              <td><ByteField address={i} value={v} base="hex" disabled={!view.live} /></td>
              <td><ByteField address={i} value={v} base="dec" disabled={!view.live} /></td>
              <td className="whitespace-nowrap text-[12px]">
                {kind === 'data' ? <span>data: {v}</span>
                  : kind === 'instruction' ? <span className="mono">{disassemble(v, config)}</span>
                  : v === 0 ? <span className="text-ink-2">—</span>
                  : <span className="text-ink-2" title="Not placed by the assembler: shown as it would decode if executed"><span className="mono">{disassemble(v, config)}</span> ?</span>}
                {isMar && <span className="mono ml-1.5 rounded-sm border border-ink px-1 text-[10.5px]" title="Selected by the memory address register">MAR</span>}
                {isPc && <span className="mono ml-1 rounded-sm border border-[#1c7a30] px-1 text-[10.5px] text-[#1c7a30]" title="Address in the program counter: next instruction to fetch">PC</span>}
              </td>
            </tr>
          )
        })}
      </tbody>
    </table>
  )
}
