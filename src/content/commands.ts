/** The reference page's words: the commands, the signals, and commands of other CPUs. */
export interface CommandInfo { mnemonic: string; written: string; means: string; example: string; /** What to use it for. */ use: string }

export const COMMANDS: CommandInfo[] = [
  { mnemonic: 'LDA', written: 'LDA address', means: 'A ← RAM[address]', example: 'LDA 14 puts the content of address 14 in A.', use: 'Start here: it puts your first number in A and replaces what was there.' },
  { mnemonic: 'ADD', written: 'ADD address', means: 'A ← A + RAM[address]', example: 'ADD 15 adds the content of address 15. The sum stays in A.', use: 'Adds one more number to A. Repeat it to add many, or to multiply.' },
  { mnemonic: 'OUT', written: 'OUT', means: 'OUT ← A', example: 'It needs no address. A keeps its value.', use: 'Shows A on the display. Without it, you never see the result.' },
]

export const LAB_COMMANDS: CommandInfo[] = [...COMMANDS,
  { mnemonic: 'SUB', written: 'SUB address', means: 'A ← A − RAM[address]', example: 'SUB 14 subtracts the value at address 14.', use: 'Takes a number away from A. Below 0, the result wraps to 255 and down.' },
  { mnemonic: 'STA', written: 'STA address', means: 'RAM[address] ← A', example: 'STA 15 saves the accumulator at address 15.', use: 'Saves A in memory when you need A for something else, or want the value again.' },
  { mnemonic: 'LDI', written: 'LDI number', means: 'A ← number', example: 'LDI 7 loads 7 directly. No data read.', use: 'Puts a small number, 0 to 15, straight into A. The number is in the command, not at an address.' },
  { mnemonic: 'JMP', written: 'JMP address', means: 'PC ← address', example: 'JMP 1 resumes at address 1. A backward jump can repeat a block.', use: 'Continues at another address. Jump back to repeat commands. It never stops by itself.' },
]

export const SIGNAL_GROUPS: { title: string; signals: [string, string][] }[] = [
  { title: 'Send to the bus', signals: [
    ['CO', 'Program counter'], ['RO', 'Memory (RAM)'], ['IO', 'Low four bits of IR'], ['AO', 'Register A'], ['EO', 'ALU result'],
  ] },
  { title: 'Store from the bus', signals: [
    ['MI', 'Memory address register'], ['RI', 'Selected RAM cell'], ['J', 'Program counter (JMP)'], ['II', 'Instruction register'], ['AI', 'Register A'], ['BI', 'Register B'], ['OI', 'Output register'],
  ] },
  { title: 'Others', signals: [
    ['SU', 'Select subtraction (SUB)'], ['CE', 'Increase the program counter by 1'], ['BO', 'Send register B. No command uses it.'],
  ] },
]
