import { EXAMPLE, LAB_COMMANDS } from '../content/commands'
import { LAB_INSTRUCTIONS } from '../content/course'
import { commandEffect } from '../content/guide'
import { createState } from '../cpu/registers'
import { navigate } from '../hooks/useHashRoute'

/** The result of an example, worked out by the same function that explains programs. */
function result(example: string): string {
  const [mnemonic, operand] = example.split(' ')
  const ram = new Uint8Array(16)
  ram[EXAMPLE.address] = EXAMPLE.value
  const { opcode } = LAB_INSTRUCTIONS.find((d) => d.mnemonic === mnemonic)!
  return commandEffect({ ...createState(ram), a: EXAMPLE.a }, opcode << 4 | Number(operand ?? 0))
}

const RULES: [code: string, text: string][] = [
  ['LDA 14', 'Write one command per line. The first line is address 0, the next is address 1.'],
  ['14: 30', 'This puts the number 30 at address 14. Numbers go from 0 to 255.'],
  ['; note', 'The CPU ignores everything after a semicolon.'],
]

/** Everything a program can contain, to look up. */
export function InstructionSetPage() {
  return (
    <div className="sheet" data-testid="instructions-page">
      <h1>Reference</h1>
      <p className="lead">All you can write in a program. <button className="link" onClick={() => navigate('laboratory')} data-testid="link-diagram">Try it in the Simulator</button></p>

      <h2>Commands</h2>
      <p className="lead">In the examples, A holds {EXAMPLE.a} and address {EXAMPLE.address} holds {EXAMPLE.value}.</p>
      <table className="commands" data-testid="instruction-list">
        <thead><tr><th>Command</th><th>What it does</th><th>Example</th><th>Opcode</th></tr></thead>
        <tbody>
          {LAB_COMMANDS.map((c) => (
            <tr key={c.mnemonic} data-testid={`instruction-${c.mnemonic}`}>
              <th><b>{c.mnemonic}</b>{c.written.slice(c.mnemonic.length)}</th>
              <td>{c.does}</td>
              <td><code>{c.example}</code><span>{result(c.example)}</span></td>
              <td className="mono">{LAB_INSTRUCTIONS.find((d) => d.mnemonic === c.mnemonic)!.opcode.toString(2).padStart(4, '0')}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <h2>Writing a program</h2>
      <dl className="rules">
        {RULES.map(([code, text]) => <div key={code}><dt>{code}</dt><dd>{text}</dd></div>)}
      </dl>
      <p className="lead">Memory has 16 addresses, 0 to 15, for commands and numbers together. The program ends after its last command.</p>
    </div>
  )
}
