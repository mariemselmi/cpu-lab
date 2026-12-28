import { useEffect } from 'react'
import { PartSignals } from '../components/learn/Signals'
import { PARTS, PART_GROUPS } from '../content/components'
import { navigate } from '../hooks/useHashRoute'

/** What each part does and the signals it obeys, in the order a command meets them. */
export function ArchitecturePage({ anchor }: { anchor: string | null }) {
  useEffect(() => {
    if (anchor) document.getElementById(`component-${anchor}`)?.scrollIntoView({ block: 'center' })
  }, [anchor])

  return (
    <div className="sheet" data-testid="parts-page">
      <h1>CPU parts</h1>
      <p className="lead">Each part obeys its own signals. <b className="text-src">Orange</b> sends a value, <b className="text-dst">green</b> stores it, grey does neither. <button className="link" onClick={() => navigate('laboratory')} data-testid="link-simulator">Watch them work</button></p>
      {PART_GROUPS.map((g) => (
        <section key={g.title}>
          <h2>{g.title}</h2>
          {g.parts.map((id) => {
            const { short, name, what } = PARTS[id]
            return (
              <article key={id} id={`component-${id}`} className="part-row" data-here={anchor === id ? '1' : undefined} data-testid={`about-${id}`}>
                <h3>{short}{name && <span>{name}</span>}</h3>
                <p>{what}</p>
                <PartSignals id={id} />
              </article>
            )
          })}
        </section>
      ))}
    </div>
  )
}
