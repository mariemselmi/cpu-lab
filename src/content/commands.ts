/** The reference page's words: the commands, the signals, and commands of other CPUs. */
export interface CommandInfo { mnemonic: string; written: string; means: string; example: string }

export const COMMANDS: CommandInfo[] = [
  { mnemonic: 'LDA', written: 'LDA a', means: 'Load the number at address a in register A.', example: 'LDA 14 puts the content of address 14 in A.' },
  { mnemonic: 'ADD', written: 'ADD a', means: 'Add the number at address a to register A.', example: 'ADD 15 adds the content of address 15. The sum stays in A.' },
  { mnemonic: 'OUT', written: 'OUT', means: 'Show register A on the display.', example: 'It needs no address. A keeps its value.' },
]

/** Common on other small CPUs. The lecture does not have them, so they cannot be used here. */
export const ELSEWHERE: { name: string; means: string }[] = [
  { name: 'SUB a', means: 'Subtract the number at address a from A.' },
  { name: 'LDI n', means: 'Load the number n itself in A, without reading memory.' },
  { name: 'STA a', means: 'Store A in memory at address a.' },
  { name: 'JMP a', means: 'Continue at address a instead of the next command.' },
  { name: 'JC a', means: 'Jump to address a only if the last sum was above 255.' },
]

export const SIGNAL_GROUPS: { title: string; signals: [string, string][] }[] = [
  { title: 'Send to the bus', signals: [
    ['CO', 'Program counter'], ['RO', 'Memory (RAM)'], ['IO', 'Address part of the IR'], ['AO', 'Register A'], ['EO', 'Sum from the ALU'],
  ] },
  { title: 'Store from the bus', signals: [
    ['MI', 'Memory address register'], ['II', 'Instruction register'], ['AI', 'Register A'], ['BI', 'Register B'], ['OI', 'Output register'],
  ] },
  { title: 'Others', signals: [
    ['CE', 'Increase the program counter by 1'], ['RI', 'Store in memory. No command uses it.'], ['BO', 'Send register B. No command uses it.'],
  ] },
]
