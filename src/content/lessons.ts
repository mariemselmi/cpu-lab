/**
 * The ready-made programs, each as a small lesson: what we want, how the
 * course's three commands get there, and the numbers that can be changed.
 * The numbers live only in the code, so the boxes and the code always agree.
 */
export interface Field { label: string; min: number; max: number; value: number }

/** Programs are listed by the commands they need, the lecture's three first. */
export const GROUPS = ['LDA, ADD, OUT', 'With SUB', 'With STA', 'With LDI', 'With JMP'] as const

export interface Lesson {
  id: string
  group: (typeof GROUPS)[number]
  short: string
  name: string
  description: string
  fields: Field[]
  /** The words before, between and after the number boxes. */
  words: string[]
  /** How three commands reach the goal, in one sentence. */
  how: (v: number[]) => string
  build: (v: number[]) => string
  /** The numbers in a source text; checked against `build` by `valuesOf`. */
  read: (source: string) => number[]
  /** The question and its true answer, which may not fit in 8 bits. A loop never ends, so it has neither. */
  question?: (v: number[]) => string
  answer?: (v: number[]) => number
}

const byte = (label: string, value: number): Field => ({ label, min: 0, max: 255, value })
const dataAt = (source: string, address: number) => Number(new RegExp(`^${address}: (\\d+)$`, 'm').exec(source)?.[1] ?? NaN)
const count = (source: string, command: string) => (source.match(new RegExp(`^${command}\\b`, 'gm')) ?? []).length
const immediate = (source: string) => Number(/^LDI (\d+)/m.exec(source)?.[1] ?? NaN)
const line = (command: string, comment: string) => comment ? `${command.padEnd(10)}; ${comment}` : command
const program = (commands: string[], data: string[]) => `${commands.join('\n')}\n\n${data.join('\n')}\n`
const sum = (x: number, n: number) => n <= 6 ? Array(n).fill(x).join(' + ') : `${x} + ${x} + … + ${x}, with ${x} written ${n} times`

