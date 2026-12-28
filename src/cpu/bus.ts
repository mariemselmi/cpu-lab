/**
 * The shared 8-bit data bus.
 *
 * Every bus source sits behind a tri-state buffer (74LS245). A source drives
 * the bus only while its output-enable signal is asserted. The bus value is
 * resolved from the enabled sources on every evaluation:
 *
 *   no source enabled   -> undriven. The value is undefined (null). The real
 *                          board has pull-down resistors, so the lines would
 *                          read 0, but a design that relies on that is wrong,
 *                          so the simulator reports any register load from an
 *                          undriven bus instead of latching a zero.
 *   one source enabled  -> driven. Lines the source does not drive (PC and IR
 *                          drive only bits 3..0) are held low by the pull-downs.
 *   several enabled     -> contention. Two outputs fight over the same wires;
 *                          the value is undefined and loads are inhibited.
 */
import { SIG, type AluState, type BusDriver, type BusState, type CPUState } from './types'

export function busDrivers(state: CPUState, word: number, alu: AluState): (BusDriver & { undefinedOutput?: boolean })[] {
  const drivers: (BusDriver & { undefinedOutput?: boolean })[] = []
  if (word & SIG.CO) drivers.push({ source: 'PC', signal: 'CO', value: state.pc & 0x0f, mask: 0x0f })
  if (word & SIG.RO) drivers.push({ source: 'RAM', signal: 'RO', value: state.ram[state.mar & 0x0f], mask: 0xff })
  if (word & SIG.IO) drivers.push({ source: 'IR', signal: 'IO', value: state.ir & 0x0f, mask: 0x0f })
  if (word & SIG.AO) drivers.push({ source: 'A', signal: 'AO', value: state.a & 0xff, mask: 0xff })
  if (word & SIG.EO) {
    drivers.push({
      source: 'ALU', signal: 'EO', value: alu.result ?? 0, mask: 0xff,
      undefinedOutput: alu.result === null,
    })
  }
  return drivers
}

export function resolveBus(state: CPUState, word: number, alu: AluState): BusState {
  const drivers = busDrivers(state, word, alu)
  if (drivers.length === 0) return { status: 'undriven', drivers, value: null, drivenMask: 0 }
  if (drivers.length > 1) {
    return { status: 'contention', drivers, value: null, drivenMask: drivers.reduce((m, d) => m | d.mask, 0) }
  }
  const [d] = drivers
  if (d.undefinedOutput) return { status: 'invalid', drivers, value: null, drivenMask: d.mask }
  return { status: 'driven', drivers, value: d.value & d.mask, drivenMask: d.mask }
}
