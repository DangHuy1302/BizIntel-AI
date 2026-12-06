import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { api, type ApplicationSettings, type Locale, type SettingsPatch } from './api'
import * as format from './format'
import { useResource } from './resource'

type Preferences = ReturnType<typeof useResource<ApplicationSettings>> & {
  save: (patch: SettingsPatch) => Promise<void>
}
const SettingsContext = createContext<Preferences | null>(null)

export function ApplicationPreferences({ children }: { children: ReactNode }) {
  const remote = useResource<ApplicationSettings>('/settings')
  const [saved, setSaved] = useState<ApplicationSettings>()
  const value = saved ?? remote.value
  useEffect(() => { document.documentElement.lang = value?.default_locale ?? 'vi' }, [value?.default_locale])

  async function save(patch: SettingsPatch) {
    const settings = await api<ApplicationSettings>('/settings', {
      method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(patch),
    })
    setSaved(settings)
  }

  return <SettingsContext.Provider value={{ ...remote, value, save }}>{children}</SettingsContext.Provider>
}

export function usePreferences() {
  const context = useContext(SettingsContext)
  if (!context) throw new Error('ApplicationPreferences must wrap the dashboard.')
  return context
}

export function useLocale() {
  const locale: Locale = usePreferences().value?.default_locale ?? 'vi'
  return {
    locale, t: (vi: string, en: string) => locale === 'vi' ? vi : en,
    money: (value: string) => format.money(value, locale),
    optionalMoney: (value: string | null) => format.optionalMoney(value, locale),
    count: (value: number) => format.count(value, locale),
    percentage: (value: string | null) => format.percentage(value, locale),
    displayDay: (value: string) => format.displayDay(value, locale),
    displayPeriod: (from: string, to: string) => format.displayPeriod(from, to, locale),
  }
}
