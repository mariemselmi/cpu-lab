/**
 * View A — breadboard laboratory.
 *
 * Every lit LED, highlighted jumper and printed value is computed from the
 * machine view (CPU state + evaluation) passed in; nothing here is animated
 * from a script.
 */
import { courseSignals, labSignalInfo as SIGNAL_INFO, programEnded, stateBits } from '../../content/course'
import { toBinSpaced, toHex } from '../../cpu/registers'
import { SIG, type ComponentId, type SignalName } from '../../cpu/types'
import { useLab, type MachineView } from '../../stores/labStore'
import {
  BB, BUS_BOTTOM, BUS_LINKS, BUS_TOP, COMPONENT_NAMES, COMPONENT_SIGNALS, MODULES, WIRE_COLORS, signalColor,
  busX, involvedModules, linkState, wireY, type ModuleGeom, type ModuleId,
} from './layout'
import { TransferLayer } from './TransferLayer'
import {
  BitLeds, Board, BreadboardDefs, Led, Readout, SevenSegmentDigit, SignalTag, displayText, type ChipSpec,
} from './parts'

const chip = (label: string, pins: number): ChipSpec => ({ label, pins })

const CHIPS: Record<ModuleId, ChipSpec[]> = {
  CLOCK: [chip('555', 8), chip('555', 8), chip('555', 8), chip('74LS04', 14), chip('74LS08', 14), chip('74LS32', 14)],
  PC: [chip('74LS161', 16), chip('74LS245', 20)],
  MAR: [chip('74LS173', 16), chip('74LS157', 16)],
  RAM: [chip('74189', 16), chip('74189', 16), chip('74LS04', 14), chip('74LS04', 14), chip('74LS245', 20)],
  IR: [chip('74LS173', 16), chip('74LS173', 16), chip('74LS245', 20)],
  A: [chip('74LS173', 16), chip('74LS173', 16), chip('74LS245', 20)],
  B: [chip('74LS173', 16), chip('74LS173', 16), chip('74LS245', 20)],
  ALU: [chip('74LS86', 14), chip('74LS86', 14), chip('74LS283', 16), chip('74LS283', 16), chip('74LS245', 20)],
  CONTROL: [chip('74LS161', 16), chip('74LS138', 16), chip('28C16', 24), chip('28C16', 24), chip('74LS04', 14), chip('74LS04', 14)],
  OUT: [chip('74LS273', 20), chip('28C16', 24), chip('555', 8), chip('74LS76', 16), chip('74LS139', 16)],
}

interface Props {
  view: MachineView
  onHover: (text: string | null) => void
}

