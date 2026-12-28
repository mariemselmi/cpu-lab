import { useMemo } from 'react'
import { assemble } from '../../content/course'
import { useView } from '../../hooks/useView'
import { useLab } from '../../stores/labStore'

/** How the text in the editor relates to the machine: is it loaded, and which line is it on? */
export function useProgram() {
  const source = useLab((s) => s.source)
  const loadedSource = useLab((s) => s.loadedSource)
  const config = useLab((s) => s.config)
  const { state, ev } = useView()
  const asm = useMemo(() => assemble(source, config), [source, config])
  const dirty = source !== loadedSource

  /** Address of the instruction being fetched or carried out. */
  const address = state.microstep === 0 && state.clk === 0 ? state.pc : state.instrAddr
  const at = (a: number) => asm.listing.find((l) => l.address === a)
  const current = dirty ? undefined : at(address)
  const usesMemory = state.microstep >= 2 && (ev.bus.drivers.some((d) => d.source === 'RAM') || ev.loads.some((l) => l.target === 'RAM'))
  const data = dirty || !usesMemory ? undefined : at(state.mar)
  return {
    asm, dirty, address,
    /** The CPU is executing memory that the program never filled. */
    outside: !dirty && asm.ok && current?.kind !== 'instruction',
    activeLine: current?.line ?? null,
    dataLine: data?.line ?? null,
  }
}
