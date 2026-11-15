import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import App from './App'

describe('foundation page', () => {
  it('renders the application identity and frontend status', () => {
    const html = renderToStaticMarkup(<App />)
    expect(html).toContain('ATLAS')
    expect(html).toContain('Frontend running')
    expect(html).toContain('<main')
    expect(html).toContain('Interactive 3D Earth')
  })

  it('clearly states that future functionality is unavailable', () => {
    expect(renderToStaticMarkup(<App />)).toContain(
      'Aircraft observations require an enabled layer and configured source. Investigations remain unavailable.',
    )
  })
})
