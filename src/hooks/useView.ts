import { useShallow } from 'zustand/react/shallow'
import { selectView, useLab, type MachineView } from '../stores/labStore'

/** The machine state to render: live, or the trace snapshot under inspection. */
export function useView(): MachineView {
  return useLab(useShallow(selectView))
}
