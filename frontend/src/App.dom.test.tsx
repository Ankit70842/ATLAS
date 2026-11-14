// @vitest-environment jsdom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { expect, it } from 'vitest'
import App from './App'
import './test/setup'

it('mounts the foundation page in the browser DOM without crashing', async () => {
  const container = document.createElement('div')
  document.body.append(container)
  const root = createRoot(container)
  try {
    await act(async () => root.render(<App />))
    expect(container.querySelector('h1')?.textContent).toContain('Global View')
    expect(container.querySelector('a.brand')?.textContent).toContain('ATLAS')
    expect(container.querySelector('.frontend-status')?.textContent).toBe(
      'Frontend running',
    )
  } finally {
    await act(async () => root.unmount())
    container.remove()
  }
})
