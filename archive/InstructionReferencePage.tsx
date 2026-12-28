import { WorkedTrace } from '../components/docs/WorkedTrace'
import { formatWord } from '../cpu/controlUnit'
import { instructionKey } from '../cpu/instructionSet'
import { microProgramFor } from '../cpu/microcode'
import { toBin } from '../cpu/registers'
import type { InstructionDef } from '../cpu/types'
import { navigate } from '../hooks/useHashRoute'
import { useLab } from '../stores/labStore'

/** A small program that exercises one instruction, and which executed instruction to show. */
const EXAMPLES: Record<string, { source: string; only: number; note: string }> = {
  NOP: { source: 'NOP\nLDI 1', only: 0, note: 'Only the fetch cycle does anything. T2–T4 still take three clock cycles.' },
  LDA: { source: 'LDA 14\n14: 28', only: 0, note: 'The operand 14 is an address: RAM[14] = 28 is copied into A.' },
  ADD: { source: 'LDA 14\nADD 15\n14: 28\n15: 14', only: 1, note: 'A already holds 28. The operand RAM[15] = 14 goes to B; the sum returns to A.' },
  SUB: { source: 'LDA 14\nSUB 15\n14: 28\n15: 14', only: 1, note: 'Identical to ADD except that SU is asserted at T4. The carry flag is 1 because no borrow occurs.' },
  STA: { source: 'LDI 7\nSTA 13', only: 1, note: 'A = 7 is written to RAM[13].' },
  LDI: { source: 'LDI 9', only: 0, note: 'The operand itself is loaded; no memory access is needed after the fetch.' },
  JMP: { source: 'JMP 5', only: 0, note: 'The operand replaces the program counter, so the next fetch reads address 5.' },
  JC: { source: 'LDA 14\nADD 15\nJC 0\n14: 200\n15: 100', only: 2, note: '200 + 100 = 300 does not fit in eight bits, so the carry flag is 1 when JC is executed and the jump is taken.' },
  JZ: { source: 'LDI 5\nSTA 15\nSUB 15\nJZ 0', only: 3, note: '5 − 5 = 0 sets the zero flag, so the jump is taken.' },
  OUT: { source: 'LDI 9\nOUT', only: 1, note: 'A = 9 is copied to the output register; the display shows 009.' },
  AND: { source: 'LDA 14\nAND 15\n14: 0b11001100\n15: 0b10101010', only: 1, note: '1100 1100 AND 1010 1010 = 1000 1000.' },
  OR: { source: 'LDA 14\nOR 15\n14: 0b11001100\n15: 0b10101010', only: 1, note: '1100 1100 OR 1010 1010 = 1110 1110.' },
  XOR: { source: 'LDA 14\nXOR 15\n14: 0b11001100\n15: 0b10101010', only: 1, note: '1100 1100 XOR 1010 1010 = 0110 0110.' },
  MUL: { source: 'LDA 14\nMUL 15\n14: 7\n15: 6', only: 1, note: '7 × 6 = 42. The ALU keeps the low eight bits of the product.' },
  NOT: { source: 'LDI 5\nNOT', only: 1, note: 'NOT 0000 0101 = 1111 1010.' },
  INC: { source: 'LDI 5\nINC', only: 1, note: '5 + 1 = 6.' },
  DEC: { source: 'LDI 5\nDEC', only: 1, note: '5 − 1 = 4; the carry flag is 1 (no borrow).' },
  SHL: { source: 'LDI 5\nSHL', only: 1, note: '0000 0101 shifted left is 0000 1010.' },
  SHR: { source: 'LDI 5\nSHR', only: 1, note: '0000 0101 shifted right is 0000 0010; the bit shifted out (1) goes to the carry flag.' },
}