export function BreadboardView({ view, onHover }: Props) {
  const { state, ev, lastEdge } = view
  const selected = useLab((s) => s.selected)
  const select = useLab((s) => s.select)
  const toggleSignal = useLab((s) => s.toggleSignal)
  const controlMode = useLab((s) => s.controlMode)
  const config = useLab((s) => s.config)
  const running = useLab((s) => s.running)
  const frequency = useLab((s) => s.frequency)
  const displayMode = useLab((s) => s.displayMode)
  const setDisplayMode = useLab((s) => s.setDisplayMode)
  const focus = useLab((s) => s.focus)
  const involved = involvedModules(ev)
  // Once the program is over nothing takes part any more: show every value, the display above all.
  const over = useLab((s) => view.live && s.controlMode === 'auto' && programEnded(s.cpu, s.cellKinds))
  const dim = (id: ComponentId) => focus && !over && involved.size > 0 && !involved.has(id) && selected?.component !== id

  const interactive = view.live && controlMode === 'manual'
  const available = new Set<SignalName>(courseSignals(config))
  const active = (s: SignalName) => (ev.word & SIG[s]) !== 0
  const captured = (target: string) => !!lastEdge && state.clk === 1 && lastEdge.changes.some((c) => c.target === target)
  const isSel = (c: ComponentId) => selected?.component === c
  const selBit = (c: ComponentId) => (selected?.component === c ? selected.bit : undefined)

  const tags = (component: ComponentId, y: number, x0 = 12) =>
    COMPONENT_SIGNALS[component].filter((s) => available.has(s)).map((s, i) => (
      <SignalTag key={s} x={x0 + i * 36} y={y} name={s} active={active(s)} interactive={interactive} onToggle={() => toggleSignal(s)} />
    ))

  const board = (id: ModuleId, title: string, note: string | undefined, cap: boolean, children: React.ReactNode) => {
    const m = MODULES[id]
    return (
      <Board
        key={id} x={m.x} y={m.y} w={m.w} h={m.h} title={title} note={note} chips={CHIPS[id]}
        selected={isSel(id)} captured={cap} dimmed={dim(id)} onSelect={() => select({ component: id })} testId={`module-${id}`}
      >
        {children}
      </Board>
    )
  }

  const reg8 = (v: number, id: string) => [
    { text: toBinSpaced(v), testId: `bb-${id}-bin` },
    { text: `0x${toHex(v)}`, dim: true },
    { text: String(v), testId: `bb-${id}-dec` },
  ]
  const reg4 = (v: number, id: string) => [
    { text: toBinSpaced(v, 4), testId: `bb-${id}-bin` },
    { text: String(v), testId: `bb-${id}-dec` },
  ]

  const irText = state.ir === 0 ? 'empty' : ev.decoded.text
  const ramValue = state.ram[state.mar]
  const shown = displayText(state.out, displayMode)
  const aluText = ev.alu.result === null
    ? 'no operation assigned'
    : `${ev.alu.a}${ev.alu.expression.includes('B') ? `, ${ev.alu.b}` : ''} → ${ev.alu.result}`
  const allSignals = courseSignals(config)
  const ctlPitch = allSignals.length > 16 ? 21.6 : 25.4

  return (
    <g>
      <BreadboardDefs />
      <rect x={0} y={0} width={BB.w} height={BB.h} fill="#e4e5e0" />

      <ControlLines ev={view.ev} available={available} />
      <DirectLinks onHover={onHover} />
      <Bus view={view} onHover={onHover} selected={isSel('BUS')} onSelect={(bit) => select({ component: 'BUS', bit })} selectedBit={selBit('BUS')} />

      {board('CLOCK', 'Clock', `${frequency} Hz`, false, (
        <g>
          <Led cx={300} cy={58} color="blue" on={state.clk === 1} title={`Clock line is ${state.clk ? 'high' : 'low'}`} testId="bb-clk" />
          <text x={300} y={77} textAnchor="middle" className="ws-mono-sm">CLK</text>
          <g
            className="ws-clickable" data-testid="bb-pulse"
            onClick={(e) => { e.stopPropagation(); useLab.getState().clockStep() }}
          >
            <title>Push button: one clock pulse (same as Clock Step)</title>
            <rect x={328} y={46} width={24} height={24} rx={2} fill="#2a2c2f" />
            <circle cx={340} cy={58} r={7.5} fill={state.clk ? '#8f959b' : '#d5d8db'} stroke="#111" strokeWidth={0.8} />
            <text x={340} y={83} textAnchor="middle" className="ws-sub">Pulse</text>
          </g>
          <g
            className="ws-clickable" data-testid="bb-runswitch"
            onClick={(e) => { e.stopPropagation(); const l = useLab.getState(); if (l.running) l.pause(); else l.run() }}
          >
            <title>Slide switch: free-running clock on / off</title>
            <rect x={376} y={50} width={38} height={16} rx={2} fill="#2a2c2f" />
            <rect x={running ? 396 : 379} y={52.5} width={15} height={11} rx={1} fill="#dcdfe2" />
            <text x={395} y={83} textAnchor="middle" className="ws-sub">{running ? 'Running' : 'Stopped'}</text>
          </g>
          {tags('CLOCK', 98)}
          <Readout x={428} y={110} parts={[{ text: ev.halted ? 'halted' : `cycle ${state.cycle}`, testId: 'bb-cycle' }]} />
        </g>
      ))}

      {board('PC', 'Program counter', '4-bit', captured('PC'), (
        <g>
          <BitLeds x={150} y={58} value={state.pc} width={4} color="green" name="PC" onBit={(bit) => select({ component: 'PC', bit })} selectedBit={selBit('PC')} testId="led-PC" />
          {tags('PC', 98)}
          <Readout x={428} y={110} parts={reg4(state.pc, 'PC')} title="Program counter: binary, decimal" />
        </g>
      ))}

      {board('MAR', 'Memory address register', '4-bit', captured('MAR'), (
        <g>
          <BitLeds x={150} y={58} value={state.mar} width={4} color="yellow" name="MAR" onBit={(bit) => select({ component: 'MAR', bit })} selectedBit={selBit('MAR')} testId="led-MAR" />
          {tags('MAR', 98)}
          <Readout x={428} y={110} parts={reg4(state.mar, 'MAR')} title="Memory address register: binary, decimal" />
        </g>
      ))}

      {board('A', 'Register A', '8-bit accumulator', captured('A'), (
        <g>
          <BitLeds x={292} y={58} value={state.a} width={8} color="red" name="A" onBit={(bit) => select({ component: 'A', bit })} selectedBit={selBit('A')} testId="led-A" />
          {tags('A', 98)}
          <Readout x={428} y={110} parts={reg8(state.a, 'A')} title="Register A: binary, hexadecimal, decimal" />
        </g>
      ))}

      {board('RAM', 'RAM', '16 × 8 bits', captured('RAM'), (
        <g>
          <BitLeds x={292} y={58} value={ramValue} width={8} color="red" name={`RAM[${state.mar}]`} onBit={(bit) => select({ component: 'RAM', bit, address: state.mar })} selectedBit={selBit('RAM')} testId="led-RAM" />
          <text x={12} y={100} className="ws-sub">Memory contents (hex); the outlined cell is selected by the MAR</text>
          {Array.from(state.ram).map((v, i) => {
            const sel = i === state.mar
            const picked = selected?.component === 'RAM' && selected.address === i
            return (
              <g
                key={i} className="ws-clickable" data-testid={`bb-ram-${i}`}
                onClick={(e) => { e.stopPropagation(); select({ component: 'RAM', address: i }) }}
              >
                <title>{`RAM[${i}] = ${toBinSpaced(v)} (${v})${sel ? ' — selected by MAR' : ''}`}</title>
                <rect x={12 + i * 25.4} y={118} width={24.4} height={20} fill={sel ? '#cfe2f7' : picked ? '#edf4fc' : '#fff'} stroke={sel ? '#20252b' : '#c4c8cb'} strokeWidth={sel ? 1.6 : 0.8} />
                <text x={24.2 + i * 25.4} y={132} textAnchor="middle" className="ws-mono-sm" style={{ fill: v ? '#20252b' : '#9aa1a7' }}>{toHex(v)}</text>
                <text x={24.2 + i * 25.4} y={114} textAnchor="middle" className="ws-mono-sm" style={{ fontSize: 8.5 }}>{i}</text>
              </g>
            )
          })}
          {tags('RAM', 143, 348)}
          <Readout x={340} y={155} parts={[{ text: `[${state.mar}]`, dim: true }, ...reg8(ramValue, 'RAM')]} title="Selected memory cell: address, binary, hexadecimal, decimal" />
        </g>
      ))}

      {board('ALU', 'ALU', 'combinational', false, (
        <g>
          <BitLeds x={20} y={98} value={ev.alu.result ?? 0} width={8} color="red" name="ALU result" onBit={(bit) => select({ component: 'ALU', bit })} selectedBit={selBit('ALU')} testId="led-ALU" />
          <text x={172} y={96} className="ws-title" style={{ fontSize: 13 }} data-testid="bb-alu-op">{ev.alu.expression}</text>
          <text x={172} y={112} className="ws-mono-sm" style={{ fontSize: 11.5, fill: '#20252b' }} data-testid="bb-alu-result">{aluText}</text>
          <text x={172} y={126} className="ws-mono-sm">sel {ev.alu.selector.toString(2).padStart(4, '0')}</text>
          {tags('ALU', 140)}
        </g>
      ))}

      {board('IR', 'Instruction register', 'opcode | operand', captured('IR'), (
        <g>
          <BitLeds x={292} y={58} value={state.ir} width={8} color={(bit) => (bit >= 4 ? 'blue' : 'yellow')} name="IR" onBit={(bit) => select({ component: 'IR', bit })} selectedBit={selBit('IR')} testId="led-IR" />
          {tags('IR', 98)}
          <Readout x={428} y={110} parts={[{ text: toBinSpaced(state.ir), testId: 'bb-IR-bin' }, { text: irText, testId: 'bb-IR-text' }]} title="Instruction register: binary and decoded instruction" />
        </g>
      ))}

      {board('B', 'Register B', '8-bit', captured('B'), (
        <g>
          <BitLeds x={292} y={58} value={state.b} width={8} color="red" name="B" onBit={(bit) => select({ component: 'B', bit })} selectedBit={selBit('B')} testId="led-B" />
          {tags('B', 98)}
          <Readout x={428} y={110} parts={reg8(state.b, 'B')} title="Register B: binary, hexadecimal, decimal" />
        </g>
      ))}

      {board('CONTROL', 'Control unit', view.manual ? 'ROM disconnected (manual)' : `microcode ROM · ${irText}`, false, (
        <g>
          <text x={14} y={99} className="ws-sub">State</text>
          {[0, 1, 2, 3, 4, 5].map((t) => (
            <g key={t}>
              <Led cx={52 + t * 24} cy={95} r={5} color="green" on={!view.manual && state.microstep === t} title={`State ${stateBits(t)}`} testId={`led-T${t}`} />
              <text x={52 + t * 24} y={112} textAnchor="middle" className="ws-mono-sm">{stateBits(t)}</text>
            </g>
          ))}
          <text x={198} y={99} className="ws-mono-sm" style={{ fontSize: 11.5, fill: '#20252b' }} data-testid="bb-step">
            {view.manual ? 'step counter held' : `state ${stateBits(state.microstep)}`}
          </text>
          <text x={198} y={112} className="ws-mono-sm">control word {(ev.word & 0xffff).toString(16).toUpperCase().padStart(4, '0')}h</text>
          {allSignals.map((s, i) => (
            <g
              key={s} className={interactive ? 'ws-clickable' : undefined} data-testid={`ctl-led-${s}`} data-active={active(s) ? '1' : '0'}
              onClick={(e) => { if (interactive) { e.stopPropagation(); toggleSignal(s) } }}
            >
              <Led cx={26 + i * ctlPitch} cy={132} r={5} color={({ 'bus-out': 'orange', 'bus-in': 'green', control: 'grey' } as const)[SIGNAL_INFO[s].kind]} on={active(s)} title={`${s} is ${active(s) ? 'asserted' : 'not asserted'}`} />
              <text x={26 + i * ctlPitch} y={150} textAnchor="middle" className="ws-mono-sm" style={active(s) ? { fill: signalColor(s), fontWeight: 500 } : undefined}>{s}</text>
            </g>
          ))}
        </g>
      ))}

      {board('OUT', 'Output register', 'display', captured('OUT'), (
        <g>
          <rect x={300} y={30} width={128} height={62} rx={2} fill="#17181a" stroke="#000" />
          {shown.split('').map((ch, i) => <SevenSegmentDigit key={i} x={309 + i * 29} y={40} char={ch} />)}
          <text x={364} y={46} textAnchor="middle" style={{ fontSize: 0.1 }} data-testid="display-text">{shown.trim()}</text>
          <BitLeds x={20} y={100} value={state.out} width={8} color="red" name="Output register" onBit={(bit) => select({ component: 'OUT', bit })} selectedBit={selBit('OUT')} testId="led-OUT" />
          {(['unsigned', 'signed', 'hex'] as const).map((m, i) => (
            <g key={m} className="ws-clickable" onClick={(e) => { e.stopPropagation(); setDisplayMode(m) }} data-testid={`display-mode-${m}`}>
              <title>{`Display mode: ${m}`}</title>
              <rect x={300 + i * 43} y={98} width={42} height={16} fill={displayMode === m ? '#15171a' : '#fff'} stroke="#a3a9ae" strokeWidth={0.8} />
              <text x={321 + i * 43} y={109.5} textAnchor="middle" className="ws-sub" style={{ fill: displayMode === m ? '#fff' : '#5a626b', fontSize: 9.5 }}>{m}</text>
            </g>
          ))}
          {tags('OUT', 140)}
          <Readout x={428} y={152} parts={reg8(state.out, 'OUT')} title="Output register: binary, hexadecimal, decimal" />
        </g>
      ))}

      <BusJumpers view={view} onHover={onHover} />
      <TransferLayer transfer={view.transfer} />
    </g>
  )
}

