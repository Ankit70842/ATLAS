// @vitest-environment jsdom
import { act, type ReactNode } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import '../test/setup'
import App from '../App'
import { preferenceKey } from '../lib/preferences'
import { InspectorContent } from '../features/inspector/Inspector'
import { SearchPanel } from '../features/search/SearchPanel'

let container: HTMLDivElement
let root: Root
beforeEach(() => {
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

it('expands and collapses navigation and persists the preference', async () => {
  await mount()
  await click('Collapse sidebar')
  expect(
    container
      .querySelector('.sidebar-content')
      ?.classList.contains('is-compact'),
  ).toBe(true)
  expect(JSON.parse(localStorage.getItem(preferenceKey)!)).toMatchObject({
    sidebar: 'compact',
  })
  await click('Expand sidebar')
  expect(
    container
      .querySelector('.sidebar-content')
      ?.classList.contains('is-compact'),
  ).toBe(false)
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

it('keeps future layers and filters visibly disabled', async () => {
  await mount()
  expect(button('Aviation layer controls').disabled).toBe(false)
  expect(button('Satellites layer controls').disabled).toBe(false)
  expect(button('Maritime layer controls').disabled).toBe(false)
  expect(button('Weather layer controls').disabled).toBe(false)
  await click('Manage layers')
  expect(
    container.querySelector('.dialog-body')?.getAttribute('tabindex'),
  ).toBe('0')
  const switches = Array.from(
    container.querySelectorAll<HTMLInputElement>('[role="switch"]'),
  )
  expect(switches).toHaveLength(5)
  expect(
    switches.filter((input) => input.disabled && !input.checked),
  ).toHaveLength(1)
  expect(
    switches.find((input) => input.disabled)?.getAttribute('aria-label'),
  ).toBe('Show earthquakes layer')
  expect(container.textContent).toContain(
    'Other intelligence layers remain unavailable',
  )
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
  await click('Open settings')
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
    sidebar: 'auto',
    motion: 'system',
    density: 'comfortable',
  })
})

it('handles malformed stored JSON and unavailable storage without crashing', async () => {
  localStorage.setItem(preferenceKey, '{broken')
  await mount()
  await click('Open settings')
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
  await click('Open settings')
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
      container.querySelector('[role="status"]')?.getAttribute('title'),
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

it('reports an enabled maritime layer in global feed badges when aircraft is disabled', async () => {
  await mount()
  await click('Maritime layer controls')
  const toggle = container.querySelector<HTMLInputElement>(
    '[aria-label="Maritime layer"] input[role="switch"]',
  )!
  await act(async () => toggle.click())
  expect(container.querySelector('.feed-badge')?.textContent).toContain(
    'Maritime layer enabled',
  )
  expect(container.querySelector('.feed-status')?.textContent).toContain(
    'Maritime layer enabled',
  )
  expect(container.querySelector('.tool-hint')?.textContent).toContain(
    '0 vessels',
  )
  await act(async () => toggle.click())
  expect(container.querySelector('.feed-status')?.textContent).toContain(
    'Feeds not connected',
  )
})
