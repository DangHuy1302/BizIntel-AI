import { useState } from 'react'
import { BarChart3, Percent, ShoppingBag, TrendingUp, Wallet } from 'lucide-react'
import { AnalysisPeriod, AnalyticsFrame, MetricCards, TablePager } from './AnalyticsFrame'
import type { SalesData, SalesMetric } from './api'
import { count, displayDay, money, optionalMoney, percentage } from './format'
import { useResource } from './resource'
import { Loading, RequestError } from './shared'
import { TrendChart } from './TrendChart'

const pageSize = 8

function SalesRanking({ endpoint, dates }: { endpoint: string; dates: URLSearchParams }) {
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
      <div><h2>Xếp hạng {group === 'product' ? 'sản phẩm' : 'danh mục'}</h2><p>Giá trị trong kỳ được chọn · VND</p></div>
      <div className="analytics-controls">
        <label>Nhóm xếp hạng<select value={group} onChange={event => {
          setGroup(event.target.value as typeof group)
          setOffset(0)
        }}><option value="product">Sản phẩm</option><option value="category">Danh mục</option></select></label>
        <label>Xếp theo<select value={metric} onChange={event => {
          setMetric(event.target.value as SalesMetric)
          setOffset(0)
        }}><option value="revenue">Doanh thu</option><option value="gross_profit">Lợi nhuận gộp</option></select></label>
      </div>
    </div>
    {result.loading && <Loading label="Đang tải xếp hạng…" />}
    {result.error && <RequestError error={result.error} retry={result.retry} />}
    {result.value && (result.value.items.length ? <>
      <div className="table-scroll" tabIndex={0} role="region" aria-label="Bảng xếp hạng bán hàng"><table>
        <thead><tr><th>Hạng</th><th>{group === 'product' ? 'Sản phẩm' : 'Danh mục'}</th><th>Doanh thu</th><th>Lợi nhuận gộp</th></tr></thead>
        <tbody>{result.value.items.map((row, index) => <tr key={row.group_key ?? ''}>
          <td>{offset + index + 1}</td><td className="ranking-name"><b>{row.label ?? 'Chưa phân loại'}</b>
            {group === 'product' && <small>{row.group_key}</small>}</td>
          <td>{money(row.revenue)}</td><td>{money(row.gross_profit)}</td>
        </tr>)}</tbody>
      </table></div>
      {result.value.pagination && <TablePager page={result.value.pagination} change={setOffset} />}
    </> : <p className="empty-inline">Không có nhóm bán hàng trong kỳ này.</p>)}
  </section>
}

function SalesDashboard({ base, dates }: { base: string; dates: URLSearchParams }) {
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
        { label: 'Doanh thu', value: money(data.metrics.revenue), icon: Wallet, color: 'blue',
          note: 'Kỳ trước ' + money(data.comparison.metrics.revenue) + (data.revenue_growth_pct === null ? '' :
            ' · ' + percentage(data.revenue_growth_pct)) },
        { label: 'Lợi nhuận gộp', value: money(data.metrics.gross_profit), icon: TrendingUp, color: 'green',
          note: 'Kỳ trước ' + money(data.comparison.metrics.gross_profit) },
        { label: 'Biên lợi nhuận', value: percentage(data.metrics.gross_margin_pct), icon: Percent, color: 'cyan',
          note: data.metrics.gross_margin_pct === null ? 'Doanh thu bằng 0' : 'Kỳ trước ' + percentage(data.comparison.metrics.gross_margin_pct) },
        { label: 'Đơn hàng', value: count(data.metrics.orders), icon: ShoppingBag, color: 'violet',
          note: 'Kỳ trước ' + count(data.comparison.metrics.orders) },
        { label: 'Giá trị đơn trung bình', value: optionalMoney(data.metrics.average_order_value), icon: BarChart3, color: 'blue',
          note: data.metrics.average_order_value === null ? 'Chưa có đơn hàng' : 'Kỳ trước ' + optionalMoney(data.comparison.metrics.average_order_value) },
      ]} />
    </>}
    <section className="panel trend">
      <div className="chart-head"><div><h2>Xu hướng bán hàng</h2>
        {data && <p>{data.scope.source_name} · VND</p>}</div>
        <label className="analytics-control">Nhóm thời gian<select value={grain}
          onChange={event => setGrain(event.target.value as typeof grain)}>
          <option value="day">Theo ngày</option><option value="month">Theo tháng</option>
        </select></label>
      </div>
      {result.loading && <Loading label="Đang tính KPI bán hàng…" />}
      {result.error && <RequestError error={result.error} retry={result.retry} />}
      {data && (data.scope.has_data ? <TrendChart amounts points={data.items.map(item => ({
        key: item.group_key!, label: grain === 'day' ? displayDay(item.group_key!) : item.group_key!.slice(0, 7),
        first: item.revenue, second: item.gross_profit,
      }))} labels={['Doanh thu', 'Lợi nhuận gộp']} format={value => money(String(value))}
        tableLabel={grain === 'day' ? 'Xem bảng số liệu theo ngày' : 'Xem bảng số liệu theo tháng'} />
        : <p className="empty-inline">Không có đơn hàng trong kỳ này. Hãy chọn khoảng ngày khác.</p>)}
    </section>
    <SalesRanking endpoint={endpoint} dates={dates} />
  </>
}

export function Sales({ search }: { search: URLSearchParams }) {
  return <AnalyticsFrame search={search} path="/sales">
    {(base, dates) => <SalesDashboard base={base} dates={dates} />}
  </AnalyticsFrame>
}
