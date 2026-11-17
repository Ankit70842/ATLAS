// @vitest-environment jsdom
import { act, type ReactNode } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import '../test/setup'
import App from '../App'
import { preferenceKey } from '../lib/preferences'
import { InspectorContent } from '../features/inspector/Inspector'
import { SearchPanel } from '../features/search/SearchPanel'
import { aircraftFixture } from '../features/intelligence/aircraftFixture'
import { createGlobe } from '../features/globe/engine'

// Keep health/interaction tests independent of the separately tested local
// credential request and its lifecycle.
vi.mock('../hooks/useLocalIon', () => ({
  useLocalIon: () => ({
    revision: '',
    error: '',
    busy: false,
    saveToken: vi.fn(),
  }),
}))

let container: HTMLDivElement
let root: Root
beforeEach(() => {
  // These interaction regressions start with all layers disabled; automatic defaults
  // and loading are covered separately in LiveActivation.test.tsx.
  for (const layer of [
    'aircraft',
    'satellites',
    'maritime',
    'weather',
    'seismic',
  ])
    localStorage.setItem(`atlas.layer.${layer}.v1`, 'false')
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
})
afterEach(async () => {
  await act(async () => root.unmount())
  container.remove()
})

async function mount(node: ReactNode = <App />) {
  await act(async () => root.render(node))
}
function button(label: string): HTMLButtonElement {
  const element = Array.from(container.querySelectorAll('button')).find(
    (node) =>
      node.getAttribute('aria-label') === label ||
      node.title === label ||
      node.textContent === label,
  )
  if (!element) throw new Error(`Button not found: ${label}`)
  return element
}
async function click(label: string) {
  await act(async () => button(label).click())
}
async function select(id: string, value: string) {
  await act(async () => {
    const element = container.querySelector<HTMLSelectElement>(`#${id}`)!
    element.value = value
    element.dispatchEvent(new Event('change', { bubbles: true }))
  })
}
async function cancel() {
  await act(async () =>
    container
      .querySelector('dialog')!
      .dispatchEvent(new Event('cancel', { bubbles: false, cancelable: true })),
  )
}

it('selects a hidden local search result into its Inspector and camera without leaving history, then reports a time gap', async () => {
  const at = Date.parse(aircraftFixture.observed_at)
  const locate = vi.fn()
  vi.mocked(createGlobe).mockImplementation(async (_container, options) => {
    options.onStatus({ kind: 'ready' })
    return { command: vi.fn(), destroy: vi.fn(), locate }
  })
  vi.mocked(fetch).mockImplementation(
    async (url) =>
      ({
        ok: true,
        json: async () =>
          String(url).includes('/timeline/history')
            ? {
                observations: [
                  {
                    kind: 'synthetic',
                    object: aircraftFixture,
                    ingested_at: null,
                  },
                ],
                events: [],
                weather: null,
                sources: [],
                demo: true,
                truncated: false,
                catalog_note: 'Latest revisions',
                retrieved_at: aircraftFixture.observed_at,
                start: aircraftFixture.observed_at,
                end: new Date(at + 900000).toISOString(),
              }
            : { status: 'ok' },
      }) as Response,
  )
  await mount()
  await click('Synthetic timeline demo')
  await click('Open global search')
  await act(async () => {
    const scope = container.querySelector<HTMLSelectElement>(
      '[aria-label="Search scope"]',
    )!
    scope.value = 'intelligence'
    scope.dispatchEvent(new Event('change', { bubbles: true }))
  })
  await act(async () => {
    const input = container.querySelector<HTMLInputElement>(
      'input[type="search"]',
    )!
    Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      'value',
    )!.set!.call(input, 'demo101')
    input.dispatchEvent(new Event('input', { bubbles: true }))
  })
  await act(async () =>
    container
      .querySelector('.search-panel form')!
      .dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })),
  )
  await act(async () =>
    container.querySelector<HTMLButtonElement>('.location-result')!.click(),
  )
  expect(container.querySelector('.inspector h3')?.textContent).toBe('DEMO101')
  expect(container.textContent).toContain('DEMO historical')
  expect(container.textContent).toContain('hidden by layer visibility')
  expect(locate).toHaveBeenCalledWith(
    expect.objectContaining({
      latitude: aircraftFixture.latitude,
      longitude: aircraftFixture.longitude,
    }),
    false,
  )
  await act(async () => {
    const slider = container.querySelector<HTMLInputElement>(
      'input[type="range"]',
    )!
    Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      'value',
    )!.set!.call(slider, String(at + 300000))
    slider.dispatchEvent(new Event('input', { bubbles: true }))
  })
  expect(container.textContent).toContain(
    'Selected entity has no data at the selected time',
  )
})

it('expands and collapses navigation and persists the preference', async () => {
  await mount()
  expect(
    container
      .querySelector('.sidebar-content')
      ?.classList.contains('is-compact'),
  ).toBe(true)
  await click('Expand sidebar')
  expect(
    container
      .querySelector('.sidebar-content')
      ?.classList.contains('is-compact'),
  ).toBe(false)
  expect(JSON.parse(localStorage.getItem(preferenceKey)!)).toMatchObject({
    sidebar: 'expanded',
  })
  await click('Collapse sidebar')
  expect(
    container
      .querySelector('.sidebar-content')
      ?.classList.contains('is-compact'),
  ).toBe(true)
})

