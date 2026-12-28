import { useEffect } from 'react'
import { useLab } from '../stores/labStore'

export const SHORTCUTS: { key: string; action: string }[] = [
  { key: 'Space', action: 'Run / pause the clock' },
  { key: 'C', action: 'Clock step: one full clock cycle (one microstep)' },
  { key: 'E', action: 'Single clock edge (rising, then falling)' },
  { key: 'I', action: 'Instruction step: run to the next state 000' },
  { key: 'B', action: 'Step back one clock cycle' },
  { key: 'R', action: 'Reset' },
  { key: 'M', action: 'Toggle manual / automatic control' },
  { key: 'V', action: 'Toggle breadboard / schematic view' },
  { key: '+ / −', action: 'Zoom the workspace' },
  { key: '0', action: 'Fit the workspace to the window' },
  { key: 'Esc', action: 'Return from a trace snapshot to the live machine; clear selection' },
]

function isTyping(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false
  return target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)
}

/** Global laboratory shortcuts. Disabled while typing in a field. */
export function useKeyboardShortcuts(enabled: boolean): void {
  useEffect(() => {
    if (!enabled) return
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || isTyping(e.target)) return
      const lab = useLab.getState()
      const key = e.key.toLowerCase()
      if (lab.layout === 'guided') {
        if (key === 'e' || (key === 'c' && (lab.transfer || lab.running || lab.cpu.clk))) return
        if (lab.inspectIndex !== null && key !== 'escape') return
        if (key === 'm' || key === 'v') return
        // An exercise with signal switches: only the clock pulse applies.
        if (lab.controlMode === 'manual' && key !== 'c' && key !== 'escape') return
        // Restarting loads the program again, because running it may have changed its data.
        if (key === 'r') { lab.assembleAndLoad(); return }
        // The program on screen is not the one in memory yet: load it first.
        if (lab.source !== lab.loadedSource && [' ', 'c', 'i', 'e'].includes(key)) return
      }
      switch (key) {
        case ' ':
          // Let Space activate a focused button instead of toggling the clock.
          if (e.target instanceof HTMLElement && e.target.tagName === 'BUTTON') return
          e.preventDefault()
          if (lab.running) lab.pause()
          else lab.run()
          break
        case 'c': lab.clockStep(); break
        case 'e': lab.halfStep(); break
        case 'i': lab.stepInstruction(); break
        case 'b': lab.stepBack(); break
        case 'r': lab.reset(); break
        case 'm': lab.setControlMode(lab.controlMode === 'auto' ? 'manual' : 'auto'); break
        case 'v': lab.setView(lab.view === 'breadboard' ? 'schematic' : 'breadboard'); break
        case 'escape':
          if (lab.inspectIndex !== null) lab.inspect(null)
          else lab.select(null)
          break
        default: return
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [enabled])
}
