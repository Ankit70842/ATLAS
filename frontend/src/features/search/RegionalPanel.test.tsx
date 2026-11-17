// @vitest-environment jsdom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { expect, it, vi } from 'vitest'
import '../../test/setup'
import { RegionalPanel } from './RegionalPanel'
import { aircraftFixture } from '../intelligence/aircraftFixture'
import { objectResult } from './investigation'
import type { Region } from './investigation'

it('reports coverage, scopes visible/filtered counts, validates manual bounds and exports the analyzed set', async () => {
  const host = document.createElement('div')
  document.body.append(host)
  const root = createRoot(host)
  const region: Region = { south: -90, north: 90, west: -180, east: 180 }
  const a = objectResult(aircraftFixture, true, false, true, true)
  const rows = [
    a,
    { ...a, id: 'hidden', visible: false },
    { ...a, id: 'filtered', visible: false, filtered: false },
  ]
  const layers = (['aircraft', 'satellite', 'seismic', 'weather'] as const).map(
    (category) => ({
      category,
      enabled: true,
      source: 'demo-fixture',
      demo: true,
      status: 'ready',
      stale: false,
      coverage: 'Bounded fixture coverage',
    }),
  )
  const onRegion = vi.fn(),
    onSelect = vi.fn(),
    draw = vi.fn(),
    focus = vi.fn()
  const create = vi.fn().mockReturnValue('blob:fixture'),
    revoke = vi.fn()
  vi.stubGlobal(
    'URL',
    Object.assign(URL, { createObjectURL: create, revokeObjectURL: revoke }),
  )
  const anchor = vi
    .spyOn(HTMLAnchorElement.prototype, 'click')
    .mockImplementation(() => {})
  const render = async (source = 'demo-fixture') =>
    act(async () =>
      root.render(
        <RegionalPanel
          region={region}
          onRegion={onRegion}
          onSelect={onSelect}
          onDraw={draw}
          onFocus={focus}
          data={{ rows: rows.map((r) => ({ ...r, source })), layers }}
        />,
      ),
    )
  const button = (text: string) =>
    Array.from(host.querySelectorAll<HTMLButtonElement>('button')).find(
      (b) => b.textContent === text,
    )!
  try {
    await render()
    expect(host.textContent).toContain(
      'Total available 3 · Matching filters 2 · Visible 1',
    )
    expect(
      host.querySelector('[aria-label="weather regional summary"]')
        ?.textContent,
    ).toContain('Unavailable regional coverage')
    expect(host.querySelectorAll('.location-result')).toHaveLength(1)
    await act(async () =>
      host.querySelector<HTMLInputElement>('input[type="checkbox"]')!.click(),
    )
    expect(host.querySelectorAll('.location-result')).toHaveLength(2)
    await act(async () =>
      host.querySelector<HTMLButtonElement>('.location-result')!.click(),
    )
    expect(onSelect).toHaveBeenCalledWith(expect.objectContaining({ id: a.id }))
    await act(async () => button('Export CSV').click())
    expect(create).toHaveBeenCalledOnce()
    expect(revoke).toHaveBeenCalledWith('blob:fixture')
    expect(anchor).toHaveBeenCalledOnce()
    expect(host.textContent).toContain('Exported 2 available records as CSV')
    const fields = host.querySelectorAll<HTMLInputElement>(
      'input[type="number"]',
    )
    await act(async () => {
      Object.getOwnPropertyDescriptor(
        HTMLInputElement.prototype,
        'value',
      )!.set!.call(fields[0], '90')
      fields[0].dispatchEvent(new Event('input', { bubbles: true }))
    })
    await act(async () =>
      host
        .querySelector('form')!
        .dispatchEvent(
          new Event('submit', { bubbles: true, cancelable: true }),
        ),
    )
    expect(host.querySelector('[role="alert"]')?.textContent).toContain(
      'Latitude bounds must be ordered',
    )
    expect(onRegion).not.toHaveBeenCalled()
    await act(async () => button('Clear region').click())
    expect(onRegion).toHaveBeenCalledWith(null)
    await render('aishub')
    expect(button('Export CSV').disabled).toBe(true)
    expect(host.textContent).toContain('restricted or unreviewed')
    await act(async () => button('Select rectangle on globe').click())
    expect(draw).toHaveBeenCalledOnce()
  } finally {
    await act(async () => root.unmount())
    host.remove()
  }
})
