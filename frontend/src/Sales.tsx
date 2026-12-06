import { useState } from 'react'
import { BarChart3, Percent, ShoppingBag, TrendingUp, Wallet } from 'lucide-react'
import { AnalysisPeriod, AnalyticsFrame, MetricCards, TablePager } from './AnalyticsFrame'
import type { SalesData, SalesMetric } from './api'
import { useLocale } from './localization'
import { useResource } from './resource'
import { Loading, RequestError } from './shared'
import { TrendChart } from './TrendChart'

const pageSize = 8

function SalesRanking({ endpoint, dates }: { endpoint: string; dates: URLSearchParams }) {
  const { t, money, count } = useLocale()
  const [group, setGroup] = useState<'product' | 'category'>('product')
  const [metric, setMetric] = useState<SalesMetric>('revenue')
  const [offset, setOffset] = useState(0)
  const params = new URLSearchParams(dates)
  params.set('group_by', group)
  params.set('metric', metric)
  params.set('limit', String(pageSize))
  params.set('offset', String(offset))
  const result = useResource<SalesData>(endpoint + '?' + params)

  return <section className="panel ranking">
    <div className="chart-head ranking-head">
      <div><h2>{group === 'product' ? t('Xếp hạng sản phẩm', 'Product ranking') : t('Xếp hạng danh mục', 'Category ranking')}</h2><p>{t("Giá trị trong kỳ được chọn · VND", "Selected period · VND")}</p></div>
      <div className="analytics-controls">
        <label>{t('Nhóm xếp hạng', 'Ranking group')}<select value={group} onChange={event => {
          setGroup(event.target.value as typeof group)
          setOffset(0)
        }}><option value="product">{t("Sản phẩm", "Product")}</option><option value="category">{t("Danh mục", "Category")}</option></select></label>
        <label>{t('Xếp theo', 'Rank by')}<select value={metric} onChange={event => {
          setMetric(event.target.value as SalesMetric)
          setOffset(0)
        }}><option value="revenue">{t("Doanh thu", "Revenue")}</option><option value="gross_profit">{t("Lợi nhuận gộp", "Gross profit")}</option></select></label>
      </div>
    </div>
    {result.loading && <Loading label={t("Đang tải xếp hạng…", "Loading rankings…")} />}
    {result.error && <RequestError error={result.error} retry={result.retry} />}
    {result.value && (result.value.items.length ? <>
      <div className="table-scroll" tabIndex={0} role="region" aria-label={t("Bảng xếp hạng bán hàng", "Sales ranking table")}><table>
        <thead><tr><th>{t("Hạng", "Rank")}</th><th>{group === 'product' ? t("Sản phẩm", "Product") : t("Danh mục", "Category")}</th><th>{t("Doanh thu", "Revenue")}</th><th>{t("Lợi nhuận gộp", "Gross profit")}</th></tr></thead>
        <tbody>{result.value.items.map((row, index) => <tr key={row.group_key ?? ''}>
          <td>{count(offset + index + 1)}</td><td className="ranking-name"><b>{row.label ?? t("Chưa phân loại", "Uncategorized")}</b>
            {group === 'product' && <small>{row.group_key}</small>}</td>
          <td>{money(row.revenue)}</td><td>{money(row.gross_profit)}</td>
        </tr>)}</tbody>
      </table></div>
      {result.value.pagination && <TablePager page={result.value.pagination} change={setOffset} />}
    </> : <p className="empty-inline">{t("Không có nhóm bán hàng trong kỳ này.", "No sales groups for this period.")}</p>)}
  </section>
}

function SalesDashboard({ base, dates }: { base: string; dates: URLSearchParams }) {
  const { t, count, displayDay, money, optionalMoney, percentage } = useLocale()
  const [grain, setGrain] = useState<'day' | 'month'>('day')
  const endpoint = base + '/sales'
  const params = new URLSearchParams(dates)
  params.set('group_by', grain)
  const result = useResource<SalesData>(endpoint + '?' + params)
  const data = result.value
  return <>
    {data && <>
      <AnalysisPeriod scope={data.scope} comparison={data.comparison} />
      <MetricCards fluid items={[
        { label: t("Doanh thu", "Revenue"), value: money(data.metrics.revenue), icon: Wallet, color: 'blue',
          note: t("Kỳ trước ", "Previous period ") + money(data.comparison.metrics.revenue) + (data.revenue_growth_pct === null ? '' :
            ' · ' + percentage(data.revenue_growth_pct)) },
        { label: t("Lợi nhuận gộp", "Gross profit"), value: money(data.metrics.gross_profit), icon: TrendingUp, color: 'green',
          note: t("Kỳ trước ", "Previous period ") + money(data.comparison.metrics.gross_profit) },
        { label: t("Biên lợi nhuận", "Gross margin"), value: percentage(data.metrics.gross_margin_pct), icon: Percent, color: 'cyan',
          note: data.metrics.gross_margin_pct === null ? t("Doanh thu bằng 0", "Revenue is zero") : t("Kỳ trước ", "Previous period ") + percentage(data.comparison.metrics.gross_margin_pct) },
        { label: t("Đơn hàng", "Orders"), value: count(data.metrics.orders), icon: ShoppingBag, color: 'violet',
          note: t("Kỳ trước ", "Previous period ") + count(data.comparison.metrics.orders) },
        { label: t("Giá trị đơn trung bình", "Average order value"), value: optionalMoney(data.metrics.average_order_value), icon: BarChart3, color: 'blue',
          note: data.metrics.average_order_value === null ? t("Chưa có đơn hàng", "No orders") : t("Kỳ trước ", "Previous period ") + optionalMoney(data.comparison.metrics.average_order_value) },
      ]} />
    </>}
    <section className="panel trend">
      <div className="chart-head"><div><h2>{t("Xu hướng bán hàng", "Sales trend")}</h2>
        {data && <p>{data.scope.source_name} · VND</p>}</div>
        <label className="analytics-control">{t('Nhóm thời gian', 'Time grouping')}<select value={grain}
          onChange={event => setGrain(event.target.value as typeof grain)}>
          <option value="day">{t("Theo ngày", "Daily")}</option><option value="month">{t("Theo tháng", "Monthly")}</option>
        </select></label>
      </div>
      {result.loading && <Loading label={t("Đang tính KPI bán hàng…", "Calculating sales KPIs…")} />}
      {result.error && <RequestError error={result.error} retry={result.retry} />}
      {data && (data.scope.has_data ? <TrendChart amounts points={data.items.map(item => ({
        key: item.group_key!, label: grain === 'day' ? displayDay(item.group_key!) : item.group_key!.slice(0, 7),
        first: item.revenue, second: item.gross_profit,
      }))} labels={[t("Doanh thu", "Revenue"), t("Lợi nhuận gộp", "Gross profit")]} format={value => money(String(value))}
        tableLabel={grain === 'day' ? t("Xem bảng số liệu theo ngày", "View daily figures") : t("Xem bảng số liệu theo tháng", "View monthly figures")} />
        : <p className="empty-inline">{t("Không có đơn hàng trong kỳ này. Hãy chọn khoảng ngày khác.", "There are no orders in this period. Choose a different date range.")}</p>)}
    </section>
    <SalesRanking endpoint={endpoint} dates={dates} />
  </>
}

export function Sales({ search }: { search: URLSearchParams }) {
  return <AnalyticsFrame search={search} path="/sales">
    {(base, dates) => <SalesDashboard base={base} dates={dates} />}
  </AnalyticsFrame>
}
