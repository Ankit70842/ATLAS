import { SeismicControls } from '../intelligence/SeismicControls'
import type { SeismicEvent } from '../intelligence/seismic'
import type { Location } from '../search/locations'
import { WeatherControls } from '../intelligence/WeatherControls'
import { MaritimeControls } from '../intelligence/MaritimeControls'
import { SatelliteControls } from '../intelligence/SatelliteControls'
import { AircraftControls } from '../intelligence/AircraftControls'
import type { IntelligenceObject } from '../intelligence/api'
import { Icon } from '../../components/Icon'
import { layers } from './catalog'

export function LayerPanel({
  onLocate,
  onSeismicLocate,
  onWeatherLocate,
}: {
  onSeismicLocate?: (event: SeismicEvent) => void
  onWeatherLocate?: (location: Location) => void
  onLocate?: (obj: IntelligenceObject) => void
}) {
  return (
    <div className="layer-panel">
      <p className="panel-intro">
        Choose what appears in your global view. Aircraft supports optional
        OpenSky or synthetic demonstration data. Satellites use calculated
        orbital positions.
      </p>
      <div className="notice">
        <Icon name="info" />
        <span>
          Sources are optional. Enable a layer and explicitly refresh its
          catalog.
        </span>
      </div>
      <AircraftControls onLocate={onLocate} />
      <SatelliteControls onLocate={onLocate} />
      <MaritimeControls onLocate={onLocate} />
      <WeatherControls onLocate={onWeatherLocate} />
      <SeismicControls onLocate={onSeismicLocate} />
      <div className="layer-list">
        {layers
          .filter(
            ({ name }) =>
              name !== 'Aviation' &&
              name !== 'Satellites' &&
              name !== 'Maritime' &&
              name !== 'Weather' &&
              name !== 'Earthquakes',
          )
          .map(({ name, description, icon }) => (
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
