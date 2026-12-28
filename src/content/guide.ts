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

/** One clock cycle: what it does, and why it is needed. null for a control word no command uses. */
export function guideStep(s: CPUState, word: number, config: MachineConfig): { title: string; why: string } | null {
  const command = disassemble(s.ir, config)
  const address = s.ir & 15
  const read = s.ram[s.mar]
  switch (word) {
    case CO | MI: return { title: 'Find the next command.', why: `PC holds its address, ${s.pc}. Memory opens the address that is in MAR, so copy it there.` }
    case RO | II: return { title: 'Read the command.', why: `Address ${s.mar} holds ${disassemble(read, config)}. Copy it to IR, so the control unit knows what to do.` }
    case CE: return { title: 'Point to the command after this one.', why: `PC goes from ${s.pc} to ${(s.pc + 1) & 15}. Without this, the CPU would repeat the same command.` }
    case IO | MI: return s.ir >> 4 === 4
      ? { title: 'Choose where to save.', why: `The ${address} in ${command} is an address. IR sends only those 4 bits, ${bits4(address)}, to MAR.` }
      : { title: 'Find the number.', why: `The ${address} in ${command} is an address, not the number itself. IR sends only those 4 bits, ${bits4(address)}, to MAR.` }
    case RO | AI: return { title: 'Load the number in A.', why: `Address ${s.mar} holds ${read}. Calculations start from A.` }
    case RO | BI: return { title: 'Bring the number to B.', why: `Address ${s.mar} holds ${read}. It goes to B, not A, so A keeps ${s.a} and the ALU sees both.` }
    case EO | AI: return { title: 'Keep the sum in A.', why: `The ALU gives ${sumText(s.a, s.b)}. In A, the next command can use it.` }
    case EO | SU | AI: return { title: 'Keep the difference in A.', why: `The ALU gives ${sumText(s.a, s.b, true)}. In A, the next command can use it.` }
    case AO | OI: return { title: 'Show A.', why: `Copy ${s.a} to the output register, which drives the display. A keeps its value.` }
    case AO | RI: return { title: 'Save A in memory.', why: `Write ${s.a} at address ${s.mar}, to use it later. A keeps its value.` }
    case IO | AI: return { title: 'Load the number in A.', why: `${command} carries the number ${address} itself, so memory is not read again.` }
    case IO | J: return { title: 'Jump.', why: `Put ${address} in PC. The next command comes from address ${address}, not ${s.pc}.` }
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
