// @vitest-environment jsdom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { expect, it, vi } from 'vitest'
import '../../test/setup'
import { AircraftProvider } from './AircraftContext'
import { AircraftControls } from './AircraftControls'
import { InspectorContent } from '../inspector/Inspector'
import { aircraftFixture } from './aircraftFixture'

const snapshot = (name = 'DEMO101', demo = true) => ({
  objects: [
    {
      ...aircraftFixture,
      name,
      aircraft: { ...aircraftFixture.aircraft, callsign: name },
    },
  ],
  total: 1,
  stale: false,
  last_success_at: '2026-01-01T00:00:00Z',
  expires_at: '2099-01-01T00:00:00Z',
  source: {
    id: demo ? 'demo-fixture' : 'opensky',
    demo,
    status: 'ready',
    rejected_records: 0,
    error: null,
  },
})
it('expires live observations immediately when reenabled after being disabled', async () => {
  const clock = vi
    .spyOn(Date, 'now')
    .mockReturnValue(Date.parse(aircraftFixture.observed_at))
  vi.mocked(fetch).mockResolvedValue({
    ok: true,
    json: async () => snapshot('ACTUAL', false),
  } as Response)
  const host = document.createElement('div')
  const root = createRoot(host)
  try {
    await act(async () =>
      root.render(
        <AircraftProvider>
          <AircraftControls />
        </AircraftProvider>,
      ),
    )
    const toggle = () =>
      host.querySelector<HTMLInputElement>('[role="switch"]')!.click()
    await act(async () => toggle())
    const refresh = Array.from(host.querySelectorAll('button')).find(
      (item) => item.textContent === 'Refresh aircraft',
    )!
    await act(async () => refresh.click())
    expect(host.textContent).toContain('1 visible / 1 retained')
    await act(async () => toggle())
    clock.mockReturnValue(Date.parse(aircraftFixture.observed_at) + 301000)
    await act(async () => toggle())
    expect(host.textContent).toContain('0 visible / 0 retained')
    expect(fetch).toHaveBeenCalledTimes(1)
  } finally {
    await act(async () => root.unmount())
  }
})
it('refreshes manually, labels demo, preserves selection with updated details, filters locally and disables cleanly', async () => {
  const host = document.createElement('div')
  const root = createRoot(host)
  const click = async (text: string) => {
    const button = Array.from(host.querySelectorAll('button')).find(
      (item) => item.textContent === text,
    )!
    expect(button).toBeTruthy()
    await act(async () => button.click())
  }
  vi.mocked(fetch).mockResolvedValue({
    ok: true,
    json: async () => snapshot(),
  } as Response)
  try {
    await act(async () =>
      root.render(
        <AircraftProvider>
          <AircraftControls />
          <InspectorContent />
        </AircraftProvider>,
      ),
    )
    expect(fetch).not.toHaveBeenCalled()
    await act(async () =>
      host.querySelector<HTMLInputElement>('[role="switch"]')!.click(),
    )
    await click('Refresh aircraft')
    expect(host.textContent).toContain('DEMO — synthetic aircraft, never live.')
    expect(host.textContent).toContain('1 visible / 1 retained')
    await click('Inspect DEMO101')
    expect(host.textContent).toContain('Stale observation')
    expect(host.textContent).toContain('230 m/s')
    expect(host.querySelector('.aircraft-details')?.textContent).not.toContain(
      'Not available',
    )
    vi.mocked(fetch).mockResolvedValue({
      ok: true,
      json: async () => snapshot('DEMO102'),
    } as Response)
    await click('Refresh aircraft')
    expect(host.querySelector('.inspector-content h3')?.textContent).toBe(
      'DEMO102',
    )
    const select = host.querySelector('select')!
    await act(async () => {
      select.value = 'ground'
      select.dispatchEvent(new Event('change', { bubbles: true }))
    })
    expect(host.textContent).toContain('0 visible / 1 retained')
    expect(host.textContent).toContain('Hidden by current filters')
    // Selection requests retained history locally; filtering never polls upstream.
    expect(
      vi
        .mocked(fetch)
        .mock.calls.filter(([url]) => !String(url).endsWith('/trail')),
    ).toHaveLength(2)
    vi.mocked(fetch).mockResolvedValue({
      ok: true,
      json: async () => ({ ...snapshot(), objects: [], total: 0 }),
    } as Response)
    await click('Refresh aircraft')
    expect(host.textContent).toContain('Aircraft no longer present')
    await act(async () =>
      host.querySelector<HTMLInputElement>('[role="switch"]')!.click(),
    )
    expect(host.textContent).toContain('Nothing selected')
    await click('Refresh aircraft')
    expect(
      vi
        .mocked(fetch)
        .mock.calls.filter(([url]) => !String(url).endsWith('/trail')),
    ).toHaveLength(3)
  } finally {
    await act(async () => root.unmount())
  }
})

it('cancels refresh on disable and unmount, and shows unconfigured, live and failure states honestly', async () => {
  const host = document.createElement('div')
  const root = createRoot(host)
  const button = () =>
    Array.from(host.querySelectorAll('button')).find(
      (item) => item.textContent === 'Refresh aircraft',
    )!
  try {
    await act(async () =>
      root.render(
        <AircraftProvider>
          <AircraftControls />
        </AircraftProvider>,
      ),
    )
    await act(async () =>
      host.querySelector<HTMLInputElement>('[role="switch"]')!.click(),
    )
    let signal: AbortSignal | undefined
    vi.mocked(fetch).mockImplementation((_url, options) => {
      signal = options?.signal ?? undefined
      return new Promise(() => {})
    })
    await act(async () => button().click())
    expect(host.textContent).toContain('Loading aircraft')
    await act(async () => button().click())
    expect(fetch).toHaveBeenCalledTimes(1)
    await act(async () =>
      host.querySelector<HTMLInputElement>('[role="switch"]')!.click(),
    )
    expect(signal?.aborted).toBe(true)
    await act(async () =>
      host.querySelector<HTMLInputElement>('[role="switch"]')!.click(),
    )
    vi.mocked(fetch).mockResolvedValue({
      ok: true,
      json: async () => ({
        ...snapshot(),
        objects: [],
        source: { ...snapshot().source, status: 'unconfigured' },
      }),
    } as Response)
    await act(async () => button().click())
    expect(host.textContent).toContain('No provider configured.')
    vi.mocked(fetch).mockResolvedValue({
      ok: true,
      json: async () => snapshot('ACTUAL', false),
    } as Response)
    await act(async () => button().click())
    expect(host.textContent).toContain('OpenSky Network — delayed/incomplete')
    expect(host.textContent).not.toContain('DEMO — synthetic')
    vi.mocked(fetch).mockResolvedValue({ ok: false, status: 429 } as Response)
    await act(async () => button().click())
    expect(host.textContent).toContain('Refresh cooldown active')
    vi.mocked(fetch).mockImplementation((_url, options) => {
      signal = options?.signal ?? undefined
      return new Promise(() => {})
    })
    await act(async () => button().click())
    await act(async () => root.unmount())
    expect(signal?.aborted).toBe(true)
  } catch (error) {
    await act(async () => root.unmount())
    throw error
  }
})
