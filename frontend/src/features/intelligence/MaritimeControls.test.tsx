// @vitest-environment jsdom
import { act, useEffect } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import '../../test/setup'
import { MaritimeProvider } from './MaritimeContext'
import { MaritimeControls } from './MaritimeControls'
import { MaritimeInspector } from '../inspector/MaritimeInspector'
import { maritimeRequest, vesselTrailRequest } from './maritime'
import { useMaritime } from './useMaritime'
import {
  vesselFixture,
  vesselSnapshot,
  vesselTrailFixture,
} from './vesselFixture'
let root: Root, container: HTMLDivElement, state: ReturnType<typeof useMaritime>
function Probe() {
  const current = useMaritime()
  useEffect(() => {
    state = current
  }, [current])
  return (
    <>
      <MaritimeControls />
      <MaritimeInspector />
    </>
  )
}
beforeEach(() => {
  vi.useFakeTimers()
  Object.defineProperty(document, 'hidden', {
    configurable: true,
    value: false,
  })
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
  vi.mocked(fetch).mockImplementation(
    async (input) =>
      ({
        ok: true,
        json: async () =>
          String(input).endsWith('/trail')
            ? vesselTrailFixture
            : vesselSnapshot,
      }) as Response,
  )
})
afterEach(async () => {
  await act(async () => root.unmount())
  container.remove()
  vi.useRealTimers()
})
async function mount() {
  await act(async () =>
    root.render(
      <MaritimeProvider>
        <Probe />
      </MaritimeProvider>,
    ),
  )
  await act(async () => state!.toggle(true))
  await act(async () => state!.load())
}
it('labels synthetic data, filters locally and updates the selected Inspector on new observations', async () => {
  await mount()
  expect(container.textContent).toContain('never live AIS')
  const calls = vi.mocked(fetch).mock.calls.length
  await act(async () =>
    state!.setFilters({ ...state!.filters, query: 'missing' }),
  )
  expect(state!.visible).toHaveLength(0)
  await act(async () =>
    state!.setFilters({ ...state!.filters, query: '999000001' }),
  )
  expect(state!.visible).toHaveLength(1)
  expect(fetch).toHaveBeenCalledTimes(calls)
  await act(async () => state!.select(vesselFixture.id))
  expect(container.textContent).toContain('6.0 m/s')
  expect(container.textContent).toContain('year unavailable')
  expect(container.textContent).toContain('Not available')
  const next = structuredClone(vesselSnapshot)
  next.objects[0].speed = 7
  next.objects[0].observed_at = '2026-01-01T12:01:00Z'
  vi.mocked(fetch).mockResolvedValue({
    ok: true,
    json: async () => next,
  } as Response)
  await act(async () => state!.load(true))
  expect(state!.selected).toBe(vesselFixture.id)
  expect(container.textContent).toContain('7.0 m/s')
  expect(container.textContent).toContain('2026-01-01T12:01:00Z')
})
it('loads historical trails and clears them on selection, filter and visibility changes', async () => {
  await mount()
  await act(async () => {
    state!.select(vesselFixture.id)
    state!.setShowTrail(true)
  })
  expect(state!.trail?.points).toHaveLength(3)
  expect(container.textContent).toContain('Synthetic demo trail')
  await act(async () => state!.setFilters({ ...state!.filters, query: 'none' }))
  expect(state!.trail).toBeNull()
  await act(async () => state!.setFilters({ ...state!.filters, query: '' }))
  await act(async () => state!.select(null))
  expect(state!.trail).toBeNull()
  await act(async () => state!.toggle(false))
  expect(state!.visible).toHaveLength(0)
  const calls = vi.mocked(fetch).mock.calls.length
  await act(async () => vi.advanceTimersByTimeAsync(120000))
  expect(fetch).toHaveBeenCalledTimes(calls)
})
it('retains observations on failure, handles disappeared selection and marks rate limits honestly', async () => {
  await mount()
  await act(async () => state!.select(vesselFixture.id))
  vi.mocked(fetch).mockRejectedValue(
    new Error('Refresh cooldown active. Try again later.'),
  )
  await act(async () => state!.load(true))
  expect(state!.total).toHaveLength(1)
  expect(container.textContent).toContain('Refresh cooldown')
  vi.mocked(fetch).mockResolvedValue({
    ok: true,
    json: async () => ({ ...vesselSnapshot, objects: [], total: 0 }),
  } as Response)
  await act(async () => state!.load())
  expect(container.textContent).toContain('Vessel no longer available')
})
it('avoids polling, aborts requests on disable/hidden tab/unmount and cleans local clocks', async () => {
  await mount()
  const count = vi.mocked(fetch).mock.calls.length
  await act(async () => vi.advanceTimersByTimeAsync(120000))
  expect(fetch).toHaveBeenCalledTimes(count)
  let signal: AbortSignal | undefined
  vi.mocked(fetch).mockImplementation((_url, options) => {
    signal = options?.signal as AbortSignal
    return new Promise(() => {})
  })
  await act(async () => {
    void state!.load(true)
  })
  await act(async () => state!.toggle(false))
  expect(signal!.aborted).toBe(true)
  await act(async () => state!.toggle(true))
  await act(async () => {
    void state!.load()
  })
  Object.defineProperty(document, 'hidden', { configurable: true, value: true })
  await act(async () => document.dispatchEvent(new Event('visibilitychange')))
  expect(signal!.aborted).toBe(true)
  Object.defineProperty(document, 'hidden', {
    configurable: true,
    value: false,
  })
  await act(async () => document.dispatchEvent(new Event('visibilitychange')))
  await act(async () => {
    void state!.load()
  })
  await act(async () => root.unmount())
  expect(signal!.aborted).toBe(true)
  root = createRoot(container)
})
it('validates provider-shaped API responses and bounded chronological trails', async () => {
  vi.mocked(fetch).mockResolvedValue({
    ok: true,
    json: async () => ({
      ...vesselSnapshot,
      objects: [{ ...vesselFixture, id: 'bad' }],
    }),
  } as Response)
  await expect(maritimeRequest(new AbortController().signal)).rejects.toThrow(
    'Invalid maritime',
  )
  vi.mocked(fetch).mockResolvedValue({
    ok: true,
    json: async () => ({
      ...vesselTrailFixture,
      points: [...vesselTrailFixture.points].reverse(),
    }),
  } as Response)
  await expect(
    vesselTrailRequest(vesselFixture.id, new AbortController().signal),
  ).rejects.toThrow('Invalid vessel history')
  await expect(
    vesselTrailRequest('../bad', new AbortController().signal),
  ).rejects.toThrow('Invalid MMSI')
})

