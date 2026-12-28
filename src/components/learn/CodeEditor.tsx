import { useEffect, useRef, type RefObject } from 'react'

const LINE = 22
const PAD = 8

interface Props {
  source: string
  readOnly?: boolean
  onChange: (source: string) => void
  onSubmit: () => void
  /** Memory address of each 1-based line that produces a byte. */
  addresses: Map<number, number>
  errorLines: Set<number>
  /** Line of the instruction being carried out. */
  activeLine: number | null
  /** Line of the data byte being read or written. */
  dataLine: number | null
  inputRef: RefObject<HTMLTextAreaElement | null>
}

/** The assembly source, with memory addresses beside it and the line being executed marked. */
export function CodeEditor(props: Props) {
  const { source, addresses, errorLines, activeLine, dataLine, inputRef } = props
  const underlay = useRef<HTMLDivElement>(null)
  const gutter = useRef<HTMLDivElement>(null)
  const lines = source.split('\n')

  const syncScroll = () => {
    const y = inputRef.current?.scrollTop ?? 0
    if (underlay.current) underlay.current.style.transform = `translateY(${-y}px)`
    if (gutter.current) gutter.current.style.transform = `translateY(${-y}px)`
  }

  // Keep the line being executed in sight.
  useEffect(() => {
    const el = inputRef.current
    if (!el || activeLine === null || document.activeElement === el) return
    const top = PAD + (activeLine - 1) * LINE
    if (top < el.scrollTop || top + LINE > el.scrollTop + el.clientHeight) el.scrollTop = Math.max(0, top - LINE * 2)
  }, [activeLine, inputRef])

  const mark = (n: number) =>
    errorLines.has(n) ? 'bg-fault-bg' : n === activeLine ? 'bg-go' : n === dataLine ? 'bg-[#fbe0d5]' : ''

  return (
    <div className="flex w-full overflow-hidden border-[1.5px] border-ink bg-white" style={{ minHeight: Math.min(source.trimEnd().split('\n').length, 14) * LINE + 2 * PAD + 3 }}>
      <div className="w-9 flex-none overflow-hidden border-r border-rule" aria-hidden="true">
        <div ref={gutter} style={{ paddingTop: PAD }}>
          {lines.map((_, i) => {
            const n = i + 1
            return (
              <div key={n} className={`mono pr-2 text-right text-[13px] ${mark(n)} ${errorLines.has(n) ? 'font-medium text-fault' : n === activeLine ? 'font-medium text-ink' : 'text-ink-2'}`} style={{ height: LINE, lineHeight: `${LINE}px` }}>
                {errorLines.has(n) ? '!' : addresses.get(n) ?? ''}
              </div>
            )
          })}
        </div>
      </div>
      <div className="relative min-w-0 flex-1 overflow-hidden">
        <div ref={underlay} className="absolute inset-x-0 top-0" style={{ paddingTop: PAD }} aria-hidden="true">
          {lines.map((_, i) => (
            <div key={i} style={{ height: LINE }} className={mark(i + 1)}
              data-testid={i + 1 === activeLine ? 'active-line' : undefined} data-line={i + 1} />
          ))}
        </div>
        <textarea
          ref={inputRef} readOnly={props.readOnly} value={source} spellCheck={false} wrap="off" aria-label="Your program, one command per line" data-testid="asm-source"
          className="mono absolute inset-0 h-full w-full resize-none whitespace-pre bg-transparent px-2 text-[13px] outline-none"
          style={{ lineHeight: `${LINE}px`, paddingTop: PAD, paddingBottom: PAD }}
          onScroll={syncScroll}
          onChange={(e) => props.onChange(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); props.onSubmit() }
            if (e.key === 'Escape') e.currentTarget.blur()
          }}
        />
      </div>
    </div>
  )
}
