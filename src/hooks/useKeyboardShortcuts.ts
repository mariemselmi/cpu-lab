import { useEffect } from 'react'
import { useLab } from '../stores/labStore'

function isTyping(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false
  return target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)
}

/** Space plays, C steps one cycle, I one command, B goes back, R restarts. Off while typing in a field. */
export function useKeyboardShortcuts(enabled: boolean): void {
  useEffect(() => {
    if (!enabled) return
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || isTyping(e.target)) return
      const lab = useLab.getState()
      const key = e.key.toLowerCase()
      if (key === 'c' && (lab.transfer || lab.running || lab.cpu.clk)) return
      if (lab.inspectIndex !== null && key !== 'escape') return
      // The program on screen has a mistake, so it is not the one in memory.
      if (lab.source !== lab.loadedSource && [' ', 'c', 'i'].includes(key)) return
      switch (key) {
        case ' ':
          // Let Space activate a focused button instead of toggling the clock.
          if (e.target instanceof HTMLElement && e.target.tagName === 'BUTTON') return
          e.preventDefault()
          if (lab.running) lab.pause()
          else lab.run()
          break
        case 'c': lab.clockStep(); break
        case 'i': lab.stepInstruction(); break
        case 'b': lab.stepBack(); break
        // Restarting loads the program again, because running it may have changed its data.
        case 'r': lab.assembleAndLoad(); break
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
