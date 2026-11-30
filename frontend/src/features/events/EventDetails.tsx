import { useGlobalLayers } from '../global/GlobalContext'
import { useDataMode } from '../intelligence/DataModeContext'
import { categories, externalEventUrl, type WorldEvent } from './model'
export function EventDetails({ event }: { event: WorldEvent }) {
  const global = useGlobalLayers()
  const mode = useDataMode()?.mode
  const state = global?.news?.snapshot.providers[event.provider]
  return (
    <section
      className="inspector-content event-details"
      aria-label="Event details"
    >
      <h3>{event.title}</h3>
      <p>
        {event.verification} · {categories[event.category]}
      </p>
      <p>
        {event.summary ??
          (event.provider === 'GDELT Events'
            ? 'Title describes machine-coded action and actors; it is not the article headline. Open the original report for context.'
            : 'No licensed summary supplied. Open the original source for context.')}
      </p>
      <dl className="metadata">
        {[
          [
            'Location',
            event.location_name ?? 'Unlocated; no map position invented',
          ],
          ['Precision', event.geo_precision],
          ['Geographic method', event.geo_method],
          ['Occurrence UTC', event.occurred_at ?? 'Unknown'],
          ['Occurrence precision', event.occurrence_precision ?? 'Unknown'],
          [
            'Published UTC',
            event.published_at ?? 'Not supplied; discovery is not publication',
          ],
          ['Discovered UTC', event.discovered_at ?? 'Not supplied'],
          ['Source updated UTC', event.updated_at ?? 'Not supplied'],
          ['Provider', event.provider],
          ['Original publisher', event.publisher],
          ['Category method', event.category_method],
          ['Last successful fetch UTC', state?.last_success_at ?? 'Unknown'],
        ].map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      <p>
        {mode === 'offline' || state?.stale || global?.news?.error
          ? 'Retained / stale metadata. '
          : ''}
        Reports are not live physical observations or emergency warnings.
        Multiple records do not establish independent corroboration.
      </p>
      {event.location && (
        <button
          className="button secondary"
          onClick={() => global?.openEvent?.(event, true)}
        >
          Jump to approximate location
        </button>
      )}
      <ul className="global-results">
        {event.links.map((link) =>
          externalEventUrl(link.url) ? (
            <li key={link.url}>
              <a
                href={externalEventUrl(link.url)}
                target="_blank"
                rel="noopener noreferrer"
              >
                {link.label} ↗
              </a>
            </li>
          ) : null,
        )}
      </ul>
      <button
        className="text-button"
        onClick={() => {
          global?.news?.select(null)
          global?.select(null)
        }}
      >
        Clear event selection
      </button>
    </section>
  )
}
