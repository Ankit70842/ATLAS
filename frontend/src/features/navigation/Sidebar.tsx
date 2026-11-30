import { Icon, type IconName } from '../../components/Icon'
import { IconButton } from '../../components/ui'

export type Section = 'Global View' | 'Activity' | 'Timeline' | 'Bookmarks'
export function Sidebar({
  section,
  compact,
  onNavigate,
  onSearch,
  onSettings,
  onLayers,
  onAnalytics,
  onLibrary,
  onCollapse,
  mobile = false,
}: {
  section: Section
  compact: boolean
  onNavigate: (section: Section) => void
  onSearch: () => void
  onSettings: () => void
  onLayers: () => void
  onLibrary?: () => void
  onAnalytics?: () => void
  onCollapse: () => void
  mobile?: boolean
}) {
  const items: {
    name: string
    icon: IconName
    action: () => void
    active?: boolean
  }[] = [
    {
      name: 'Global View',
      icon: 'globe',
      action: () => onNavigate('Global View'),
      active: section === 'Global View',
    },
    { name: 'Manage layers', icon: 'layers', action: onLayers },
    { name: 'Search', icon: 'search', action: onSearch },
    {
      name: 'Timeline',
      icon: 'timeline',
      action: () => onNavigate('Timeline'),
      active: section === 'Timeline',
    },
    { name: 'Analytics', icon: 'activity', action: () => onAnalytics?.() },
    {
      name: 'Bookmarks',
      icon: 'bookmark',
      action: () => onNavigate('Bookmarks'),
      active: section === 'Bookmarks',
    },
    { name: 'Saved library', icon: 'bookmark', action: () => onLibrary?.() },
    { name: 'Settings', icon: 'settings', action: onSettings },
  ]
  return (
    <div className={`sidebar-content ${compact ? 'is-compact' : ''}`}>
      <nav aria-label="Main navigation">
        {items.map(({ name, icon, action, active }) => (
          <button
            key={name}
            type="button"
            className={`nav-item ${active ? 'active' : ''}`}
            aria-label={name}
            aria-current={active ? 'page' : undefined}
            title={name}
            onClick={action}
          >
            <Icon name={icon} />
            <span className="nav-label">{name}</span>
            <span className="nav-tooltip" aria-hidden="true">
              {name}
            </span>
          </button>
        ))}
      </nav>
      <div className="sidebar-bottom">
        <button
          type="button"
          className="nav-item"
          aria-current={section === 'Activity' ? 'page' : undefined}
          title="Activity"
          aria-label="Activity"
          onClick={() => onNavigate('Activity')}
        >
          <Icon name="info" />
          <span className="nav-label">Activity</span>
          <span className="nav-tooltip" aria-hidden="true">
            Activity
          </span>
        </button>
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