/* ---------- the shared bus ---------- */

function Bus(props: { view: MachineView; onHover: Props['onHover']; selected: boolean; selectedBit?: number; onSelect: (bit?: number) => void }) {
  const { ev } = props.view
  const { bus } = ev
  const value = bus.value ?? 0
  const lines = []
  for (let bit = 7; bit >= 0; bit--) {
    const x = busX(bit)
    const on = bus.status === 'driven' && ((value >> bit) & 1) === 1
    const driven = (bus.drivenMask >> bit) & 1
    let stroke = '#b4b9bd', width = 2.2, dash: string | undefined
    if (bus.status === 'contention' || bus.status === 'invalid') { stroke = WIRE_COLORS.conflict; width = 3; dash = '5 3' }
    else if (bus.status === 'driven' && !driven) { stroke = '#7f888f'; width = 2.2; dash = '2 4' }
    else if (bus.status === 'driven') { stroke = on ? '#e03a2b' : '#3f4850'; width = 3.2 }
    const label =
      bus.status === 'undriven' ? 'undriven' :
      bus.status === 'driven' ? (driven ? `driven ${on ? 'high (1)' : 'low (0)'}` : 'not driven; held low by the pull-down resistor') :
      'undefined (conflict)'
    lines.push(
      <g key={bit} className="ws-clickable" onClick={(e) => { e.stopPropagation(); props.onSelect(bit) }}
        onMouseEnter={() => props.onHover(`Bus line ${bit}: ${label}`)} onMouseLeave={() => props.onHover(null)}>
        <line x1={x} y1={BUS_TOP} x2={x} y2={BUS_BOTTOM} stroke="transparent" strokeWidth={11} />
        <line x1={x} y1={BUS_TOP} x2={x} y2={BUS_BOTTOM} stroke={stroke} strokeWidth={width} strokeDasharray={dash} data-testid={`bus-line-${bit}`} />
        <Led cx={x} cy={34} r={5} color="red" on={on} title={`Bus bit ${bit}: ${label}`} testId={`led-BUS-bit${bit}`} />
        <text x={x} y={21} textAnchor="middle" className="ws-mono-sm">{bit}</text>
        {props.selectedBit === bit && <rect x={x - 7} y={13} width={14} height={28} fill="none" stroke="#15171a" strokeWidth={1.5} rx={2} />}
      </g>,
    )
  }
  const text =
    bus.status === 'driven' ? toBinSpaced(value) :
    bus.status === 'undriven' ? 'undriven' : 'conflict'
  const sub =
    bus.status === 'driven' ? `from ${COMPONENT_NAMES[bus.drivers[0].source as ComponentId]} (${bus.drivers[0].signal})` :
    bus.status === 'undriven' ? 'no output enabled' :
    bus.status === 'invalid' ? 'ALU output undefined' :
    `${bus.drivers.map((d) => d.signal).join(' + ')} enabled together`
  const bad = bus.status === 'contention' || bus.status === 'invalid'
  return (
    <g data-testid="bb-bus" data-status={bus.status}>
      <text x={546} y={9} textAnchor="middle" className="ws-sub">Data bus</text>
      {lines}
      <g className="ws-clickable" onClick={(e) => { e.stopPropagation(); props.onSelect() }}>
        <rect x={472} y={746} width={148} height={37} rx={2} fill={bad ? '#f7e6e2' : '#fff'} stroke={props.selected ? '#15171a' : bad ? '#9f2a1c' : '#a3a9ae'} strokeWidth={props.selected ? 2 : 1} />
        <text x={546} y={762} textAnchor="middle" className="ws-mono" style={{ fontWeight: 500, fill: bad ? '#9f2a1c' : '#20252b' }} data-testid="bb-bus-value">{text}</text>
        <text x={546} y={776} textAnchor="middle" className="ws-sub" style={{ fontSize: 10 }} data-testid="bb-bus-source">{sub}</text>
      </g>
    </g>
  )
}

