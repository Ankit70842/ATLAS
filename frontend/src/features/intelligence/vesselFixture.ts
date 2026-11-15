import type { IntelligenceObject, Snapshot } from './api'
import type { VesselTrail } from './maritime'
export const vesselFixture: IntelligenceObject = {
  id: '999000001',
  category: 'maritime',
  source: 'demo-maritime',
  name: 'DEMO Cargo',
  latitude: 51.93,
  longitude: 4.2,
  altitude: 0,
  speed: 6,
  heading: 85,
  observed_at: '2026-01-01T12:00:00Z',
  metadata: { demonstration: true },
  maritime: {
    mmsi: '999000001',
    vessel_name: 'DEMO Cargo',
    imo: null,
    callsign: 'DEMO1',
    vessel_type: 70,
    course_deg: 80,
    true_heading_deg: 85,
    navigation_status: 0,
    destination: 'Synthetic port',
    eta_utc: '01-01 14:30',
  },
}
export const vesselSnapshot: Snapshot = {
  objects: [vesselFixture],
  source: {
    id: 'demo-maritime',
    demo: true,
    status: 'ready',
    error: null,
    rejected_records: 0,
  },
  total: 1,
  stale: false,
  last_success_at: '2026-01-01T12:00:00Z',
  expires_at: null,
}
export const vesselTrailFixture: VesselTrail = {
  mmsi: '999000001',
  demo: true,
  source: 'demo-maritime',
  generated_at: '2026-01-01T12:00:00Z',
  points: [
    { latitude: 51.93, longitude: 4.194, observed_at: '2026-01-01T11:54:00Z' },
    { latitude: 51.93, longitude: 4.197, observed_at: '2026-01-01T11:57:00Z' },
    { latitude: 51.93, longitude: 4.2, observed_at: '2026-01-01T12:00:00Z' },
  ],
}
