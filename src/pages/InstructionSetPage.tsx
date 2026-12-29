import { dryRun } from '../components/learn/dryRun'
import { openById } from '../components/learn/programs'
import { LAB_INSTRUCTIONS, courseCompatConfig, stateTable } from '../content/course'
import { LESSONS } from '../content/lessons'
import { COMMAND_GROUPS, OTHER_COMMANDS, RECIPES, type CommandGuide } from '../content/reference'
import { SIG } from '../cpu/types'
import { navigate } from '../hooks/useHashRoute'

const LAB_CONFIG = courseCompatConfig(LAB_INSTRUCTIONS)

const RULES: [code: string, text: string][] = [
  ['LDA 14', 'Write one command per line. The first line is address 0, the next is address 1.'],
  ['14: 30', 'This puts the number 30 at address 14. Numbers go from 0 to 255.'],
  ['; note', 'The CPU ignores everything after a semicolon.'],
]

const FROM = [[SIG.RO, 'RAM'], [SIG.IO, 'IR'], [SIG.AO, 'A'], [SIG.EO, 'ALU']] as const
const TO = [[SIG.MI, 'MAR'], [SIG.RI, 'RAM'], [SIG.AI, 'A'], [SIG.BI, 'B'], [SIG.OI, 'OUT'], [SIG.J, 'PC']] as const
/** What moves once the command has been fetched, read from its control words. */
const moves = (mnemonic: string) => stateTable(LAB_CONFIG).filter((r) => r.command === mnemonic)
  .map(({ word }) => `${FROM.find(([s]) => word & s)![1]} → ${TO.find(([s]) => word & s)![1]}`)

function Command({ c }: { c: CommandGuide }) {
  const { opcode, operand } = LAB_INSTRUCTIONS.find((d) => d.mnemonic === c.mnemonic)!
  const data = Object.entries(c.data)
  const rows = dryRun([...c.code, ...data.map(([a, v]) => `${a}: ${v}`)].join('\n'), LAB_CONFIG)!.rows.slice(0, c.steps ?? c.code.length)
  return (
    <article className="cmd-guide" id={`ref-${c.mnemonic}`} data-testid={`instruction-${c.mnemonic}`}>
      <h3><b>{c.mnemonic}</b> {operand === 'none' ? '' : operand === 'immediate' ? 'number' : 'address'}<span>Opcode <code>{opcode.toString(2).padStart(4, '0')}</code></span></h3>
      <div>
        <p><strong>{c.does}</strong> {c.when}</p>
        <p className="cmd-moves">Inside the CPU: {moves(c.mnemonic).join(', then ')}</p>
      </div>
      <div>
        {data.length > 0 && <p className="cmd-data">{data.map(([a, v], i) => `${i ? 'address' : 'Address'} ${a} holds ${v}`).join(', ')}.</p>}
        <ol className="effects">{rows.map((r, i) => <li key={i}><code>{r.code}</code><span>{r.effect}</span></li>)}</ol>
        <button className="link" onClick={() => { openById(c.lesson); navigate('laboratory') }} data-testid={`try-${c.mnemonic}`}>Run “{LESSONS.find((l) => l.id === c.lesson)!.name}”</button>
      </div>
    </article>
  )
}

const JUMPS: [id: string, label: string][] = [
  ...COMMAND_GROUPS.flatMap((g) => g.commands.map((c): [string, string] => [c.mnemonic, c.mnemonic])),
  ['recipes', 'How do I…?'], ['rules', 'Writing a program'], ['others', 'Other CPUs'],
]

/** Every command, what it is for and how to combine them, to look up. */
export function InstructionSetPage() {
  return (
    <div className="sheet" data-testid="instructions-page">
      <h1>Reference</h1>
      <p className="lead">The seven commands of CPU Lab, and what you can do with them. <button className="link" onClick={() => navigate('laboratory')} data-testid="link-diagram">Open the Simulator</button></p>

      <nav className="jump" aria-label="On this page">
        {JUMPS.map(([id, label]) => <button key={id} className="link" onClick={() => document.getElementById(`ref-${id}`)?.scrollIntoView()} data-testid={`jump-${id}`}>{label}</button>)}
      </nav>

      <div data-testid="instruction-list">
        {COMMAND_GROUPS.map((g) => (
          <section key={g.title}>
            <h2>{g.title}</h2>
            {g.commands.map((c) => <Command key={c.mnemonic} c={c} />)}
          </section>
        ))}
      </div>

      <h2 id="ref-recipes">How do I…?</h2>
      <dl className="rules recipes" data-testid="recipes">
        {RECIPES.map((r) => <div key={r.goal}><dt>{r.goal}</dt><dd><code>{r.code.join('\n')}</code><span>{r.note}</span></dd></div>)}
      </dl>

      <h2 id="ref-rules">Writing a program</h2>
      <dl className="rules">
        {RULES.map(([code, text]) => <div key={code}><dt className="mono">{code}</dt><dd>{text}</dd></div>)}
      </dl>
      <p className="lead">Memory has 16 addresses, 0 to 15, for commands and numbers together. The program ends after its last command.</p>

      <h2 id="ref-others">Commands in other CPUs</h2>
      <p className="lead">You will meet these elsewhere. They do not work in CPU Lab, but you can often do the same job.</p>
      <table className="commands" data-testid="other-commands">
        <thead><tr><th>Command</th><th>What it does</th><th>In CPU Lab</th></tr></thead>
        <tbody>{OTHER_COMMANDS.map((c) => <tr key={c.names}><th><b>{c.names}</b></th><td>{c.does}</td><td>{c.here}</td></tr>)}</tbody>
      </table>
    </div>
  )
}
