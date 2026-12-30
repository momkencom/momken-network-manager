import { describe, expect, it } from 'vitest'
import { formatDeviceStatus } from './status'

describe('formatDeviceStatus', () => {
  it('translates known device states', () => { expect(formatDeviceStatus('online')).toBe('متصل') })
  it('keeps unknown vendor states visible instead of hiding them', () => { expect(formatDeviceStatus('maintenance')).toBe('maintenance') })
})
