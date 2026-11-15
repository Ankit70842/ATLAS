export type GeoPoint = { latitude: number; longitude: number }
export type Telemetry = {
  cursor: GeoPoint | null
  camera: (GeoPoint & { altitude: number; heading: number }) | null
}
export type GlobeStatus =
  { kind: 'loading' | 'ready' } | { kind: 'warning' | 'error'; message: string }
export type CameraCommand = 'zoom-in' | 'zoom-out' | 'home' | 'reset' | 'north'
export type GlobeHandle = {
  aircraft?: (
    objects: import('../intelligence/api').IntelligenceObject[],
    selected: string | null,
    now: number,
  ) => void
  command: (command: CameraCommand, reducedMotion: boolean) => void
  locate?: (
    location: import('../search/locations').Location,
    reducedMotion: boolean,
  ) => void
  destroy: () => void
}
export type GlobeOptions = {
  onAircraftSelect?: (key: string) => void
  signal: AbortSignal
  onStatus: (status: GlobeStatus) => void
  onTelemetry: (telemetry: Telemetry) => void
  ionToken?: string
}
