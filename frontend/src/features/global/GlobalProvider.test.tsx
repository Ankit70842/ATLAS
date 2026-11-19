// @vitest-environment jsdom
import { act, useEffect } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, expect, it, vi } from 'vitest'
import '../../test/setup'
import { GlobalProvider } from './GlobalProvider'
import { GlobalPanel } from './GlobalPanel'
import { useGlobalLayers, type GlobalState } from './GlobalContext'
import { DataModeContext } from '../intelligence/DataModeContext'
import type { DataMode } from '../intelligence/dataClient'
import { telemetryStore } from '../globe/telemetry'
let state: GlobalState | null = null
function Probe() {
  const current = useGlobalLayers()
  useEffect(() => {
    state = current
  }, [current])
  return <GlobalPanel />
}
const container = document.createElement('div')
let root = createRoot(container)
async function mount(mode: DataMode) {
  await act(async () => {
    root.render(
      <DataModeContext.Provider
        value={{ mode, preference: mode, online: true, change: vi.fn() }}
      >
        <GlobalProvider>
          <Probe />
        </GlobalProvider>
      </DataModeContext.Provider>,
    )
  })
}
afterEach(async () => {
  await act(async () => root.unmount())
  root = createRoot(container)
  vi.unstubAllGlobals()
  telemetryStore.clear()
})
it('defaults off, pins explicit catalog area, preserves provenance and respects data modes', async () => {
  const fetcher = vi.fn(async (url: string, options: RequestInit) => {
    const hazard = url.includes('hazards')
    const mode = (options.headers as Record<string, string>)[
      'X-Atlas-Data-Mode'
    ]
    return {
      ok: true,
      json: async () => ({
        status: 'ready',
        area: { latitude: 47, longitude: 8, span: 10 },
        items:
          hazard && mode === 'demo'
            ? []
            : [
                {
                  id: hazard ? 'hazard:1' : 'airport:1',
                  name: 'Sourced entry',
                  kind: hazard ? 'hazards' : 'airports',
                  latitude: 47,
                  longitude: 8,
                  source: hazard ? 'NASA EONET' : 'OurAirports',
                  detail: 'source metadata',
                  url: 'https://ourairports.com/',
                },
              ],
      }),
    }
  })
  vi.stubGlobal('fetch', fetcher)
  await mount('live')
  expect(fetcher).not.toHaveBeenCalled()
  await act(async () => state!.toggle('airports', true))
  expect(state!.visible[0].source).toBe('OurAirports')
  const calls = fetcher.mock.calls.length
  await act(async () =>
    telemetryStore.publish({
      cursor: null,
      camera: null,
      focus: { latitude: 28.6, longitude: 77.1 },
    }),
  )
  expect(fetcher.mock.calls.length).toBe(calls)
  await act(async () => state!.loadArea())
  expect(fetcher.mock.calls.at(-1)![0]).toContain(
    'latitude=28.6&longitude=77.1',
  )
  expect(state!.visible).toEqual([]) // mismatched old area never rendered
  await act(async () => state!.toggle('hazards', true))
  await mount('offline')
  expect(fetcher.mock.calls.at(-1)![1].headers).toEqual({
    'X-Atlas-Data-Mode': 'offline',
  })
  await mount('demo')
  expect(state!.visible.some((i) => i.kind === 'hazards')).toBe(false)
  expect(container.textContent).toContain('No synthetic hazard data')
})
it('shows failures honestly and cancels inflight work on disable', async () => {
  const requests: RequestInit[] = []
  vi.stubGlobal(
    'fetch',
    vi.fn(async (_url: string, options: RequestInit) => {
      requests.push(options)
      throw Error('unavailable')
    }),
  )
  await mount('live')
  await act(async () => state!.toggle('ports', true))
  expect(container.textContent).toContain('Unavailable. Retry loading')
  expect(state!.visible).toEqual([])
  await act(async () => state!.toggle('ports', false))
  expect(requests[0].signal?.aborted).toBe(true)
})
