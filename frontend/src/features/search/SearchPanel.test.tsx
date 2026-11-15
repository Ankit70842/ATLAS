// @vitest-environment jsdom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { expect, it, vi } from 'vitest'
import '../../test/setup'
import { SearchPanel } from './SearchPanel'
import { readLocations, saveLocations } from './locations'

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
