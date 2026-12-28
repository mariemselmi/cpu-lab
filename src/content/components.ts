import type { ComponentId } from '../cpu/types'
import type { TableSignal } from './course'

/** The parts of the course's computer. It has no flags register. */
export type PartId = Exclude<ComponentId, 'FLAGS'>

export interface PartInfo {
  /** As written in the Simulator. */
  short: string
  name: string
  what: string
  signals: [name: TableSignal, does: string][]
}

export const PARTS: Record<PartId, PartInfo> = {
  PC: {
    short: 'PC', name: 'Program counter',
    what: 'Holds the address of the next command. It goes up by 1 for every command, and JMP changes it.',
    signals: [['CO', 'sends the address'], ['J', 'stores a new address'], ['CE', 'adds 1']],
  },
  MAR: {
    short: 'MAR', name: 'Memory address register',
    what: 'Tells memory which address to use.',
    signals: [['MI', 'stores an address']],
  },
  RAM: {
    short: 'RAM', name: 'Memory',
    what: 'Holds your commands and numbers at 16 addresses. MAR chooses one.',
    signals: [['RO', 'sends the value at that address'], ['RI', 'stores a value at that address']],
  },
  IR: {
    short: 'IR', name: 'Instruction register',
    what: 'Holds the command being carried out: 4 bits of opcode, then 4 bits of address or number.',
    signals: [['II', 'stores the command'], ['IO', 'sends its last 4 bits']],
  },
  CONTROL: {
    short: 'Control unit', name: '',
    what: 'Reads the opcode and switches on the right signals in each clock cycle.',
    signals: [],
  },
  A: {
    short: 'A', name: 'Register A',
    what: 'Holds the number you are working with. Every result comes back here.',
    signals: [['AI', 'stores a number'], ['AO', 'sends its number']],
  },
  B: {
    short: 'B', name: 'Register B',
    what: 'Holds the second number while the ALU calculates. ADD and SUB fill it for you.',
    signals: [['BI', 'stores a number'], ['BO', 'is not used by any command']],
  },
  ALU: {
    short: 'ALU', name: 'Arithmetic logic unit',
    what: 'Calculates A + B, or A − B.',
    signals: [['EO', 'sends the result'], ['SU', 'subtracts instead of adding']],
  },
  OUT: {
    short: 'OUT', name: 'Output register',
    what: 'Holds the number on the display until the next OUT.',
    signals: [['OI', 'stores the number to show']],
  },
  BUS: {
    short: 'Data bus', name: '',
    what: 'Eight wires that carry values between the parts. Only one part can send at a time.',
    signals: [],
  },
  CLOCK: {
    short: 'Clock', name: '',
    what: 'Sets the pace. The CPU does one small step in each clock cycle.',
    signals: [],
  },
}

export const PART_GROUPS: { title: string; parts: PartId[] }[] = [
  { title: 'Find and read the command', parts: ['PC', 'MAR', 'RAM', 'IR', 'CONTROL'] },
  { title: 'Calculate and show', parts: ['A', 'B', 'ALU', 'OUT'] },
  { title: 'Connect everything', parts: ['BUS', 'CLOCK'] },
]
