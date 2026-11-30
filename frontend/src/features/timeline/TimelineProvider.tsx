import { useDataMode } from '../intelligence/DataModeContext'
import { dataRequest } from '../intelligence/dataClient'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import {
  observationsAt,
  advance,
  historyRequest,
  seek,
  utc,
  type Clock,
  type History,
} from './model'
import { TimelineContext } from './useTimeline'
import type { IntelligenceObject } from '../intelligence/api'

export function TimelineProvider({ children }: { children: ReactNode }) {
  const dataMode = useDataMode()?.mode
  const [clock, setClock] = useState<Clock>(() => ({
    mode: 'live',
    at: Date.now(),
    start: 0,
    end: 0,
    playing: false,
    speed: 1,
  }))
  const [history, setHistory] = useState<History | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [eventWindow, setEventWindow] = useState(15 * 60000)
  const [prediction, setPrediction] = useState<{
    at: number
    demo: boolean
    objects: IntelligenceObject[]
  } | null>(null)
  const [predictionError, setPredictionError] = useState('')
  const [satelliteEnabled, setSatelliteEnabled] = useState(false)
  const [visible, setVisible] = useState(
    () => typeof document === 'undefined' || !document.hidden,
  )
  const request = useRef<AbortController | null>(null)
  useEffect(() => () => request.current?.abort(), [])
  useEffect(() => {
    if (!dataMode) return
    const timer = setTimeout(() => {
      request.current?.abort()
      setClock((c) => ({ ...c, mode: 'live', at: Date.now(), playing: false }))
      setHistory(null)
      setPrediction(null)
      setError('')
      setLoading(false)
    }, 0)
    return () => clearTimeout(timer)
  }, [dataMode])
  useEffect(() => {
    const clear = () => {
      request.current?.abort()
      setHistory(null)
      setPrediction(null)
      setClock((c) => ({ ...c, mode: 'live', at: Date.now(), playing: false }))
    }
    window.addEventListener('atlas-library-cleared', clear)
    return () => window.removeEventListener('atlas-library-cleared', clear)
  }, [])
  async function load(demo: boolean) {
    request.current?.abort()
    const controller = new AbortController()
    request.current = controller
    setLoading(true)
    setError('')
    setClock((c) => ({ ...c, playing: false }))
    try {
      const next = await historyRequest(demo, controller.signal)
      if (controller.signal.aborted) return
      if (!next.start || !next.end) {
        setError(
          'No retained history or supported orbital times. Enable and refresh a source, then reload history.',
        )
        return
      }
      setHistory(next)
      setClock((c) => ({
        ...c,
        mode: 'historical',
        start: utc(next.start!),
        end: utc(next.end!),
        at: utc(next.start!),
        playing: false,
      }))
    } catch (cause) {
      if (!controller.signal.aborted)
        setError(
          cause instanceof Error ? cause.message : 'Timeline unavailable.',
        )
    } finally {
      if (!controller.signal.aborted) setLoading(false)
    }
  }
  useEffect(() => {
    const pause = () => {
      setVisible(!document.hidden)
      if (document.hidden) {
        request.current?.abort()
        setLoading(false)
        setClock((c) => ({ ...c, playing: false }))
      }
    }
    document.addEventListener('visibilitychange', pause)
    return () => document.removeEventListener('visibilitychange', pause)
  }, [])
  useEffect(() => {
    if (!clock.playing) return
    let previous = performance.now()
    const timer = setInterval(() => {
      const now = performance.now()
      const elapsed = now - previous
      previous = now
      setClock((c) => advance(c, elapsed))
    }, 1000)
    return () => clearInterval(timer)
  }, [clock.playing, clock.speed])
  const historical = clock.mode === 'historical'
  const demo = history?.demo ?? false
  useEffect(() => {
    if (!historical || !visible || !satelliteEnabled || history?.archive) return
    const controller = new AbortController()
    let deadline: ReturnType<typeof setTimeout> | undefined
    // Scrubs coalesce; playback is bounded to one local calculation per second.
    const timer = setTimeout(() => {
      deadline = setTimeout(() => {
        setPrediction({ at: clock.at, demo, objects: [] })
        setPredictionError('Satellite calculation timed out.')
        controller.abort()
      }, 10000)
      void dataRequest(
        `/api/v1/timeline/satellites?at=${encodeURIComponent(new Date(clock.at).toISOString())}&demo=${demo}`,
        {
          signal: controller.signal,
          cache: 'no-store',
        },
      )
        .then(async (response) => {
          if (!response.ok) throw new Error('Prediction unavailable.')
          const data = (await response.json()) as {
            at: string
            objects: IntelligenceObject[]
            failed: number
          }
          if (
            utc(data.at) !== clock.at ||
            !Array.isArray(data.objects) ||
            data.objects.length > 100
          )
            throw new Error('Invalid prediction response.')
          if (!controller.signal.aborted) {
            setPrediction({ at: clock.at, demo, objects: data.objects })
            setPredictionError(
              data.failed
                ? `${data.failed} satellite predictions unavailable outside element limits or propagation failed.`
                : '',
            )
          }
        })
        .catch(() => {
          if (!controller.signal.aborted) {
            setPrediction({ at: clock.at, demo, objects: [] })
            setPredictionError('Satellite prediction unavailable.')
          }
        })
        .finally(() => clearTimeout(deadline))
    }, 180)
    return () => {
      clearTimeout(timer)
      clearTimeout(deadline)
      controller.abort()
    }
  }, [historical, clock.at, demo, visible, satelliteEnabled, history?.archive])
  return (
    <TimelineContext.Provider
      value={{
        clock,
        history,
        loading,
        error,
        eventWindow,
        setEventWindow,
        predictionError,
        setSatelliteEnabled,
        predictionPending:
          !history?.archive &&
          historical &&
          satelliteEnabled &&
          (prediction?.at !== clock.at || prediction?.demo !== demo),
        predictions: history?.archive
          ? observationsAt(history, 'satellite', clock.at)
          : prediction?.at === clock.at && prediction.demo === demo
            ? prediction.objects
            : [],
        restore: (saved) => {
          if (!saved.start || !saved.end) return
          request.current?.abort()
          setLoading(false)
          setError('')
          setPredictionError('')
          setHistory({
            ...saved,
            focus: saved.observations[0]
              ? {
                  category: saved.observations[0].object.category,
                  source: saved.observations[0].object.source,
                  object_id: saved.observations[0].object.id,
                }
              : undefined,
          })
          setClock((c) => ({
            ...c,
            mode: 'historical',
            start: utc(saved.start!),
            end: utc(saved.end!),
            at: saved.observations[0]
              ? utc(saved.observations[0].object.observed_at)
              : utc(saved.start!),
            playing: false,
          }))
        },
        load: (demo) => {
          void load(demo)
        },
        live: () => {
          request.current?.abort()
          setLoading(false)
          setClock((c) => ({
            ...c,
            mode: 'live',
            at: Date.now(),
            playing: false,
          }))
        },
        seek: (at) => setClock((c) => seek(c, at)),
        range: (start, end) => {
          if (
            !history?.start ||
            !history.end ||
            !Number.isFinite(start) ||
            !Number.isFinite(end) ||
            start < utc(history.start) ||
            end > utc(history.end) ||
            start > end
          )
            return
          setClock((c) => seek({ ...c, start, end }, c.at))
        },
        play: () => {
          if (!document.hidden)
            setClock((c) =>
              c.mode === 'historical' && c.at < c.end
                ? { ...c, playing: true }
                : c,
            )
        },
        pause: () => setClock((c) => ({ ...c, playing: false })),
        speed: (speed) => {
          if ([0.5, 1, 2].includes(speed)) setClock((c) => ({ ...c, speed }))
        },
      }}
    >
      {children}
    </TimelineContext.Provider>
  )
}
