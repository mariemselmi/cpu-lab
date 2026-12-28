import { useEffect } from 'react'
import { WorkedTrace } from '../components/docs/WorkedTrace'
import { DEFAULT_PROGRAM, PROGRAMS, courseCompatConfig } from '../content/course'
import { navigate, type Route } from '../hooks/useHashRoute'
import { SHORTCUTS } from '../hooks/useKeyboardShortcuts'
import { useLab } from '../stores/labStore'

const COMPAT = courseCompatConfig()

const SECTIONS = [
  ['overview', 'Overview'],
  ['bus', 'The shared bus'],
  ['clock', 'Clock and edge semantics'],
  ['control', 'Microprogrammed control'],
  ['example', 'Worked example: 28 + 14'],
  ['flags', 'Flags and conditional jumps'],
  ['manual', 'Manual and automatic control'],
  ['assembler', 'Assembler and program files'],
  ['extended', 'Compatibility mode and extended mode'],
  ['model', 'Simulation model and its limits'],
  ['shortcuts', 'Keyboard shortcuts'],
  ['sources', 'Sources'],
] as const

function Ref({ to, anchor, children }: { to: Route; anchor?: string; children: React.ReactNode }) {
  return <span className="ref" onClick={() => navigate(to, anchor)}>{children}</span>
}
const Sec = ({ id }: { id: string }) => {
  const i = SECTIONS.findIndex((s) => s[0] === id)
  return <span className="ref" onClick={() => document.getElementById(`doc-${id}`)?.scrollIntoView()}>section {i + 1}</span>
}