it('updates navigation active state and shows honest empty views', async () => {
  await mount()
  await click('Activity')
  expect(button('Activity').getAttribute('aria-current')).toBe('page')
  expect(button('Global View').hasAttribute('aria-current')).toBe(false)
  expect(container.querySelector('h1')?.textContent).toBe('Activity')
  expect(container.textContent).toContain('No activity sources connected')
  await click('Timeline')
  expect(container.querySelector('h1')?.textContent).toBe('Timeline')
  await click('Bookmarks')
  expect(container.textContent).toContain('Nothing has been saved')
})

it('opens and closes the reusable inspector', async () => {
  await mount()
  await click('Open inspector')
  expect(
    container.querySelector('[aria-label="Object inspector"]'),
  ).not.toBeNull()
  expect(container.textContent).toContain('Nothing selected')
  await click('Close inspector')
  expect(container.querySelector('[aria-label="Object inspector"]')).toBeNull()
})

it('opens search via keyboard, accepts and clears input, then restores focus', async () => {
  await mount()
  button('Open global search').focus()
  await act(async () =>
    window.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'k', ctrlKey: true }),
    ),
  )
  const input = container.querySelector<HTMLInputElement>(
    'input[type="search"]',
  )!
  expect(document.activeElement).toBe(input)
  await act(async () => {
    Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      'value',
    )!.set!.call(input, 'London')
    input.dispatchEvent(new Event('input', { bubbles: true }))
  })
  expect(container.textContent).toContain('offline navigation')
  await click('Clear search')
  expect(input.value).toBe('')
  await cancel()
  expect(container.querySelector('dialog')).toBeNull()
  expect(document.activeElement).toBe(button('Open global search'))
})

it('exposes all four active layer controls', async () => {
  await mount()
  await click('Manage layers')
  expect(
    container.querySelector('.dialog-body')?.getAttribute('tabindex'),
  ).toBe('0')
  const switches = Array.from(
    container.querySelectorAll<HTMLInputElement>(
      '.layer-summary [role="switch"]',
    ),
  )
  expect(switches).toHaveLength(4)
  expect(switches.every((input) => !input.disabled)).toBe(true)
  expect(container.textContent).toContain('Enabled layers load automatically')
})

it('loads supported preferences and applies settings and reset', async () => {
  localStorage.setItem(
    preferenceKey,
    JSON.stringify({
      sidebar: 'compact',
      motion: 'reduce',
      density: 'compact',
    }),
  )
  await mount()
  expect(
    container.querySelector('.app-shell')?.getAttribute('data-motion'),
  ).toBe('reduce')
  await click('Settings')
  await select('imagery-preference', 'osm')
  expect(JSON.parse(localStorage.getItem(preferenceKey)!).imagery).toBe('osm')
  await select('density-preference', 'comfortable')
  expect(JSON.parse(localStorage.getItem(preferenceKey)!).density).toBe(
    'comfortable',
  )
  await select('sidebar-preference', 'expanded')
  expect(
    container
      .querySelector('.sidebar-content')
      ?.classList.contains('is-compact'),
  ).toBe(false)
  await click('Reset preferences')
  expect(JSON.parse(localStorage.getItem(preferenceKey)!)).toEqual({
    imagery: 'blue-marble',
    sidebar: 'auto',
    motion: 'system',
    density: 'comfortable',
  })
})

it('handles malformed stored JSON and unavailable storage without crashing', async () => {
  localStorage.setItem(preferenceKey, '{broken')
  await mount()
  await click('Settings')
  expect(container.textContent).toContain('storage is unavailable or invalid')
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
    throw new DOMException('Blocked')
  })
  await select('motion-preference', 'reduce')
  expect(
    container.querySelector('.app-shell')?.getAttribute('data-motion'),
  ).toBe('reduce')
  expect(container.textContent).toContain('Preferences work for this session')
})

it('survives storage read failures', async () => {
  vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
    throw new DOMException('Blocked')
  })
  await mount()
  expect(container.querySelector('h1')?.textContent).toBe('Global View')
})

it('reports a connected backend and supports explicit rechecks', async () => {
  await mount()
  expect(container.textContent).toContain('Backend connected')
  expect(fetch).toHaveBeenCalledTimes(1)
  await click('Check backend connection')
  expect(fetch).toHaveBeenCalledTimes(2)
})

it('remains usable after a backend failure and can recover', async () => {
  vi.mocked(fetch).mockRejectedValueOnce(new TypeError('Offline'))
  await mount()
  expect(container.textContent).toContain('Backend disconnected')
  await click('Settings')
  expect(container.querySelector('dialog[open]')).not.toBeNull()
  await cancel()
  await click('Check backend connection')
  expect(container.textContent).toContain('Backend connected')
})

