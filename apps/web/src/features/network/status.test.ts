import { describe, expect, it } from 'vitest'
import { formatDeviceStatus } from './status'

describe('formatDeviceStatus', () => {
  it('translates known device states', () => { expect(formatDeviceStatus('online')).toBe('متصل') })
  it('translates connector liveness and certificate lifecycle states', () => {
    expect(formatDeviceStatus('offline')).toBe('غير متصل')
    expect(formatDeviceStatus('expired')).toBe('شهادة منتهية')
    expect(formatDeviceStatus('revoked')).toBe('ملغى')
  })
  it('keeps unknown vendor states visible instead of hiding them', () => { expect(formatDeviceStatus('maintenance')).toBe('maintenance') })
})
