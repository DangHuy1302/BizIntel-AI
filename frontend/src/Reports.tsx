import { useEffect, useRef, useState } from 'react'
import { CalendarDays, CheckCircle2, Database, Download, ShoppingBag, TrendingUp, Users, Wallet } from 'lucide-react'
import { AnalyticsFrame, MetricCards } from './AnalyticsFrame'
import { apiResponse, type Metrics, type OverviewData, type ReportSummary } from './api'
import { useLocale } from './localization'
import { useResource } from './resource'
import { Loading, RequestError } from './shared'
import { TrendChart } from './TrendChart'

type Row = { metric: keyof Metrics; label: string; unit: 'money' | 'count' | 'percent' }

function ReportBody({ period, trendPath }: { period: ReportSummary; trendPath: string }) {
  const { t, money, count, percentage, displayDay, displayPeriod } = useLocale()
  const trend = useResource<OverviewData>(period.scope.has_data ? trendPath : null)
  const rows: Row[] = [
    { metric: 'revenue', label: t('Doanh thu', 'Revenue'), unit: 'money' },
    { metric: 'gross_profit', label: t('Lợi nhuận gộp', 'Gross profit'), unit: 'money' },
    { metric: 'gross_margin_pct', label: t('Biên lợi nhuận gộp', 'Gross margin'), unit: 'percent' },
    { metric: 'orders', label: t('Đơn hàng', 'Orders'), unit: 'count' },
    { metric: 'customers', label: t('Khách hàng', 'Customers'), unit: 'count' },
    { metric: 'new_customers', label: t('Khách mới', 'New customers'), unit: 'count' },
    { metric: 'returning_customers', label: t('Khách quay lại', 'Returning customers'), unit: 'count' },
    { metric: 'repeat_customers', label: t('Khách mua lặp', 'Repeat customers'), unit: 'count' },
    { metric: 'repeat_rate_pct', label: t('Tỷ lệ mua lặp', 'Repeat purchase rate'), unit: 'percent' },
  ]
  const { scope, metrics, comparison } = period
  const growth = period.revenue_growth_pct

  function metricValue(value: string | number | null, unit: Row['unit']) {
    if (value === null) return '—'
    if (unit === 'money') return money(String(value))
    if (unit === 'percent') return percentage(String(value))
    return count(Number(value))
  }

  return <>
    <section className="report-scope" aria-label={t('Phạm vi báo cáo', 'Report scope')}>
      <div><Database size={18} /><dl><dt>{t('Tệp nguồn', 'Source file')}</dt><dd>{scope.source_name}</dd></dl></div>
      <div><CalendarDays size={18} /><dl><dt>{t('Kỳ hiện tại', 'Current period')}</dt><dd>{displayPeriod(scope.from, scope.to)}</dd></dl></div>
      <div><CalendarDays size={18} /><dl><dt>{t('Kỳ so sánh', 'Comparison period')}</dt><dd>{displayPeriod(comparison.from, comparison.to)}</dd></dl></div>
    </section>
    {!scope.has_data && <p className="report-notice" role="status">
      {t('Kỳ hiện tại không có giao dịch. Bạn vẫn có thể tải báo cáo cho kỳ này.',
        'The current period has no transactions. You can still download this report.')}
    </p>}
    <MetricCards fluid items={[
      { label: rows[0].label, value: money(metrics.revenue), color: 'blue', icon: Wallet,
        note: growth === null ? t('Tăng trưởng chưa xác định', 'Growth unavailable') :
          percentage(growth) + t(' so với kỳ trước', ' vs. previous period') },
      { label: rows[1].label, value: money(metrics.gross_profit), color: 'green', icon: TrendingUp,
        note: rows[2].label + ' ' + percentage(metrics.gross_margin_pct) },
      { label: rows[3].label, value: count(metrics.orders), color: 'violet', icon: ShoppingBag },
      { label: rows[4].label, value: count(metrics.customers), color: 'cyan', icon: Users },
    ]} />
    <div className="report-grid">
    <section className="panel ranking report-table">
      <div className="ranking-head"><h2>{t('Đối chiếu hai kỳ', 'Period comparison')}</h2>
        <p>{t('Tiền tệ VND. Dấu — biểu thị giá trị chưa xác định.', 'Amounts in VND. A dash indicates an unavailable value.')}</p>
      </div>
      <div className="table-scroll" role="region" tabIndex={0} aria-label={t('Bảng chỉ số báo cáo', 'Report metrics table')}>
        <table>
          <thead><tr><th scope="col">{t('Chỉ số', 'Metric')}</th><th scope="col">{t('Kỳ hiện tại', 'Current period')}</th>
            <th scope="col">{t('Kỳ so sánh', 'Comparison period')}</th></tr></thead>
          <tbody>{rows.map(row => <tr key={row.metric}><th scope="row">{row.label}</th>
            <td>{metricValue(metrics[row.metric], row.unit)}</td><td>{metricValue(comparison.metrics[row.metric], row.unit)}</td>
          </tr>)}
          <tr><th scope="row">{t('Tăng trưởng doanh thu', 'Revenue growth')}</th><td>{percentage(growth)}</td><td>—</td></tr></tbody>
        </table>
      </div>
    </section>
    <section className="panel trend">
      <div className="chart-head"><div><h2>{t('Xu hướng bán hàng', 'Sales trend')}</h2>
        <p>{scope.source_name} · VND</p></div></div>
      {!scope.has_data && <p className="empty-inline">{t('Kỳ này chưa có dữ liệu để vẽ xu hướng.', 'There is no trend data for this period.')}</p>}
      {trend.loading && <Loading label={t('Đang tải xu hướng…', 'Loading trend…')} />}
      {trend.error && <RequestError error={trend.error} retry={trend.retry} />}
      {trend.value && <TrendChart amounts points={trend.value.series.map(point => ({
        key: point.date, label: displayDay(point.date), first: point.revenue, second: point.gross_profit,
      }))} labels={[rows[0].label, rows[1].label]} format={value => money(String(value))}
        tableLabel={t('Xem bảng số liệu theo ngày', 'View daily figures')} />}
    </section>
    </div>
  </>
}

