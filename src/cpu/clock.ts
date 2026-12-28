/**
 * Clock source.
 *
 * The clock module only produces edges; what an edge does is decided by the
 * CPU pipeline (CPU.ts). ClockGenerator is a small free-running oscillator
 * that calls back once per half period, alternating rising and falling edges.
 * It has no knowledge of React and can be driven by fake timers in tests.
 */

export const MIN_FREQUENCY = 0.5
export const MAX_FREQUENCY = 200
export const DEFAULT_FREQUENCY = 2

export function clampFrequency(hz: number): number {
  if (!Number.isFinite(hz)) return DEFAULT_FREQUENCY
  return Math.min(MAX_FREQUENCY, Math.max(MIN_FREQUENCY, hz))
}

/** Half period in milliseconds for a given frequency in hertz. */
export function halfPeriodMs(hz: number): number {
  return 500 / clampFrequency(hz)
}

/** Timers cannot fire much faster than this, so several edges are delivered per tick above it. */
const MIN_TICK_MS = 8

export class ClockGenerator {
  private timer: ReturnType<typeof setInterval> | null = null
  private frequency = DEFAULT_FREQUENCY
  private readonly onHalfCycle: () => boolean

  /**
   * @param onHalfCycle called for every clock edge; return false to stop the
   *                    oscillator (for example when the CPU halts).
   */
  constructor(onHalfCycle: () => boolean) {
    this.onHalfCycle = onHalfCycle
  }

  get running(): boolean {
    return this.timer !== null
  }

  setFrequency(hz: number): void {
    this.frequency = clampFrequency(hz)
    if (this.running) {
      this.stop()
      this.start()
    }
  }

  start(): void {
    if (this.timer !== null) return
    const half = halfPeriodMs(this.frequency)
    const interval = Math.max(half, MIN_TICK_MS)
    const edgesPerTick = Math.max(1, Math.round(interval / half))
    this.timer = setInterval(() => {
      for (let i = 0; i < edgesPerTick; i++) {
        if (!this.onHalfCycle()) {
          this.stop()
          return
        }
      }
    }, interval)
  }

  stop(): void {
    if (this.timer !== null) {
      clearInterval(this.timer)
      this.timer = null
    }
  }
}
