import { Icon } from '../../components/Icon'
import { StateMessage } from '../../components/ui'
import type { Section } from '../navigation/Sidebar'

export function Viewport({
  section,
  onLayers,
  onSearch,
}: {
  section: Section
  onLayers: () => void
  onSearch: () => void
}) {
  return (
    <section className="viewport" aria-label="Visualization viewport">
      <header className="viewport-heading">
        <div>
          <p className="eyebrow">WORKSPACE / OVERVIEW</p>
          <h1>{section}</h1>
        </div>
        <span className="view-mode">
          <span className="small-dot" />
          {section === 'Global View'
            ? 'Visualization offline'
            : 'Not connected'}
        </span>
      </header>
      {section === 'Global View' ? (
        <div className="viewport-stage">
          <div className="viewport-corner top-left" />
          <div className="viewport-corner top-right" />
          <div className="viewport-corner bottom-left" />
          <div className="viewport-corner bottom-right" />
          <div className="globe-empty">
            <div className="wire-globe" aria-hidden="true">
              <svg viewBox="0 0 320 320" fill="none">
                <circle cx="160" cy="160" r="133" />
                <ellipse cx="160" cy="160" rx="66" ry="133" />
                <ellipse cx="160" cy="160" rx="113" ry="133" />
                <ellipse cx="160" cy="160" rx="133" ry="50" />
                <ellipse cx="160" cy="160" rx="133" ry="100" />
                <path d="M27 160h266M160 27v266" />
              </svg>
              <span className="globe-axis horizontal" />
              <span className="globe-axis vertical" />
            </div>
            <div className="viewport-message">
              <span className="milestone-label">THE NEXT PERSPECTIVE</span>
              <h2>3D Globe Coming in Step 4</h2>
              <p>
                Your global intelligence workspace is taking shape.
                <br />
                The interactive Earth will live right here.
              </p>
              <button type="button" className="button" onClick={onLayers}>
                <Icon name="layers" /> Explore planned layers{' '}
                <Icon name="arrow" />
              </button>
              <span className="viewport-caption">
                No map or live tracking data is displayed.
              </span>
            </div>
          </div>
          <div className="viewport-bottom">
            <span>
              <Icon name="globe" /> GLOBAL REFERENCE FRAME
            </span>
            <span>VISUALIZATION NOT INITIALIZED</span>
          </div>
        </div>
      ) : (
        <div className="section-empty">
          <StateMessage
            headingLevel={2}
            icon={
              section === 'Activity'
                ? 'activity'
                : section === 'Timeline'
                  ? 'timeline'
                  : 'bookmark'
            }
            title={
              section === 'Activity'
                ? 'No activity sources connected'
                : section === 'Timeline'
                  ? 'Your global timeline starts here'
                  : 'A place for your saved perspectives'
            }
          >
            {section === 'Bookmarks'
              ? 'Bookmarks will be available once locations and objects can be selected. Nothing has been saved.'
              : `${section} will become available when live data sources are integrated. No events are generated.`}
          </StateMessage>
          <button type="button" className="button secondary" onClick={onLayers}>
            View planned layers
          </button>
        </div>
      )}
      <div className="workspace-footnote">
        <span>
          <Icon name="info" /> This is your interface foundation. Data
          integrations follow in future milestones.
        </span>
        <button type="button" className="text-button" onClick={onSearch}>
          Open search <Icon name="arrow" />
        </button>
      </div>
    </section>
  )
}