/** The jumpers between each module and the bus lines, coloured by what the connection is doing. */
function BusJumpers({ view, onHover }: Props) {
  const select = useLab((s) => s.select)
  return (
    <g>
      {BUS_LINKS.map(({ component, bits }) => {
        const m = MODULES[component as keyof typeof MODULES]
        const st = linkState(component, view.ev)
        const edge = m.side === 'L' ? m.x + m.w : m.x
        const wires = []
        for (let bit = bits - 1; bit >= 0; bit--) {
          const y = wireY(m, bit)
          const used = st.mode !== 'idle' && ((st.mask >> bit) & 1) === 1
          const color =
            !used ? WIRE_COLORS.idle :
            st.mode === 'conflict' ? WIRE_COLORS.conflict :
            st.mode === 'in' ? WIRE_COLORS.in : WIRE_COLORS.out
          wires.push(
            <g key={bit}>
              <line
                x1={edge} y1={y} x2={busX(bit)} y2={y} stroke={color} strokeWidth={used ? 2.4 : 1.5} strokeLinecap="round"
                strokeDasharray={st.mode === 'conflict' || (used && st.inhibited) ? '4 3' : undefined}
              />
              <circle cx={busX(bit)} cy={y} r={used ? 2.6 : 2} fill={color} />
            </g>,
          )
        }
        const top = wireY(m, bits - 1)
        const labelX = m.side === 'L' ? edge + 3 : edge - 3
        const anchor = m.side === 'L' ? 'start' : 'end'
        const toBus = m.side === 'L' ? '▶' : '◀'
        const fromBus = m.side === 'L' ? '◀' : '▶'
        const tag =
          st.mode === 'out' ? `OUT ${toBus}` :
          st.mode === 'in' ? `${fromBus} IN` :
          st.mode === 'both' ? `OUT ${toBus} + IN` :
          st.mode === 'conflict' ? `OUT ${toBus} conflict` : null
        const tagColor = st.mode === 'in' ? WIRE_COLORS.in : st.mode === 'conflict' ? WIRE_COLORS.conflict : WIRE_COLORS.out
        return (
          <g key={component} data-testid={`link-${component}`} data-mode={st.mode}>
            {wires}
            {tag && (
              <text x={labelX} y={top - 5} textAnchor={anchor} style={{ fontFamily: 'var(--font-sans)', fontSize: 9.5, fontWeight: 600, fill: tagColor, paintOrder: 'stroke', stroke: '#e4e5e0', strokeWidth: 3 }}>
                {tag}
              </text>
            )}
            <rect
              x={m.side === 'L' ? edge : busX(7) - 4} y={top - 4} width={m.side === 'L' ? busX(0) - edge + 4 : edge - busX(7) + 4} height={(bits - 1) * 6 + 8}
              fill="transparent" className="ws-clickable"
              onMouseEnter={() => onHover(`${st.description}. ${bits} jumpers to bus bits ${bits - 1}..0.`)}
              onMouseLeave={() => onHover(null)}
              onClick={(e) => { e.stopPropagation(); select({ component }) }}
            >
              <title>{`${COMPONENT_NAMES[component]} ↔ bus bits ${bits - 1}..0 — ${st.description}`}</title>
            </rect>
          </g>
        )
      })}
    </g>
  )
}

