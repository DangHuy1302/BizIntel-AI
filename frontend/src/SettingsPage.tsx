import { useState, type FormEvent } from 'react'
import { CheckCircle2, Database, Globe2, KeyRound, Save, Sparkles } from 'lucide-react'
import type { ApplicationSettings, SettingsPatch } from './api'
import { useLocale, usePreferences } from './localization'
import { Loading, RequestError } from './shared'

export function SettingsPage({ systemStatus }: { systemStatus: string }) {
  const settings = usePreferences()
  const { t } = useLocale()
  const [draft, setDraft] = useState<SettingsPatch>({})
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)
  const [error, setError] = useState<Error>()

  if (settings.error && !settings.value) return <RequestError error={settings.error} retry={settings.retry} />
  if (!settings.value) return <Loading label={t('Đang tải cấu hình…', 'Loading preferences…')} />

  const current = settings.value
  const values = { default_locale: draft.default_locale ?? current.default_locale,
    gemini_enabled: draft.gemini_enabled ?? current.gemini_enabled }
  const patch: SettingsPatch = {}
  if (values.default_locale !== current.default_locale) patch.default_locale = values.default_locale
  if (values.gemini_enabled !== current.gemini_enabled) patch.gemini_enabled = values.gemini_enabled
  const dirty = Object.keys(patch).length > 0
  const summaries: Record<ApplicationSettings['gemini_status'], string> = {
    disabled: t('Copilot dùng Local. Bật quyền và lưu để cho phép chọn Gemini.', 'Copilot uses Local. Enable permission and save to allow Gemini.'),
    unconfigured: t('Quyền đã bật. Backend chưa có đủ khóa API và model.', 'Permission is enabled. The API key or model is missing on the backend.'),
    configured: t('Backend có cấu hình Gemini. Chọn Gemini cho từng câu hỏi trong Copilot.',
      'The backend has Gemini configuration. Select Gemini per question in Copilot.'),
  }

  function edit(changes: SettingsPatch) {
    setDraft(previous => ({ ...previous, ...changes }))
    setSaved(false)
    setError(undefined)
  }

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (saving || !dirty) return
    setSaving(true)
    setError(undefined)
    try {
      await settings.save(patch)
      setDraft({})
      setSaved(true)
    } catch (failure) {
      setError(failure instanceof Error ? failure : new Error())
    } finally {
      setSaving(false)
    }
  }

  return <div className="settings-grid">
    <form className="panel settings-panel" onSubmit={submit} aria-busy={saving}>
      <div className="settings-heading"><span className="tile-icon blue"><Globe2 size={19} /></span>
        <div><h2>{t('Tùy chọn ứng dụng', 'Application preferences')}</h2>
          <p>{t('Lựa chọn được lưu cho lần mở tiếp theo.', 'Preferences are saved for your next visit.')}</p></div>
      </div>
      <fieldset disabled={saving}>
        <label className="settings-field" htmlFor="default-locale">{t('Ngôn ngữ mặc định', 'Default language')}</label>
        <select id="default-locale" value={values.default_locale}
          onChange={event => edit({ default_locale: event.target.value as ApplicationSettings['default_locale'] })}>
          <option value="vi">Tiếng Việt</option><option value="en">English</option>
        </select>
        <label className="settings-toggle">
          <input type="checkbox" checked={values.gemini_enabled} onChange={event => edit({ gemini_enabled: event.target.checked })} />
          <span><b>{t('Cho phép dùng Gemini', 'Allow Gemini')}</b><small>
            {t('Local vẫn là chế độ mặc định cho mỗi câu hỏi.', 'Local remains the default for each question.')}</small></span>
        </label>
      </fieldset>
      <div className="settings-actions">
        <button className="button primary" type="submit" disabled={!dirty || saving}><Save size={16} />
          {saving ? t('Đang lưu…', 'Saving…') : t('Lưu cấu hình', 'Save preferences')}</button>
        <span className="settings-saved" role="status">{saved && <><CheckCircle2 size={16} />
          {t('Đã lưu cấu hình.', 'Preferences saved.')}</>}</span>
      </div>
      {error && <RequestError error={error} />}
    </form>
    <div className="settings-aside">
      <section className="panel settings-panel">
        <div className="settings-heading"><span className="tile-icon cyan"><Database size={19} /></span>
          <div><h2>{t('Trạng thái hệ thống', 'System status')}</h2><p>API · PostgreSQL</p></div>
        </div>
        <p className="settings-health">{systemStatus}</p>
        <div className="settings-status">
          <div><Sparkles size={17} /><b>Google Gemini</b></div>
          <span className={'configuration-badge ' + current.gemini_status}>
            {{ disabled: 'Disabled', unconfigured: 'Unconfigured', configured: 'Configured' }[current.gemini_status]}
          </span>
        </div>
        <p>{summaries[current.gemini_status]}</p>
      </section>
      <section className="panel settings-panel">
        <div className="settings-heading"><span className="tile-icon violet"><KeyRound size={19} /></span>
          <div><h2>{t('Cấu hình Gemini ở backend', 'Configure Gemini on the backend')}</h2></div>
        </div>
        <p>{t('Điền khóa Free Tier và model vào tệp .env cục bộ. Khởi động lại API sau khi thay đổi biến môi trường.',
          'Set a Free Tier key and model in the local .env file. Recreate the API service after changing the environment.')}</p>
        <ul className="settings-env"><li><code>GEMINI_API_KEY</code></li><li><code>GEMINI_MODEL</code></li></ul>
        <p>{t('Local Copilot hoạt động khi thiếu API key.', 'Local Copilot works without an API key.')}</p>
      </section>
    </div>
  </div>
}
