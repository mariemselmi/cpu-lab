import { createContext, useContext, useMemo } from 'react'
import { useShallow } from 'zustand/react/shallow'
import { programEnded } from '../content/course'
import { evaluate } from '../cpu/CPU'
import { selectView, useLab, type MachineView } from '../stores/labStore'

export const PreviewContext = createContext<MachineView | null>(null)

/**
 * The machine state to render: live, or the trace snapshot under inspection.
 * Nothing sends or stores when no command will be carried out: once the program is
 * over, while there is none, or while the code on screen is not the one in memory.
 */
export function useView(): MachineView {
  const view = useLab(useShallow(selectView))
  const config = useLab((s) => s.config)
  const over = useLab((s) => s.layout === 'guided' && s.controlMode === 'auto' && s.inspectIndex === null &&
    (programEnded(s.cpu, s.cellKinds) || !s.cellKinds.includes('instruction') || s.source !== s.loadedSource))
  const shown = useMemo(() => over
    ? { ...view, ev: { ...evaluate(view.state, { config, control: { source: 'manual', word: 0 } }), decoded: view.ev.decoded } }
    : view, [view, over, config])
  return useContext(PreviewContext) ?? shown
}
