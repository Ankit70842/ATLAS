// @vitest-environment jsdom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { expect, it, vi } from 'vitest'
import '../../test/setup'
import { GlobalProvider } from '../global/GlobalProvider'
import { GlobalPanel } from '../global/GlobalPanel'
import { UnifiedSearch } from '../search/UnifiedSearch'
import { DataModeContext } from '../intelligence/DataModeContext'
import { useGlobalLayers } from '../global/GlobalContext'
import { EventDetails } from './EventDetails'
function Details() {
  const global = useGlobalLayers()
  return global?.news?.selected ? (
    <EventDetails event={global.news.selected} />
  ) : null
}
it('loads only when enabled, filters honestly, opens unlocated events without coordinates, and preserves preferences', async () => {
  const event = {
    id: 'news:fixture',
    title: 'SYNTHETIC unlocated report',
    category: 'security',
    category_method: 'Synthetic fixture',
    provider: 'Synthetic provider',
    publisher: 'news.example.org',
    links: [
      { url: 'https://news.example.org/story', label: 'Original reporting' },
    ],
    published_at: null,
    occurred_at: null,
    occurrence_precision: null,
    discovered_at: new Date().toISOString(),
    updated_at: null,
    location: null,
    location_name: null,
    country: null,
    geo_precision: 'unlocated',
    geo_method: 'No coordinates',
    verification: 'Unverified synthetic test',
    summary: null,
  }
  const fetcher = vi.fn(async (url: string) => ({
    ok: true,
    json: async () =>
      url.includes('/events')
        ? {
            items: [event],
            status: 'Test metadata',
            providers: {
              'Synthetic provider': {
                last_success_at: null,
                stale: true,
                retry_after_seconds: 0,
              },
            },
          }
        : { items: [], places: [], cameras: [], retrieved_at: '' },
  }))
  vi.stubGlobal('fetch', fetcher)
  localStorage.clear()
  const container = document.createElement('div')
  document.body.append(container)
  const root = createRoot(container)
  try {
    await act(async () =>
      root.render(
        <DataModeContext.Provider
          value={{
            mode: 'offline',
            preference: 'offline',
            online: false,
            change: vi.fn(),
          }}
        >
          <GlobalProvider>
            <GlobalPanel />
            <UnifiedSearch />
            <Details />
          </GlobalProvider>
        </DataModeContext.Provider>,
      ),
    )
    expect(fetcher).toHaveBeenCalledTimes(1)
    const toggle = container.querySelector<HTMLInputElement>(
      'input[aria-label="World events"]',
    )!
    await act(async () => toggle.click())
    expect(fetcher).toHaveBeenCalledTimes(2)
    expect(fetcher.mock.calls[1][0]).toBe('/api/v1/events')
    expect(JSON.parse(localStorage.getItem('atlas.explore.v1')!).events).toBe(
      true,
    )
    const button = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('SYNTHETIC unlocated'),
    )!
    await act(async () => button.click())
    const inspector = container.querySelector('[aria-label="Event details"]')!
    expect(inspector.textContent).toContain(
      'Unlocated; no map position invented',
    )
    expect(inspector.textContent).toContain(
      'Not supplied; discovery is not publication',
    )
    expect(inspector.textContent).not.toContain('Jump to approximate location')
    expect(fetcher).toHaveBeenCalledTimes(2)
    const basis = Array.from(container.querySelectorAll('select')).find((s) =>
      s.textContent?.includes('Publication (known only)'),
    )!
    await act(async () => {
      basis.value = 'publication'
      basis.dispatchEvent(new Event('change', { bubbles: true }))
    })
    expect(container.querySelector('.event-list')?.children).toHaveLength(0)
    expect(container.textContent).toContain('Publication is often unavailable')
  } finally {
    await act(async () => root.unmount())
    container.remove()
    localStorage.clear()
    vi.unstubAllGlobals()
  }
})
