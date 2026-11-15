// @vitest-environment jsdom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { expect, it, vi } from 'vitest'
import '../../test/setup'
import { SearchPanel } from './SearchPanel'
import { readLocations, saveLocations } from './locations'
import { objectResult } from './investigation'
import { aircraftFixture } from '../intelligence/aircraftFixture'

it('switches from a pending geographic request to local intelligence, ignores late results, and supports keyboard selection', async () => {
  let signal: AbortSignal | undefined
  let finish: (value: Response) => void = () => {}
  vi.mocked(fetch).mockImplementation((_url, options) => {
    signal = options?.signal ?? undefined
    return new Promise((resolve) => {
      finish = resolve
    })
  })
  const host = document.createElement('div')
  document.body.append(host)
  const root = createRoot(host)
  const select = vi.fn()
  const rows = [
    objectResult(aircraftFixture, true, false, true, true),
    objectResult({ ...aircraftFixture, id: 'other' }, true, false, true, true),
  ]
  const enter = async (value: string) => {
    await act(async () => {
      const input = host.querySelector('input')!
      Object.getOwnPropertyDescriptor(
        HTMLInputElement.prototype,
        'value',
      )!.set!.call(input, value)
      input.dispatchEvent(new Event('input', { bubbles: true }))
    })
    await act(async () =>
      host
        .querySelector('form')!
        .dispatchEvent(
          new Event('submit', { bubbles: true, cancelable: true }),
        ),
    )
  }
  try {
    await act(async () =>
      root.render(<SearchPanel intelligence={rows} onResultSelect={select} />),
    )
    await enter('Tokyo')
    await act(async () => {
      host.querySelector('select')!.value = 'intelligence'
      host
        .querySelector('select')!
        .dispatchEvent(new Event('change', { bubbles: true }))
    })
    expect(signal?.aborted).toBe(true)
    await act(async () =>
      finish({
        ok: true,
        json: async () => ({
          results: [{ name: 'Late Tokyo', latitude: 1, longitude: 1 }],
        }),
      } as Response),
    )
    await enter('demo101')
    const buttons = host.querySelectorAll<HTMLButtonElement>('.location-result')
    expect(buttons).toHaveLength(2)
    expect(host.textContent).not.toContain('Late Tokyo')
    expect(host.textContent).toContain('DEMO synthetic')
    await act(async () => {
      buttons[0].focus()
      buttons[0].dispatchEvent(
        new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }),
      )
    })
    expect(document.activeElement).toBe(buttons[1])
    await act(async () => buttons[1].click())
    expect(select).toHaveBeenCalledWith(rows[1])
    expect(fetch).toHaveBeenCalledTimes(1)
  } finally {
    await act(async () => root.unmount())
    host.remove()
  }
})

it('submits coordinates without contacting the provider and selects a result', async () => {
  const element = document.createElement('div')
  document.body.append(element)
  const root = createRoot(element)
  const onSelect = vi.fn()
  try {
    await act(async () => root.render(<SearchPanel onSelect={onSelect} />))
    const input = element.querySelector('input')!
    await act(async () => {
      Object.getOwnPropertyDescriptor(
        HTMLInputElement.prototype,
        'value',
      )!.set!.call(input, '-33.8688, 151.2093')
      input.dispatchEvent(new Event('input', { bubbles: true }))
      element
        .querySelector('form')!
        .dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
    })
    await act(async () =>
      element.querySelector<HTMLButtonElement>('.location-result')!.click(),
    )
    expect(onSelect).toHaveBeenCalledWith(
      expect.objectContaining({ latitude: -33.8688, longitude: 151.2093 }),
    )
    expect(fetch).not.toHaveBeenCalled()
  } finally {
    await act(async () => root.unmount())
    element.remove()
  }
})

it('cancels an in-flight place request when the user cancels', async () => {
  let signal: AbortSignal | undefined
  vi.mocked(fetch).mockImplementation(
    (_url, options) =>
      new Promise((_resolve, reject) => {
        signal = options?.signal ?? undefined
        signal?.addEventListener('abort', () =>
          reject(new DOMException('Aborted', 'AbortError')),
        )
      }),
  )
  const element = document.createElement('div')
  document.body.append(element)
  const root = createRoot(element)
  try {
    await act(async () => root.render(<SearchPanel />))
    const input = element.querySelector('input')!
    await act(async () => {
      Object.getOwnPropertyDescriptor(
        HTMLInputElement.prototype,
        'value',
      )!.set!.call(input, 'Tokyo')
      input.dispatchEvent(new Event('input', { bubbles: true }))
      element
        .querySelector('form')!
        .dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
    })
    await act(async () =>
      Array.from(element.querySelectorAll('button'))
        .find((button) => button.textContent === 'Cancel search')!
        .click(),
    )
    expect(signal?.aborted).toBe(true)
    expect(element.textContent).toContain('Find a location')
  } finally {
    await act(async () => root.unmount())
    element.remove()
  }
})

it('validates corrupt local storage and persists saved locations safely', () => {
  localStorage.setItem('locations-test', '{bad')
  expect(readLocations('locations-test')).toEqual([])
  expect(
    saveLocations('locations-test', [
      { name: 'Test', latitude: 1, longitude: 2 },
    ]),
  ).toBe(true)
  expect(readLocations('locations-test')).toEqual([
    { name: 'Test', latitude: 1, longitude: 2 },
  ])
})
