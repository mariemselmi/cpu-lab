import { FETCH_STATES, programEnded, signalText, stateBits, stateLetter } from '../../content/course'
import { describeTransfers } from '../../cpu/explain'
import { disassemble, findInstruction, keyForIr } from '../../cpu/instructionSet'
import { microProgramFor } from '../../cpu/microcode'
import { useView } from '../../hooks/useView'
import { useLab } from '../../stores/labStore'
import { useProgram } from './useProgram'

/**
 * The timing diagram of the command in progress: one clock period per state,
 * with the signals that are on and what they move. The value is on the bus
 * while the clock is low and is stored at the rising edge.
 */
export function CycleTrack({ onChoose }: { onChoose: (cycle: number) => void }) {
  const cpu = useLab((s) => s.cpu)
  const running = useLab((s) => s.running)
  const animated = useLab((s) => !!s.transfer)
  const view = useView()
  const config = useLab((s) => s.config)
  const history = useLab((s) => s.history)
  const inspectIndex = useLab((s) => s.inspectIndex)
  const current = useProgram()
  const { state } = view
  const over = useLab((s) => view.live && s.controlMode === 'auto' && programEnded(s.cpu, s.cellKinds))
  if (current.dirty || !current.asm.ok || !current.asm.listing.some((l) => l.kind === 'instruction')) {
    return <section className="state-strip pending-code" data-testid="no-cycles">{current.asm.ok ? 'Write a command, such as LDA 14. Its clock cycles appear here.' : `Correct line ${current.asm.errors[0].line} to see the clock cycles.`}</section>
  }
  // Once the program is over, the states of its last command stay on show.
  const address = over ? state.instrAddr : current.address
  const decoded = over || state.microstep >= 2
  const high = view.live && state.clk === 1
  // Until the IR holds the command, read it from memory: the states to come are then shown from the start.
  const command = decoded ? state.ir : state.ram[address]
  const key = keyForIr(command, config)
  const program = microProgramFor(config, key)[0]
  const known = findInstruction(config, key) !== undefined
  const t = over ? program.length : state.microstep
  const base = inspectIndex ?? history.length - (cpu.cycle - state.cycle) - (high ? 1 : 0)
  const first = state.cycle - t - (high ? 1 : 0)
  const locked = running || animated || cpu.clk === 1
  const length = known || decoded ? program.length : FETCH_STATES

  return (
    <section className="state-strip" aria-label="Clock cycles of this command" data-testid="cycle-track">
      <div className="phases" style={{ gridTemplateColumns: `repeat(${length}, minmax(0, 1fr))` }} data-testid="phases">
        <span style={{ gridColumn: `span ${FETCH_STATES}` }}><b>Fetch</b> the same for every command</span>
        {length > FETCH_STATES && <span style={{ gridColumn: `span ${length - FETCH_STATES}` }}><b>Execute</b> only for {disassemble(command, config)}</span>}
      </div>
      <ol className="state-list" style={{ gridTemplateColumns: `repeat(${length}, minmax(0, 1fr))` }}>
        {Array.from({ length }, (_, step) => {
          const isNow = step === t
          const i = base - (t - step)
          const past = step < t && i >= 0 && i < history.length && history[i].before.microstep === step && !history[i].manual ? history[i]
            : isNow && high ? history[history.length - 1] : null
          // A finished cycle shows the control word it really used: the registers may have changed since.
          const word = past ? past.evaluation.word : program[step]
          const cycle = first + step
          const detail = `${signalText(word)}: ${describeTransfers(word, 'ALU')}`
          return (
            <li key={step} data-testid={`timeline-T${step}`} data-past={step < t || (isNow && high) ? '1' : undefined} data-current={isNow ? '1' : '0'} aria-current={isNow ? 'step' : undefined}>
              <button disabled={locked} onClick={() => onChoose(cycle)} aria-label={`${isNow && view.live ? 'Step' : 'Preview'} cycle ${cycle + 1}. ${detail}`} title={detail}>
                <svg className="wave" viewBox="0 0 100 20" preserveAspectRatio="none" aria-hidden="true"><path d="M 0 18 H 50 V 2 H 100 V 18" /></svg>
                <span className="cycle-name">Cycle {cycle + 1} <small>{stateLetter(step)} {stateBits(step)}</small></span>
                <strong>{describeTransfers(word, 'ALU')}</strong>
                <span className="mono">{signalText(word)}</span>
              </button>
            </li>
          )
        })}
      </ol>
    </section>
  )
}
