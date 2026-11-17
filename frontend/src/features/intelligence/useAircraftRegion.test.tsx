// @vitest-environment jsdom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { expect, it, vi } from 'vitest'
import '../../test/setup'
import { DataModeContext } from './DataModeContext'
import { AircraftProvider } from './AircraftContext'
import { useAircraft } from './useAircraft'
import { aircraftFixture } from './aircraftFixture'

it('pins polling to the committed region, makes camera navigation network-free, and clears old regional observations on switch', async () => {
  let state: ReturnType<typeof useAircraft>
  function Probe() {
    state = useAircraft()
    return null
  }
  const response = (objects = [aircraftFixture]) =>
    ({
      ok: true,
      json: async () => ({
        objects,
        total: objects.length,
        stale: false,
        source: { id: 'demo-fixture', demo: true, status: 'ready' },
        last_success_at: new Date().toISOString(),
        expires_at: null,
      }),
    }) as Response
  vi.mocked(fetch).mockResolvedValue(response())
  const host = document.createElement('div'),
    root = createRoot(host)
  try {
    await act(async () =>
      root.render(
        <DataModeContext.Provider
          value={{
            mode: 'live',
            preference: 'live',
            online: true,
            change: vi.fn(),
          }}
        >
          <AircraftProvider>
            <Probe />
          </AircraftProvider>
        </DataModeContext.Provider>,
      ),
    )
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 10))
    })
    expect(fetch).toHaveBeenCalledTimes(1)
    await act(async () => state!.select('demo-fixture/demo-1'))
    await act(async () =>
      window.dispatchEvent(
        new CustomEvent('atlas-aircraft-region', {
          detail: { latitude: 29, longitude: 77 },
        }),
      ),
    )
    expect(
      vi
        .mocked(fetch)
        .mock.calls.filter(([url]) => String(url).endsWith('/refresh')),
    ).toHaveLength(1)
    await act(async () => state!.load(true))
    const init = vi
      .mocked(fetch)
      .mock.calls.filter(([url]) => String(url).endsWith('/refresh'))
      .at(-1)![1]!
    expect(new Headers(init.headers).get('X-Atlas-Latitude')).toBe('47')
    expect(state!.selection?.id).toBe(aircraftFixture.id)
    let finish!: (r: Response) => void
    vi.mocked(fetch).mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finish = resolve
        }),
    )
    let pending!: Promise<void>
    await act(async () => {
      pending = state!.refreshRegion()
    })
    expect(state!.total).toEqual([])
    expect(state!.region).toEqual({ latitude: 29, longitude: 77 })
    const switchInit = vi.mocked(fetch).mock.calls.at(-1)![1]!
    expect(new Headers(switchInit.headers).get('X-Atlas-Latitude')).toBe('29')
    await act(async () => {
      finish(response([]))
      await pending
    })
    expect(state!.total).toEqual([])
    expect(state!.selection).toBeNull()
  } finally {
    await act(async () => root.unmount())
  }
})
