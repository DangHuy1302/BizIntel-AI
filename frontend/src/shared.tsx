import { AlertCircle } from 'lucide-react'
import { ApiError } from './api'

export function RequestError({ error, retry }: { error: Error; retry?: () => void }) {
  return <div className="error-box" role="alert">
    <AlertCircle size={18} aria-hidden="true" />
    <div><strong>{error instanceof ApiError ? error.message : 'Không kết nối được với API.'}</strong>
      {error instanceof ApiError && error.requestId && <div className="request-id">Mã yêu cầu {error.requestId}</div>}
      {retry && <button className="button secondary mt-3" onClick={retry}>Thử lại</button>}
    </div>
  </div>
}

export function Loading({ label }: { label: string }) {
  return <div className="panel loading" aria-busy="true" role="status"><span className="spinner" />{label}</div>
}