it('reports checking then timeout and cancels requests on unmount', async () => {
  vi.useFakeTimers()
  const signals: AbortSignal[] = []
  vi.mocked(fetch).mockImplementation(
    (_url, options) =>
      new Promise((_resolve, reject) => {
        const signal = options!.signal!
        signals.push(signal)
        signal.addEventListener('abort', () =>
          reject(new DOMException('Aborted', 'AbortError')),
        )
      }),
  )
  try {
    await mount()
    expect(container.textContent).toContain('Checking backend')
    await act(async () => {
      await vi.advanceTimersByTimeAsync(5000)
    })
    expect(container.textContent).toContain('Backend disconnected')
    expect(
      container
        .querySelector('.backend-status [role="status"]')
        ?.getAttribute('title'),
    ).toContain('timed out')
    await click('Check backend connection')
    await act(async () => root.render(null))
    expect(signals.every((signal) => signal.aborted)).toBe(true)
    expect(vi.getTimerCount()).toBe(0)
  } finally {
    vi.useRealTimers()
  }
})

it('uses modal navigation and inspector on a narrow screen', async () => {
  vi.mocked(window.matchMedia).mockImplementation(
    (query) =>
      ({
        matches: false,
        media: query,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      }) as unknown as MediaQueryList,
  )
  await mount()
  expect(container.querySelector('.sidebar')).toBeNull()
  await click('Open navigation')
  expect(container.querySelector('dialog[open] h2')?.textContent).toBe(
    'Navigation',
  )
  await click('Activity')
  expect(container.querySelector('dialog')).toBeNull()
  await click('Open inspector')
  expect(container.querySelector('dialog[open] h2')?.textContent).toBe(
    'Inspector',
  )
  await cancel()
})

it('renders reusable inspector and search loading/error states without invented data', async () => {
  await mount(<InspectorContent state={{ kind: 'loading' }} />)
  expect(container.querySelector('[role="status"]')?.textContent).toContain(
    'Loading selection',
  )
  await mount(
    <InspectorContent
      state={{ kind: 'error', message: 'Source unavailable.' }}
    />,
  )
  expect(container.querySelector('[role="alert"]')?.textContent).toContain(
    'Source unavailable',
  )
  await mount(<SearchPanel state={{ kind: 'loading' }} />)
  expect(container.querySelector('[role="status"]')?.textContent).toContain(
    'Searching',
  )
  await mount(
    <SearchPanel state={{ kind: 'error', message: 'Provider unavailable.' }} />,
  )
  expect(container.querySelector('[role="alert"]')?.textContent).toContain(
    'Provider unavailable',
  )
})

it('ignores old vessel preferences and keeps four active layers and HD eligibility', async () => {
  localStorage.setItem('atlas.layer.maritime.v1', 'true')
  localStorage.setItem(
    preferenceKey,
    JSON.stringify({
      imagery: 'ion',
      sidebar: 'compact',
      motion: 'reduce',
      density: 'comfortable',
    }),
  )
  const imagery = vi.fn()
  vi.mocked(createGlobe).mockImplementationOnce(async (_host, options) => {
    options.onStatus({ kind: 'ready' })
    return { command: vi.fn(), destroy: vi.fn(), imagery }
  })
  await mount()
  expect(imagery).toHaveBeenLastCalledWith('ion')
  await click('Manage layers')
  expect(container.querySelectorAll('.layer-summary-row')).toHaveLength(4)
  expect(container.querySelector('.layer-panel')?.textContent).not.toMatch(
    /ship|vessel|maritime|AIS|MMSI/i,
  )
  expect(container.querySelector('.layer-list')).toBeNull()
  const toggle = container.querySelector<HTMLInputElement>(
    '[aria-label="Enable Aircraft"]',
  )!
  await act(async () => toggle.click())
  expect(imagery).toHaveBeenLastCalledWith('sentinel')
  await act(async () => toggle.click())
  expect(imagery).toHaveBeenLastCalledWith('ion')
  expect(
    vi
      .mocked(fetch)
      .mock.calls.every(([url]) => !String(url).includes('/maritime')),
  ).toBe(true)
  expect(container.querySelector('.feed-status')?.textContent).not.toMatch(
    /ship|vessel|maritime/i,
  )
})

it('starts with a compact rail and collapsed Inspector, and opens analytics without replacing the viewer', async () => {
  await mount()
  expect(container.querySelector('.inspector')).toBeNull()
  const viewer = container.querySelector('.cesium-host')
  expect(
    container
      .querySelector('.sidebar-content')
      ?.classList.contains('is-compact'),
  ).toBe(true)
  await click('Analytics')
  expect(container.querySelector('dialog')?.textContent).toContain(
    'Regional intelligence',
  )
  await cancel()
  expect(container.querySelector('.cesium-host')).toBe(viewer)
  await click('Manage layers')
  expect(container.querySelector('.floating-dialog')).not.toBeNull()
  expect(
    container.querySelector('.layer-panel details')?.hasAttribute('open'),
  ).toBe(false)
  expect(
    container.querySelectorAll('.layer-summary [role="switch"]'),
  ).toHaveLength(4)
  expect(container.querySelector('.cesium-host')).toBe(viewer)
  await act(async () =>
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })),
  )
  expect(container.querySelector('dialog')).toBeNull()
})
