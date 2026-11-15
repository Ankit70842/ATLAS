import { useSeismic } from './useSeismic'
import { useTimeline } from '../timeline/useTimeline'
export function SeismicLegend() {
  const timeline = useTimeline()
  const data = useSeismic()
  if (!data?.enabled) return null
  return (
    <details className="seismic-legend" aria-label="Earthquake legend">
      <summary>
        {data.snapshot?.source.demo
          ? 'DEMO synthetic earthquakes'
          : 'USGS earthquake catalog'}{' '}
        ·{' '}
        {timeline?.clock.mode === 'historical'
          ? `${timeline.eventWindow / 60000} min trailing occurrence window`
          : `${data.days}-day window`}
      </summary>
      <span>
        <i style={{ background: '#1e90ff' }} /> &lt;3{' '}
        <i style={{ background: 'orange' }} /> 3–4.9{' '}
        <i style={{ background: 'red' }} /> ≥5 · gray unknown
      </span>
      <span>6–24 px diameter · yellow selection · not impact area</span>
      <span>Cyan clusters show event counts; click to zoom.</span>
      <span>
        {data.visible.length} visible events ·{' '}
        {data.stale ? 'STALE catalog' : 'Catalog may be revised'}
      </span>
    </details>
  )
}
