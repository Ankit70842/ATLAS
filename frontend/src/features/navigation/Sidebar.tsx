import { Icon, type IconName } from '../../components/Icon'
import { IconButton } from '../../components/ui'
import { layers } from '../layers/catalog'

export type Section = 'Global View' | 'Activity' | 'Timeline' | 'Bookmarks'
const overview: { name: Section; icon: IconName }[] = [
  { name: 'Global View', icon: 'globe' },
  { name: 'Activity', icon: 'activity' },
  { name: 'Timeline', icon: 'timeline' },
]

export function Sidebar({
  section,
  compact,
  onNavigate,
  onSearch,
  onSettings,
  onLayers,
  onCollapse,
  mobile = false,
}: {
  section: Section
  compact: boolean
  onNavigate: (section: Section) => void
  onSearch: () => void
  onSettings: () => void
  onLayers: () => void
  onCollapse: () => void
  mobile?: boolean
}) {
  return (
    <div className={`sidebar-content ${compact ? 'is-compact' : ''}`}>
      <div className="workspace-label">
        <span className="workspace-symbol">A</span>
        <span className="nav-label">
          <strong>Personal workspace</strong>
          <small>
            {import.meta.env.PROD
              ? 'Windows local preview'
              : 'Local development'}
          </small>
        </span>
      </div>
      <nav aria-label="Main navigation">
        <div className="nav-group">
          <p className="nav-section">
            <span>Overview</span>
          </p>
          {overview.map(({ name, icon }) => (
            <button
              key={name}
              type="button"
              className={`nav-item ${section === name ? 'active' : ''}`}
              aria-current={section === name ? 'page' : undefined}
              title={name}
              onClick={() => onNavigate(name)}
            >
              <Icon name={icon} />
              <span className="nav-label">{name}</span>
              <span className="sr-only collapsed-name">{name}</span>
              {section === name && <span className="active-dot" />}
            </button>
          ))}
        </div>
        <div className="nav-group">
          <p className="nav-section">
            <span>Intelligence layers</span>
            <Icon name="lock" width="12" height="12" />
          </p>
          {layers.map(({ name, icon }) => (
            <div
              className="unavailable-nav"
              key={name}
              title={
                name === 'Aviation' ||
                name === 'Satellites' ||
                name === 'Maritime' ||
                name === 'Weather' ||
                name === 'Earthquakes'
                  ? `${name} layer controls`
                  : `${name === 'Earthquakes' ? 'Seismic Activity' : name} unavailable`
              }
            >
              <button
                type="button"
                disabled={
                  name !== 'Aviation' &&
                  name !== 'Satellites' &&
                  name !== 'Maritime' &&
                  name !== 'Weather' &&
                  name !== 'Earthquakes'
                }
                onClick={
                  name === 'Aviation' ||
                  name === 'Satellites' ||
                  name === 'Maritime' ||
                  name === 'Weather' ||
                  name === 'Earthquakes'
                    ? onLayers
                    : undefined
                }
                className="nav-item"
                aria-label={
                  name === 'Aviation' ||
                  name === 'Satellites' ||
                  name === 'Maritime' ||
                  name === 'Weather' ||
                  name === 'Earthquakes'
                    ? `${name} layer controls`
                    : `${name === 'Earthquakes' ? 'Seismic Activity' : name} unavailable`
                }
              >
                <Icon name={icon} />
                <span className="nav-label">
                  {name === 'Earthquakes' ? 'Seismic Activity' : name}
                </span>
                <span className="nav-label planned-dot" />
              </button>
            </div>
          ))}
          <button
            type="button"
            className="nav-item manage-layers"
            onClick={onLayers}
            title="Manage layers"
          >
            <Icon name="layers" />
            <span className="nav-label">Manage layers</span>
            <span className="sr-only collapsed-name">Manage layers</span>
          </button>
        </div>
        <div className="nav-group">
          <p className="nav-section">
            <span>Tools</span>
          </p>
          <button
            type="button"
            className="nav-item"
            title="Search"
            onClick={onSearch}
          >
            <Icon name="search" />
            <span className="nav-label">Search</span>
            <span className="sr-only collapsed-name">Search</span>
            <kbd className="nav-label">⌘ K</kbd>
          </button>
          <button
            type="button"
            className={`nav-item ${section === 'Bookmarks' ? 'active' : ''}`}
            aria-current={section === 'Bookmarks' ? 'page' : undefined}
            title="Bookmarks"
            onClick={() => onNavigate('Bookmarks')}
          >
            <Icon name="bookmark" />
            <span className="nav-label">Bookmarks</span>
            <span className="sr-only collapsed-name">Bookmarks</span>
          </button>
          <button
            type="button"
            className="nav-item"
            title="Settings"
            onClick={onSettings}
          >
            <Icon name="settings" />
            <span className="nav-label">Settings</span>
            <span className="sr-only collapsed-name">Settings</span>
          </button>
        </div>
      </nav>
      <div className="sidebar-bottom">
        <span className="nav-label">
          <span className="small-dot" />{' '}
          {import.meta.env.PROD
            ? 'Local preview workspace'
            : 'Development workspace'}
        </span>
        {!mobile && (
          <IconButton
            label={compact ? 'Expand sidebar' : 'Collapse sidebar'}
            icon={compact ? 'expand' : 'collapse'}
            onClick={onCollapse}
          />
        )}
      </div>
    </div>
  )
}
