import type { ReactNode } from 'react'
import { LAB_COMMANDS, SIGNAL_GROUPS } from '../content/commands'
import { LAB_INSTRUCTIONS, FETCH_STATES, signalText, stateLetter } from '../content/course'
import { navigate } from '../hooks/useHashRoute'
import { useLab } from '../stores/labStore'

const Section = ({ title, note, children }: { title: string; note?: string; children: ReactNode }) => (
  <section>
    <h2>{title}</h2>
    {note && <p className="mt-0.5 text-[15px] text-ink-2">{note}</p>}
    <div className="mt-3">{children}</div>
  </section>
)

const ROW = 'border-t border-rule-soft align-top'
const CELL = 'px-4 py-2.5'

/** Everything a program can contain, to look up: nothing here runs. */
export function InstructionSetPage() {
  const config = useLab((s) => s.config)
  const steps = (opcode: number) => config.microcode[`op:${opcode}`][0]
  return (
    <div className="sheet" data-testid="instructions-page">
      <h1>Reference</h1>
      <p className="mt-1 text-[15px] text-ink-2">Try a command in the <button className="link text-[15px]" onClick={() => navigate('laboratory')} data-testid="link-diagram">Simulator</button>, or read about the <button className="link text-[15px]" onClick={() => navigate('architecture')}>parts of the CPU</button>.</p>

      <Section title="Commands" note="The lecture has LDA, ADD and OUT. Addresses, and the number of LDI, go from 0 to 15.">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-[15px]" data-testid="instruction-list">
            <thead className="border-b-[1.5px] border-ink text-[14px]"><tr>{['Command', 'What it does', 'Opcode'].map((h) => <th key={h} className="px-4 py-2 font-medium">{h}</th>)}</tr></thead>
            <tbody>
              {LAB_COMMANDS.map((c) => {
                const { opcode } = LAB_INSTRUCTIONS.find((d) => d.mnemonic === c.mnemonic)!
                return (
                  <tr key={c.mnemonic} className={ROW} data-testid={`instruction-${c.mnemonic}`}>
                    <th className={`${CELL} mono whitespace-nowrap text-[18px] font-medium text-accent-dark`}>{c.written}</th>
                    <td className={CELL}><span className="block font-medium">{c.means}</span><span className="block text-[14px] text-ink-2">{c.example} {c.use}</span></td>
                    <td className={`${CELL} mono`}>{opcode.toString(2).padStart(4, '0')}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
        <p className="mt-2 text-[14px] text-ink-2">Every command starts with the same fetch: {steps(0).slice(0, FETCH_STATES).map((word, i) => <span key={i} className="mono mr-3 text-ink"><strong className="font-semibold">{stateLetter(i)}</strong> {signalText(word)}</span>)}</p>
      </Section>

      <Section title="Writing a program">
        <dl className="grid gap-x-6 gap-y-2 text-[15px] sm:grid-cols-[130px_1fr]">
          {[
            ['LDA 14', 'One command per line. The first line goes to address 0, the next to address 1.'],
            ['14: 30', 'Puts the number 30 at address 14. Numbers go from 0 to 255.'],
            ['; note', 'Anything after a semicolon is a note for the reader.'],
          ].map(([code, text]) => <div key={code} className="contents"><dt className="mono font-medium text-accent-dark">{code}</dt><dd>{text}</dd></div>)}
        </dl>
        <p className="mt-2 text-[15px]">Memory has 16 addresses, shared by commands and numbers. The lab stops before data or unused memory. With 16 commands, the program counter wraps to 0.</p>
      </Section>

      <Section title="Signals" note="Only one part may send on the bus at a time.">
        <div className="grid gap-4 md:grid-cols-3">
          {SIGNAL_GROUPS.map((g) => (
            <div key={g.title} className="border-t-[1.5px] border-ink pt-2">
              <h3 className="text-[15px] font-semibold">{g.title}</h3>
              <dl className="mt-1.5 grid grid-cols-[34px_1fr] gap-y-1 text-[14px]">
                {g.signals.map(([name, text]) => <div key={name} className="contents"><dt className="mono font-medium">{name}</dt><dd>{text}</dd></div>)}
              </dl>
            </div>
          ))}
        </div>
      </Section>

    </div>
  )
}
