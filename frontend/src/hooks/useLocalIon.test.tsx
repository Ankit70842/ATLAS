// @vitest-environment jsdom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, expect, it, vi } from 'vitest'
import '../test/setup'
import { useLocalIon } from './useLocalIon'
import { ionConfiguration } from '../features/globe/localIon'
vi.mock('../features/globe/localIon', () => ({ ionConfiguration: vi.fn() }))
afterEach(() => vi.clearAllMocks())
it('restores a saved revision on remount and applies replacement/removal without storing a token in the browser', async () => {
  let saved = 'revision-first'
  vi.mocked(ionConfiguration).mockImplementation(async (method, token) => {
    if (method === 'PUT') saved = 'revision-replaced'
    if (method === 'DELETE') saved = ''
    expect(token).not.toBe('revision-first')
    return { configured: Boolean(saved), revision: saved }
  })
  let current!: ReturnType<typeof useLocalIon>
  function Probe() {
    current = useLocalIon()
    return null
  }
  const node = document.createElement('div'),
    root = createRoot(node)
  const storage = vi.spyOn(Storage.prototype, 'setItem')
  try {
    await act(async () => root.render(<Probe />))
    expect(current.revision).toBe('revision-first')
    await act(async () => root.render(null))
    await act(async () => root.render(<Probe />))
    expect(current.revision).toBe('revision-first')
    await act(async () => current.saveToken('new-public-token'))
    expect(current.revision).toBe('revision-replaced')
    await act(async () => current.saveToken(''))
    expect(current.revision).toBe('')
    expect(storage).not.toHaveBeenCalled()
  } finally {
    await act(async () => root.unmount())
  }
})
