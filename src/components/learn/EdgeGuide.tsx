import { programEnded, signalText, stateBits, stateLetter, stateTable } from '../../content/course'
import { disassemble } from '../../cpu/instructionSet'
import { useView } from '../../hooks/useView'
import { useLab } from '../../stores/labStore'

/** Read the actual pre-edge evaluation even while the captured value is on screen. */
export function EdgeGuide() {
  const view = useView()
  const { history, config, cellKinds } = useLab()
  const high = view.state.clk === 1
  const last = high && view.live ? history[history.length - 1] : undefined
  const state = last?.before ?? view.state
  const ev = last?.evaluation ?? view.ev
  const stopped = !view.manual && programEnded(view.state, cellKinds)
  const row = stateTable(config).find(r => r.step === state.microstep &&
    (r.command === null || parseInt(r.opcode, 2) === state.ir >> 4))
  const driver = ev.bus.drivers[0]?.source
  const load = ev.loads[0]
  const count = load?.signal === 'CE'
  const value = load?.value
  const label = (n: number) => stateLetter(n) + ' ' + stateBits(n)
  const previous = history[history.length - 1]
  const advanced = !view.manual && !high && view.live && !view.transfer && previous && !previous.manual
  const transition = advanced ? label(previous.before.microstep) + ' → ' + label(state.microstep)
    : row ? label(row.step) + ' → ' + label(row.next) : 'Next state'
  const transfer = ev.bus.status === 'contention' ? 'Bus conflict'
    : count ? 'PC + 1 · no bus'
    : driver ? (driver === 'RAM' ? 'RAM[' + state.mar + ']' : driver) + ' → ' + (load?.target ?? 'bus')
    : 'Select signals'
  const capture = value == null ? 'No write' : load.target + ' ← ' +
    (load.target === 'IR' ? disassemble(value, config) : value)
  if (stopped) return <div className="stop-note">
    <strong>↓ Last falling edge · {transition}</strong>
    <p>Clock stopped before fetch · PC = {state.pc} · no further write</p>
  </div>
  return <div className="edges" data-testid="edge-guide">
    <div className="bus-phase" data-on={!high}>
      <small>{count ? 'CE' : signalText(ev.word) || 'Bus'}</small><b>{transfer}</b>
    </div>
    <div className="rise-phase" data-on={high}>
      <small>↑ {high ? 'Captured on rise' : 'Rising edge'}</small><b>{capture}</b>
    </div>
    <div className="fall-phase" data-on={!!advanced}>
      <small>↓ {advanced ? 'Last falling edge' : 'Falling edge'}</small><b>{view.manual ? 'Manual control' : transition}</b>
    </div>
  </div>
}
