import type { ComponentId, SignalName } from '../cpu/types'

export interface ComponentInfo {
  id: ComponentId
  name: string
  /** Integrated circuits used for this module on the breadboard computer. */
  chips: string
  what: string
  why: string
  signals: { name: SignalName; role: string }[]
  /** Connections that are not control signals. */
  connections: string[]
  participation: string
  related: ComponentId[]
}

export const COMPONENT_INFO: Record<ComponentId, ComponentInfo> = {
  CLOCK: {
    id: 'CLOCK', name: 'Clock',
    chips: '555 timer ×3 (astable, monostable, bistable), 74LS04, 74LS08, 74LS32',
    what: 'Produces the clock signal: either a free-running square wave of adjustable frequency or single pulses from a push button.',
    why: 'Every register captures on the same clock edge. A single shared clock is what makes the machine synchronous, so that each microstep is one well-defined transfer.',
    signals: [],
    connections: ['CLK to every register, the program counter and RAM write logic.', 'Inverted CLK to the microstep counter.'],
    participation: 'Registers capture on the rising edge. The step counter advances on the falling edge, so the next control word is stable well before the next rising edge.',
    related: ['CONTROL'],
  },
  PC: {
    id: 'PC', name: 'Program counter',
    chips: '74LS161 4-bit counter, 74LS245 bus transceiver',
    what: 'A 4-bit counter holding the address of the next instruction to fetch.',
    why: 'Instructions are executed in sequence; the counter supplies successive addresses.',
    signals: [
      { name: 'CO', role: 'Counter out: drive bus bits 3..0 with the count.' },
      { name: 'J', role: 'Load the jump target from the low four bus bits.' },
      { name: 'CE', role: 'Counter enable: increment at the clock edge.' },
    ],
    connections: ['Bus bits 3..0 (bidirectional).'],
    participation: 'State 000 puts the counter on the bus (CO) for the MAR. State 010 increments it (CE). Both are the same for every command.',
    related: ['MAR', 'IR', 'BUS'],
  },
  MAR: {
    id: 'MAR', name: 'Memory address register',
    chips: '74LS173 4-bit register, 74LS157 selector (address source: MAR or programming switches)',
    what: 'A 4-bit register whose outputs are wired directly to the RAM address inputs.',
    why: 'RAM needs a stable address for the whole time a cell is read or written, while the bus is busy carrying the data. The MAR holds the address so the bus is free.',
    signals: [{ name: 'MI', role: 'Memory address in: capture bus bits 3..0 at the clock edge.' }],
    connections: ['Bus bits 3..0 (input only).', 'Direct: four outputs to the RAM address inputs.'],
    participation: 'State 000 loads it from the program counter. LDA, ADD, SUB and STA load it again in state 011, from the instruction register.',
    related: ['RAM', 'PC', 'IR'],
  },
  RAM: {
    id: 'RAM', name: 'Random access memory',
    chips: '74189 64-bit RAM ×2, 74LS04 ×2 (the 74189 outputs are inverted), 74LS157 selectors, 74LS245 bus transceiver',
    what: 'Sixteen 8-bit cells. Programs and data share this memory; a cell is an instruction only because the program counter happens to reach it.',
    why: 'Holds the stored program and its variables. Sixteen cells follow from the 4-bit address.',
    signals: [
      { name: 'RO', role: 'RAM out: drive the bus with the cell selected by the MAR.' },
      { name: 'RI', role: 'RAM in: write the bus value into the selected cell at the clock edge.' },
    ],
    connections: ['Bus bits 7..0 (bidirectional).', 'Direct: address inputs from the MAR.'],
    participation: 'State 001 reads the command (RO). LDA, ADD and SUB read their number in state 100 (RO). STA writes A to the selected address using AO and RI.',
    related: ['MAR', 'IR', 'BUS'],
  },
  IR: {
    id: 'IR', name: 'Instruction register',
    chips: '74LS173 4-bit register ×2, 74LS245 bus transceiver',
    what: 'An 8-bit register holding the instruction being executed. Bits 7..4 are the opcode, bits 3..0 the operand.',
    why: 'The control unit needs the opcode for the whole command, but RAM and the bus are reused during execution. The IR keeps the instruction available.',
    signals: [
      { name: 'II', role: 'Instruction register in: capture all eight bus bits at the clock edge.' },
      { name: 'IO', role: 'Instruction register out: drive bus bits 3..0 with the operand field.' },
    ],
    connections: ['Bus bits 7..0 in; bits 3..0 out.', 'Direct: opcode (bits 7..4) to the microcode ROM address inputs.'],
    participation: 'Loaded in state 001. Its opcode tells the control unit which command it is. IO sends the operand to MAR, A (LDI) or PC (JMP).',
    related: ['CONTROL', 'RAM', 'MAR'],
  },
  A: {
    id: 'A', name: 'Register A (accumulator)',
    chips: '74LS173 4-bit register ×2, 74LS245 bus transceiver',
    what: 'The 8-bit accumulator: the register that arithmetic results return to.',
    why: 'With a single-bus datapath one ALU operand must already be in a register. A holds the running value of a computation.',
    signals: [
      { name: 'AI', role: 'A in: capture the bus at the clock edge.' },
      { name: 'AO', role: 'A out: drive the bus.' },
    ],
    connections: ['Bus bits 7..0 (bidirectional).', 'Direct: all eight outputs to the ALU first operand.'],
    participation: 'LDA loads it in state 100 (RO, AI). ADD replaces it with the sum in state 101 (EO, AI). OUT puts it on the bus in state 011 (AO, OI).',
    related: ['ALU', 'B', 'OUT'],
  },
  B: {
    id: 'B', name: 'Register B',
    chips: '74LS173 4-bit register ×2 (a 74LS245 is fitted but its output is never enabled)',
    what: 'An 8-bit register holding the second ALU operand.',
    why: 'The ALU needs both operands at once, but only one value can be on the bus. B holds the memory operand while the result travels over the bus into A.',
    signals: [{ name: 'BI', role: 'B in: capture the bus at the clock edge.' }],
    connections: ['Bus bits 7..0 (input only).', 'Direct: all eight outputs to the ALU second operand.'],
    participation: 'ADD and SUB load it from memory in state 100 (RO, BI). The lecture also lists an output signal, BO, but no command uses it: only the ALU reads B.',
    related: ['ALU', 'A'],
  },
  ALU: {
    id: 'ALU', name: 'Arithmetic logic unit',
    chips: '74LS283 4-bit adder ×2, 74LS86 quad XOR ×2, 74LS245 bus transceiver',
    what: 'Combinational logic for A + B or A − B, selected by SU.',
    why: 'It is the only place where new values are computed. Everything else in the datapath only stores or moves data.',
    signals: [
      { name: 'SU', role: 'Select subtraction instead of addition.' },
      { name: 'EO', role: 'ALU out: drive the bus with the result.' },
      { name: 'X2', role: 'Extended mode: function-select bit.' },
      { name: 'X1', role: 'Extended mode: function-select bit.' },
      { name: 'X0', role: 'Extended mode: function-select bit.' },
    ],
    connections: ['Direct: operands from A and B.', 'Bus bits 7..0 (output only).'],
    participation: 'In state 101 of ADD the sum is put on the bus (EO) and stored by A (AI). The ALU never changes A or B itself.',
    related: ['A', 'B'],
  },
  FLAGS: {
    id: 'FLAGS', name: 'Flags register',
    chips: '74LS173 4-bit register, 74LS02 quad NOR and 74LS08 quad AND (zero detection)',
    what: 'Two stored bits: the carry flag CF and the zero flag ZF.',
    why: 'A conditional jump is executed after the arithmetic instruction it depends on, when the ALU outputs have already changed. The flags register remembers the outcome.',
    signals: [{ name: 'FI', role: 'Flags in: capture the ALU carry and zero outputs at the clock edge.' }],
    connections: ['Direct: carry and zero from the ALU.', 'Direct: CF and ZF to the microcode ROM address inputs.'],
    participation: 'Written in state 101 of ADD. Read by the control unit at all times: the flags select which copy of the microcode is in use, and only JC and JZ differ between the copies.',
    related: ['ALU', 'CONTROL'],
  },
  OUT: {
    id: 'OUT', name: 'Output register and display',
    chips: '74LS273 8-bit register, 28C16 EEPROM (segment decoder), 555 timer, 74LS76 JK flip-flop, 74LS139 decoder (digit multiplexing)',
    what: 'An 8-bit register whose contents are shown on a four-position seven-segment display (sign and three digits).',
    why: 'The display must keep showing a result while A is used for further computation, so the value is latched separately.',
    signals: [{ name: 'OI', role: 'Output in: capture the bus at the clock edge.' }],
    connections: ['Bus bits 7..0 (input only).', 'Register outputs to the decoder EEPROM, which drives the display.'],
    participation: 'OUT copies A to this register in state 011 (AO, OI). The display changes only then.',
    related: ['A', 'BUS'],
  },
  CONTROL: {
    id: 'CONTROL', name: 'Control unit',
    chips: '74LS161 counter (microstep), 74LS138 decoder (step indicator and reset at step 5), 28C16 EEPROM ×2 (16-bit control word), 74LS04 inverters (active-low outputs), 74LS00',
    what: 'Three flip-flops (Q2 Q1 Q0) hold the present state. The state and the opcode (S3 to S0) decide the control signals and the next state. On the breadboard, a ROM stores that table.',
    why: 'Each instruction is a short sequence of register transfers. Storing those sequences in a ROM makes the instruction set a matter of data rather than wiring.',
    signals: [],
    connections: ['Direct: opcode from IR bits 7..4.', 'Sixteen control lines to the other modules.', 'Inverted clock to the step counter.'],
    participation: 'States 000, 001 and 010 are the same for every command (fetch). From 011 on, the opcode decides. LDA takes five states, ADD six and OUT four; then the next state is 000.',
    related: ['IR', 'CLOCK'],
  },
  BUS: {
    id: 'BUS', name: 'Data bus',
    chips: 'Eight wires with pull-down resistors and indicator LEDs. Each source connects through a 74LS245 tri-state transceiver.',
    what: 'Eight shared wires over which every transfer between modules takes place.',
    why: 'A shared bus needs far fewer wires than a direct connection between every pair of registers. The price is that only one value can be transferred per clock cycle.',
    signals: [],
    connections: ['Outputs: PC (4 bits), RAM, IR (4 bits), A, ALU.', 'Inputs: MAR (4 bits), RAM, IR, A, B, output register.'],
    participation: 'In every microstep at most one output-enable signal may be asserted. Any number of registers may capture the value at the clock edge.',
    related: ['PC', 'RAM', 'A', 'ALU'],
  },
}
