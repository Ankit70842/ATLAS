// @vitest-environment jsdom
import { act, useEffect } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, expect, it, vi } from 'vitest'
import '../../test/setup'
import { GlobalProvider } from './GlobalProvider'
import { GlobalPanel } from './GlobalPanel'
import { UnifiedSearch } from '../search/UnifiedSearch'
import { useGlobalLayers, type GlobalState } from './GlobalContext'
import { DataModeContext } from '../intelligence/DataModeContext'
import type { DataMode } from '../intelligence/dataClient'
import { telemetryStore } from '../globe/telemetry'
import type { GlobalItem } from './model'
const item: GlobalItem = {
  id: 'airport:VIDP',
  name: 'Indira Gandhi International Airport',
  kind: 'airports',
  latitude: 28.55563,
  longitude: 77.09519,
  city: 'New Delhi',
  icao: 'VIDP',
  iata: 'DEL',
  country: 'India',
  source: 'OurAirports',
  detail: 'VIDP · DEL · New Delhi',
  url: 'https://ourairports.com/airports/VIDP/',
}
let state: GlobalState | null = null
function Probe() {
  const current = useGlobalLayers()
  useEffect(() => {
    state = current
  }, [current])
  return (
    <>
      <GlobalPanel />
      <UnifiedSearch />
    </>
  )
}
const container = document.createElement('div')
document.body.append(container)
let root = createRoot(container)
async function mount(mode: DataMode) {
  await act(async () =>
    root.render(
      <DataModeContext.Provider
        value={{ mode, preference: mode, online: true, change: vi.fn() }}
      >
        <GlobalProvider>
          <Probe />
        </GlobalProvider>
      </DataModeContext.Provider>,
    ),
  )
}
afterEach(async () => {
  await act(async () => root.unmount())
  root = createRoot(container)
  vi.unstubAllGlobals()
  telemetryStore.clear()
  localStorage.clear()
})
it('loads one local index, preserves preferences and never refreshes providers on context or camera movement', async () => {
  localStorage.setItem('atlas.explore.v1', JSON.stringify({ airports: true }))
  const fetcher = vi.fn(async (url: string, options: RequestInit) => ({
    ok: Boolean(options.signal),
    json: async () =>
      url.includes('hazards')
        ? { items: [], status: 'retained', stale: true }
        : {
            items: [item],
            cameras: [],
            places: [],
            retrieved_at: '2026-11-19',
          },
  }))
  vi.stubGlobal('fetch', fetcher)
  await mount('live')
  expect(state!.visible[0].id).toBe(item.id)
  expect(fetcher).toHaveBeenCalledTimes(1)
  await act(async () =>
    telemetryStore.publish({
      cursor: null,
      camera: null,
      focus: { latitude: 0, longitude: 179.9 },
    }),
  )
  await act(async () => state!.loadArea())
  expect(fetcher).toHaveBeenCalledTimes(1)
  await act(async () => state!.setRegionOnly(true))
  expect(state!.visible).toEqual([])
  await act(async () =>
    state!.explore({ name: 'Delhi', latitude: 28.6, longitude: 77.2 }),
  )
  expect(state!.visible).toEqual([item])
  expect(fetcher).toHaveBeenCalledTimes(1)
  await act(async () => state!.toggle('ports', true))
  expect(JSON.parse(localStorage.getItem('atlas.explore.v1')!).ports).toBe(true)
  await act(async () => state!.toggle('hazards', true))
  await mount('offline')
  expect(fetcher.mock.calls.at(-1)![1].headers).toEqual({
    'X-Atlas-Data-Mode': 'offline',
  })
  await mount('demo')
  expect(state!.visible.some((i) => i.kind === 'hazards')).toBe(false)
  expect(container.textContent).toContain('No synthetic hazard data')
})
it('unified search selects a real airport with keyboard focus and cancels on unmount', async () => {
  const requests: RequestInit[] = []
  vi.stubGlobal(
    'fetch',
    vi.fn(async (_url: string, options: RequestInit) => {
      requests.push(options)
      return {
        ok: true,
        json: async () => ({
          items: [item],
          cameras: [],
          places: [],
          retrieved_at: '2026-11-19',
        }),
      }
    }),
  )
  await mount('offline')
  const input = container.querySelector<HTMLInputElement>('input[type=search]')!
  await act(async () => {
    Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      'value',
    )!.set!.call(input, 'DEL')
    input.dispatchEvent(new Event('input', { bubbles: true }))
  })
  expect(container.textContent).toContain('Indira Gandhi')
  await act(async () =>
    input.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }),
    ),
  )
  expect(document.activeElement?.textContent).toContain('Indira Gandhi')
  await act(async () => (document.activeElement as HTMLButtonElement).click())
  expect(state!.selection?.id).toBe(item.id)
  expect(state!.focus?.longitude).toBe(item.longitude)
  await act(async () => root.unmount())
  root = createRoot(container)
  expect(requests[0].signal?.aborted).toBe(true)
})
it('reports local-index errors without invented rows', async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => {
      throw Error('failure')
    }),
  )
  await mount('offline')
  expect(state!.catalog).toEqual([])
  expect(state!.indexStatus).toContain('unavailable')
})

it('keeps timestamped hazard metadata inspectable after a failed refresh and labels it stale', async () => {
  let fail = false
  const hazard = {
    ...item,
    id: 'hazard:fixture',
    kind: 'hazards',
    source: 'NASA EONET',
    observed_at: '2026-11-18T12:00:00Z',
  }
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) => {
      if (url.includes('hazards')) {
        if (fail) throw Error('network unavailable')
        return {
          ok: true,
          json: async () => ({
            items: [hazard],
            status: 'ready',
            last_success_at: '2026-11-19T10:00:00Z',
            stale: false,
          }),
        }
      }
      return {
        ok: true,
        json: async () => ({
          items: [item],
          cameras: [],
          places: [],
          retrieved_at: '2026-11-19',
        }),
      }
    }),
  )
  await mount('live')
  await act(async () => state!.toggle('hazards', true))
  await act(async () => state!.select(hazard.id))
  fail = true
  await act(async () => state!.refreshHazards())
  expect(state!.selection?.observed_at).toBe(hazard.observed_at)
  expect(state!.snapshots.hazards?.stale).toBe(true)
  expect(state!.snapshots.hazards?.last_success_at).toBe('2026-11-19T10:00:00Z')
})