export function InstructionSetPage() {
  const config = useLab((s) => s.config)
  const cpuMode = useLab((s) => s.cpuMode)
  const defs = [...config.instructions].sort((a, b) => a.opcode - b.opcode || (a.subOpcode ?? 0) - (b.subOpcode ?? 0))
  const enc = (d: InstructionDef) => `${toBin(d.opcode, 4)} ${d.subOpcode !== undefined ? toBin(d.subOpcode, 4) : d.operand === 'none' ? 'xxxx' : 'aaaa'}`

  return (
    <article className="notes" style={{ maxWidth: 1040 }}>
      <h1>Instruction Set</h1>
      <p>
        An instruction is one byte. Bits 7–4 are the opcode; bits 3–0 are the operand: a memory address, an
        immediate value, or unused. Every instruction executes in five clock cycles, T0 to T4. T0 and T1 are the
        fetch cycle, common to all instructions; T2 to T4 are specific to the instruction and are often partly unused.
        This page lists the {cpuMode === 'compat' ? 'original (compatibility mode)' : 'extended mode'} instruction set
        as currently configured; the tables are generated from the microcode in use.
      </p>

      <h2>1. Summary</h2>
      <table data-testid="instruction-table">
        <thead><tr><th>Mnemonic</th><th>Encoding</th><th>Operand</th><th>Operation</th><th>Flags</th></tr></thead>
        <tbody>
          {defs.map((d) => {
            const prog = microProgramFor(config, instructionKey(d))
            const setsFlags = prog.some((row) => row.some((w) => w & 1))
            return (
              <tr key={instructionKey(d)}>
                <td className="mono font-medium"><span className="ref" onClick={() => document.getElementById(`instr-${d.mnemonic}`)?.scrollIntoView()}>{d.mnemonic}</span></td>
                <td className="mono">{enc(d)}</td>
                <td>{d.operand === 'address' ? 'address' : d.operand === 'immediate' ? 'immediate' : '—'}</td>
                <td>{d.summary}</td>
                <td>{setsFlags ? 'CF, ZF' : '—'}</td>
              </tr>
            )
          })}
        </tbody>
      </table>
      <p className="text-[13px] text-ink-2">
        <span className="mono">aaaa</span> = operand, <span className="mono">xxxx</span> = ignored.
        {cpuMode === 'compat'
          ? ' Opcodes 1001–1101 and 1111 are unassigned and perform only the fetch cycle.'
          : ' Encodings beginning 1101 use the second-level opcode in bits 3–0 (see Documentation, section 9).'}
      </p>

      <h2>2. Fetch cycle</h2>
      <table>
        <thead><tr><th>Step</th><th>Control signals</th><th>Transfer</th></tr></thead>
        <tbody>
          <tr><td className="mono">T0</td><td className="mono">CO MI</td><td>MAR ← PC. The program counter drives the bus; the MAR captures the address of the instruction.</td></tr>
          <tr><td className="mono">T1</td><td className="mono">RO II CE</td><td>IR ← RAM[MAR]; PC ← PC + 1. The instruction is copied to the instruction register and the program counter advances.</td></tr>
        </tbody>
      </table>

      <h2>3. Instructions</h2>
      {defs.map((d, i) => {
        const prog = microProgramFor(config, instructionKey(d))
        const example = EXAMPLES[d.mnemonic]
        const conditional = [0, 1, 2, 3].some((f) => prog[f].some((w, t) => w !== prog[0][t]))
        return (
          <section key={instructionKey(d)} id={`instr-${d.mnemonic}`}>
            <h3>3.{i + 1} {d.mnemonic} — {d.summary}</h3>
            <p>
              Encoding <span className="mono">{enc(d)}</span>
              {d.operand === 'address' && <>; <span className="mono">aaaa</span> is a memory address (0–15)</>}
              {d.operand === 'immediate' && <>; <span className="mono">aaaa</span> is the value itself (0–15)</>}
              {d.subOpcode !== undefined && <>; extended encoding, no operand</>}.
              {!d.original && ' Extended mode only.'}
            </p>
            <table>
              <thead><tr><th>Flags</th><th>T2</th><th>T3</th><th>T4</th></tr></thead>
              <tbody>
                {(conditional ? [0, 1, 2, 3] : [0]).map((f) => (
                  <tr key={f}>
                    <td>{conditional ? `ZF=${f >> 1} CF=${f & 1}` : 'any'}</td>
                    {[2, 3, 4].map((t) => <td key={t} className="mono">{formatWord(prog[f][t])}</td>)}
                  </tr>
                ))}
              </tbody>
            </table>
            {example ? (
              <>
                <p><span className="font-semibold">Worked example.</span> {example.note}</p>
                <WorkedTrace source={example.source} config={config} only={example.only} maxCycles={60} />
              </>
            ) : (
              <p className="text-ink-2">User-defined instruction. Its behaviour is given entirely by the microcode above; edit it on the{' '}
                <span className="ref" onClick={() => navigate('microcode')}>Microcode</span> page.</p>
            )}
          </section>
        )
      })}
    </article>
  )
}
