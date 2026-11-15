// @vitest-environment jsdom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { expect, it, vi } from 'vitest'
import '../../test/setup'
import { SourceStatusView } from './SourceStatusView'
import { intelligenceRequest, type Snapshot } from './api'

const snapshot = (status = 'ready', stale = false) => ({
  objects: [],
  source: {
    id: 'demo-fixture',
    demo: true,
    status,
    error: null,
    rejected_records: 0,
  },
  stale,
  total: 0,
  last_success_at: '2026-01-01T00:00:00Z',
  expires_at: '2099-01-01T00:00:00Z',
})

it.each([
  ['ready', false, 'Fresh snapshot'],
  ['ready', true, 'Stale data'],
  ['error', true, 'Provider error'],
  ['unconfigured', false, 'No data provider enabled.'],
])('labels %s and stale=%s honestly', async (status, stale, label) => {
  vi.mocked(fetch).mockResolvedValue({
    ok: true,
    json: async () => snapshot(status, stale),
  } as Response)
  const host = document.createElement('div')
  const root = createRoot(host)
  try {
    await act(async () => root.render(<SourceStatusView />))
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 10))
    })
    expect(host.textContent).toContain(label)
    expect(host.textContent).toContain('No live provider configured.')
    if (status !== 'unconfigured') {
      expect(host.textContent).toContain('Fixture/demo data')
      expect(host.textContent).toContain('Empty snapshot.')
    }
  } finally {
    await act(async () => root.unmount())
  }
})

it('loads and cancels on unmount', async () => {
  let signal: AbortSignal | undefined
  vi.mocked(fetch).mockImplementation((_url, options) => {
    signal = options?.signal ?? undefined
    return new Promise(() => {})
  })
  const host = document.createElement('div')
  const root = createRoot(host)
  await act(async () => root.render(<SourceStatusView />))
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 10))
  })
  expect(host.textContent).toContain('Loading source status')
  await act(async () => root.unmount())
  expect(signal?.aborted).toBe(true)
})

it('reports unavailable API without leaking errors', async () => {
  vi.mocked(fetch).mockRejectedValue(new Error('secret'))
  const host = document.createElement('div')
  const root = createRoot(host)
  try {
    await act(async () => root.render(<SourceStatusView />))
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 10))
    })
    expect(host.textContent).toContain('Source status unavailable')
    expect(host.textContent).not.toContain('secret')
  } finally {
    await act(async () => root.unmount())
  }
})

it('handles typed responses, cooldowns and malformed bodies', async () => {
  const signal = new AbortController().signal
  vi.mocked(fetch).mockResolvedValue({
    ok: true,
    json: async () => snapshot(),
  } as Response)
  const result: Snapshot = await intelligenceRequest(signal)
  expect(result.source.demo).toBe(true)
  vi.mocked(fetch).mockResolvedValue({ ok: false, status: 429 } as Response)
  await expect(intelligenceRequest(signal, true)).rejects.toThrow('cooldown')
  vi.mocked(fetch).mockResolvedValue({
    ok: true,
    json: async () => ({}),
  } as Response)
  await expect(intelligenceRequest(signal)).rejects.toThrow('Invalid')
})

it('keeps the refresh action focusable and blocks duplicate activation while loading', async () => {
  vi.mocked(fetch).mockResolvedValue({
    ok: true,
    json: async () => snapshot(),
  } as Response)
  const host = document.createElement('div')
  document.body.append(host)
  const root = createRoot(host)
  try {
    await act(async () => root.render(<SourceStatusView />))
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 10))
    })
    vi.mocked(fetch).mockImplementation(() => new Promise(() => {}))
    const button = Array.from(host.querySelectorAll('button')).find(
      (item) => item.textContent === 'Refresh demonstration',
    )!
    button.focus()
    await act(async () => button.click())
    expect(document.activeElement).toBe(button)
    expect(button.disabled).toBe(false)
    expect(button.getAttribute('aria-disabled')).toBe('true')
    await act(async () => button.click())
    expect(fetch).toHaveBeenCalledTimes(2)
  } finally {
    await act(async () => root.unmount())
    host.remove()
  }
})
