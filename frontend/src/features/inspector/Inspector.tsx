import { Icon } from '../../components/Icon'
import { IconButton, StateMessage } from '../../components/ui'

export type InspectorState =
  { kind: 'empty' } | { kind: 'loading' } | { kind: 'error'; message: string }

export function InspectorContent({
  state = { kind: 'empty' },
}: {
  state?: InspectorState
}) {
  return (
    <div className="inspector-content">
      {state.kind === 'loading' ? (
        <StateMessage title="Loading selection" variant="loading">
          Retrieving object details.
        </StateMessage>
      ) : state.kind === 'error' ? (
        <StateMessage title="Details unavailable" variant="error">
          {state.message}
        </StateMessage>
      ) : (
        <StateMessage icon="cursor" title="Nothing selected">
          Select an object in the global view to inspect its details here.
        </StateMessage>
      )}
      <details open>
        <summary>Object details</summary>
        <dl className="metadata">
          <div>
            <dt>Identifier</dt>
            <dd>—</dd>
          </div>
          <div>
            <dt>Category</dt>
            <dd>—</dd>
          </div>
          <div>
            <dt>Position</dt>
            <dd>Not available</dd>
          </div>
          <div>
            <dt>Last updated</dt>
            <dd>Not available</dd>
          </div>
        </dl>
      </details>
      <details open>
        <summary>Source & attribution</summary>
        <div className="source-empty">
          <Icon name="info" />
          <p>
            No source selected.
            <br />
            <span>Attribution will appear with connected data.</span>
          </p>
        </div>
      </details>
      <div className="inspector-note">
        <Icon name="lock" />
        <span>
          Object selection will become available when visualization layers are
          connected.
        </span>
      </div>
    </div>
  )
}

export function Inspector({ onClose }: { onClose: () => void }) {
  return (
    <aside className="inspector" aria-label="Object inspector">
      <header className="panel-heading">
        <h2>
          <Icon name="panel" /> Inspector
        </h2>
        <IconButton label="Close inspector" icon="close" onClick={onClose} />
      </header>
      <InspectorContent />
    </aside>
  )
}
