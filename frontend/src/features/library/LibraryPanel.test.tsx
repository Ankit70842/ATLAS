// @vitest-environment jsdom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { expect, it, vi } from 'vitest'
import '../../test/setup'
import { LibraryPanel } from './LibraryPanel'
import { TimelineContext } from '../timeline/useTimeline'
import { StorageControls } from './StorageControls'
import { aircraftFixture } from '../intelligence/aircraftFixture'
const object = {
  ...aircraftFixture,
  id: 'abc123',
  source: 'adsblol',
  aircraft: { ...aircraftFixture.aircraft!, icao24: 'abc123' },
}
const record = {
  record_id: 1,
  kind: 'observation',
  object,
  ingested_at: '2026-01-01T00:00:02Z',
  fresh_until: '2026-01-01T00:01:00Z',
  attribution: 'adsb.lol contributors - ODbL 1.0',
  saved: true,
}
const status = {
  hours: 24,
  records: 1,
  elements: 0,
  bytes: 4096,
  max_bytes: 67108864,
  max_records: 20000,
  path: 'LocalAppData/ATLAS/library/tracking.sqlite3',
  policy: 'OpenSky retention disabled',
}
it('labels unavailable saved objects honestly and restores bounded historical data without requesting providers', async () => {
  const history = {
    observations: [record],
    start: object.observed_at,
    end: object.observed_at,
    archive: true,
    demo: false,
  }
  vi.mocked(fetch).mockImplementation(
    async (url) =>
      ({
        ok: true,
        json: async () =>
          String(url).includes('/watchlists')
            ? [
                {
                  id: 'list1',
                  title: 'Saved flights',
                  entries: [
                    {
                      category: 'aircraft',
                      source: 'adsblol',
                      object_id: 'abc123',
                      last_known: record,
                    },
                  ],
                },
              ]
            : String(url).includes('/investigations')
              ? []
              : String(url).includes('/records')
                ? [record]
                : String(url).includes('/history')
                  ? history
                  : status,
      }) as Response,
  )
  const host = document.createElement('div'),
    root = createRoot(host),
    restore = vi.fn(),
    onObject = vi.fn()
  try {
    await act(async () =>
      root.render(
        <TimelineContext.Provider
          value={{ clock: { mode: 'live' }, restore } as never}
        >
          <LibraryPanel selected={null} region={null} onObject={onObject} />
        </TimelineContext.Provider>,
      ),
    )
    expect(host.textContent).toContain(
      'Not currently available; saved information is historical.',
    )
    expect(
      [...host.querySelectorAll('button')].find(
        (b) => b.textContent === 'Open current Inspector',
      )!.disabled,
    ).toBe(true)
    await act(async () =>
      [...host.querySelectorAll('button')]
        .find((b) => b.textContent === 'View saved history')!
        .click(),
    )
    expect(host.textContent).toContain('Recorded observation')
    expect(host.textContent).toContain('ODbL 1.0')
    await act(async () =>
      [...host.querySelectorAll('button')]
        .find((b) => b.textContent === 'Review on timeline')!
        .click(),
    )
    expect(restore).toHaveBeenCalledWith(history)
    expect(onObject).toHaveBeenCalledWith(object, true)
    expect(
      vi
        .mocked(fetch)
        .mock.calls.every(([url]) =>
          String(url).startsWith('/api/v1/library/'),
        ),
    ).toBe(true)
  } finally {
    await act(async () => root.unmount())
  }
})
it('preserves notes and shows a failed write rather than claiming an investigation was saved', async () => {
  vi.mocked(fetch).mockImplementation(
    async (url, init) =>
      ({
        ok: init?.method !== 'POST',
        json: async () =>
          init?.method === 'POST'
            ? { detail: 'disk full' }
            : String(url).includes('/records')
              ? []
              : String(url).includes('/status')
                ? status
                : [],
      }) as Response,
  )
  const host = document.createElement('div'),
    root = createRoot(host)
  try {
    await act(async () =>
      root.render(
        <LibraryPanel selected={null} region={null} onObject={vi.fn()} />,
      ),
    )
    await act(async () =>
      [...host.querySelectorAll('button')]
        .find((b) => b.textContent === 'Investigations')!
        .click(),
    )
    const title = host.querySelector('input')!,
      note = host.querySelectorAll('textarea')[1]!
    await act(async () => {
      const set = Object.getOwnPropertyDescriptor(
        HTMLInputElement.prototype,
        'value',
      )!.set!
      set.call(title, 'Case')
      title.dispatchEvent(new Event('input', { bubbles: true }))
      Object.getOwnPropertyDescriptor(
        HTMLTextAreaElement.prototype,
        'value',
      )!.set!.call(note, 'Keep these notes')
      note.dispatchEvent(new Event('input', { bubbles: true }))
    })
    await act(async () =>
      host
        .querySelector('form')!
        .dispatchEvent(
          new Event('submit', { bubbles: true, cancelable: true }),
        ),
    )
    expect(host.textContent).toContain('disk full')
    expect(note.value).toBe('Keep these notes')
  } finally {
    await act(async () => root.unmount())
  }
})
it('clears retained history only after explicit confirmation and announces invalidation', async () => {
  vi.mocked(fetch).mockResolvedValue({
    ok: true,
    json: async () => status,
  } as Response)
  const host = document.createElement('div'),
    root = createRoot(host),
    listener = vi.fn()
  window.addEventListener('atlas-library-cleared', listener)
  try {
    await act(async () => root.render(<StorageControls />))
    await act(async () =>
      [...host.querySelectorAll('button')]
        .find((b) => b.textContent === 'Clear History')!
        .click(),
    )
    expect(fetch).toHaveBeenCalledTimes(1)
    await act(async () =>
      [...host.querySelectorAll('button')]
        .find((b) => b.textContent === 'Delete retained history')!
        .click(),
    )
    expect(listener).toHaveBeenCalledOnce()
    expect(vi.mocked(fetch).mock.calls.at(-1)![1]?.method).toBe('DELETE')
  } finally {
    window.removeEventListener('atlas-library-cleared', listener)
    await act(async () => root.unmount())
  }
})
