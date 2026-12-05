import { describe, expect, it } from 'vitest'
import { displayPeriod, money, percentage, shiftDay } from './format'

describe('Overview formatting', () => {
  it('converts inclusive date filters across month and year boundaries', () => {
    expect(shiftDay('2024-02-29', 1)).toBe('2024-03-01')
    expect(shiftDay('2025-12-31', 1)).toBe('2026-01-01')
    expect(displayPeriod('2025-01-04', '2025-01-07')).toBe('04/01/2025 – 06/01/2025')
  })
  it('preserves exact VND strings above the JavaScript safe integer limit', () => {
    expect(money('9999999999999999999')).toBe('9.999.999.999.999.999.999 ₫')
  })
  it('distinguishes zero percentage and a missing denominator', () => {
    expect(percentage(null)).toBe('—')
    expect(percentage('0.00')).toBe('0,00%')
  })
})
