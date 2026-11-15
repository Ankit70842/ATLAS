// @vitest-environment jsdom
import { act, useEffect } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import '../../test/setup'
import { SeismicProvider } from './SeismicContext'
import { SeismicControls } from './SeismicControls'
import { InspectorContent } from '../inspector/Inspector'
import { SeismicLegend } from './SeismicLegend'
import { useSeismic } from './useSeismic'
import { seismicSnapshot, seismicFixture } from './seismicFixture'
let root: Root, container: HTMLDivElement, state: ReturnType<typeof useSeismic>
function Probe() {
  const current = useSeismic()
  useEffect(() => {
    state = current
  }, [current])
  return (
    <>
      <SeismicControls />
      <InspectorContent />
      <SeismicLegend />
    </>
  )
}
beforeEach(() => {
  vi.useFakeTimers()
  vi.setSystemTime(new Date('2026-11-15T08:01:00Z'))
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
        json: async () => ({
          ...seismicSnapshot,
          window_days: Number(
            new URL(String(input), 'http://localhost').searchParams.get('days'),
          ),
        }),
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
      <SeismicProvider>
        <Probe />
      </SeismicProvider>,
    ),
  )
  await act(async () => state!.toggle(true))
  await act(async () => vi.advanceTimersByTimeAsync(1))
}
it('shows demo metadata, signed depth, magnitude type and honest tsunami semantics; filters without requests', async () => {
  await mount()
  await act(async () => state!.select('demo-main'))
  expect(container.textContent).toContain('5.2 mw')
  expect(container.textContent).toContain('-1.2')
  expect(container.textContent).toContain('not confirmation of a tsunami')
  expect(container.textContent).toContain('DEMO')
  expect(container.textContent).toContain('Not available')
  const calls = vi.mocked(fetch).mock.calls.length
  await act(async () =>
    state!.setFilters({ ...state!.filters, minMagnitude: '6' }),
  )
  expect(state!.visible).toHaveLength(0)
  expect(container.textContent).toContain('Hidden by current filters')
  expect(fetch).toHaveBeenCalledTimes(calls)
})
it('preserves selection across revisions and reports removed events; failure never substitutes demo', async () => {
  await mount()
  await act(async () => state!.select('demo-main'))
  vi.mocked(fetch).mockResolvedValue({
    ok: true,
    json: async () => ({
      ...seismicSnapshot,
      events: [{ ...seismicFixture, magnitude: 5.7, status: 'reviewed' }],
    }),
  } as Response)
  await act(async () => state!.load(true))
  expect(state!.selected).toBe('demo-main')
  expect(container.textContent).toContain('5.7 mw')
  expect(container.textContent).toContain('reviewed')
  vi.mocked(fetch).mockRejectedValue(new Error('Provider offline'))
  await act(async () => state!.load(true))
  expect(container.textContent).toContain('Provider offline')
  expect(state!.selection?.magnitude).toBe(5.7)
  vi.mocked(fetch).mockResolvedValue({
    ok: true,
    json: async () => ({ ...seismicSnapshot, events: [], total: 0 }),
  } as Response)
  await act(async () => state!.load(true))
  expect(container.textContent).toContain('was removed')
})
it('queries the selected window only, clears old-window selection and never polls the provider', async () => {
  await mount()
  await act(async () => state!.setDays(7))
  await act(async () => vi.advanceTimersByTimeAsync(1))
  expect(vi.mocked(fetch).mock.calls.at(-1)?.[0]).toBe(
    '/api/v1/seismic/refresh?days=7',
  )
  expect(state!.snapshot?.window_days).toBe(7)
  expect(state!.selected).toBeNull()
  const calls = vi.mocked(fetch).mock.calls.length
  await act(async () => vi.advanceTimersByTimeAsync(300000))
  expect(fetch).toHaveBeenCalledTimes(calls)
  expect(container.textContent).toContain('Stale catalog snapshot')
  await act(async () => state!.toggle(false))
  expect(state!.visible).toHaveLength(0)
})
it('aborts superseded and hidden requests and does no work while hidden', async () => {
  let signal: AbortSignal | undefined
  vi.mocked(fetch).mockImplementation((_input, options) => {
    signal = options?.signal as AbortSignal
    return new Promise(() => {})
  })
  await mount()
  const first = signal
  await act(async () => state!.setDays(30))
  expect(first?.aborted).toBe(true)
  await act(async () => vi.advanceTimersByTimeAsync(1))
  await act(async () => {
    Object.defineProperty(document, 'hidden', { value: true })
    document.dispatchEvent(new Event('visibilitychange'))
  })
  expect(signal?.aborted).toBe(true)
  const calls = vi.mocked(fetch).mock.calls.length
  await act(async () => vi.advanceTimersByTimeAsync(600000))
  expect(fetch).toHaveBeenCalledTimes(calls)
})
