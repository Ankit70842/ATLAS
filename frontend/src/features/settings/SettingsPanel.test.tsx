// @vitest-environment jsdom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { expect, it, vi } from 'vitest'
import '../../test/setup'
import { SettingsPanel } from './SettingsPanel'
import { defaults } from '../../lib/preferences'

it('saves through the local credential boundary, clears the input and never writes browser credentials', async () => {
  const host = document.createElement('div')
  const root = createRoot(host)
  const onIonToken = vi.fn(),
    onChange = vi.fn()
  const write = vi.spyOn(Storage.prototype, 'setItem')
  try {
    await act(async () =>
      root.render(
        <SettingsPanel
          preferences={defaults}
          storageAvailable
          onChange={onChange}
          onReset={vi.fn()}
          onIonToken={onIonToken}
        />,
      ),
    )
    expect(
      host.querySelector<HTMLOptionElement>('option[value="ion"]')?.disabled,
    ).toBe(true)
    const input = host.querySelector<HTMLInputElement>('#ion-session-token')!
    expect(input.type).toBe('password')
    await act(async () => {
      Object.getOwnPropertyDescriptor(
        HTMLInputElement.prototype,
        'value',
      )!.set!.call(input, ' public-test-token ')
      input.dispatchEvent(new Event('input', { bubbles: true }))
    })
    await act(async () =>
      host
        .querySelector('form')!
        .dispatchEvent(
          new Event('submit', { bubbles: true, cancelable: true }),
        ),
    )
    expect(onIonToken).toHaveBeenCalledWith('public-test-token')
    expect(onChange).toHaveBeenCalledWith({ ...defaults, imagery: 'ion' })
    expect(input.value).toBe('')
    expect(write).not.toHaveBeenCalled()
    await act(async () =>
      root.render(
        <SettingsPanel
          preferences={defaults}
          ionConfigured
          storageAvailable
          onChange={onChange}
          onReset={vi.fn()}
          onIonToken={onIonToken}
        />,
      ),
    )
    expect(
      host.querySelector<HTMLOptionElement>('option[value="ion"]')?.disabled,
    ).toBe(false)
    await act(async () =>
      [...host.querySelectorAll('button')]
        .find((b) => b.textContent === 'Forget token')!
        .click(),
    )
    expect(onIonToken).toHaveBeenLastCalledWith('')
  } finally {
    await act(async () => root.unmount())
  }
})
