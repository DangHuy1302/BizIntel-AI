import { useState, type FormEvent } from 'react'
import { ArrowUpRight, CalendarDays, Database, Filter, ShoppingBag, TrendingUp, Users, Wallet } from 'lucide-react'
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import type { Dataset, DatasetPage, OverviewData, Point } from './api'
import { count, displayDay, displayPeriod, money, percentage, shiftDay } from './format'
import { useResource } from './resource'
import { Loading, RequestError } from './shared'

function Filters({ dataset, list, search }: { dataset: Dataset; list: DatasetPage; search: URLSearchParams }) {
  const startDefault = shiftDay(dataset.max_order_date, -29)
  const currentStart = search.get('from') || (startDefault < dataset.min_order_date ? dataset.min_order_date : startDefault)
  const currentEnd = search.get('to') || dataset.max_order_date
  const [start, setStart] = useState(currentStart)
  const [end, setEnd] = useState(currentEnd)
  const [invalid, setInvalid] = useState(false)

  function apply(event: FormEvent) {
    event.preventDefault()
    if (end < start || (Date.parse(end) - Date.parse(start)) / 86400000 >= 366) {
      setInvalid(true)
      return
    }
    location.assign('/?' + new URLSearchParams({ dataset: dataset.id, from: start, to: end }))
  }

  return <section className="panel filter-panel" aria-label="Bộ lọc tổng quan">
    <form onSubmit={apply} className="filters">
      <label className="dataset-select"><span><Database size={14} /> Bộ dữ liệu</span>
        <select value={dataset.id} onChange={event => location.assign('/?dataset=' + event.target.value)}>
          {!list.items.some(item => item.id === dataset.id) && <option value={dataset.id}>{dataset.original_name}</option>}
          {list.items.map(item => <option key={item.id} value={item.id}>{item.original_name}</option>)}
        </select>
      </label>
      <label><span><CalendarDays size={14} /> Từ ngày</span>
        <input type="date" min="1901-01-01" max="2099-12-31" required value={start}
          onChange={event => { setStart(event.target.value); setInvalid(false) }} />
      </label>
      <label><span>Đến hết ngày</span>
        <input type="date" min="1901-01-01" max="2099-12-31" required value={end}
          onChange={event => { setEnd(event.target.value); setInvalid(false) }} />
      </label>
      <button className="button primary" type="submit"><Filter size={16} /> Áp dụng</button>
    </form>
    {invalid && <p className="form-error" role="alert">Chọn khoảng ngày hợp lệ từ 1 đến 366 ngày.</p>}
  </section>
}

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
    <div className="period-strip"><CalendarDays size={16} /> <b>{displayPeriod(data.scope.from, data.scope.to)}</b>
      <span>Kỳ trước {displayPeriod(data.comparison.from, data.comparison.to)}</span></div>
    <div className="metric-grid">
      {metrics.map(({ label, value, icon: Icon, color, note }) => <article className="panel metric" key={label}>
        <div className="metric-label"><span className={'tile-icon ' + color}><Icon size={19} /></span>{label}</div>
        <strong>{value}</strong><div className="metric-note">{note}</div>
      </article>)}
    </div>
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

export function Overview({ search }: { search: URLSearchParams }) {
  const list = useResource<DatasetPage>('/datasets?limit=50')
  const datasetId = search.get('dataset') || list.value?.items[0]?.id
  const metadata = useResource<Dataset>(datasetId ? '/datasets/' + encodeURIComponent(datasetId) : null)
  const from = search.get('from')
  const to = search.get('to')
  const validDates = from && to && /^\d{4}-\d{2}-\d{2}$/.test(from) && /^\d{4}-\d{2}-\d{2}$/.test(to)
    && Number.isFinite(Date.parse(to))
  const dates = validDates ? '?' + new URLSearchParams({ from, to: shiftDay(to, 1) }) : ''
  const result = useResource<OverviewData>(metadata.value ? '/datasets/' + metadata.value.id + '/analytics/overview' + dates : null)

  if (list.error) return <RequestError error={list.error} retry={list.retry} />
  if (metadata.error) return <><RequestError error={metadata.error} retry={metadata.retry} />
    <a className="button secondary mt-4" href="/sources">Chọn bộ dữ liệu</a></>
  if (list.loading || metadata.loading) return <Loading label="Đang tải bộ dữ liệu…" />
  if (!metadata.value || !list.value) return <section className="panel empty-state">
    <span className="tile-icon blue"><Database size={24} /></span><h2>Chưa có bộ dữ liệu</h2>
    <p>Nhập tệp bán hàng để xem KPI và xu hướng.</p>
    <a className="button primary" href="/sources">Nhập dữ liệu <ArrowUpRight size={16} /></a>
  </section>
  return <>
    <Filters key={metadata.value.id} dataset={metadata.value} list={list.value} search={validDates ? search : new URLSearchParams()} />
    {result.loading && <Loading label="Đang tính KPI…" />}
    {result.error && <RequestError error={result.error} retry={result.retry} />}
    {result.value && <Dashboard data={result.value} />}
  </>
}
