/** The words about the commands beside the code. The Reference page has its own, in reference.ts. */
export interface CommandInfo {
  mnemonic: string
  /** When to use it. */
  use: string
  example: string
}

export const COMMANDS: CommandInfo[] = [
  { mnemonic: 'LDA', example: 'LDA 14', use: 'Start here: it puts your first number in A and replaces what was there.' },
  { mnemonic: 'ADD', example: 'ADD 14', use: 'Adds one more number to A. Repeat it to add many, or to multiply.' },
  { mnemonic: 'OUT', example: 'OUT', use: 'Shows A on the display. Without it, you never see the result.' },
]

export const LAB_COMMANDS: CommandInfo[] = [...COMMANDS,
  { mnemonic: 'SUB', example: 'SUB 14', use: 'Takes a number away from A. Below 0, the result wraps to 255 and down.' },
  { mnemonic: 'STA', example: 'STA 14', use: 'Saves A in memory when you need A for something else, or want the value again.' },
  { mnemonic: 'LDI', example: 'LDI 7', use: 'Puts a small number, 0 to 15, straight into A. The number is in the command, not at an address.' },
  { mnemonic: 'JMP', example: 'JMP 0', use: 'Continues at another address. Jump back to repeat commands. It never stops by itself.' },
]
