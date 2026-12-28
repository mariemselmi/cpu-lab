// Segment order a..g, as bits 6..0 of the patterns in the display EEPROM sketch (0x7e = "0").
const SEGMENTS: Record<string, number> = {
  '0': 0x7e, '1': 0x30, '2': 0x6d, '3': 0x79, '4': 0x33, '5': 0x5b, '6': 0x5f, '7': 0x70, '8': 0x7f, '9': 0x7b,
  A: 0x77, B: 0x1f, C: 0x4e, D: 0x3d, E: 0x4f, F: 0x47, '-': 0x01, ' ': 0x00,
}

export function SevenSegmentDigit({ x, y, char, w = 24, h = 42, t = 4 }: { x: number; y: number; char: string; w?: number; h?: number; /** Segment thickness. */ t?: number }) {
  const bits = SEGMENTS[char] ?? 0
  const g = 1 // gap
  const hw = w - 2 * t
  const vh = (h - 3 * t) / 2
  const hseg = (sx: number, sy: number) =>
    `M ${sx + g} ${sy + t / 2} l ${t / 2} ${-t / 2} h ${hw - 2 * g - t} l ${t / 2} ${t / 2} l ${-t / 2} ${t / 2} h ${-(hw - 2 * g - t)} z`
  const vseg = (sx: number, sy: number) =>
    `M ${sx + t / 2} ${sy + g} l ${t / 2} ${t / 2} v ${vh - 2 * g - t} l ${-t / 2} ${t / 2} l ${-t / 2} ${-t / 2} v ${-(vh - 2 * g - t)} z`
  const paths = [
    hseg(x + t, y),                      // a
    vseg(x + w - t, y + t),              // b
    vseg(x + w - t, y + 2 * t + vh),     // c
    hseg(x + t, y + h - t),              // d
    vseg(x, y + 2 * t + vh),             // e
    vseg(x, y + t),                      // f
    hseg(x + t, y + t + vh),             // g
  ]
  return (
    <g>
      {paths.map((d, i) => {
        const on = (bits >> (6 - i)) & 1
        return <path key={i} d={d} fill={on ? '#ff3b2b' : '#3a1c19'} />
      })}
    </g>
  )
}

/** Text on the 4-digit display: an empty sign digit, then three digits. */
export const displayText = (value: number) => ' ' + String(value & 0xff).padStart(3, '0')