it('labels live observations and source attribution without claiming demo data', async () => {
  const next = structuredClone(vesselSnapshot)
  next.source.demo = false
  next.source.id = 'aishub'
  next.objects[0].source = 'aishub'
  next.objects[0].name = 'Reported vessel'
  next.objects[0].maritime!.vessel_name = 'Reported vessel'
  next.objects[0].observed_at = new Date(Date.now()).toISOString()
  vi.mocked(fetch).mockResolvedValue({
    ok: true,
    json: async () => next,
  } as Response)
  await mount()
  await act(async () => state!.select(vesselFixture.id))
  expect(container.textContent).toContain('Data: AISHub contributors')
  expect(container.textContent).toContain('Recent AIS observation')
  expect(container.textContent).not.toContain('never live AIS')
})

it.each([
  ['aisstream', 'AISStream.io'],
  ['aishub', 'AISHub contributors'],
])(
  'attributes real %s observations to their actual provider',
  async (provider, label) => {
    const snapshot = structuredClone(vesselSnapshot)
    snapshot.source = { ...snapshot.source, id: provider, demo: false }
    snapshot.objects[0] = {
      ...snapshot.objects[0],
      source: provider,
      observed_at: new Date().toISOString(),
    }
    snapshot.last_success_at = new Date().toISOString()
    vi.mocked(fetch).mockResolvedValue({
      ok: true,
      json: async () => snapshot,
    } as Response)
    await mount()
    await act(async () => state!.select(vesselFixture.id))
    const source = [...container.querySelectorAll('.metadata > div')].find(
      (row) => row.querySelector('dt')?.textContent === 'Source',
    )
    expect(source?.querySelector('dd')?.textContent).toBe(label)
  },
)
