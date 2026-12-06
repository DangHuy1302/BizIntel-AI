import { AlertCircle } from 'lucide-react'
import { ApiError } from './api'
import { useLocale } from './localization'

export function RequestError({ error, retry }: { error: Error; retry?: () => void }) {
  const { t } = useLocale()
  return <div className="error-box" role="alert">
    <AlertCircle size={18} aria-hidden="true" />
    <div><strong>{error instanceof ApiError ? t(error.message, error.englishMessage) :
      t('Không kết nối được với API.', 'Could not connect to the API.')}</strong>
      {error instanceof ApiError && error.requestId && <div className="request-id">{t('Mã yêu cầu', 'Request ID')} {error.requestId}</div>}
      {retry && <button className="button secondary mt-3" onClick={retry}>{t('Thử lại', 'Retry')}</button>}
    </div>
  </div>
}

export function Loading({ label }: { label: string }) {
  return <div className="panel loading" aria-busy="true" role="status"><span className="spinner" />{label}</div>
}
