import type { ReactNode } from 'react'
import { FETCH_STATES, programEnded, signalText, stateBits, stateLetter } from '../../content/course'
import { describeTransfers } from '../../cpu/explain'
import { disassemble, findInstruction, keyForIr } from '../../cpu/instructionSet'
import { microProgramFor } from '../../cpu/microcode'
import { useView } from '../../hooks/useView'
import { useLab } from '../../stores/labStore'
import { useProgram } from './useProgram'

/** One clock pulse, low then high; the part already elapsed is drawn dark. */
function Wave({ low, high }: { low: boolean; high: boolean }) {
  const on = 'var(--color-accent)'
  const off = '#c3c9ce'
  return (
    <svg viewBox="0 0 100 18" preserveAspectRatio="none" className="block h-[18px] w-full" aria-hidden="true">
      <path d="M 100 3 V 15" stroke={off} strokeWidth={2} fill="none" vectorEffect="non-scaling-stroke" />
      <path d="M 50 15 V 3 H 100" stroke={high ? on : off} strokeWidth={high ? 3 : 2} fill="none" vectorEffect="non-scaling-stroke" />
      <path d="M 0 15 H 50" stroke={low ? on : off} strokeWidth={low ? 3 : 2} fill="none" vectorEffect="non-scaling-stroke" />
    </svg>
  )
}

/**
 * The states of the command in progress, under the clock signal itself:
 * the signals that are on, as the lecture lists them, and what they move.
 * A finished state can be opened again.
 */
export function CycleTrack({ aside }: { aside?: ReactNode }) {
  const view = useView()
  const config = useLab((s) => s.config)
  const history = useLab((s) => s.history)
  const inspectIndex = useLab((s) => s.inspectIndex)
  const inspect = useLab((s) => s.inspect)
  const current = useProgram()
  const { state, ev } = view
  const over = useLab((s) => view.live && s.controlMode === 'auto' && programEnded(s.cpu, s.cellKinds))
  // Once the program is over, the states of its last command stay on show.
  const address = over ? state.instrAddr : current.address
  const outside = !over && current.outside
  const decoded = over || state.microstep >= 2
  const high = view.live && state.clk === 1
  // Until the IR holds the command, read it from memory: the states to come are then shown from the start.
  const command = decoded ? state.ir : state.ram[address]
  const key = keyForIr(command, config)
  const program = microProgramFor(config, key)[0]
  const known = findInstruction(config, key) !== undefined
  const t = over ? program.length : state.microstep
  /** History index of cycle T`step` of this instruction, if it has been carried out. */
  const base = inspectIndex ?? history.length - (high ? 1 : 0)
  const indexOf = (step: number) => {
    const i = base - (t - step)
    return i >= 0 && i < history.length && history[i].before.microstep === step && !history[i].manual ? i : null
  }

  return (
    <section className="flex-none overflow-x-auto" aria-label="States of this command" data-testid="cycle-track">
      <div className="grid min-w-[820px] grid-cols-6 items-center gap-x-2 pb-1 text-[14px] lg:min-w-0">
        <p className={`col-span-3 truncate ${t >= FETCH_STATES ? 'text-ink-2' : ''}`}>
          <strong className="font-semibold">Fetch</strong> the command at address {address}
        </p>
        <div className="col-span-3 flex items-center gap-3">
        <p className={`min-w-0 flex-1 truncate ${t >= FETCH_STATES ? '' : 'text-ink-2'}`} data-testid="track-instruction">
          <strong className="font-semibold">Execute</strong>{' '}
          {outside ? <span className="text-fault">address {address}, which is after the end of your program</span>
            : <span className="mono font-medium">{disassemble(command, config)}</span>}
        </p>
        {aside}
        </div>
      </div>
      <ol className="grid min-w-[820px] grid-cols-6 gap-x-2 lg:min-w-0">
        {Array.from({ length: known || decoded ? program.length : FETCH_STATES }, (_, step) => {
          const done = step < t
          const isNow = step === t
          const index = done ? indexOf(step) : null
          const entry = index === null ? null : history[index]
          // A finished cycle shows the control word it really used: the registers may have changed since.
          const word = entry ? entry.evaluation.word : isNow && high ? history[history.length - 1].evaluation.word : program[step]
          const past = entry ?? (isNow && high ? history[history.length - 1] : null)
          const bus = past ? past.evaluation.bus.value : isNow ? ev.bus.value : null
          const toIr = step === 1
          const status = done ? 'done' : !isNow ? '' : !view.live ? 'looking back' : high ? 'stored' : view.transfer ? 'moving' : 'now'
          const show = step < FETCH_STATES || known || entry !== null
          const body = (
            <>
              <span className="flex items-baseline gap-2 text-[13px]">
                <span title={`State ${stateLetter(step)}`}><strong className="font-semibold">{stateLetter(step)}</strong> <span className="mono">{stateBits(step)}</span></span>
                <span className={isNow ? 'font-semibold' : ''}>{status}</span>
              </span>
              <span className="mono block truncate text-[17px] font-medium leading-snug" data-testid={`signals-${step}`}>{!show ? '\u00a0' : word === 0 ? '–' : signalText(word)}</span>
              <span className="block truncate text-[13px]">
                {!show ? '\u00a0' : word === 0 ? 'No signal on' : bus !== null && toIr ? '→ IR' : describeTransfers(word, 'ALU')}
                {bus !== null && show && word !== 0 && <span className="mono font-medium">{': '}{toIr ? disassemble(bus, config) : bus}</span>}
              </span>
            </>
          )
          const look = isNow ? 'border-accent bg-accent text-white' : done ? 'border-[#a9c3cf] bg-select text-ink' : 'border-rule-soft bg-white text-ink-2'
          return (
            <li key={step} data-testid={`timeline-T${step}`} data-current={isNow ? '1' : '0'} aria-current={isNow ? 'step' : undefined}>
              <Wave low={done || (isNow && (high || view.transfer !== null))} high={done || (isNow && high)} />
              {index !== null
                ? <button className={`mt-1.5 block w-full rounded-md border px-2.5 py-1.5 text-left hover:border-accent ${look}`} onClick={() => inspect(index)} title="Look at this cycle again">{body}</button>
                : <div className={`mt-1.5 rounded-md border px-2.5 py-1.5 ${look}`}>{body}</div>}
            </li>
          )
        })}
      </ol>
    </section>
  )
}
