import { useEffect, useState } from 'react'
import { useLab } from '../stores/labStore'

/**
 * A page that needs the machine for its own demonstration borrows it: `begin`
 * sets it up, and leaving the page gives the user's own program back.
 * Returns false until the machine is ready.
 */
export function useBorrowedMachine(id: string, begin: () => void): boolean {
  const [ready, setReady] = useState<string | null>(null)
  useEffect(() => {
    const { source, programId, programName, frequency } = useLab.getState()
    useLab.getState().setLayout('guided')
    useLab.getState().setExercise(id)
    begin()
    setReady(id)
    return () => {
      const l = useLab.getState()
      l.setExercise(null)
      l.setControlMode('auto')
      l.setFrequency(frequency)
      l.select(null)
      l.openProgram({ id: programId, name: programName, source })
      l.dismissNotice()
    }
    // `begin` belongs to `id`.
  }, [id])
  return ready === id
}
