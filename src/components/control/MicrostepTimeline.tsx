import { FETCH_STATES, MAX_STATES, stateBits } from '../../content/course'
import { aluSelector, findAluOp } from '../../cpu/alu'
import { formatWord } from '../../cpu/controlUnit'
import { describeTransfers } from '../../cpu/explain'
import { keyForIr } from '../../cpu/instructionSet'
import { microProgramFor } from '../../cpu/microcode'
import { useView } from '../../hooks/useView'
import { useLab } from '../../stores/labStore'

/**
 * The clock cycles of the instruction in execution, each written as the
 * register transfer it performs. Read from the microcode ROM row that the
 * current instruction register selects.
 */
export function MicrostepTimeline() {
  const view = useView()
  const config = useLab((s) => s.config)
  const { state, ev } = view

  const aluName = (word: number) => {
    const op = findAluOp(config, config.aluSelect[aluSelector(word, config)] ?? null)
    return op ? `ALU (${op.expression})` : 'ALU'
  }

  if (view.manual) {
    return (
      <div className="flex flex-none items-center gap-3 border-b border-rule-soft bg-panel px-3 py-1.5 text-[13px]" data-testid="timeline">
        <span className="font-semibold">Manual transfer</span>
        <span className="mono" data-testid="timeline-manual">{describeTransfers(ev.word, aluName(ev.word))}</span>
        <span className="text-ink-2">takes effect at the next clock pulse</span>
      </div>
    )
  }

  const program = microProgramFor(config, keyForIr(state.ir, config))[ev.flagIndex]
  const decoded = state.microstep >= 2
  return (
    <ol className="grid flex-none grid-cols-6 gap-px border-b border-rule bg-rule" aria-label="Clock cycles of the current instruction" data-testid="timeline">
      {Array.from({ length: decoded ? program.length : MAX_STATES }, (_, t) => {
        const current = t === state.microstep
        const past = t < state.microstep
        const known = t < FETCH_STATES || decoded
        const word = program[t]
        return (
          <li
            key={t} data-testid={`timeline-T${t}`} data-current={current ? '1' : '0'} aria-current={current ? 'step' : undefined}
            className={`min-w-0 px-2 py-1 ${current ? 'bg-accent text-white' : past ? 'bg-select' : 'bg-panel'}`}
          >
            <div className="flex items-baseline gap-1.5 text-[12px]">
              <span className="mono font-medium">{stateBits(t)}</span>
              <span className={current ? 'text-[#d6e4ea]' : 'text-ink-2'}>
                {t < FETCH_STATES ? 'fetch' : decoded ? ev.decoded.text : 'execute'}{current ? ' · now' : past ? ' · done' : ''}
              </span>
            </div>
            <div className="truncate text-[13px] font-medium" title={known ? `${describeTransfers(word, aluName(word))} — ${formatWord(word)}` : undefined}>
              {known ? describeTransfers(word, aluName(word)) : <span className={current ? '' : 'font-normal text-ink-2'}>known after 001</span>}
            </div>
            <div className={`mono truncate text-[11px] ${current ? 'text-[#d6e4ea]' : 'text-ink-2'}`}>{known ? formatWord(word) : ' '}</div>
          </li>
        )
      })}
    </ol>
  )
}