/* ---------- connections that do not use the bus ---------- */

function ribbon(x: number, y1: number, y2: number, n: number, key: string) {
  const out = []
  for (let i = 0; i < n; i++) {
    out.push(<line key={`${key}${i}`} x1={x + i * 5} y1={y1} x2={x + i * 5} y2={y2} stroke={WIRE_COLORS.direct} strokeWidth={2} strokeLinecap="round" />)
  }
  return out
}

function DirectLinks({ onHover }: { onHover: Props['onHover'] }) {
  const { A, ALU, B, MAR, RAM, IR, CONTROL } = MODULES
  const hover = (text: string) => ({ onMouseEnter: () => onHover(text), onMouseLeave: () => onHover(null) })
  const hit = (x: number, y: number, w: number, h: number, text: string) => (
    <rect x={x} y={y} width={w} height={h} fill="transparent" {...hover(text)}><title>{text}</title></rect>
  )
  return (
    <g>
      {ribbon(A.x + 60, A.y + A.h - 3, ALU.y + 3, 8, 'a')}
      <text x={A.x + 104} y={ALU.y - 3} className="ws-sub" style={{ fontSize: 9.5, fill: WIRE_COLORS.direct }}>A → ALU, direct</text>
      {hit(A.x + 54, A.y + A.h - 2, 50, 18, 'Direct connection: all eight outputs of register A feed the ALU continuously. This path does not use the bus.')}
      {ribbon(B.x + 60, ALU.y + ALU.h - 3, B.y + 3, 8, 'b')}
      <text x={B.x + 104} y={B.y - 3} className="ws-sub" style={{ fontSize: 9.5, fill: WIRE_COLORS.direct }}>B → ALU, direct</text>
      {hit(B.x + 54, ALU.y + ALU.h - 2, 50, 18, 'Direct connection: all eight outputs of register B feed the ALU continuously. This path does not use the bus.')}
      {ribbon(MAR.x + 60, MAR.y + MAR.h - 3, RAM.y + 3, 4, 'm')}
      <text x={MAR.x + 84} y={RAM.y - 3} className="ws-sub" style={{ fontSize: 9.5, fill: WIRE_COLORS.direct }}>MAR → RAM address, direct</text>
      {hit(MAR.x + 54, MAR.y + MAR.h - 2, 30, 18, 'Direct connection: the four MAR outputs are the RAM address inputs.')}
      {ribbon(IR.x + 60, IR.y + IR.h - 3, CONTROL.y + 3, 4, 'i')}
      <text x={IR.x + 84} y={CONTROL.y - 3} className="ws-sub" style={{ fontSize: 9.5, fill: WIRE_COLORS.direct }}>IR opcode → microcode ROM address, direct</text>
      {hit(IR.x + 54, IR.y + IR.h - 2, 30, 18, 'Direct connection: IR bits 7..4 (the opcode) are address inputs of the microcode ROMs.')}
    </g>
  )
}

