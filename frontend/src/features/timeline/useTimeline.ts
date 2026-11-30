import { createContext, useContext } from 'react'
import type { Clock, History } from './model'
import type { IntelligenceObject } from '../intelligence/api'

export type Timeline = {
  clock: Clock
  history: History | null
  loading: boolean
  error: string
  predictions: IntelligenceObject[]
  predictionPending: boolean
  predictionError: string
  setSatelliteEnabled: (value: boolean) => void
  eventWindow: number
  setEventWindow: (value: number) => void
  restore?: (history: History) => void
  load: (demo: boolean) => void
  live: () => void
  seek: (at: number) => void
  range: (start: number, end: number) => void
  play: () => void
  pause: () => void
  speed: (value: number) => void
}
export const TimelineContext = createContext<Timeline | null>(null)
export const useTimeline = () => useContext(TimelineContext)
