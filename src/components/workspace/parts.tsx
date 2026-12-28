import type { ReactNode } from 'react'
import { labSignalInfo as SIGNAL_INFO } from '../../content/course'
import type { SignalName } from '../../cpu/types'
import { signalColor } from './layout'

/* ---------- LEDs ---------- */

export type LedColor = 'red' | 'green' | 'yellow' | 'blue' | 'orange' | 'grey'

const LED: Record<LedColor, { on: string; onEdge: string; off: string; offEdge: string }> = {
  red: { on: '#ee3324', onEdge: '#a31d12', off: '#dcbab5', offEdge: '#a98782' },
  green: { on: '#2fb84a', onEdge: '#1c7a30', off: '#bcd5bf', offEdge: '#86a78b' },
  yellow: { on: '#f1bd12', onEdge: '#a57f08', off: '#e3d9ad', offEdge: '#b1a572' },
  blue: { on: '#2f80f0', onEdge: '#1b55a8', off: '#bccbe2', offEdge: '#8598b8' },
  orange: { on: '#e2622f', onEdge: '#9a3412', off: '#ecd0c3', offEdge: '#bf9a88' },
  grey: { on: '#5a636d', onEdge: '#2f363d', off: '#d5d9dc', offEdge: '#9aa1a7' },
}

export function Led(props: {
  cx: number
  cy: number
  color: LedColor
  on: boolean
  r?: number
  title?: string
  onClick?: () => void
  testId?: string
}) {
  const { cx, cy, color, on, r = 5.5, title, onClick, testId } = props
  const c = LED[color]
  return (
    <g
      className={onClick ? 'ws-clickable' : undefined}
      onClick={onClick ? (e) => { e.stopPropagation(); onClick() } : undefined}
      data-testid={testId}
      data-on={on ? '1' : '0'}
    >
      {title && <title>{title}</title>}
      {/* The lit state is a filled lens with a light core; the unlit lens is pale. */}
      {on && <circle cx={cx} cy={cy} r={r + 2.6} fill={c.on} opacity={0.22} />}
      <circle cx={cx} cy={cy} r={r} fill={on ? c.on : c.off} stroke={on ? c.onEdge : c.offEdge} strokeWidth={1} />
      {on && <circle cx={cx - r * 0.25} cy={cy - r * 0.28} r={r * 0.36} fill="#fff" opacity={0.75} />}
    </g>
  )
}

/** A row of LEDs showing a register value, most significant bit first, with the bit value printed below. */
export function BitLeds(props: {
  x: number
  y: number
  value: number
  width: 4 | 8
  color: LedColor | ((bit: number) => LedColor)
  pitch?: number
  name: string
  onBit?: (bit: number) => void
  selectedBit?: number
  testId?: string
}) {
  const { x, y, value, width, color, pitch = 17, name, onBit, selectedBit, testId } = props
  const leds = []
  for (let i = 0; i < width; i++) {
    const bit = width - 1 - i
    const on = ((value >> bit) & 1) === 1
    const cx = x + i * pitch + (width === 8 && i >= 4 ? 5 : 0)
    leds.push(
      <g key={bit}>
        {selectedBit === bit && <rect x={cx - 8} y={y - 9} width={16} height={31} fill="none" stroke="#15171a" strokeWidth={1.5} rx={2} />}
        <Led
          cx={cx} cy={y} on={on}
          color={typeof color === 'function' ? color(bit) : color}
          title={`${name} bit ${bit} (weight ${1 << bit}) = ${on ? 1 : 0}`}
          onClick={onBit ? () => onBit(bit) : undefined}
          testId={testId ? `${testId}-bit${bit}` : undefined}
        />
        <text x={cx} y={y + 19} textAnchor="middle" className="ws-mono-sm" fill={on ? '#20252b' : '#8a9198'} style={on ? { fill: '#20252b', fontWeight: 500 } : undefined}>
          {on ? 1 : 0}
        </text>
      </g>,
    )
  }
  return <g>{leds}</g>
}

/* ---------- integrated circuits ---------- */

const PIN_PITCH = 5
export const CHIP_H = 22
export const chipWidth = (pins: number) => (pins / 2) * PIN_PITCH + 6

/** A DIP package seen from above: body, pin-1 notch, legs and the part number. */
export function Chip({ x, y, pins, label }: { x: number; y: number; pins: number; label: string }) {
  const w = chipWidth(pins)
  const legs = []
  for (let i = 0; i < pins / 2; i++) {
    const lx = x + 4 + i * PIN_PITCH
    legs.push(<rect key={`t${i}`} x={lx} y={y - 4} width={2.6} height={4.5} fill="#aeb3b8" />)
    legs.push(<rect key={`b${i}`} x={lx} y={y + CHIP_H - 0.5} width={2.6} height={4.5} fill="#aeb3b8" />)
  }
  return (
    <g>
      <title>{label} ({pins}-pin DIP)</title>
      {legs}
      <rect x={x} y={y} width={w} height={CHIP_H} rx={1.5} fill="#292b2e" stroke="#17181a" strokeWidth={0.8} />
      <path d={`M ${x} ${y + CHIP_H / 2 - 3.5} a 3.5 3.5 0 0 1 0 7 z`} fill="#45484c" />
      <text x={x + w / 2 + 2} y={y + CHIP_H / 2 + 3} textAnchor="middle" className="ws-chip">{label}</text>
    </g>
  )
}

/* ---------- breadboard module ---------- */

export function BreadboardDefs() {
  return (
    <defs>
      <pattern id="bb-holes" width={8} height={8} patternUnits="userSpaceOnUse">
        <rect x={3.1} y={3.1} width={1.8} height={1.8} rx={0.4} fill="#cfc9b8" />
      </pattern>
    </defs>
  )
}

