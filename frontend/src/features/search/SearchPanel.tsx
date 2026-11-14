import { useId, useState } from 'react'
import { Icon } from '../../components/Icon'
import { IconButton, StateMessage } from '../../components/ui'

export type SearchState =
  | { kind: 'unavailable' }
  | { kind: 'loading' }
  | { kind: 'error'; message: string }

export function SearchPanel({
  state = { kind: 'unavailable' },
}: {
  state?: SearchState
}) {
  const [query, setQuery] = useState('')
  const id = useId()
  return (
    <div className="search-panel">
      <label className="sr-only" htmlFor={id}>
        Search locations or objects
      </label>
      <div className="search-field">
        <Icon name="search" />
        <input
          id={id}
          type="search"
          placeholder="Search a location, object or event…"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          autoComplete="off"
        />
        {query && (
          <IconButton
            label="Clear search"
            icon="close"
            onClick={() => {
              setQuery('')
              document.getElementById(id)?.focus()
            }}
          />
        )}
        <kbd>Esc</kbd>
      </div>
      <div role="region" aria-label="Search results" aria-live="polite">
        {state.kind === 'loading' ? (
          <StateMessage title="Searching" variant="loading">
            Waiting for results.
          </StateMessage>
        ) : state.kind === 'error' ? (
          <StateMessage title="Search unavailable" variant="error">
            {state.message}
          </StateMessage>
        ) : (
          <StateMessage icon="search" title="Search is not connected">
            Geographic and object search will be available in Step 5. No search
            is performed and no results are generated.
          </StateMessage>
        )}
      </div>
      <div className="panel-footnote">
        <span>SEARCH FOUNDATION</span>
        <span>
          <kbd>Ctrl / ⌘ K</kbd> to open
        </span>
      </div>
    </div>
  )
}