export const LESSONS: Lesson[] = [
  {
    id: 'show', group: 'LDA, ADD, OUT', short: 'Show', name: 'Show a number',
    description: 'The smallest useful program.',
    fields: [byte('Number', 42)], words: ['Show', ''],
    how: () => 'Load the number from memory into A, then show A.',
    build: ([a]) => program([line('LDA 15', 'load it in A'), line('OUT', 'show A')], [`15: ${a}`]),
    read: (s) => [dataAt(s, 15)],
    question: () => 'RAM[15]', answer: ([a]) => a,
  },
  {
    id: 'add', group: 'LDA, ADD, OUT', short: 'Add', name: 'Add two numbers',
    description: 'The program of the lecture: two numbers in memory, one sum on the display.',
    fields: [byte('First number', 30), byte('Second number', 14)],
    words: ['Add', '+', ''],
    how: () => 'Load the first number in A, add the second, then show A.',
    build: ([a, b]) => program([line('LDA 14', 'first value'), line('ADD 15', 'add second'), line('OUT', 'show A')], [`14: ${a}`, `15: ${b}`]),
    read: (s) => [dataAt(s, 14), dataAt(s, 15)],
    question: ([a, b]) => `${a} + ${b}`, answer: ([a, b]) => a + b,
  },
  {
    id: 'add3', group: 'LDA, ADD, OUT', short: 'Add three numbers', name: 'Add three numbers',
    description: 'A sum of three numbers needs one more ADD.',
    fields: [byte('First number', 10), byte('Second number', 20), byte('Third number', 30)],
    words: ['Add', '+', '+', ''],
    how: () => 'A keeps the sum so far, so ADD can be repeated.',
    build: ([a, b, c]) => program([line('LDA 13', 'first value'), line('ADD 14', 'add the second'), line('ADD 15', 'add the third'), line('OUT', 'show A')], [`13: ${a}`, `14: ${b}`, `15: ${c}`]),
    read: (s) => [dataAt(s, 13), dataAt(s, 14), dataAt(s, 15)],
    question: ([a, b, c]) => `${a} + ${b} + ${c}`, answer: ([a, b, c]) => a + b + c,
  },
  {
    id: 'multiply', group: 'LDA, ADD, OUT', short: 'Multiply', name: 'Multiply',
    description: 'Multiplying is adding the same number several times.',
    // LDA, n - 1 times ADD and OUT must leave address 15 free for the number.
    fields: [byte('Number', 6), { label: 'How many times', min: 1, max: 14, value: 4 }],
    words: ['Multiply', '×', ''],
    how: ([a, n]) => n === 1 ? 'One time: load the number, then show it.' : `This CPU cannot multiply, so it adds: ${sum(a, n)}.`,
    build: ([a, n]) => program([line('LDA 15', '1 time'), ...Array.from({ length: n - 1 }, (_, i) => line('ADD 15', `${i + 2} times`)), line('OUT', 'show A')], [`15: ${a}`]),
    read: (s) => [dataAt(s, 15), count(s, 'ADD') + 1],
    question: ([a, n]) => `${a} × ${n}`, answer: ([a, n]) => a * n,
  },
  {
    id: 'each', group: 'LDA, ADD, OUT', short: 'Count in steps', name: 'Count in steps',
    description: 'Shows every value on the way, not only the last one.',
    fields: [byte('Step', 5), { label: 'How many values', min: 1, max: 7, value: 3 }],
    words: ['Count by', ', showing', 'values'],
    how: ([a]) => `Add ${a}, show A, and repeat.`,
    build: ([a, n]) => program(Array.from({ length: n }, (_, i) => [line(i === 0 ? 'LDA 15' : 'ADD 15', i === 0 ? 'first value' : 'one step more'), line('OUT', 'show it')]).flat(), [`15: ${a}`]),
    read: (s) => [dataAt(s, 15), count(s, 'OUT')],
    question: ([a, n]) => Array(n).fill(a).join(' + '), answer: ([a, n]) => a * n,
  },
  {
    id: 'sub', group: 'With SUB', short: 'Subtract', name: 'Subtract two numbers',
    description: 'The same steps as an addition, with SUB in place of ADD.',
    fields: [byte('First number', 30), byte('Second number', 14)], words: ['Subtract', '−', ''],
    how: () => 'The ALU works out A − B, and A keeps the result.',
    build: ([a, b]) => program([line('LDA 14', 'first value'), line('SUB 15', 'take away the second'), line('OUT', 'show A')], [`14: ${a}`, `15: ${b}`]),
    read: (s) => [dataAt(s, 14), dataAt(s, 15)],
    question: ([a, b]) => `${a} − ${b}`, answer: ([a, b]) => a - b,
  },
  {
    id: 'addsub', group: 'With SUB', short: 'Add, then subtract', name: 'Add, then subtract',
    description: 'Adds two numbers, then takes a third one away.',
    fields: [byte('First number', 20), byte('Second number', 15), byte('Third number', 5)], words: ['', '+', '−', ''],
    how: () => 'A keeps the result between two commands.',
    build: ([a, b, c]) => program([line('LDA 13', 'first value'), line('ADD 14', 'add the second'), line('SUB 15', 'take away the third'), line('OUT', 'show A')], [`13: ${a}`, `14: ${b}`, `15: ${c}`]),
    read: (s) => [dataAt(s, 13), dataAt(s, 14), dataAt(s, 15)],
    question: ([a, b, c]) => `${a} + ${b} − ${c}`, answer: ([a, b, c]) => a + b - c,
  },
  {
    id: 'down', group: 'With SUB', short: 'Count down', name: 'Count down',
    description: 'Shows a number, then a smaller one each time.',
    fields: [byte('Start', 10), byte('Step', 2), { label: 'How many values', min: 1, max: 7, value: 4 }], words: ['From', 'down by', ', showing', 'values'],
    how: ([, b]) => `Show A, subtract ${b}, and repeat.`,
    build: ([a, b, n]) => program(Array.from({ length: n }, (_, i) => [line(i === 0 ? 'LDA 14' : 'SUB 15', i === 0 ? 'start value' : 'one step less'), line('OUT', 'show it')]).flat(), [`14: ${a}`, `15: ${b}`]),
    read: (s) => [dataAt(s, 14), dataAt(s, 15), count(s, 'OUT')],
    question: ([a, b, n]) => [a, ...Array(n - 1).fill(b)].join(' − '), answer: ([a, b, n]) => a - b * (n - 1),
  },
  {
    id: 'double', group: 'With STA', short: 'Double', name: 'Keep doubling',
    description: 'Each value is twice the one before.',
    fields: [byte('Number', 3), { label: 'How many times', min: 1, max: 4, value: 3 }], words: ['Double', ',', 'times'],
    how: () => 'Save A in memory, then add that copy to A.',
    build: ([a, n]) => program([line('LDA 15', 'the number'), line('OUT', 'show it'), ...Array.from({ length: n }, () => [line('STA 15', 'save a copy'), line('ADD 15', 'A + A'), line('OUT', 'show it')]).flat()], [`15: ${a}`]),
    read: (s) => [dataAt(s, 15), count(s, 'ADD')],
    question: ([a, n]) => `${a}${' × 2'.repeat(n)}`, answer: ([a, n]) => a * 2 ** n,
  },
  {
    id: 'perimeter', group: 'With STA', short: 'Perimeter', name: 'Perimeter of a rectangle',
    description: 'The way around a rectangle: width plus height, twice.',
    fields: [byte('Width', 8), byte('Height', 5)], words: ['Width', ', height', ''],
    how: () => 'Add width and height, save the sum, then add it to itself.',
    build: ([w, h]) => program([line('LDA 14', 'width'), line('ADD 15', 'add the height'), line('STA 13', 'save the sum'), line('ADD 13', 'add it again'), line('OUT', 'show A')], ['13: 0', `14: ${w}`, `15: ${h}`]),
    read: (s) => [dataAt(s, 14), dataAt(s, 15)],
    question: ([w, h]) => `2 × (${w} + ${h})`, answer: ([w, h]) => 2 * (w + h),
  },
  {
    id: 'swap', group: 'With STA', short: 'Swap', name: 'Swap two numbers',
    description: 'Each number ends up where the other one was.',
    fields: [byte('Number at address 14', 3), byte('Number at address 15', 7)], words: ['Swap', 'and', ''],
    how: () => 'Address 13 keeps the first number while the second takes its place.',
    build: ([a, b]) => program([line('LDA 14', 'first number'), line('STA 13', 'keep a copy'), line('LDA 15', 'second number'), line('STA 14', 'to address 14'), line('LDA 13', 'the copy'), line('STA 15', 'to address 15'),
      line('LDA 14', ''), line('OUT', 'show address 14'), line('LDA 15', ''), line('OUT', 'show address 15')], ['13: 0', `14: ${a}`, `15: ${b}`]),
    read: (s) => [dataAt(s, 14), dataAt(s, 15)],
    question: ([, b]) => `Address 14 now holds ${b}. Address 15`, answer: ([a]) => a,
  },
  {
    id: 'store', group: 'With STA', short: 'Subtract and store', name: 'Subtract and store',
    description: 'Keeps a result in memory, so that a later command can use it.',
    fields: [{ label: 'First number', min: 0, max: 15, value: 12 }, byte('Second number', 5)], words: ['Store', '−', ''],
    how: () => 'Save the difference at address 15, then read it back.',
    build: ([a, b]) => program([line(`LDI ${a}`, 'first value'), line('SUB 14', 'take away the second'), line('STA 15', 'save A'), line('LDA 15', 'read it back'), line('OUT', 'show A')], [`14: ${b}`, '15: 0']),
    read: (s) => [immediate(s), dataAt(s, 14)],
    question: ([a, b]) => `${a} − ${b}`, answer: ([a, b]) => a - b,
  },
  {
    id: 'addi', group: 'With LDI', short: 'Number in the command', name: 'Number inside the command',
    description: 'One number is in memory, the other inside the command.',
    fields: [{ label: 'Number in the command', min: 0, max: 15, value: 7 }, byte('Number in memory', 20)], words: ['Add', '+', ''],
    how: ([a]) => `LDI ${a} loads the number ${a} itself, not address ${a}.`,
    build: ([a, b]) => program([line(`LDI ${a}`, `the number ${a}`), line('ADD 15', 'add from memory'), line('OUT', 'show A')], [`15: ${b}`]),
    read: (s) => [immediate(s), dataAt(s, 15)],
    question: ([a, b]) => `${a} + ${b}`, answer: ([a, b]) => a + b,
  },
  {
    id: 'skip', group: 'With JMP', short: 'Skip a command', name: 'Skip a command',
    description: 'JMP changes which command comes next.',
    fields: [byte('First number', 30), byte('Second number', 14)], words: ['Load', ', skip adding', ''],
    how: () => 'JMP 3 goes straight to OUT, so ADD is never carried out.',
    build: ([a, b]) => program([line('LDA 14', 'first value'), line('JMP 3', 'go to OUT'), line('ADD 15', 'skipped'), line('OUT', 'show A')], [`14: ${a}`, `15: ${b}`]),
    read: (s) => [dataAt(s, 14), dataAt(s, 15)],
    question: () => 'ADD was skipped, so A', answer: ([a]) => a,
  },
  {
    id: 'turns', group: 'With JMP', short: 'Two numbers in turn', name: 'Two numbers in turn',
    description: 'The simplest loop: the whole program starts again.',
    fields: [byte('First number', 10), byte('Second number', 99)], words: ['Show', 'then', ''],
    how: () => 'JMP 0 goes back to the first command. It never ends: press Pause.',
    build: ([a, b]) => program([line('LDA 14', 'first number'), line('OUT', 'show it'), line('LDA 15', 'second number'), line('OUT', 'show it'), line('JMP 0', 'start again')], [`14: ${a}`, `15: ${b}`]),
    read: (s) => [dataAt(s, 14), dataAt(s, 15)],
  },
  {
    id: 'loop', group: 'With JMP', short: 'Count forever', name: 'Count forever',
    description: 'Four commands are enough to count without end.',
    fields: [{ label: 'Start', min: 0, max: 15, value: 0 }, byte('Step', 5)], words: ['From', ', count by', ''],
    how: () => 'JMP 1 goes back to ADD. It never ends: press Pause.',
    build: ([a, b]) => program([line(`LDI ${a}`, 'start value'), line('ADD 15', 'one step more'), line('OUT', 'show it'), line('JMP 1', 'back to ADD')], [`15: ${b}`]),
    read: (s) => [immediate(s), dataAt(s, 15)],
  },
  {
    id: 'downloop', group: 'With JMP', short: 'Count down forever', name: 'Count down forever',
    description: 'Shows a number, then a smaller one each time.',
    fields: [byte('Start', 100), byte('Step', 10)], words: ['From', ', down by', ''],
    how: () => 'JMP 1 goes back to OUT, not to LDA, so A keeps its value. It never ends: press Pause.',
    build: ([a, b]) => program([line('LDA 14', 'start value'), line('OUT', 'show it'), line('SUB 15', 'one step less'), line('JMP 1', 'back to OUT')], [`14: ${a}`, `15: ${b}`]),
    read: (s) => [dataAt(s, 14), dataAt(s, 15)],
  },
  {
    id: 'doubleloop', group: 'With JMP', short: 'Double forever', name: 'Double forever',
    description: 'Each value is twice the one before, until it no longer fits in 8 bits.',
    fields: [byte('Number', 1)], words: ['Start with', ''],
    how: () => 'Save A, add the copy to A, then jump back to show it. It never ends: press Pause.',
    build: ([a]) => program([line('LDA 15', 'the number'), line('OUT', 'show it'), line('STA 14', 'save a copy'), line('ADD 14', 'A + A'), line('JMP 1', 'back to OUT')], ['14: 0', `15: ${a}`]),
    read: (s) => [dataAt(s, 15)],
  },
  {
    id: 'fibonacci', group: 'With JMP', short: 'Fibonacci', name: 'Fibonacci numbers',
    description: 'A famous series: each number is the sum of the two before it.',
    fields: [byte('First number', 0), byte('Second number', 1)], words: ['Start with', 'and', ''],
    how: () => 'After each sum, the two newest numbers are kept. It never ends: press Pause.',
    build: ([a, b]) => program([line('LDA 14', 'older number'), line('ADD 15', 'add the newer'), line('OUT', 'show the sum'), line('STA 13', 'keep the sum'), line('LDA 15', 'newer number'), line('STA 14', 'becomes older'), line('LDA 13', 'the sum'), line('STA 15', 'becomes newer'), line('JMP 0', 'again')], ['13: 0', `14: ${a}`, `15: ${b}`]),
    read: (s) => [dataAt(s, 14), dataAt(s, 15)],
  },
]

/** What came out, in one sentence. The display holds 0 to 255; other results wrap around. */
export function outcome(lesson: Lesson, v: number[], out: number): string | null {
  if (!lesson.question || !lesson.answer) return null
  const answer = lesson.answer(v), said = `${lesson.question(v)} ${lesson.id === 'swap' ? 'holds' : '='} ${String(answer).replace('-', '−')}.`
  return answer === out ? said : `${said} 8 bits only hold 0 to 255, so the display shows ${out}.`
}

export const sourceOf = (lesson: Lesson, values = lesson.fields.map((f) => f.value)) => lesson.build(values)

/** The numbers a program was built with, or null once its commands were changed by hand. */
export function valuesOf(lesson: Lesson, source: string): number[] | null {
  const text = source.replace(/\r\n/g, '\n')
  const values = lesson.read(text)
  const fits = values.every((v, i) => v >= lesson.fields[i].min && v <= lesson.fields[i].max)
  return fits && lesson.build(values).trim() === text.trim() ? values : null
}
