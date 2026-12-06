import { useState, type FormEvent, type ReactNode } from 'react'
import { ArrowUpRight, CalendarDays, Database, Filter, type LucideIcon } from 'lucide-react'
import type { Dataset, DatasetPage, Pagination } from './api'
import { selectedDays, shiftDay } from './format'
import { useLocale } from './localization'
import { useResource } from './resource'
import { Loading, RequestError } from './shared'

export function defaultDays(dataset: Dataset) {
  const start = shiftDay(dataset.max_order_date, -29)
  return { from: start < dataset.min_order_date ? dataset.min_order_date : start, to: dataset.max_order_date }
}

function Filters({ dataset, list, days, path }: {
  dataset: Dataset; list: DatasetPage; days: ReturnType<typeof selectedDays>; path: string
}) {
  const { t } = useLocale()
  const initial = days ?? defaultDays(dataset)
  const [start, setStart] = useState(initial.from)
  const [end, setEnd] = useState(initial.to)
  const [invalid, setInvalid] = useState(false)

  function apply(event: FormEvent) {
    event.preventDefault()
    if (!selectedDays(new URLSearchParams({ from: start, to: end }))) {
      setInvalid(true)
      return
    }
    location.assign(path + '?' + new URLSearchParams({ dataset: dataset.id, from: start, to: end }))
  }

  return <section className="panel filter-panel" aria-label={t("Bộ lọc phân tích", "Analytics filters")}>
    <form onSubmit={apply} className="filters">
      <label className="dataset-select"><span><Database size={14} /> {t("Bộ dữ liệu", "Dataset")}</span>
        <select value={dataset.id} onChange={event => location.assign(path + '?dataset=' + event.target.value)}>
          {!list.items.some(item => item.id === dataset.id) && <option value={dataset.id}>{dataset.original_name}</option>}
          {list.items.map(item => <option key={item.id} value={item.id}>{item.original_name}</option>)}
        </select>
      </label>
      <label><span><CalendarDays size={14} /> {t("Từ ngày", "From date")}</span>
        <input type="date" min="1901-01-01" max="2099-12-31" required value={start}
          aria-invalid={invalid || undefined} aria-describedby={invalid ? 'date-range-error' : undefined}
          onChange={event => { setStart(event.target.value); setInvalid(false) }} />
      </label>
      <label><span>{t("Đến hết ngày", "Through date")}</span>
        <input type="date" min="1901-01-01" max="2099-12-31" required value={end}
          aria-invalid={invalid || undefined} aria-describedby={invalid ? 'date-range-error' : undefined}
          onChange={event => { setEnd(event.target.value); setInvalid(false) }} />
      </label>
      <button className="button primary" type="submit"><Filter size={16} /> {t("Áp dụng", "Apply")}</button>
    </form>
    {invalid && <p id="date-range-error" className="form-error" role="alert">{t("Chọn khoảng ngày hợp lệ từ 1 đến 366 ngày.", "Choose a valid date range of 1 to 366 days.")}</p>}
    {list.total > list.items.length && <a className="mt-2 inline-block text-blue-700" href="/sources">{t("Xem tất cả bộ dữ liệu", "View all datasets")}</a>}
  </section>
}

export function AnalyticsFrame({ search, path, children }: {
  search: URLSearchParams; path: string; children: (base: string, params: URLSearchParams, dataset: Dataset) => ReactNode
}) {
  const { t } = useLocale()
  const list = useResource<DatasetPage>('/datasets?limit=50')
  const datasetId = search.get('dataset') || list.value?.items[0]?.id
  const metadata = useResource<Dataset>(datasetId ? '/datasets/' + encodeURIComponent(datasetId) : null)
  const days = selectedDays(search)

  if (list.error) return <RequestError error={list.error} retry={list.retry} />
  if (metadata.error) return <><RequestError error={metadata.error} retry={metadata.retry} />
    <a className="button secondary mt-4" href="/sources">{t("Chọn bộ dữ liệu", "Select a dataset")}</a></>
  if (list.loading || metadata.loading) return <Loading label={t("Đang tải bộ dữ liệu…", "Loading datasets…")} />
  if (!metadata.value || !list.value) return <section className="panel empty-state">
    <span className="tile-icon blue"><Database size={24} /></span><h2>{t("Chưa có bộ dữ liệu", "No dataset yet")}</h2>
    <p>{t("Nhập tệp bán hàng để xem KPI và xu hướng.", "Import sales data to view KPIs and trends.")}</p>
    <a className="button primary" href="/sources">{t("Nhập dữ liệu", "Import data")} <ArrowUpRight size={16} /></a>
  </section>

  const params = new URLSearchParams(days ? { from: days.from, to: shiftDay(days.to, 1) } : {})
  return <>
    <Filters key={metadata.value.id} dataset={metadata.value} list={list.value} days={days} path={path} />
    {children('/datasets/' + metadata.value.id + '/analytics', params, metadata.value)}
  </>
}

export function AnalysisPeriod({ scope, comparison }: {
  scope: { from: string; to: string }; comparison?: { from: string; to: string }
}) {
  const { t, displayPeriod } = useLocale()
  return <div className="period-strip"><CalendarDays size={16} /><b>{displayPeriod(scope.from, scope.to)}</b>
    {comparison && <span>{t("Kỳ trước", "Previous period")} {displayPeriod(comparison.from, comparison.to)}</span>}
  </div>
}

export type MetricCard = { label: string; value: string; icon: LucideIcon; color: string; note?: string }

export function MetricCards({ items, fluid = false }: { items: MetricCard[]; fluid?: boolean }) {
  return <div className={'metric-grid' + (fluid ? ' metric-grid-fluid' : '')}>
    {items.map(({ label, value, icon: Icon, color, note }) => <article className="panel metric" key={label}>
      <div className="metric-label"><span className={'tile-icon ' + color}><Icon size={19} /></span>{label}</div>
      <strong>{value}</strong>{note && <div className="metric-note">{note}</div>}
    </article>)}
  </div>
}

export function TablePager({ page, change }: { page: Pagination; change: (offset: number) => void }) {
  const { t, count } = useLocale()
  if (page.total <= page.limit) return null
  return <div className="pagination analytics-pagination">
    <span>{count(page.offset + 1)}–{count(Math.min(page.total, page.offset + page.limit))} / {count(page.total)}</span>
    <button className="button secondary" disabled={!page.offset} onClick={() => change(page.offset - page.limit)}>{t("Trang trước", "Previous page")}</button>
    <button className="button secondary" disabled={page.offset + page.limit >= page.total}
      onClick={() => change(page.offset + page.limit)}>{t("Trang sau", "Next page")}</button>
  </div>
}