export function DocumentationPage({ anchor }: { anchor: string | null }) {
  const loadExample = useLab((s) => s.loadExample)
  useEffect(() => {
    if (anchor) document.getElementById(`doc-${anchor}`)?.scrollIntoView()
  }, [anchor])
  const h = (id: string) => {
    const i = SECTIONS.findIndex((s) => s[0] === id)
    return <h2 id={`doc-${id}`}>{i + 1}. {SECTIONS[i][1]}</h2>
  }

  return (
    <div className="flex gap-10">
      <nav className="sticky top-0 hidden w-52 flex-none self-start text-[13.5px] lg:block" aria-label="Contents">
        <p className="label mb-1">Contents</p>
        <ol className="list-decimal space-y-0.5 pl-5">
          {SECTIONS.map(([id, title]) => (
            <li key={id}><span className="ref" onClick={() => document.getElementById(`doc-${id}`)?.scrollIntoView()}>{title}</span></li>
          ))}
        </ol>
      </nav>

      <article className="notes min-w-0">
        <h1>Documentation</h1>
        <p className="text-ink-2">Notes on the 8-bit breadboard computer and on how this laboratory simulates it.</p>

        {h('overview')}
        <p>
          The machine simulated here is the 8-bit computer built on breadboards by Ben Eater from 74LS-series logic.
          It has an 8-bit data path, sixteen bytes of memory, one accumulator and a microprogrammed control unit with
          a 16-bit control word. The laboratory reproduces its behaviour at the level of individual control signals
          and clock edges: each clock cycle is one <em>microstep</em>, in which one value is placed on the bus and
          captured by one or more registers.
        </p>
        <p>
          The components are described on the <Ref to="architecture">Architecture</Ref> page, the instructions on the{' '}
          <Ref to="instructions">Instruction Set</Ref> page, and the contents of the control ROM on the{' '}
          <Ref to="microcode">Microcode</Ref> page. These notes cover what connects them: the bus (<Sec id="bus" />),
          the clock (<Sec id="clock" />) and the control unit (<Sec id="control" />).
        </p>

        {h('bus')}
        <p>
          All modules share eight wires. A module that can supply data is connected to them through a tri-state
          buffer: when its output-enable signal is not asserted the buffer is in a high-impedance state and the
          module is electrically absent from the bus. The bus therefore has three possible conditions.
        </p>
        <table>
          <thead><tr><th>Outputs enabled</th><th>Condition</th><th>Behaviour in the simulator</th></tr></thead>
          <tbody>
            <tr><td>none</td><td>undriven</td><td>The bus has no defined value. A register enabled to capture it is reported as a fault and keeps its contents.</td></tr>
            <tr><td>one</td><td>driven</td><td>The bus carries that module's value. Lines the module does not drive read 0.</td></tr>
            <tr><td>two or more</td><td>contention</td><td>The value is undefined; the conflicting sources are named and all captures from the bus are inhibited.</td></tr>
          </tbody>
        </table>
        <p>
          The program counter and the instruction register drive only bus lines 3–0. On the breadboard the bus lines
          have pull-down resistors, so the undriven upper lines read 0; this is why <span className="mono">LDI 5</span> loads
          <span className="mono"> 0000 0101</span>. The same resistors would make a completely undriven bus read 0, but a
          control word that depends on that is a design error, and the simulator reports it rather than silently
          capturing zero.
        </p>
        <p>
          Not every connection uses the bus. Registers A and B feed the ALU directly, the MAR feeds the RAM address
          inputs, the opcode and flags feed the control ROM. These paths are always active and need no control signal.
        </p>

        {h('clock')}
        <p>Control signals decide what <em>will</em> happen; the clock decides <em>when</em>. One clock cycle consists of:</p>
        <ol>
          <li><strong>Control signals asserted.</strong> The control word is a combinational function of the step counter, the opcode and the flags.</li>
          <li><strong>Bus settles.</strong> The enabled output drives the bus. This also is combinational: no clock is involved.</li>
          <li><strong>Rising clock edge.</strong></li>
          <li><strong>Registers capture.</strong> Every register whose input-enable signal is asserted takes the bus value at this instant, all simultaneously. Each new value is computed from the state before the edge.</li>
          <li><strong>Falling edge.</strong> The microstep counter is clocked by the inverted clock, so it advances half a cycle later and the next control word has half a cycle to settle before the next rising edge.</li>
        </ol>
        <p>
          Simultaneous capture matters. In <span className="mono">EO AI FI</span> the ALU output changes as soon as A changes,
          but A and the flags register have already captured the values that were present at the edge. In the laboratory,
          <em> Clock Step</em> performs one complete cycle and holds the clock high briefly so that the capture (phase 4) and
          the step advance (phase 5) can be seen separately; <em>Rising Edge / Falling Edge</em> applies one edge at a time.
        </p>
        <p>
          The program is over after its last command, and the laboratory stops the clock there. Reset clears all registers, the flags and the step counter;
          it does not clear memory.
        </p>

        {h('control')}
        <p>The control unit contains a 3-bit step counter and a ROM. The ROM address is</p>
        <p className="eq">address = ZF · CF · opcode[3:0] · step[2:0]</p>
        <p>
          and the data at that address is the 16-bit control word. (The hardware uses two 8-bit EEPROMs and one more
          address bit to select the high or low byte.) The step counter is reset when it reaches 5, so steps
          T0–T4 exist and every instruction takes exactly five clock cycles, including those that finish their work
          earlier. T0 and T1 hold the same two words for every opcode: the fetch cycle.
        </p>
        <p>
          Because the flags are address bits, the ROM holds four copies of the microcode. They are identical except
          for <span className="mono">JC</span> and <span className="mono">JZ</span> (<Sec id="flags" />).
        </p>

        {h('example')}
        <p>The default program adds two numbers held in memory:</p>
        <table>
          <thead><tr><th>Address</th><th>Contents</th><th>Meaning</th></tr></thead>
          <tbody>
            <tr><td className="mono">0</td><td className="mono">0001 1110</td><td className="mono">LDA 14</td></tr>
            <tr><td className="mono">1</td><td className="mono">0010 1111</td><td className="mono">ADD 15</td></tr>
            <tr><td className="mono">2</td><td className="mono">1110 0000</td><td className="mono">OUT</td></tr>
            <tr><td className="mono">14</td><td className="mono">0001 1100</td><td>data: 28</td></tr>
            <tr><td className="mono">15</td><td className="mono">0000 1110</td><td>data: 14</td></tr>
          </tbody>
        </table>
        <p>
          The table below is not stored text: it is produced by running the program on the simulation engine when
          this page is displayed. Unused microsteps are omitted.
        </p>
        <WorkedTrace source={DEFAULT_PROGRAM.source} config={COMPAT} maxCycles={15} hideIdle />
        <p>
          After cycle 13 the output register holds 42 and the display reads 042. Changing RAM[14] or RAM[15] in the
          laboratory and running again gives the corresponding sum, because nothing in the sequence above depends on
          the particular values.
        </p>

        {h('flags')}
        <p>The ALU has two status outputs:</p>
        <p className="eq">carry = carry out of bit 7 of the adder</p>
        <p className="eq">zero = NOR(result[7], …, result[0])</p>
        <p>
          They are stored in the flags register only when <span className="mono">FI</span> is asserted, which the original
          microcode does at T4 of <span className="mono">ADD</span> and <span className="mono">SUB</span>. Subtraction is
          performed as <span className="mono">A + NOT(B) + 1</span>, so after <span className="mono">SUB</span> the carry flag
          is 1 when <em>no</em> borrow occurred (A ≥ B) and 0 when the result wrapped below zero.
        </p>
        <p>
          <span className="mono">JC</span> and <span className="mono">JZ</span> have no special hardware. In the copies of the
          ROM addressed with CF = 1, step T2 of <span className="mono">JC</span> contains <span className="mono">IO J</span>;
          in the other copies it contains nothing. <span className="mono">JZ</span> is the same with ZF.
          The example <em>Count up and down</em> uses both.
        </p>
        <button className="btn btn-sm" onClick={() => { loadExample('updown'); navigate('laboratory') }}>Load "Count up and down" into the laboratory</button>

        {h('manual')}
        <p>
          In <strong>automatic</strong> mode the control word comes from the ROM. In <strong>manual</strong> mode the ROM is
          disconnected and the control word is set with the signal switches; the step counter is held. The datapath
          cannot tell the difference: the same control word produces the same transfer either way, which is how the
          computer was tested module by module before its control logic existed.
        </p>
        <table>
          <thead><tr><th>Switching to</th><th>Preserved</th><th>Changed</th></tr></thead>
          <tbody>
            <tr><td>Manual</td><td>All registers, flags, memory, program counter</td><td>Control word now comes from the switches (initially as last set). Step counter held.</td></tr>
            <tr><td>Automatic</td><td>All registers, flags, memory, program counter, switch settings</td><td>Step counter reset to T0: execution resumes with a fetch from the address in PC.</td></tr>
          </tbody>
        </table>
        <p>
          Manual mode allows invalid control words. Faults are reported under the control-signal strip, and the clock
          edge is still applied with the affected captures inhibited.
        </p>

        {h('assembler')}
        <table>
          <thead><tr><th>Syntax</th><th>Meaning</th></tr></thead>
          <tbody>
            <tr><td className="mono">LDA 14</td><td>Instruction with operand. Numbers may be decimal, <span className="mono">0x1E</span>, <span className="mono">$1E</span> or <span className="mono">0b1110</span>.</td></tr>
            <tr><td className="mono">loop: ADD x</td><td>A label names the address of the statement that follows it and can be used as an operand.</td></tr>
            <tr><td className="mono">14: 28</td><td>Put the number 28 at address 14.</td></tr>
            <tr><td className="mono">; text</td><td>Comment (also <span className="mono">//</span>).</td></tr>
          </tbody>
        </table>
        <p>
          <em>Assemble and load</em> writes the sixteen bytes into RAM and resets the CPU. Memory can also be edited
          directly in the memory table, in binary, hexadecimal or decimal. "Instruction" and "data" in that table are
          annotations taken from the assembler; the hardware makes no such distinction, and a data byte is executed
          as an instruction if the program counter reaches it. <em>Export</em> saves memory and source as a JSON file;
          <em> Import</em> reads such a file.
        </p>
        <p>Example programs:</p>
        <table>
          <thead><tr><th>Program</th><th>Mode</th><th>Description</th><th></th></tr></thead>
          <tbody>
            {PROGRAMS.map((p) => (
              <tr key={p.id}>
                <td>{p.name}</td><td>{p.mode === 'compat' ? 'compatibility' : 'extended'}</td><td>{p.description}</td>
                <td><button className="btn btn-sm" onClick={() => { loadExample(p.id); navigate('laboratory') }}>Load</button></td>
              </tr>
            ))}
          </tbody>
        </table>

        {h('extended')}
        <p>
          <strong>Compatibility mode</strong> is the original machine: ten instructions, the published microcode, and an
          ALU that adds or subtracts. Nothing in it can be edited.
        </p>
        <p><strong>Extended mode</strong> keeps all of that and adds four independent layers:</p>
        <ol>
          <li><strong>ALU functions.</strong> AND, OR, XOR, NOT, increment, decrement, shift left, shift right, and user-defined operations given as formulas.</li>
          <li><strong>Function-select signals.</strong> Three additional control lines, <span className="mono">X2 X1 X0</span>, which with <span className="mono">SU</span> form a 4-bit selector. A table maps each selector code to an ALU function. With X2 X1 X0 = 000 the selector reduces to the original SU line.</li>
          <li><strong>Instruction decoding.</strong> New instructions occupy the free opcodes 1001–1100. Opcode 1101 is reserved as a prefix: for <span className="mono">1101 ssss</span> the low four bits are a secondary opcode, giving sixteen more operand-less instructions without widening the 4-bit opcode field.</li>
          <li><strong>Microcode.</strong> Every cell of the ROM is editable. An instruction does nothing but assert control lines, including selector lines; it never names an ALU function directly.</li>
        </ol>
        <p>
          The extended configuration is stored separately from the original and is saved in the browser. Switching
          modes never alters CPU state. A program that uses extended instructions executes those bytes as undefined
          opcodes (fetch only) if run in compatibility mode.
        </p>

        {h('model')}
        <ul>
          <li>The simulation is logical and synchronous. Propagation delays, setup and hold times, and analogue behaviour are not modelled.</li>
          <li>All control signals are represented by their logical value; the active-low lines of the hardware are listed on the <Ref to="microcode">Microcode</Ref> page.</li>
          <li>The clock, reset and power distribution wiring is not drawn in the breadboard view. Control wiring is drawn as one bundle rather than as individual wires, and bus jumpers are routed straight; the logical connections are unchanged.</li>
          <li>The program-mode DIP switches of the real RAM module are replaced by the memory table. Memory can be edited at any time.</li>
          <li>The display shows the sign position and three digits, with leading zeros, as programmed in the original display EEPROM. A hexadecimal mode is added.</li>
          <li>On a bus fault the simulator inhibits captures. Real TTL parts would capture some unpredictable value and could be damaged.</li>
          <li>Step Back restores the machine state before the last clock cycle; it does not undo edits to memory or microcode made in between.</li>
        </ul>

        {h('shortcuts')}
        <table>
          <thead><tr><th>Key</th><th>Action</th></tr></thead>
          <tbody>
            {SHORTCUTS.map((s) => <tr key={s.key}><td><span className="kbd">{s.key}</span></td><td>{s.action}</td></tr>)}
          </tbody>
        </table>
        <p>Shortcuts apply in the laboratory when the keyboard focus is not in a text field.</p>

        {h('sources')}
        <ul>
          <li>Ben Eater, <em>Build an 8-bit computer from scratch</em>: <a href="https://eater.net/8bit" target="_blank" rel="noreferrer">eater.net/8bit</a> (module pages and parts lists).</li>
          <li>Ben Eater, <em>eeprom-programmer</em> repository: <a href="https://github.com/beneater/eeprom-programmer" target="_blank" rel="noreferrer">github.com/beneater/eeprom-programmer</a>. The microcode table and flag handling are transcribed from <span className="mono">microcode-eeprom-with-flags.ino</span>; the digit patterns and leading-zero behaviour of the display from <span className="mono">multiplexed-display.ino</span>.</li>
        </ul>
        <p className="aside">
          Verification status. The control-word bit assignments, the microcode for all opcodes and flag conditions, and
          the display encoding were checked against the source files above. The module parts lists were checked against
          the module pages. The video material could not be consulted; the clock-edge arrangement of the step counter,
          the pull-down resistors on the bus, the reset behaviour and the active-low polarity of individual control
          lines follow the author's understanding of the published schematics and are not machine-verified.
        </p>
      </article>
    </div>
  )
}
