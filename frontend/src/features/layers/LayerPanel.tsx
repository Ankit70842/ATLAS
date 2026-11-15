import { SourceStatusView } from '../intelligence/SourceStatusView'
import { Icon } from '../../components/Icon'
import { layers } from './catalog'

export function LayerPanel() {
  return (
    <div className="layer-panel">
      <p className="panel-intro">
        Choose what appears in your global view. Data integrations will be added
        in future milestones.
      </p>
      <div className="notice">
        <Icon name="info" />
        <span>
          No data sources connected. All layers are currently unavailable.
        </span>
      </div>
      <SourceStatusView />
      <div className="layer-list">
        {layers.map(({ name, description, icon }) => (
          <section key={name} className="layer-row">
            <span className="layer-icon">
              <Icon name={icon} />
            </span>
            <div className="layer-copy">
              <h3>{name}</h3>
              <p>{description}</p>
              <span className="unavailable-label">
                Unavailable · integration not implemented
              </span>
              <div className="layer-actions">
                <button type="button" disabled>
                  Filters unavailable
                </button>
                <span>Source not connected</span>
              </div>
            </div>
            <input
              type="checkbox"
              role="switch"
              disabled
              checked={false}
              aria-label={`Show ${name.toLowerCase()} layer`}
            />
          </section>
        ))}
      </div>
    </div>
  )
}
