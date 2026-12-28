/** The words of the Reference page. The results of its programs are worked out by the engine, not written here. */
export interface CommandGuide {
  mnemonic: string
  does: string
  /** When to use it, and what to watch out for. */
  when: string
  /** A short program about this command, and the numbers it needs in memory. */
  code: string[]
  data: Record<number, number>
  /** How many commands to show, for a program that repeats. */
  steps?: number
  /** The ready-made program that uses it. */
  lesson: string
}

export const COMMAND_GROUPS: { title: string; commands: CommandGuide[] }[] = [
  { title: 'Move a number', commands: [
    { mnemonic: 'LDA', does: 'Copies the number at an address into A.', when: 'Use it to start working with a number from memory. The old value of A is lost, but memory keeps its copy.', code: ['LDA 14', 'LDA 15'], data: { 14: 42, 15: 6 }, lesson: 'show' },
    { mnemonic: 'LDI', does: 'Puts the number written in the command into A.', when: 'Use it for a small number, 0 to 15. LDI 14 gives 14. LDA 14 gives the number at address 14.', code: ['LDI 14', 'LDA 14'], data: { 14: 99 }, lesson: 'addi' },
    { mnemonic: 'STA', does: 'Saves A at an address.', when: 'Use it to keep a result while A does something else. It replaces the number that was there.', code: ['LDI 9', 'STA 15', 'LDI 0', 'LDA 15'], data: {}, lesson: 'store' },
    { mnemonic: 'OUT', does: 'Shows A on the display.', when: 'Use it each time you want to see a value. The display keeps it until the next OUT.', code: ['LDI 3', 'OUT', 'LDI 8', 'OUT'], data: {}, lesson: 'each' },
  ] },
  { title: 'Calculate', commands: [
    { mnemonic: 'ADD', does: 'Adds the number at an address to A.', when: 'The result stays in A, so you can add again. After 255 it starts again from 0.', code: ['LDA 14', 'ADD 15', 'ADD 15'], data: { 14: 50, 15: 25 }, lesson: 'add' },
    { mnemonic: 'SUB', does: 'Subtracts the number at an address from A.', when: 'Load the first number before you subtract. There are no negative numbers: below 0, it continues from 255.', code: ['LDA 14', 'SUB 15'], data: { 14: 90, 15: 35 }, lesson: 'sub' },
  ] },
  { title: 'Repeat', commands: [
    { mnemonic: 'JMP', does: 'Continues at another address.', when: 'Jump back to repeat commands, or forward to skip some. A loop never stops by itself.', code: ['LDI 0', 'ADD 15', 'OUT', 'JMP 1'], data: { 15: 10 }, steps: 6, lesson: 'loop' },
  ] },
]

/** Small jobs that need more than one idea. `a` is the value of A when the job starts. */
export interface Recipe { goal: string; code: string[]; note: string }
export const RECIPES: Recipe[] = [
  { goal: 'Set A to 0', code: ['LDI 0'], note: 'No memory is needed.' },
  { goal: 'Copy a number', code: ['LDA 14', 'STA 15'], note: 'Address 15 now holds the same number as address 14.' },
  { goal: 'Double A', code: ['STA 13', 'ADD 13'], note: 'Save A, then add the copy to it.' },
  { goal: 'Multiply by 3', code: ['LDA 14', 'ADD 14', 'ADD 14'], note: 'Load it once, then add it twice.' },
  { goal: 'Add 1 to a number in memory', code: ['LDI 1', 'ADD 14', 'STA 14'], note: 'Put 1 in A, add the number, then save it back.' },
]

/** Common commands of other CPUs, and how to get by without them here. */
export const OTHER_COMMANDS: { names: string; does: string; here: string }[] = [
  { names: 'HLT', does: 'Stops the CPU.', here: 'A program stops after its last command.' },
  { names: 'NOP', does: 'Does nothing for a moment.', here: 'Not needed.' },
  { names: 'INC, DEC', does: 'Adds 1 to A, or subtracts 1.', here: 'Keep a 1 in memory, then use ADD or SUB.' },
  { names: 'MUL, DIV', does: 'Multiplies or divides.', here: 'Repeat ADD to multiply. There is no simple way to divide.' },
  { names: 'JZ, JC', does: 'Jumps only if the result is 0, or is too big for 8 bits.', here: 'Not possible, so a loop cannot stop by itself.' },
  { names: 'AND, OR, XOR', does: 'Combines two numbers bit by bit.', here: 'Not possible. The ALU only adds and subtracts.' },
  { names: 'IN', does: 'Reads a number from a keyboard or a sensor.', here: 'Write the number in memory, such as 14: 30.' },
]
