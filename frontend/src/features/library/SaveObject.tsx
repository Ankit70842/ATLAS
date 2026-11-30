import type { IntelligenceObject } from '../intelligence/api'
import { permitted } from './api'
export function SaveObject({ object }: { object: IntelligenceObject }) {
  return (
    <button
      className="button secondary"
      disabled={!permitted(object)}
      title={
        permitted(object)
          ? 'Open saved library'
          : 'OpenSky retention is not enabled; written retention permission is required.'
      }
      onClick={() => window.dispatchEvent(new Event('atlas-open-library'))}
    >
      Save to watchlist / investigation
    </button>
  )
}