function ReportPreview({ datasetId, dates, analytics }: { datasetId: string; dates: URLSearchParams; analytics: string }) {
  const { t } = useLocale()
  const suffix = '?' + dates
  const endpoint = '/datasets/' + datasetId + '/reports/summary'
  const report = useResource<ReportSummary>(endpoint + suffix)
  const active = useRef<AbortController | null>(null)
  const [exportStatus, setExportStatus] = useState<'idle' | 'loading' | 'downloaded'>('idle')
  const [exportError, setExportError] = useState<Error>()
  useEffect(() => () => active.current?.abort(), [])

  async function download() {
    if (!report.value || active.current) return
    const controller = new AbortController()
    active.current = controller
    setExportStatus('loading')
    setExportError(undefined)
    try {
      const response = await apiResponse(endpoint + '.csv' + suffix, { signal: controller.signal })
      const filename = response.headers.get('content-disposition')?.match(/filename="([\w.-]+\.csv)"/i)?.[1]
      const file = await response.blob()
      if (controller.signal.aborted) return
      const link = document.createElement('a')
      const objectUrl = URL.createObjectURL(file)
      link.href = objectUrl
      link.download = filename ?? 'bizintel-summary.csv'
      document.body.append(link)
      link.click()
      link.remove()
      setTimeout(() => URL.revokeObjectURL(objectUrl), 1000)
      setExportStatus('downloaded')
    } catch (failure) {
      if (!controller.signal.aborted) {
        setExportStatus('idle')
        setExportError(failure instanceof Error ? failure : new Error())
      }
    } finally {
      if (active.current === controller) active.current = null
    }
  }

  if (report.loading) return <Loading label={t('Đang tổng hợp báo cáo…', 'Preparing report…')} />
  if (report.error) return <RequestError error={report.error} retry={report.retry} />
  if (!report.value) return null
  return <>
    <section className="panel report-toolbar">
      <div><h2>{t('Bản xem trước báo cáo', 'Report preview')}</h2>
        <p>{t('Tổng hợp KPI theo bộ dữ liệu và kỳ đã chọn.', 'KPI summary for the selected dataset and period.')}</p></div>
      <div>
        <button type="button" className="button primary" onClick={download} disabled={exportStatus === 'loading'}>
          <Download size={16} />{exportStatus === 'loading' ? t('Đang xuất…', 'Exporting…') : t('Xuất CSV', 'Export CSV')}
        </button>
        <span className="settings-saved" role="status">{exportStatus === 'downloaded' &&
          <><CheckCircle2 size={16} />{t('Đã tạo tệp CSV.', 'CSV file ready.')}</>}</span>
      </div>
    </section>
    {exportError && <RequestError error={exportError} retry={download} />}
    <ReportBody period={report.value} trendPath={analytics + '/overview' + suffix} />
  </>
}

export function Reports({ search }: { search: URLSearchParams }) {
  return <AnalyticsFrame search={search} path="/reports">
    {(base, dates, dataset) => <ReportPreview key={dataset.id + '?' + dates} datasetId={dataset.id} dates={dates} analytics={base} />}
  </AnalyticsFrame>
}
