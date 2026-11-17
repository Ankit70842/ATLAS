// @vitest-environment jsdom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { expect, it, vi } from 'vitest'
import '../../test/setup'
import { DataModeContext } from './DataModeContext'
import { useLiveLoading } from './useLiveLoading'

it('waits a full interval after request completion and never rearms after unmount', async () => {
  vi.useFakeTimers()
  const host = document.createElement('div'),
    root = createRoot(host)
  let finish: (() => void) | undefined
  const load = vi.fn(
    () =>
      new Promise<void>((resolve) => {
        finish = resolve
      }),
  )
  function Probe() {
    useLiveLoading(true, false, load, vi.fn(), 180000, true)
    return null
  }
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
          <Probe />
        </DataModeContext.Provider>,
      ),
    )
    await act(async () => vi.advanceTimersByTimeAsync(0))
    expect(load).toHaveBeenCalledTimes(1)
    await act(async () => vi.advanceTimersByTimeAsync(10000))
    await act(async () => {
      finish!()
    })
    await act(async () => vi.advanceTimersByTimeAsync(170000))
    expect(load).toHaveBeenCalledTimes(1)
    await act(async () => vi.advanceTimersByTimeAsync(10000))
    expect(load).toHaveBeenCalledTimes(2)
    await act(async () => root.unmount())
    await act(async () => {
      finish!()
    })
    await act(async () => vi.advanceTimersByTimeAsync(360000))
    expect(load).toHaveBeenCalledTimes(2)
  } finally {
    vi.useRealTimers()
  }
})
