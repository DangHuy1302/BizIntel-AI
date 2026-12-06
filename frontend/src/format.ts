import type { Locale } from './api'

export function shiftDay(iso: string, days: number) {
  const date = new Date(iso + 'T00:00:00Z')
  date.setUTCDate(date.getUTCDate() + days)
  return date.toISOString().slice(0, 10)
}

export const locales = { vi: 'vi-VN', en: 'en-US' } as const
const numerals = { vi: new Intl.NumberFormat(locales.vi), en: new Intl.NumberFormat(locales.en) }
export const money = (value: string, locale: Locale = 'vi') => numerals[locale].format(BigInt(value)) + (locale === 'vi' ? ' ₫' : ' VND')
export const optionalMoney = (value: string | null, locale: Locale = 'vi') => value === null ? '—' : money(value, locale)
export const count = (value: number, locale: Locale = 'vi') => numerals[locale].format(value)
export const percentage = (value: string | null, locale: Locale = 'vi') =>
  value === null ? '—' : (locale === 'vi' ? value.replace('.', ',') : value) + '%'
export const displayDay = (iso: string, locale: Locale = 'vi') =>
  locale === 'vi' ? iso.slice(0, 10).split('-').reverse().join('/') : iso.slice(0, 10)
export const displayPeriod = (from: string, end: string, locale: Locale = 'vi') =>
  displayDay(from, locale) + ' – ' + displayDay(shiftDay(end, -1), locale)

export function selectedDays(search: URLSearchParams) {
  const from = search.get('from')
  const to = search.get('to')
  if (!from || !to || from < '1901-01-01' || to > '2099-12-31' || to < from) return null
  const days = [from, to].map(value => new Date(value + 'T00:00:00Z'))
  if (days.some((day, index) => !Number.isFinite(day.getTime()) ||
    day.toISOString().slice(0, 10) !== [from, to][index])) return null
  return days[1].getTime() - days[0].getTime() < 366 * 86400000 ? { from, to } : null
}
