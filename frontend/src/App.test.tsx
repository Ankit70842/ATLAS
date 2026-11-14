import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import App from './App'

describe('foundation page', () => {
  it('renders the application identity and frontend status', () => {
    const html = renderToStaticMarkup(<App />)
    expect(html).toContain('ATLAS')
    expect(html).toContain('Frontend running')
    expect(html).toContain('<main')
    expect(html).toContain('3D Globe Coming in Step 4')
  })

  it('clearly states that future functionality is unavailable', () => {
    expect(renderToStaticMarkup(<App />)).toContain(
      'Foundation only. Live data, mapping and investigations are not enabled.',
    )
  })
})
