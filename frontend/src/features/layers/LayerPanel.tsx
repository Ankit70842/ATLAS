import { GlobalPanel } from '../global/GlobalPanel'
import { LayerSummary } from './LayerSummary'
import { SeismicControls } from '../intelligence/SeismicControls'
import type { SeismicEvent } from '../intelligence/seismic'
import type { Location } from '../search/locations'
import { WeatherControls } from '../intelligence/WeatherControls'
import { SatelliteControls } from '../intelligence/SatelliteControls'
import { AircraftControls } from '../intelligence/AircraftControls'
import type { IntelligenceObject } from '../intelligence/api'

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
        Enabled layers load automatically in Live mode. Data mode is separate
        from the timeline. Demo is synthetic; Offline uses retained local data.
      </p>
      <LayerSummary />
      <details>
        <summary>Global intelligence layers</summary>
        <GlobalPanel />
      </details>
      <details>
        <summary>Advanced filters and object lists</summary>
        <AircraftControls onLocate={onLocate} />
        <SatelliteControls onLocate={onLocate} />
        <WeatherControls onLocate={onWeatherLocate} />
        <SeismicControls onLocate={onSeismicLocate} />
      </details>
    </div>
  )
}
