import { useState } from 'react'
import { PROGRAMS } from '../../content/course'
import { useLab } from '../../stores/labStore'
import { ProgramEditor } from './ProgramEditor'

type Tab = 'examples' | 'write'
const TABS: { id: Tab; label: string }[] = [
  { id: 'examples', label: 'Examples' },
  { id: 'write', label: 'Your code' },
]

/**
 * "What should the CPU run?" — pick an example or write a program.
 */
export function ProgramPanel() {
  const [tab, setTab] = useState<Tab>('examples')
  const programName = useLab((s) => s.programName)
  const loadExample = useLab((s) => s.loadExample)

  return (
    <section data-testid="section-program" className="flex flex-col">
      <div className="px-3 pb-2 pt-3">
        <h2 className="text-[15px] font-semibold">What should the CPU run?</h2>
        <p className="text-[12.5px] text-ink-2">
          Loaded now: <span className="font-medium text-ink" data-testid="program-name">{programName}</span>
        </p>
      </div>
      <div className="flex gap-1 border-b border-rule-soft px-3" role="tablist" aria-label="Program source">
        {TABS.map((t) => (
          <button
            key={t.id} role="tab" aria-selected={tab === t.id} onClick={() => setTab(t.id)} data-testid={`tab-${t.id}`}
            className={`-mb-px whitespace-nowrap border-b-2 px-2 py-1.5 text-[13px] ${tab === t.id ? 'border-accent font-medium text-ink' : 'border-transparent text-ink-2 hover:text-ink'}`}
          >
            {t.label}
          </button>
        ))}
      </div>
      <div className="px-3 py-3" role="tabpanel">
        {tab === 'examples' && (
          <ul className="flex flex-col gap-1.5" data-testid="example-list">
            {PROGRAMS.map((p) => {
              const current = p.name === programName
              return (
                <li key={p.id}>
                  <button
                    onClick={() => loadExample(p.id)} title={p.description} data-testid={`example-${p.id}`} aria-current={current ? 'true' : undefined}
                    className={`w-full rounded-[4px] border px-2.5 py-1.5 text-left transition-colors ${current ? 'border-accent bg-select' : 'border-rule-soft bg-white hover:border-rule hover:bg-[#f6f7f6]'}`}
                  >
                    <span className="flex items-baseline gap-1.5">
                      <span className="text-[13.5px] font-medium">{p.name}</span>
                      {current && <span className="ml-auto text-[11.5px] font-medium text-accent-dark">loaded</span>}
                    </span>
                  </button>
                </li>
              )
            })}
          </ul>
        )}
        {tab === 'write' && <ProgramEditor />}
      </div>
    </section>
  )
}
