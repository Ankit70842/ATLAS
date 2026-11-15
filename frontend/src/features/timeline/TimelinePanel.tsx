import { useEffect } from 'react'
import { useMediaQuery } from '../../hooks/useMediaQuery'
import { useTimeline } from './useTimeline'
import './timeline.css'

export function TimelinePanel({
  reducedMotion = false,
}: {
  reducedMotion?: boolean
}) {
  const timeline = useTimeline()
  const systemMotion = useMediaQuery('(prefers-reduced-motion: reduce)')
  useEffect(() => {
    if (reducedMotion || systemMotion) timeline?.pause()
    // Pause on preference changes, without disabling deliberate playback.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reducedMotion, systemMotion])
  if (!timeline) return null
  const { clock, history } = timeline
  const historical = clock.mode === 'historical'
  return (
    <section className="timeline-panel" aria-label="Intelligence timeline">
      <div className="timeline-actions">
        <strong>
          {historical
            ? history?.demo
              ? 'DEMO historical · synthetic'
              : 'Historical'
            : 'Live/current'}
        </strong>
        <button
          className="button secondary"
          type="button"
          onClick={timeline.live}
          aria-pressed={!historical}
        >
          Live/current
        </button>
        <button
          className="button secondary"
          type="button"
          disabled={timeline.loading}
          onClick={() => timeline.load(false)}
        >
          Load retained history
        </button>
        <button
          className="button secondary"
          type="button"
          disabled={timeline.loading}
          onClick={() => timeline.load(true)}
        >
          Synthetic timeline demo
        </button>
      </div>
      {timeline.loading && <p role="status">Loading bounded history…</p>}
      {timeline.error && <p role="status">{timeline.error}</p>}
      {historical && (
        <>
          <p>
            Selected UTC:{' '}
            <time dateTime={new Date(clock.at).toISOString()}>
              {new Date(clock.at).toISOString()}
            </time>
          </p>
          <label className="timeline-scrub">
            Selected time
            <input
              aria-label="Selected time"
              type="range"
              min={clock.start}
              max={clock.end}
              step={1000}
              value={clock.at}
              onChange={(e) => timeline.seek(Number(e.target.value))}
              aria-valuetext={new Date(clock.at).toISOString()}
            />
          </label>
          <div className="timeline-actions">
            <button
              className="button secondary"
              type="button"
              onClick={() => timeline.seek(clock.at - 60000)}
              disabled={clock.at <= clock.start}
            >
              Step backward
            </button>
            <button
              className="button secondary"
              type="button"
              onClick={clock.playing ? timeline.pause : timeline.play}
              disabled={!clock.playing && clock.at >= clock.end}
            >
              {clock.playing ? 'Pause playback' : 'Play timeline'}
            </button>
            <button
              className="button secondary"
              type="button"
              onClick={() => timeline.seek(clock.at + 60000)}
              disabled={clock.at >= clock.end}
            >
              Step forward
            </button>
            <label>
              Playback speed{' '}
              <select
                aria-label="Playback speed"
                value={clock.speed}
                onChange={(e) => timeline.speed(Number(e.target.value))}
              >
                <option value={0.5}>0.5×</option>
                <option value={1}>1×</option>
                <option value={2}>2×</option>
              </select>
            </label>
            <label>
              Earthquake window{' '}
              <select
                aria-label="Earthquake window"
                value={timeline.eventWindow}
                onChange={(e) =>
                  timeline.setEventWindow(Number(e.target.value))
                }
              >
                <option value={900000}>15 minutes</option>
                <option value={3600000}>1 hour</option>
                <option value={86400000}>24 hours</option>
              </select>
            </label>
          </div>
          <details>
            <summary>Range and data availability</summary>
            <p>
              Available envelope: {history?.start} to {history?.end}. Coverage
              has gaps; this is not continuous history.
            </p>
            <p>
              Selected range: {new Date(clock.start).toISOString()} to{' '}
              {new Date(clock.end).toISOString()}.
            </p>
            <div className="timeline-actions">
              {(['start', 'end'] as const).map((key) => (
                <label key={key}>
                  Range {key} (UTC)
                  <input
                    type="datetime-local"
                    step="1"
                    value={new Date(clock[key]).toISOString().slice(0, 19)}
                    onChange={(e) => {
                      const value = Date.parse(`${e.target.value}Z`)
                      timeline.range(
                        key === 'start' ? value : clock.start,
                        key === 'end' ? value : clock.end,
                      )
                    }}
                  />
                </label>
              ))}
            </div>
            <p>
              Last actual sample held up to 60 s for aircraft / 120 s for
              vessels; no interpolation. Older gaps are unavailable.
              Earthquakes: (selected time − window, selected time], latest
              catalog revisions. Weather has no recorded historical series.
              Satellites are SGP4 predictions, limited to −1 hour / +14 days of
              element epoch; uncertainty rises after 3 days.
            </p>
            <p>
              History read: {history?.retrieved_at}. Process-local observations
              are not durable.{' '}
              {history?.truncated
                ? 'Result cap reached; history is incomplete.'
                : ''}
            </p>
          </details>
          {timeline.predictionPending ? (
            <p>Calculating satellite predictions at selected UTC...</p>
          ) : (
            timeline.predictionError && <p>{timeline.predictionError}</p>
          )}
        </>
      )}
    </section>
  )
}