/** Control lines, drawn as one bundled trunk with a branch to every module. */
function ControlLines({ ev, available }: { ev: MachineView['ev']; available: Set<SignalName> }) {
  const c = MODULES.CONTROL
  const startY = c.y + 132
  const leftX = 13
  const rightX = 1086
  const bottomY = 800
  const branches = (Object.keys(MODULES) as (keyof typeof MODULES)[]).filter((id) => id !== 'CONTROL').map((id) => {
    const m = MODULES[id as keyof typeof MODULES] as ModuleGeom
    const sigs = COMPONENT_SIGNALS[id].filter((s) => available.has(s))
    const on = sigs.some((s) => ev.word & SIG[s])
    const y = m.y + m.h - (m.h > 130 ? 17 : 19)
    const color = on ? signalColor(sigs.filter((s) => ev.word & SIG[s]).sort((a, b) => Number(SIGNAL_INFO[a].kind === 'control') - Number(SIGNAL_INFO[b].kind === 'control'))[0]) : WIRE_COLORS.control
    const names = sigs.filter((s) => ev.word & SIG[s]).join(' ')
    if (id === 'ALU') {
      return <path key={id} d={`M ${rightX} ${m.y - 7} H ${m.x + 200} V ${m.y}`} fill="none" stroke={color} strokeWidth={on ? 2 : 1.1} strokeDasharray={on ? undefined : '3 3'}><title>{`Control lines to ALU${names ? `: ${names} asserted` : ''}`}</title></path>
    }
    const x1 = m.side === 'L' ? leftX : rightX
    const x2 = m.side === 'L' ? m.x : m.x + m.w
    return (
      <line key={id} x1={x1} y1={y} x2={x2} y2={y} stroke={color} strokeWidth={on ? 2 : 1.1} strokeDasharray={on ? undefined : '3 3'}>
        <title>{`Control lines to ${COMPONENT_NAMES[id]}${names ? `: ${names} asserted` : ''}`}</title>
      </line>
    )
  })
  return (
    <g data-testid="control-lines">
      <path
        d={`M ${c.x} ${startY} H ${leftX} V ${MODULES.CLOCK.y + 105} M ${leftX} ${startY} V ${bottomY} H ${rightX} V ${MODULES.PC.y + 105}`}
        fill="none" stroke={WIRE_COLORS.control} strokeWidth={1.1} strokeDasharray="3 3"
      />
      {branches}
    </g>
  )
}
