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
type Metrics = { revenue: string; gross_profit: string; orders: number; customers: number; gross_margin_pct: string | null }
type Period = { from: string; to: string; has_data: boolean }
type Scope = Period & { dataset_id: string; source_name: string; currency: 'VND' }
export type Point = { date: string; revenue: string; gross_profit: string }
export type OverviewData = {
  scope: Scope
  metrics: Metrics
  comparison: Period & { metrics: Metrics }
  revenue_growth_pct: string | null
  series: Point[]
}

export type Pagination = { total: number; limit: number; offset: number }
export type SalesMetric = 'revenue' | 'gross_profit'
type SalesMetrics = Omit<Metrics, 'customers'> & { average_order_value: string | null }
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

export class ApiError extends Error {
  constructor(message: string, public requestId?: string, public issues: Issue[] = [], public truncated = false) {
    super(message)
  }
}

const errors: Record<string, string> = {
  DATASET_NOT_FOUND: 'Không tìm thấy bộ dữ liệu đã chọn.',
  IMPORT_VALIDATION_FAILED: 'Tệp có dữ liệu không hợp lệ. Kiểm tra các dòng bên dưới.',
  IMPORT_LIMIT_EXCEEDED: 'Tệp vượt giới hạn nhập liệu.',
  UNSUPPORTED_FILE_TYPE: 'Định dạng tệp không hợp lệ. Hãy chọn CSV hoặc XLSX.',
  SERVICE_UNAVAILABLE: 'Dịch vụ đang bận hoặc chưa sẵn sàng. Hãy thử lại.',
  VALIDATION_ERROR: 'Kiểm tra bộ lọc. Khoảng ngày tối đa là 366 ngày.',
}

export async function api<T>(path: string, options?: RequestInit): Promise<T> {
  const response = await fetch('/api/v1' + path, options)
  if (!response.ok) {
    const body = await response.json().catch(() => null)
    const error = body?.error
    throw new ApiError(
      errors[error?.code] ?? 'Không thể hoàn thành yêu cầu.',
      error?.request_id ?? response.headers.get('X-Request-ID'),
      error?.details?.issues,
      error?.details?.truncated,
    )
  }
  return response.json()
}
