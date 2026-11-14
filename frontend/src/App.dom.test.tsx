// @vitest-environment jsdom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { expect, it, vi } from 'vitest'
import App from './App'

it('mounts the foundation page in the browser DOM without crashing', async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  const container = document.createElement('div')
  document.body.append(container)
  const root = createRoot(container)
  try {
    await act(async () => root.render(<App />))
    expect(container.querySelector('h1')?.textContent).toContain(
      'global perspective.',
    )
    expect(
      container.querySelector('a[aria-label="ATLAS home"]')?.textContent,
    ).toContain('ATLAS')
    expect(container.querySelector('#status-title')?.textContent).toBe(
      'Frontend running',
    )
  } finally {
    await act(async () => root.unmount())
    container.remove()
    vi.unstubAllGlobals()
  }
})
