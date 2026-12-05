export function shiftDay(iso: string, days: number) {
  const date = new Date(iso + 'T00:00:00Z')
  date.setUTCDate(date.getUTCDate() + days)
  return date.toISOString().slice(0, 10)
}

export const money = (value: string) => new Intl.NumberFormat('vi-VN').format(BigInt(value)) + ' ₫'
export const optionalMoney = (value: string | null) => value === null ? '—' : money(value)
export const count = (value: number) => new Intl.NumberFormat('vi-VN').format(value)
export const percentage = (value: string | null) => value === null ? '—' : value.replace('.', ',') + '%'
export const displayDay = (iso: string) => iso.slice(0, 10).split('-').reverse().join('/')
export const displayPeriod = (from: string, end: string) => displayDay(from) + ' – ' + displayDay(shiftDay(end, -1))

export function selectedDays(search: URLSearchParams) {
  const from = search.get('from')
  const to = search.get('to')
  if (!from || !to || from < '1901-01-01' || to > '2099-12-31' || to < from) return null
  const days = [from, to].map(value => new Date(value + 'T00:00:00Z'))
  if (days.some((day, index) => !Number.isFinite(day.getTime()) ||
    day.toISOString().slice(0, 10) !== [from, to][index])) return null
  return days[1].getTime() - days[0].getTime() < 366 * 86400000 ? { from, to } : null
}