export interface ChipSpec { label: string; pins: number }

export function Board(props: {
  x: number
  y: number
  w: number
  h: number
  title: string
  note?: string
  chips: ChipSpec[]
  selected: boolean
  captured?: boolean
  /** Faded because it takes no part in the current microstep. */
  dimmed?: boolean
  onSelect: () => void
  testId: string
  children?: ReactNode
}) {
  const { x, y, w, h, title, note, chips, selected, captured, dimmed, onSelect, testId, children } = props
  let cx = 14
  const chipY = 50
  return (
    <g
      transform={`translate(${x} ${y})`}
      className="ws-clickable"
      onClick={(e) => { e.stopPropagation(); onSelect() }}
      data-testid={testId}
      data-selected={selected ? '1' : '0'}
      data-dimmed={dimmed ? '1' : '0'}
      opacity={dimmed ? 0.75 : 1}
      style={{ transition: 'opacity 250ms' }}
      role="button"
      tabIndex={0}
      aria-label={`${title}${selected ? ' (selected)' : ''}`}
      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); onSelect() } }}
    >
      <rect width={w} height={h} rx={3} fill="#f2efe6" stroke={selected ? '#15171a' : '#c9c4b3'} strokeWidth={selected ? 2.2 : 1} />
      {/* tie-point field, power rails and the centre channel the DIP packages straddle */}
      <rect x={6} y={24} width={w - 12} height={h - 30} fill="url(#bb-holes)" />
      <line x1={8} y1={26.5} x2={w - 8} y2={26.5} stroke="#cf5a4e" strokeWidth={1} opacity={0.6} />
      <line x1={8} y1={h - 8.5} x2={w - 8} y2={h - 8.5} stroke="#4c7db3" strokeWidth={1} opacity={0.6} />
      <line x1={8} y1={chipY + CHIP_H / 2} x2={w - 8} y2={chipY + CHIP_H / 2} stroke="#e0dbcb" strokeWidth={4} />
      <text x={12} y={19} className="ws-title" style={{ fontSize: 18 }}>{title}</text>
      {note && <text x={w - 12} y={17} textAnchor="end" className="ws-sub">{note}</text>}
      {chips.map((c, i) => {
        const el = <Chip key={i} x={cx} y={chipY} pins={c.pins} label={c.label} />
        cx += chipWidth(c.pins) + 8
        return el
      })}
      {children}
      {captured && (
        <g>
          <rect x={1.5} y={1.5} width={w - 3} height={h - 3} rx={2.5} fill="none" stroke="#14713f" strokeWidth={2} strokeDasharray="6 3" />
        </g>
      )}
    </g>
  )
}

/** A printed label with a value, like label-maker tape stuck on the board. */
export function Readout(props: { x: number; y: number; anchor?: 'start' | 'end'; parts: { text: string; testId?: string; dim?: boolean }[]; title?: string }) {
  const { x, y, anchor = 'end', parts, title } = props
  const chars = parts.reduce((n, p) => n + p.text.length, 0) + (parts.length - 1) * 2
  const w = chars * 7.85 + 12
  const left = anchor === 'end' ? x - w : x
  return (
    <g>
      {title && <title>{title}</title>}
      <rect x={left} y={y - 13} width={w} height={18} rx={1.5} fill="#fff" stroke="#c4c8cb" strokeWidth={0.8} />
      <text x={left + 6} y={y} className="ws-mono" xmlSpace="preserve">
        {parts.map((p, i) => (
          <tspan key={i} data-testid={p.testId} fill={p.dim ? '#5a626b' : '#20252b'} dx={i === 0 ? 0 : 15.7}>{p.text}</tspan>
        ))}
      </text>
    </g>
  )
}

/** Control-signal indicator at a module: lit when the signal is asserted. A switch in manual mode. */
export function SignalTag(props: { x: number; y: number; name: SignalName; active: boolean; interactive: boolean; onToggle: () => void }) {
  const { x, y, name, active, interactive, onToggle } = props
  const info = SIGNAL_INFO[name]
  const w = 32
  return (
    <g
      className={interactive ? 'ws-clickable' : undefined}
      onClick={(e) => { if (interactive) { e.stopPropagation(); onToggle() } }}
      data-testid={`tag-${name}`}
      data-active={active ? '1' : '0'}
    >
      <title>{`${name} — ${info.title}: ${info.effect}${interactive ? ' Click to toggle.' : ''}`}</title>
      <rect x={x} y={y} width={w} height={15} rx={2} fill={active ? signalColor(name) : '#fbfaf5'} stroke={active ? signalColor(name) : '#a3a9ae'} strokeWidth={0.9} />
      <circle cx={x + 6.5} cy={y + 7.5} r={2.6} fill={active ? '#fff' : '#c9ced3'} stroke={active ? '#fff' : '#a3a9ae'} strokeWidth={0.6} />
      <text x={x + 20.5} y={y + 11.2} textAnchor="middle" className="ws-tag" fill={active ? '#fff' : '#5a626b'}>{name}</text>
    </g>
  )
}

/* ---------- seven-segment display ---------- */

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

/** Text shown by the 4-digit display (sign digit + three digits) for a register value. */
export function displayText(value: number, mode: 'unsigned' | 'signed' | 'hex'): string {
  if (mode === 'hex') return '  ' + (value & 0xff).toString(16).toUpperCase().padStart(2, '0')
  if (mode === 'signed') {
    const v = value & 0x80 ? (value & 0xff) - 256 : value & 0xff
    return (v < 0 ? '-' : ' ') + String(Math.abs(v)).padStart(3, '0')
  }
  return ' ' + String(value & 0xff).padStart(3, '0')
}
