/** What the coming clock cycle is for, said the way a teacher would, with the real values. */
import { disassemble } from '../cpu/instructionSet'
import { SIG, type CPUState, type MachineConfig } from '../cpu/types'

const { MI, RO, IO, II, AI, AO, EO, BI, OI, CE, CO } = SIG

/** null for a control word the course does not use. */
export function guideStep(state: CPUState, word: number, config: MachineConfig): { title: string; text: string } | null {
  const command = disassemble(state.ir, config)
  const read = state.ram[state.mar]
  switch (word) {
    case CO | MI: return {
      title: 'First, find the next command.',
      text: `The program counter (PC) says it is at address ${state.pc}. We send ${state.pc} to the MAR, so that memory opens that address.`,
    }
    case RO | II: return {
      title: 'Then, fetch it from memory.',
      text: `Address ${state.mar} holds ${disassemble(read, config)}. We copy it to the instruction register (IR), where the control unit can read it.`,
    }
    case CE: return {
      title: 'Before we carry it out, increase the program counter.',
      text: `The PC goes from ${state.pc} to ${(state.pc + 1) & 15}, so it is ready for the command after this one.`,
    }
    case IO | MI: return {
      title: `Now carry out ${command}: find its number.`,
      text: `The ${state.ir & 15} in ${command} is an address. We send it to the MAR, so that memory opens address ${state.ir & 15}.`,
    }
    case RO | AI: return {
      title: 'Last, load the number in A.',
      text: `Address ${state.mar} holds ${read}. We copy it to register A.`,
    }
    case RO | BI: return {
      title: 'Next, bring the number to B.',
      text: `Address ${state.mar} holds ${read}. We copy it to register B, because the ALU adds A and B.`,
    }
    case EO | AI: return {
      title: 'Last, store the sum in A.',
      text: `The ALU adds ${state.a} + ${state.b}. The result, ${(state.a + state.b) & 255}, goes into A and replaces ${state.a}.`,
    }
    case AO | OI: return {
      title: 'Now carry out OUT: show the result.',
      text: `We copy ${state.a} from register A to the output register. The display shows it.`,
    }
    default: return null
  }
}

/** What a whole command is for. `a` is register A before it runs. */
export function commandPurpose(command: number, a: number, state: CPUState): string {
  const value = state.ram[command & 15]
  switch (command >> 4) {
    case 0: return `Put ${value} in A.`
    case 1: return `Add ${value} to A: ${a} + ${value} = ${a + value}.`
    case 2: return `Show A, which is ${a}, on the display.`
    default: return ''
  }
}
