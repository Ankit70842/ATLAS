export type GeoPoint = { latitude: number; longitude: number }
export type Telemetry = {
  cursor: GeoPoint | null
  focus?: GeoPoint | null
  camera: (GeoPoint & { altitude: number; heading: number }) | null
}
export type GlobeStatus =
  { kind: 'loading' | 'ready' } | { kind: 'warning' | 'error'; message: string }
export type CameraCommand = 'zoom-in' | 'zoom-out' | 'home' | 'reset' | 'north'
export type GlobeHandle = {
  follow?: (
    target: import('./TrackingContext').FollowTarget | null,
    reducedMotion: boolean,
  ) => void
  aircraftTrail?: (
    points: import('../intelligence/api').IntelligenceObject[],
  ) => void
  configureIon?: (revision: string) => void
  terrain?: (enabled: boolean) => void
  imagery?: (mode: import('./imageryConfig').ImageryMode) => void
  region?: (
    region: import('../search/investigation').Region | null,
    focus: boolean,
    reducedMotion: boolean,
  ) => void
  selectRegion?: (
    callback:
      ((region: import('../search/investigation').Region) => void) | null,
  ) => void
  seismic?: (
    events: import('../intelligence/seismic').SeismicEvent[],
    selected: string | null,
  ) => void
  focusSeismicCluster?: (ids: string[], reducedMotion: boolean) => void
  weather?: (
    points: import('../intelligence/weather').WeatherPoint[],
    opacity: number,
  ) => void
  vessels?: (
    objects: import('../intelligence/api').IntelligenceObject[],
    selected: string | null,
    trail: import('../intelligence/maritime').VesselTrail | null,
    now: number,
  ) => void
  satellites?: (
    objects: import('../intelligence/api').IntelligenceObject[],
    selected: string | null,
    track: import('../intelligence/satellites').GroundTrack | null,
    pending?: boolean,
    orbit?: import('../intelligence/satellites').Orbit | null,
    showOrbit?: boolean,
  ) => void
  focusSatellite?: (
    object: import('../intelligence/api').IntelligenceObject,
    reducedMotion: boolean,
  ) => void
  aircraft?: (
    objects: import('../intelligence/api').IntelligenceObject[],
    selected: string | null,
    now: number,
    smooth?: boolean,
  ) => void
  command: (command: CameraCommand, reducedMotion: boolean) => void
  locate?: (
    location: import('../search/locations').Location,
    reducedMotion: boolean,
  ) => void
  destroy: () => void
}
export type GlobeOptions = {
  onFollowStop?: (message: string) => void
  onTerrain?: (message: string) => void
  onImagery?: (state: import('./imageryConfig').ImageryState) => void
  onSeismicSelect?: (id: string) => void
  onSeismicClusterSelect?: (ids: string[]) => void
  onVesselSelect?: (key: string) => void
  onSatelliteSelect?: (key: string) => void
  onAircraftSelect?: (key: string) => void
  signal: AbortSignal
  onStatus: (status: GlobeStatus) => void
  onTelemetry: (telemetry: Telemetry) => void
  ionRevision?: string
}
