import type { Result } from './investigation'

export function ResultList({
  rows,
  onSelect,
}: {
  rows: Result[]
  onSelect: (row: Result) => void
}) {
  return (
    <div
      className="location-list"
      onKeyDown={(event) => {
        if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return
        const buttons = Array.from(
          event.currentTarget.querySelectorAll('button'),
        )
        const current = buttons.indexOf(
          document.activeElement as HTMLButtonElement,
        )
        const next =
          event.key === 'Home'
            ? 0
            : event.key === 'End'
              ? buttons.length - 1
              : Math.max(
                  0,
                  Math.min(
                    buttons.length - 1,
                    current + (event.key === 'ArrowDown' ? 1 : -1),
                  ),
                )
        event.preventDefault()
        buttons[next]?.focus()
      }}
    >
      {rows.map((row) => (
        <button
          type="button"
          className="location-result"
          key={row.id}
          onClick={() => onSelect(row)}
        >
          <strong>
            {row.label} · {row.category}
          </strong>
          <span>
            {row.demo ? 'DEMO synthetic' : 'Real source'} · {row.source} ·{' '}
            {row.visible
              ? 'Visible'
              : row.filtered
                ? 'Layer hidden / unavailable'
                : 'Filtered out'}
          </span>
          <span>
            {row.timeKind}: {row.timestamp} · {row.freshness}
          </span>
          <span>
            {row.identity} · {row.provenance}
          </span>
        </button>
      ))}
    </div>
  )
}
