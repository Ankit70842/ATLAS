import { useMemo } from 'react'
import { useAircraft } from '../intelligence/useAircraft'
import { useSatellites } from '../intelligence/useSatellites'
import { useMaritime } from '../intelligence/useMaritime'
import { useSeismic } from '../intelligence/useSeismic'
import { useWeather } from '../intelligence/useWeather'
import { matchesAircraft, observationStale } from '../intelligence/aircraft'
import { matchesSatellite } from '../intelligence/satellites'
import { matchesVessel } from '../intelligence/maritime'
import { matchesSeismic } from '../intelligence/seismic'
import { weatherFreshness } from '../intelligence/weather'
import { useTimeline } from '../timeline/useTimeline'
import {
  objectResult,
  eventResult,
  uniqueResults,
  resultId,
  type Result,
} from './investigation'

export function useInvestigation() {
  const timeline = useTimeline()
  const historyLoading =
    timeline?.clock.mode === 'historical' && timeline.loading
  const predictionPending = timeline?.predictionPending ?? false
  const predictionError =
    timeline?.clock.mode === 'historical' ? timeline.predictionError : ''
  const a = useAircraft(),
    s = useSatellites(),
    m = useMaritime(),
    e = useSeismic(),
    w = useWeather()
  return useMemo(() => {
    const rows: Result[] = []
    for (const layer of [a, s, m]) {
      if (!layer) continue
      const visible = new Set(
        layer.visible.map((o) => resultId(o.category, o.source, o.id)),
      )
      for (const o of layer.total) {
        const filtered = !!(o.category === 'aircraft'
          ? !!a && matchesAircraft(o, a.filters)
          : o.category === 'satellite'
            ? !!s && matchesSatellite(o, s.query, s.category)
            : !!m && matchesVessel(o, m.filters))
        rows.push(
          objectResult(
            o,
            layer.snapshot?.source.demo ?? false,
            !!layer.error ||
              !!layer.snapshot?.stale ||
              (o.category === 'aircraft' && observationStale(o, layer.now)) ||
              (o.category === 'maritime' &&
                layer.now - Date.parse(o.observed_at) > 120000) ||
              (o.category === 'satellite' && !!s?.positionStale),
            filtered,
            visible.has(resultId(o.category, o.source, o.id)),
          ),
        )
      }
    }
    const visibleEvents = new Set(e?.visible.map((v) => v.id))
    for (const event of e?.total ?? [])
      rows.push(
        eventResult(
          event,
          e?.snapshot?.source.demo ?? false,
          !!e?.snapshot?.stale || !!e?.stale || !!e?.error,
          !!e && matchesSeismic(event, e.filters),
          visibleEvents.has(event.id),
        ),
      )
    for (const point of w?.data?.points ?? []) {
      const identity = `${point.latitude},${point.longitude}`
      rows.push({
        id: resultId('weather', point.source, identity),
        identity,
        category: 'weather',
        label: `Weather sample ${identity}`,
        source: point.source,
        latitude: point.latitude,
        longitude: point.longitude,
        timestamp: point.valid_at,
        retrievedAt: point.retrieved_at,
        intervalSeconds: point.interval_seconds,
        timeKind: 'model validity',
        demo: w?.data?.demo ?? false,
        freshness: weatherFreshness(point, w!.now),
        provenance: w?.data?.methodology ?? 'Timestamped model sample',
        target: identity,
        filtered: true,
        visible: w?.points.includes(point) ?? false,
      })
    }
    const layers = [
      ...(
        [
          ['aircraft', a],
          ['satellite', s],
          ['maritime', m],
          ['seismic', e],
        ] as const
      ).map(([category, layer]) => ({
        category,
        enabled: layer?.enabled ?? false,
        source: layer?.snapshot?.source.id ?? 'unchecked',
        demo: layer?.snapshot?.source.demo ?? false,
        status:
          layer?.loading || historyLoading
            ? 'Loading'
            : category === 'satellite' && predictionPending
              ? 'Calculating selected-time SGP4 predictions'
              : category === 'satellite' && predictionError
                ? predictionError
                : layer?.error
                  ? 'Error; retained data may remain'
                  : (layer?.snapshot?.source.status ??
                    'Unavailable / unchecked'),
        stale:
          !!layer?.snapshot?.stale ||
          !!layer?.error ||
          (category === 'satellite' && !!s?.positionStale) ||
          (category === 'seismic' && !!e?.stale),
        coverage:
          layer?.snapshot?.source.coverage ??
          'Bounded available records only; no guarantee of regional or global coverage.',
      })),
      {
        category: 'weather' as const,
        enabled: w?.enabled ?? false,
        source: w?.data?.points[0]?.source ?? 'unchecked',
        demo: w?.data?.demo ?? false,
        status: w?.loading
          ? 'Loading'
          : w?.error || !w?.data
            ? 'Unavailable'
            : w.data.status,
        stale: !!w?.error,
        coverage:
          'Sparse timestamped model samples only; no weather events or coverage between samples.',
      },
    ]
    return { rows: uniqueResults(rows), layers }
  }, [a, s, m, e, w, historyLoading, predictionPending, predictionError])
}
