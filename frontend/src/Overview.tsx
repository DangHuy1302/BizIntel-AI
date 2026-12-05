import { ShoppingBag, TrendingUp, Users, Wallet } from 'lucide-react'
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import type { OverviewData, Point } from './api'
import { count, displayDay, money, percentage } from './format'
import { useResource } from './resource'
import { Loading, RequestError } from './shared'
import { AnalysisPeriod, AnalyticsFrame, MetricCards } from './AnalyticsFrame'

function TrendTooltip({ active, payload }: { active?: boolean; payload?: readonly { payload?: Point }[] }) {
  const point = payload?.[0]?.payload
  if (!active || !point) return null
  return <div className="panel chart-tooltip"><b>{displayDay(point.date)}</b>
    <p>Doanh thu {money(point.revenue)}</p><p>Lợi nhuận gộp {money(point.gross_profit)}</p>
  </div>
}

function Dashboard({ data }: { data: OverviewData }) {
  const metrics = [
    { label: 'Doanh thu', value: money(data.metrics.revenue), icon: Wallet, color: 'blue',
      note: data.revenue_growth_pct === null ? 'Tăng trưởng chưa xác định' : percentage(data.revenue_growth_pct) + ' so với kỳ trước' },
    { label: 'Lợi nhuận gộp', value: money(data.metrics.gross_profit), icon: TrendingUp, color: 'green',
      note: 'Biên lợi nhuận ' + percentage(data.metrics.gross_margin_pct) },
    { label: 'Đơn hàng', value: count(data.metrics.orders), icon: ShoppingBag, color: 'violet',
      note: count(data.comparison.metrics.orders) + ' đơn kỳ trước' },
    { label: 'Khách hàng', value: count(data.metrics.customers), icon: Users, color: 'cyan',
      note: count(data.comparison.metrics.customers) + ' khách kỳ trước' },
  ]
  return <>
    <AnalysisPeriod scope={data.scope} comparison={data.comparison} />
    <MetricCards items={metrics} />
    <section className="panel trend">
      <div className="chart-head"><div><h2>Xu hướng bán hàng</h2><p>{data.scope.source_name} · VND</p></div>
        <div className="legend"><span><i />Doanh thu</span><span><i />Lợi nhuận gộp</span></div>
      </div>
      {data.scope.has_data ? <>
        <div className="chart">
          <ResponsiveContainer>
            <LineChart data={data.series} margin={{ top: 16, right: 18, bottom: 2, left: 2 }}>
              <CartesianGrid vertical={false} stroke="#e2e8f0" strokeDasharray="4 4" />
              <XAxis dataKey="date" tickFormatter={iso => displayDay(iso).slice(0, 5)} tickLine={false} axisLine={false} minTickGap={24} />
              <YAxis width={55} tickFormatter={value => new Intl.NumberFormat('vi-VN', { notation: 'compact' }).format(value)} tickLine={false} axisLine={false} />
              <Tooltip content={<TrendTooltip />} />
              <Line type="linear" dataKey={point => Number(point.revenue)} name="Doanh thu" stroke="#1d4ed8"
                strokeWidth={3} dot={data.series.length <= 12} isAnimationActive={false} />
              <Line type="linear" dataKey={point => Number(point.gross_profit)} name="Lợi nhuận gộp" stroke="#0f766e"
                strokeWidth={2} strokeDasharray="7 3" dot={data.series.length <= 12} isAnimationActive={false} />
            </LineChart>
          </ResponsiveContainer>
        </div>
        <details className="trend-details"><summary>Xem bảng số liệu theo ngày</summary>
          <div className="table-scroll"><table><thead><tr><th>Ngày</th><th>Doanh thu</th><th>Lợi nhuận gộp</th></tr></thead>
            <tbody>{data.series.map(point => <tr key={point.date}><td>{displayDay(point.date)}</td>
              <td>{money(point.revenue)}</td><td>{money(point.gross_profit)}</td></tr>)}</tbody></table></div>
        </details>
      </> : <p className="empty-inline">Không có đơn hàng trong kỳ này. Hãy chọn khoảng ngày khác.</p>}
    </section>
  </>
}

function OverviewContent({ base, dates }: { base: string; dates: URLSearchParams }) {
  const result = useResource<OverviewData>(base + '/overview?' + dates)
  if (result.loading) return <Loading label="Đang tính KPI…" />
  if (result.error) return <RequestError error={result.error} retry={result.retry} />
  return result.value && <Dashboard data={result.value} />
}

export function Overview({ search }: { search: URLSearchParams }) {
  return <AnalyticsFrame search={search} path="/">
    {(base, dates) => <OverviewContent base={base} dates={dates} />}
  </AnalyticsFrame>
}
