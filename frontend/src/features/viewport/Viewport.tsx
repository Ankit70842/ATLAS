import { Icon } from '../../components/Icon'
import { StateMessage } from '../../components/ui'
import { GlobeViewer } from '../globe/GlobeViewer'
import type { Section } from '../navigation/Sidebar'

export function Viewport({
  section,
  onLayers,
  onSearch,
  reducedMotion,
}: {
  section: Section
  onLayers: () => void
  onSearch: () => void
  reducedMotion: boolean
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
            ? '3D Earth · no live feeds'
            : 'Not connected'}
        </span>
      </header>
      {section === 'Global View' ? (
        <div className="viewport-stage globe-stage">
          <GlobeViewer reducedMotion={reducedMotion} />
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
          <Icon name="info" />
          {section === 'Global View'
            ? 'Reference basemap only. Live data layers are not connected.'
            : 'Data integrations follow in future milestones.'}
        </span>
        <button type="button" className="text-button" onClick={onSearch}>
          Open search <Icon name="arrow" />
        </button>
      </div>
    </section>
  )
}
