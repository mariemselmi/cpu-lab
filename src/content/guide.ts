import { disassemble } from '../cpu/instructionSet'
import { SIG, type CPUState, type Evaluation, type MachineConfig } from '../cpu/types'

export function transferLabel(s: CPUState, ev: Evaluation, config: MachineConfig) {
  if (ev.bus.status === 'contention') return 'Bus conflict'
  const load = ev.loads[0]
  if (load?.signal === 'CE') return `PC  ${s.pc} → ${load.value}`
  const source = ev.bus.drivers[0]?.source
  if (!source) return 'Bus idle'
  const from = source === 'RAM' ? `RAM[${s.mar}]` : source === 'IR' ? 'IR[3:0]' : source
  const to = load?.target === 'RAM' ? `RAM[${s.mar}]` : load?.target ?? 'Bus'
  const value = ev.bus.value
  const data = value === null ? '' : to === 'IR' ? disassemble(value, config) : value
  return `${from} → ${to}  ·  ${data}`
}

/** "30 + 14 = 44", with what an 8-bit register keeps when the result does not fit. */
export function sumText(a: number, b: number, minus = false) {
  const exact = minus ? a - b : a + b
  const said = `${a} ${minus ? '−' : '+'} ${b} = ${String(exact).replace('-', '−')}`
  return exact < 0 || exact > 255 ? `${said}, which does not fit in 8 bits, so it becomes ${exact & 255}` : said
}

const { MI, RI, RO, IO, II, AI, AO, EO, SU, BI, OI, CE, CO, J } = SIG

const bits4 = (n: number) => n.toString(2).padStart(4, '0')

/** One clock cycle: what it is for, then what moves, in one short sentence. null for a control word no command uses. */
export function guideStep(s: CPUState, word: number, config: MachineConfig): { title: string; why: string } | null {
  const address = s.ir & 15
  const read = s.ram[s.mar]
  switch (word) {
    case CO | MI: return { title: 'Find the next command.', why: `It is at address ${s.pc}, so PC sends ${s.pc} to MAR.` }
    case RO | II: return { title: 'Read the command.', why: `Memory sends ${disassemble(read, config)} to IR.` }
    case CE: return { title: 'Get ready for the next command.', why: `PC goes from ${s.pc} to ${(s.pc + 1) & 15}.` }
    case IO | MI: return { title: s.ir >> 4 === 4 ? 'Choose where to save.' : 'Find the number.', why: `${s.ir >> 4 === 4 ? 'It goes to' : 'It is at'} address ${address}, so IR sends ${address} (${bits4(address)}) to MAR.` }
    case RO | AI: return { title: 'Load the number in A.', why: `Memory sends ${read} to A.` }
    case RO | BI: return { title: 'Load the number in B.', why: `Memory sends ${read} to B.` }
    case EO | AI: return { title: 'Keep the sum in A.', why: `${sumText(s.a, s.b)}.` }
    case EO | SU | AI: return { title: 'Keep the difference in A.', why: `${sumText(s.a, s.b, true)}.` }
    case AO | OI: return { title: 'Show A.', why: `A sends ${s.a} to OUT.` }
    case AO | RI: return { title: 'Save A in memory.', why: `A sends ${s.a} to address ${s.mar}.` }
    case IO | AI: return { title: 'Load the number in A.', why: `IR sends ${address} to A.` }
    case IO | J: return { title: 'Jump.', why: `The next command is at address ${address}, so IR sends ${address} to PC.` }
    default: return null
  }
}

/** What a whole command does to the machine as it is before the command. */
export function commandEffect(s: CPUState, command: number): string {
  const n = command & 15, value = s.ram[n]
  switch (command >> 4) {
    case 0: return `A = ${value}`
    case 1: return `A = ${sumText(s.a, value)}`
    case 2: return `shows ${s.a}`
    case 3: return `A = ${sumText(s.a, value, true)}`
    case 4: return `address ${n} = ${s.a}`
    case 5: return `A = ${n}`
    case 6: return `next: address ${n}`
    default: return ''
  }
}
