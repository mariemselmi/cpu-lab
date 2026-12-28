/**
 * The ready-made programs, each as a small lesson: what we want, how the
 * course's three commands get there, and the numbers that can be changed.
 * The numbers live only in the code, so the boxes and the code always agree.
 */
export interface Field { label: string; min: number; max: number; value: number }

export interface Lesson {
  id: string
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
  /** The question and its true answer, which may be too big for 8 bits. */
  question: (v: number[]) => string
  answer: (v: number[]) => number
  /** What has been reached once command number `i` (from 0) is done. */
  progress?: (i: number, v: number[]) => string | null
}

const byte = (label: string, value: number): Field => ({ label, min: 0, max: 255, value })
const dataAt = (source: string, address: number) => Number(new RegExp(`^${address}: (\\d+)$`, 'm').exec(source)?.[1] ?? NaN)
const count = (source: string, command: string) => (source.match(new RegExp(`^${command}\\b`, 'gm')) ?? []).length
const line = (command: string, comment: string) => `${command.padEnd(10)}; ${comment}`
const program = (commands: string[], data: string[]) => `${commands.join('\n')}\n\n${data.join('\n')}\n`
const sum = (x: number, n: number) => n <= 6 ? Array(n).fill(x).join(' + ') : `${x} + ${x} + … + ${x}, with ${x} written ${n} times`

export const LESSONS: Lesson[] = [
  {
    id: 'add', short: 'Add', name: 'Add two numbers',
    description: 'The program of the lecture: adds the numbers at addresses 14 and 15 and shows the sum.',
    fields: [byte('First number', 30), byte('Second number', 14)],
    words: ['Add', '+', ''],
    how: () => 'We load the first number in A, add the second, then show A.',
    build: ([a, b]) => program([line('LDA 14', 'first number in A'), line('ADD 15', 'add the second number'), line('OUT', 'show A')], [`14: ${a}`, `15: ${b}`]),
    read: (s) => [dataAt(s, 14), dataAt(s, 15)],
    question: ([a, b]) => `${a} + ${b}`, answer: ([a, b]) => a + b,
  },
  {
    id: 'add3', short: 'Add three numbers', name: 'Add three numbers',
    description: 'Adds the numbers at addresses 13, 14 and 15.',
    fields: [byte('First number', 10), byte('Second number', 20), byte('Third number', 30)],
    words: ['Add', '+', '+', ''],
    how: () => 'A keeps the sum so far, so each ADD brings in one more number.',
    build: ([a, b, c]) => program([line('LDA 13', 'first number in A'), line('ADD 14', 'add the second'), line('ADD 15', 'add the third'), line('OUT', 'show A')], [`13: ${a}`, `14: ${b}`, `15: ${c}`]),
    read: (s) => [dataAt(s, 13), dataAt(s, 14), dataAt(s, 15)],
    question: ([a, b, c]) => `${a} + ${b} + ${c}`, answer: ([a, b, c]) => a + b + c,
  },
  {
    id: 'multiply', short: 'Multiply', name: 'Multiply',
    description: 'Multiplies by adding the same number again and again.',
    // LDA, n - 1 times ADD and OUT must leave address 15 free for the number.
    fields: [byte('Number', 6), { label: 'How many times', min: 1, max: 14, value: 4 }],
    words: ['Multiply', '×', ''],
    how: ([a, n]) => n === 1 ? `One times ${a} is just ${a}: we load it and show it.` : `This CPU cannot multiply, only add. So we work out ${sum(a, n)}.`,
    build: ([a, n]) => program([line('LDA 15', '1 time'), ...Array.from({ length: n - 1 }, (_, i) => line('ADD 15', `${i + 2} times`)), line('OUT', 'show A')], [`15: ${a}`]),
    read: (s) => [dataAt(s, 15), count(s, 'ADD') + 1],
    question: ([a, n]) => `${a} × ${n}`, answer: ([a, n]) => a * n,
    progress: (i, [a, n]) => i < n ? `That is ${a} × ${i + 1}.` : null,
  },
  {
    id: 'each', short: 'Count in steps', name: 'Count in steps',
    description: 'Shows every sum on the way: OUT can be used more than once.',
    fields: [byte('Step', 5), { label: 'How many values', min: 1, max: 7, value: 3 }],
    words: ['Count by', ', showing', 'values'],
    how: ([a]) => `We add ${a} each time, and use OUT after each sum to show it.`,
    build: ([a, n]) => program(Array.from({ length: n }, (_, i) => [line(i === 0 ? 'LDA 15' : 'ADD 15', i === 0 ? 'first value in A' : 'one step more'), line('OUT', 'show it')]).flat(), [`15: ${a}`]),
    read: (s) => [dataAt(s, 15), count(s, 'OUT')],
    question: ([a, n]) => Array(n).fill(a).join(' + '), answer: ([a, n]) => a * n,
    progress: (i, [, n]) => i % 2 === 1 ? `That is value ${(i + 1) / 2} of ${n}.` : null,
  },
]

export const sourceOf = (lesson: Lesson, values = lesson.fields.map((f) => f.value)) => lesson.build(values)

/** The numbers a program was built with, or null once its commands were changed by hand. */
export function valuesOf(lesson: Lesson, source: string): number[] | null {
  const text = source.replace(/\r\n/g, '\n')
  const values = lesson.read(text)
  const fits = values.every((v, i) => v >= lesson.fields[i].min && v <= lesson.fields[i].max)
  return fits && lesson.build(values).trim() === text.trim() ? values : null
}
