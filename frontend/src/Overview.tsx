import { ShoppingBag, TrendingUp, Users, Wallet } from 'lucide-react'
import type { OverviewData } from './api'
import { useLocale } from './localization'
import { TrendChart } from './TrendChart'
import { useResource } from './resource'
import { Loading, RequestError } from './shared'
import { AnalysisPeriod, AnalyticsFrame, MetricCards } from './AnalyticsFrame'

function Dashboard({ data }: { data: OverviewData }) {
  const { t, count, displayDay, money, percentage } = useLocale()
  const metrics = [
    { label: t("Doanh thu", "Revenue"), value: money(data.metrics.revenue), icon: Wallet, color: 'blue',
      note: data.revenue_growth_pct === null ? t("Tăng trưởng chưa xác định", "Growth unavailable") : percentage(data.revenue_growth_pct) + t(" so với kỳ trước", " vs. previous period") },
    { label: t("Lợi nhuận gộp", "Gross profit"), value: money(data.metrics.gross_profit), icon: TrendingUp, color: 'green',
      note: t("Biên lợi nhuận ", "Gross margin ") + percentage(data.metrics.gross_margin_pct) },
    { label: t("Đơn hàng", "Orders"), value: count(data.metrics.orders), icon: ShoppingBag, color: 'violet',
      note: count(data.comparison.metrics.orders) + t(" đơn kỳ trước", " orders in the previous period") },
    { label: t("Khách hàng", "Customers"), value: count(data.metrics.customers), icon: Users, color: 'cyan',
      note: count(data.comparison.metrics.customers) + t(" khách kỳ trước", " customers in the previous period") },
  ]
  return <>
    <AnalysisPeriod scope={data.scope} comparison={data.comparison} />
    <MetricCards items={metrics} />
    <section className="panel trend">
      <div className="chart-head"><div><h2>{t('Xu hướng bán hàng', 'Sales trend')}</h2><p>{data.scope.source_name} · VND</p></div></div>
      {data.scope.has_data ? <TrendChart amounts points={data.series.map(point => ({
        key: point.date, label: displayDay(point.date), first: point.revenue, second: point.gross_profit,
      }))} labels={[metrics[0].label, metrics[1].label]} format={value => money(String(value))}
        tableLabel={t('Xem bảng số liệu theo ngày', 'View daily figures')} />
        : <p className="empty-inline">{t('Không có đơn hàng trong kỳ này. Hãy chọn khoảng ngày khác.',
          'There are no orders in this period. Choose a different date range.')}</p>}
    </section>
  </>
}

function OverviewContent({ base, dates }: { base: string; dates: URLSearchParams }) {
  const { t } = useLocale()
  const result = useResource<OverviewData>(base + '/overview?' + dates)
  if (result.loading) return <Loading label={t("Đang tính KPI…", "Calculating KPIs…")} />
  if (result.error) return <RequestError error={result.error} retry={result.retry} />
  return result.value && <Dashboard data={result.value} />
}

export function Overview({ search }: { search: URLSearchParams }) {
  return <AnalyticsFrame search={search} path="/">
    {(base, dates) => <OverviewContent base={base} dates={dates} />}
  </AnalyticsFrame>
}
