/** The words about the commands: on the Reference page, and beside the code. */
export interface CommandInfo {
  mnemonic: string
  written: string
  /** What it does, in one sentence. */
  does: string
  /** When to use it. */
  use: string
  example: string
}

export const COMMANDS: CommandInfo[] = [
  { mnemonic: 'LDA', written: 'LDA address', does: 'Loads the number at that address into A.', example: 'LDA 14', use: 'Start here: it puts your first number in A and replaces what was there.' },
  { mnemonic: 'ADD', written: 'ADD address', does: 'Adds the number at that address to A.', example: 'ADD 14', use: 'Adds one more number to A. Repeat it to add many, or to multiply.' },
  { mnemonic: 'OUT', written: 'OUT', does: 'Shows A on the display.', example: 'OUT', use: 'Shows A on the display. Without it, you never see the result.' },
]

export const LAB_COMMANDS: CommandInfo[] = [...COMMANDS,
  { mnemonic: 'SUB', written: 'SUB address', does: 'Subtracts the number at that address from A.', example: 'SUB 14', use: 'Takes a number away from A. Below 0, the result wraps to 255 and down.' },
  { mnemonic: 'STA', written: 'STA address', does: 'Saves A at that address.', example: 'STA 14', use: 'Saves A in memory when you need A for something else, or want the value again.' },
  { mnemonic: 'LDI', written: 'LDI number', does: 'Loads the number itself, 0 to 15, into A.', example: 'LDI 7', use: 'Puts a small number, 0 to 15, straight into A. The number is in the command, not at an address.' },
  { mnemonic: 'JMP', written: 'JMP address', does: 'Goes to the command at that address.', example: 'JMP 0', use: 'Continues at another address. Jump back to repeat commands. It never stops by itself.' },
]

/** What the examples start from, so that each has a result to show. */
export const EXAMPLE = { a: 20, address: 14, value: 5 }
