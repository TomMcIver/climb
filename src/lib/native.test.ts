import { afterEach, describe, expect, it, vi } from 'vitest'
import { healthAccessLabel, nativeBridge } from './native'

afterEach(() => vi.unstubAllGlobals())

function usePhone(reply: unknown) {
  const requests: unknown[] = []
  const climbDepth = { postMessage: async (body: unknown) => { requests.push(body); return reply } }
  vi.stubGlobal('window', { webkit: { messageHandlers: { climbDepth } } })
  return requests
}

describe('iPhone camera boundary', () => {
  it('exposes no camera action in a browser and treats cancellation as a normal outcome', async () => {
    vi.stubGlobal('window', {})
    expect(nativeBridge()).toBeNull()
    const requests = usePhone(null)
    const bridge = nativeBridge()
    expect(bridge?.lidarAvailable).toBe(true)
    expect(await bridge?.captureMealDepth?.()).toBeNull()
    expect(await bridge?.captureBodyDepth?.('full', 178)).toBeNull()
    expect(requests).toEqual([{ mode: 'meal' }, { mode: 'full', heightCm: 178 }])
  })

  it('rejects a partial native frame before attempting to display it', async () => {
    usePhone({ image: 'https://example.invalid', width: 32, height: 32 })
    await expect(nativeBridge()?.captureMealDepth?.()).rejects.toThrow(/incomplete/i)
  })

  it('keeps LiDAR available alongside optional Health reads and rejects invalid weights', async () => {
    const at = '2026-12-31T06:00:00Z'
    const day = '2026-12-31'
    const payload = {
      importedAt: at, latestWeight: { kg: 80, at, day },
      days: [{ day, steps: 123, activeKcal: null }], workouts: [],
    }
    const read = vi.fn().mockResolvedValue(payload)
    vi.stubGlobal('window', { webkit: { messageHandlers: {
      climbDepth: { postMessage: async () => null }, climbHealth: { postMessage: read },
    } } })
    const bridge = nativeBridge()
    expect(healthAccessLabel()).toBe('Live Apple Health')
    expect(read).not.toHaveBeenCalled()
    expect(await bridge?.captureMealDepth?.()).toBeNull()
    expect(await bridge?.readHealth?.()).toEqual({ ...payload, source: 'native', recordCount: 2 })
    expect(read).toHaveBeenCalledWith({ mode: 'snapshot' })
    payload.latestWeight.kg = -1
    await expect(bridge?.readHealth?.()).rejects.toThrow(/incomplete/i)
    read.mockResolvedValue({ importedAt: at, latestWeight: null, days: [], workouts: [] })
    await expect(bridge?.readHealth?.()).rejects.toThrow(/no readable/i)
  })
})
