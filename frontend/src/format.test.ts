import { describe, expect, it } from 'vitest'
import { displayPeriod, money, optionalMoney, percentage, selectedDays, shiftDay } from './format'

describe('Overview formatting', () => {
  it('preserves large amounts and date bounds in English', () => {
    expect(money('9999999999999999999', 'en')).toBe('9,999,999,999,999,999,999 VND')
    expect(percentage('0.00', 'en')).toBe('0.00%')
    expect(displayPeriod('2025-01-04', '2025-01-07', 'en')).toBe('2025-01-04 – 2025-01-06')
  })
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
  it('preserves exact averages and distinguishes zero from no denominator', () => {
    expect(optionalMoney(null)).toBe('—')
    expect(optionalMoney('0')).toBe('0 ₫')
    expect(optionalMoney('9999999999999999999')).toBe('9.999.999.999.999.999.999 ₫')
  })
  it('enforces the 366-day inclusive range and rejects normalized invalid dates', () => {
    const period = (from: string, to?: string) => selectedDays(new URLSearchParams(to ? { from, to } : { from }))
    expect(period('2024-01-01', '2024-12-31')).not.toBeNull()
    expect(period('2024-01-01', '2025-01-01')).toBeNull()
    expect(period('2025-02-30', '2025-03-02')).toBeNull()
    expect(period('2025-02-01', '2025-01-01')).toBeNull()
    expect(period('2025-02-01')).toBeNull()
  })
})
