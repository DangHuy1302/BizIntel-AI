export function shiftDay(iso: string, days: number) {
  const date = new Date(iso + 'T00:00:00Z')
  date.setUTCDate(date.getUTCDate() + days)
  return date.toISOString().slice(0, 10)
}

export const money = (value: string) => new Intl.NumberFormat('vi-VN').format(BigInt(value)) + ' ₫'
export const count = (value: number) => new Intl.NumberFormat('vi-VN').format(value)
export const percentage = (value: string | null) => value === null ? '—' : value.replace('.', ',') + '%'
export const displayDay = (iso: string) => iso.slice(0, 10).split('-').reverse().join('/')
export const displayPeriod = (from: string, end: string) => displayDay(from) + ' – ' + displayDay(shiftDay(end, -1))
