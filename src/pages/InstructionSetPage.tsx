import type { ReactNode } from 'react'
import { COMMANDS, ELSEWHERE, SIGNAL_GROUPS } from '../content/commands'
import { COURSE_INSTRUCTIONS, FETCH_STATES, signalText, stateLetter } from '../content/course'
import { navigate } from '../hooks/useHashRoute'
import { useLab } from '../stores/labStore'

const Section = ({ title, note, children }: { title: string; note?: string; children: ReactNode }) => (
  <section className="mt-8">
    <h2 className="text-[19px] font-semibold">{title}</h2>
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
    <div className="mx-auto max-w-[980px]" data-testid="instructions-page">
      <h1 className="text-[24px] font-semibold">Reference</h1>
      <p className="mt-1 text-[15px] text-ink-2">Look things up here. To see a command run, use the <button className="link text-[15px]" onClick={() => navigate('laboratory')} data-testid="link-diagram">Diagram</button>.</p>

      <Section title="Commands" note="These three are all this CPU has. a is an address from 0 to 15.">
        <div className="overflow-x-auto rounded-md border border-rule-soft bg-white">
          <table className="w-full text-left text-[15px]" data-testid="instruction-list">
            <thead className="bg-[#f3f5f7] text-[13px] text-ink-2"><tr>{['Command', 'What it does', 'Opcode', 'After the fetch', 'Cycles'].map((h) => <th key={h} className="px-4 py-2 font-medium">{h}</th>)}</tr></thead>
            <tbody>
              {COMMANDS.map((c) => {
                const { opcode } = COURSE_INSTRUCTIONS.find((d) => d.mnemonic === c.mnemonic)!
                return (
                  <tr key={c.mnemonic} className={ROW} data-testid={`instruction-${c.mnemonic}`}>
                    <th className={`${CELL} mono whitespace-nowrap text-[18px] font-medium text-accent-dark`}>{c.written}</th>
                    <td className={CELL}><span className="block font-medium">{c.means}</span><span className="block text-[14px] text-ink-2">{c.example}</span></td>
                    <td className={`${CELL} mono`}>{opcode.toString(2).padStart(4, '0')}</td>
                    <td className={`${CELL} mono whitespace-nowrap text-[14px]`}>{steps(opcode).slice(FETCH_STATES).map((word, i) => <span key={i} className="block"><strong className="font-semibold">{stateLetter(FETCH_STATES + i)}</strong> {signalText(word)}</span>)}</td>
                    <td className={`${CELL} mono`}>{steps(opcode).length}</td>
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
        <p className="mt-2 text-[15px]">Memory has 16 addresses, shared by commands and numbers. The program ends by itself after its last command.</p>
      </Section>

      <Section title="Signals" note="Each state switches on one sender and one receiver, or CE alone.">
        <div className="grid gap-4 md:grid-cols-3">
          {SIGNAL_GROUPS.map((g) => (
            <div key={g.title} className="rounded-md border border-rule-soft bg-white px-4 py-3">
              <h3 className="text-[14px] font-semibold text-ink-2">{g.title}</h3>
              <dl className="mt-1.5 grid grid-cols-[34px_1fr] gap-y-1 text-[14px]">
                {g.signals.map(([name, text]) => <div key={name} className="contents"><dt className="mono font-medium">{name}</dt><dd>{text}</dd></div>)}
              </dl>
            </div>
          ))}
        </div>
      </Section>

      <Section title="Commands on other CPUs" note="You may meet these elsewhere. They are not in the lecture, so you cannot use them here.">
        <dl className="grid gap-y-1.5 text-[15px] text-ink-2 sm:grid-cols-[130px_1fr]" data-testid="elsewhere">
          {ELSEWHERE.map((c) => <div key={c.name} className="contents"><dt className="mono">{c.name}</dt><dd>{c.means}</dd></div>)}
        </dl>
      </Section>
    </div>
  )
}
