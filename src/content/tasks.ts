/** The exercises: programs to write from an empty page. The numbers are already in memory; the commands are not. */
export interface Task {
  id: string
  name: string
  /** What the program has to do. */
  goal: string
  /** The commands it needs, as a heading in the list. */
  group: 'LDA, ADD, OUT' | 'SUB' | 'STA' | 'LDI' | 'JMP'
  /** The addresses of the numbers, and the sets of numbers it is tested with. The first set is the one in the code. */
  at: number[]
  sets: number[][]
  /** What the display has to show, in order. */
  expect: (v: number[]) => number[]
  /** A loop: `expect` gives its first values, and the program must never end. */
  endless?: boolean
  /** The most commands it may have. */
  most?: number
  /** Questions to ask yourself, each with a hint. */
  think: [question: string, hint: string][]
  /** One right program. Others can be right too. */
  solution: string[]
}

export const TASKS: Task[] = [
  {
    id: 'task-show', name: 'Show a number', group: 'LDA, ADD, OUT', goal: 'Show the number at address 14.',
    at: [14], sets: [[30], [7], [200]], expect: ([a]) => [a],
    think: [['OUT only shows A. How does the number get into A?', 'LDA 14'], ['How do you show A?', 'OUT']],
    solution: ['LDA 14', 'OUT'],
  },
  {
    id: 'task-add', name: 'Add two numbers', group: 'LDA, ADD, OUT', goal: 'Show the sum of the numbers at addresses 14 and 15.',
    at: [14, 15], sets: [[30, 14], [5, 9], [100, 1]], expect: ([a, b]) => [a + b],
    think: [['Where does the first number have to go?', 'In A: LDA 14'], ['How do you add the second one?', 'ADD 15'], ['Where is the sum now?', 'In A, so OUT shows it']],
    solution: ['LDA 14', 'ADD 15', 'OUT'],
  },
  {
    id: 'task-sum3', name: 'Add three numbers', group: 'LDA, ADD, OUT', goal: 'Show the sum of the numbers at addresses 13, 14 and 15.',
    at: [13, 14, 15], sets: [[5, 10, 20], [1, 2, 3], [100, 50, 25]], expect: ([a, b, c]) => [a + b + c],
    think: [['A holds the sum of two numbers. Can you go on adding?', 'Yes, ADD changes A and leaves the sum there']],
    solution: ['LDA 13', 'ADD 14', 'ADD 15', 'OUT'],
  },
  {
    id: 'task-triple', name: 'Three times a number', group: 'LDA, ADD, OUT', goal: 'Show three times the number at address 15.',
    at: [15], sets: [[6], [10], [25]], expect: ([a]) => [a * 3],
    think: [['There is no multiply command. What can you do instead?', 'Add the number again: 6 + 6 + 6'], ['LDA counts as one time. How many more?', 'Two: ADD 15, twice']],
    solution: ['LDA 15', 'ADD 15', 'ADD 15', 'OUT'],
  },
  {
    id: 'task-both', name: 'Show two results', group: 'LDA, ADD, OUT', goal: 'Show the number at address 14. Then show the sum of 14 and 15.',
    at: [14, 15], sets: [[30, 14], [2, 3], [50, 50]], expect: ([a, b]) => [a, a + b],
    think: [['What must be in A before the first OUT?', 'The number at address 14'], ['Does OUT empty A?', 'No. You can go on with ADD 15, then OUT again']],
    solution: ['LDA 14', 'OUT', 'ADD 15', 'OUT'],
  },
  {
    id: 'task-mix', name: 'Twice one, plus another', group: 'LDA, ADD, OUT', goal: 'Show 2 × the number at address 14, plus the number at address 15.',
    at: [14, 15], sets: [[10, 5], [3, 1], [40, 20]], expect: ([a, b]) => [2 * a + b],
    think: [['How do you get 2 × the first number?', 'LDA 14, then ADD 14']],
    solution: ['LDA 14', 'ADD 14', 'ADD 15', 'OUT'],
  },
  {
    id: 'task-diff', name: 'Subtract', group: 'SUB', goal: 'Show the number at address 14 minus the number at address 15.',
    at: [14, 15], sets: [[30, 12], [9, 9], [200, 55]], expect: ([a, b]) => [a - b],
    think: [['Which number has to be in A first?', 'The one you subtract from: LDA 14']],
    solution: ['LDA 14', 'SUB 15', 'OUT'],
  },
  {
    id: 'task-change', name: 'Give change', group: 'SUB', goal: 'Two items cost the numbers at 13 and 14. You pay the number at 15. Show your change.',
    at: [13, 14, 15], sets: [[12, 5, 20], [1, 2, 10], [30, 60, 100]], expect: ([a, b, c]) => [c - a - b],
    think: [['Do you need the total price first?', 'No. Start from the money you pay and take each price away']],
    solution: ['LDA 15', 'SUB 13', 'SUB 14', 'OUT'],
  },
  {
    id: 'task-twice', name: 'Twice the sum', group: 'STA', goal: 'Show 2 × (the number at 14 + the number at 15).',
    at: [14, 15], sets: [[8, 5], [1, 2], [30, 40]], expect: ([a, b]) => [2 * (a + b)],
    think: [['ADD reads from memory. How can A be added to itself?', 'Save it first: STA 13, then ADD 13']],
    solution: ['LDA 14', 'ADD 15', 'STA 13', 'ADD 13', 'OUT'],
  },
  {
    id: 'task-eight', name: 'Eight times, in seven commands', group: 'STA', goal: 'Show 8 × the number at address 15. Use at most 7 commands.', most: 7,
    at: [15], sets: [[3], [10], [31]], expect: ([a]) => [a * 8],
    think: [['Adding the number seven times takes nine commands. What grows faster?', 'Doubling: 2 ×, then 4 ×, then 8 ×'], ['How do you double A?', 'STA 14, then ADD 14']],
    solution: ['LDA 15', 'ADD 15', 'STA 14', 'ADD 14', 'STA 14', 'ADD 14', 'OUT'],
  },
  {
    id: 'task-plus10', name: 'Ten more', group: 'LDI', goal: 'Show the number at address 15 plus 10. The 10 is not in memory.',
    at: [15], sets: [[7], [0], [90]], expect: ([a]) => [a + 10],
    think: [['Which command carries a number itself?', 'LDI 10 puts 10 in A']],
    solution: ['LDI 10', 'ADD 15', 'OUT'],
  },
  {
    id: 'task-turns', name: 'Show two numbers in turn', group: 'JMP', goal: 'Show the number at address 14, then the number at address 15, again and again. Never stop.', endless: true,
    at: [14, 15], sets: [[10, 99], [1, 2], [200, 7]], expect: ([a, b]) => [a, b, a, b, a, b],
    think: [['How do you show both numbers once?', 'LDA 14, OUT, LDA 15, OUT'], ['Which address holds your first command?', 'Address 0, so JMP 0 starts again']],
    solution: ['LDA 14', 'OUT', 'LDA 15', 'OUT', 'JMP 0'],
  },
  {
    id: 'task-count', name: 'Count without end', group: 'JMP', goal: 'Add the number at address 15 again and again, and show A each time. Start at 0 and show the first sum first. Never stop.', endless: true,
    at: [15], sets: [[5], [1], [12]], expect: ([a]) => [1, 2, 3, 4, 5, 6].map((n) => n * a),
    think: [['A is 0 when the program starts. Which two commands repeat?', 'ADD 15, then OUT'], ['How do you go back?', 'JMP and the address of the ADD']],
    solution: ['ADD 15', 'OUT', 'JMP 0'],
  },
  {
    id: 'task-down', name: 'Count down without end', group: 'JMP', goal: 'Show the number at address 14. Then subtract the number at address 15 again and again, and show A each time. Never stop.', endless: true,
    at: [14, 15], sets: [[60, 5], [100, 10], [30, 1]], expect: ([a, b]) => [0, 1, 2, 3, 4, 5].map((n) => a - n * b),
    think: [['Which commands repeat?', 'OUT, then SUB 15'], ['What happens if you jump back to LDA?', 'A starts again from the first number. Jump to OUT instead: JMP 1']],
    solution: ['LDA 14', 'OUT', 'SUB 15', 'JMP 1'],
  },
  {
    id: 'task-double', name: 'Double without end', group: 'JMP', goal: 'Show the number at address 15. Then double it again and again, and show A each time. Never stop.', endless: true,
    at: [15], sets: [[1], [3], [5]], expect: ([a]) => [1, 2, 4, 8, 16, 32].map((n) => n * a),
    think: [['How do you double A?', 'STA 14, then ADD 14'], ['Where must the jump go?', 'To the OUT, at address 1']],
    solution: ['LDA 15', 'OUT', 'STA 14', 'ADD 14', 'JMP 1'],
  },
]

const numbers = (t: Task) => t.at.map((a, i) => `${a}: ${t.sets[0][i]}`).join('\n')
export const taskStart = (t: Task) => `\n\n\n\n\n${numbers(t)}\n`
export const solutionSource = (t: Task) => `${t.solution.join('\n')}\n\n${numbers(t)}\n`

const KEY = 'cpu-lab:tasks-done'
export function finishedTasks(): string[] {
  try {
    const v: unknown = JSON.parse(localStorage.getItem(KEY) ?? '[]')
    return Array.isArray(v) ? TASKS.map((t) => t.id).filter((id) => v.includes(id)) : []
  } catch { return [] }
}
export function markTask(id: string): void {
  try { localStorage.setItem(KEY, JSON.stringify([...new Set([...finishedTasks(), id])])) } catch { /* storage unavailable */ }
}
