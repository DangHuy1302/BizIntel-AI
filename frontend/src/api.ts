export type Dataset = {
  id: string
  original_name: string
  source_format: 'csv' | 'xlsx'
  imported_at: string
  min_order_date: string
  max_order_date: string
  row_count: number
  skipped_blank_rows: number
  duplicate_rows: number
  missing_category_rows: number
}

export type DatasetPage = { items: Dataset[]; total: number; limit: number; offset: number }
export type ImportResult = { dataset: Dataset; reused: boolean }
export type Issue = { code: string; row: number; column: string | null }
type SalesTotals = { revenue: string; gross_profit: string; orders: number; gross_margin_pct: string | null }
export type Metrics = SalesTotals & {
  customers: number; new_customers: number; returning_customers: number; repeat_customers: number
  repeat_rate_pct: string | null
}
type Period = { from: string; to: string; has_data: boolean }
type Scope = Period & { dataset_id: string; source_name: string; currency: 'VND' }
export type Point = { date: string; revenue: string; gross_profit: string }
export type ReportSummary = {
  scope: Scope
  metrics: Metrics
  comparison: Period & { metrics: Metrics }
  revenue_growth_pct: string | null
}
export type OverviewData = ReportSummary & { series: Point[] }

export type Pagination = { total: number; limit: number; offset: number }
export type SalesMetric = 'revenue' | 'gross_profit'
type SalesMetrics = SalesTotals & { average_order_value: string | null }
export type SalesData = {
  scope: Scope
  metrics: SalesMetrics
  comparison: Period & { metrics: SalesMetrics }
  revenue_growth_pct: string | null
  items: { group_key: string | null; label: string | null; revenue: string; gross_profit: string }[]
  pagination: Pagination | null
}

export type CustomerData = {
  scope: Scope
  customers: number
  new_customers: number
  returning_customers: number
  repeat_customers: number
  repeat_rate_pct: string | null
  returning_rate_pct: string | null
  average_customer_revenue: string | null
  series: { date: string; new_customers: number; returning_customers: number }[]
  frequency: { bucket: '1' | '2' | '3' | '4+'; customers: number }[]
  items: { customer_id: string; revenue: string; orders: number; first_order_date: string;
    last_order_date: string; segment: 'new' | 'returning' }[]
  pagination: Pagination
}

export type Locale = 'vi' | 'en'
export type ApplicationSettings = {
  default_locale: Locale
  gemini_enabled: boolean
  gemini_status: 'disabled' | 'unconfigured' | 'configured'
}
export type SettingsPatch = Partial<Pick<ApplicationSettings, 'default_locale' | 'gemini_enabled'>>

export class ApiError extends Error {
  constructor(message: string, public requestId?: string, public issues: Issue[] = [], public truncated = false,
    public englishMessage = 'The request could not be completed.') {
    super(message)
  }
}

const errors: Record<string, [string, string]> = {
  DATASET_NOT_FOUND: ['Không tìm thấy bộ dữ liệu đã chọn.', 'The selected dataset was not found.'],
  IMPORT_VALIDATION_FAILED: ['Tệp có dữ liệu không hợp lệ. Kiểm tra các dòng bên dưới.', 'The file contains invalid data. Review the rows below.'],
  IMPORT_LIMIT_EXCEEDED: ['Tệp vượt giới hạn nhập liệu.', 'The file exceeds the import limit.'],
  UNSUPPORTED_FILE_TYPE: ['Định dạng tệp không hợp lệ. Hãy chọn CSV hoặc XLSX.', 'Choose a supported CSV or XLSX file.'],
  SERVICE_UNAVAILABLE: ['Dịch vụ đang bận hoặc chưa sẵn sàng. Hãy thử lại.', 'The service is busy or unavailable. Try again.'],
  VALIDATION_ERROR: ['Dữ liệu gửi không hợp lệ. Kiểm tra lại các trường.', 'The request is invalid. Check the fields and try again.'],
}

export async function apiResponse(path: string, options?: RequestInit): Promise<Response> {
  const response = await fetch('/api/v1' + path, options)
  if (!response.ok) {
    const body = await response.json().catch(() => null)
    const error = body?.error
    throw new ApiError(
      errors[error?.code]?.[0] ?? 'Không thể hoàn thành yêu cầu.',
      error?.request_id ?? response.headers.get('X-Request-ID'),
      error?.details?.issues,
      error?.details?.truncated,
      errors[error?.code]?.[1],
    )
  }
  return response
}

export async function api<T>(path: string, options?: RequestInit): Promise<T> {
  const response = await apiResponse(path, options)
  return response.json()
}
