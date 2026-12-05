import { useState } from 'react'
import { Percent, Repeat2, UserPlus, UserRoundCheck, Users, Wallet } from 'lucide-react'
import { AnalysisPeriod, AnalyticsFrame, MetricCards, TablePager } from './AnalyticsFrame'
import type { CustomerData } from './api'
import { count, displayDay, money, optionalMoney, percentage } from './format'
import { useResource } from './resource'
import { Loading, RequestError } from './shared'
import { TrendChart } from './TrendChart'

const pageSize = 8

function CustomerRanking({ path, initial }: { path: string; initial: CustomerData }) {
  const [offset, setOffset] = useState(0)
  const result = useResource<CustomerData>(offset ? path + '&offset=' + offset : null)
  const data = offset ? result.value : initial
  return <section className="panel ranking">
    <div className="chart-head ranking-head">
      <div><h2>Xếp hạng khách hàng</h2><p>Doanh thu và số đơn trong kỳ · Mã khách từ bộ dữ liệu</p></div>
    </div>
    {result.loading && <Loading label="Đang tải xếp hạng khách hàng…" />}
    {result.error && <RequestError error={result.error} retry={result.retry} />}
    {data && (data.items.length ? <>
      <div className="table-scroll" tabIndex={0} role="region" aria-label="Bảng xếp hạng khách hàng"><table>
        <thead><tr><th>Hạng</th><th>Mã khách</th><th>Nhóm khách</th><th>Doanh thu</th><th>Đơn hàng</th>
          <th>Đơn đầu trong dữ liệu</th><th>Đơn cuối trong kỳ</th></tr></thead>
        <tbody>{data.items.map((row, index) => <tr key={row.customer_id}>
          <td>{offset + index + 1}</td><td><b>{row.customer_id}</b></td>
          <td>{row.segment === 'new' ? 'Khách mới' : 'Khách quay lại'}</td>
          <td>{money(row.revenue)}</td><td>{count(row.orders)}</td>
          <td>{displayDay(row.first_order_date)}</td><td>{displayDay(row.last_order_date)}</td>
        </tr>)}</tbody>
      </table></div>
      <TablePager page={data.pagination} change={setOffset} />
    </> : <p className="empty-inline">Không có khách hàng trong kỳ này.</p>)}
  </section>
}

function CustomerDashboard({ base, dates }: { base: string; dates: URLSearchParams }) {
  const params = new URLSearchParams(dates)
  params.set('limit', String(pageSize))
  const path = base + '/customers?' + params
  const result = useResource<CustomerData>(path)
  if (result.loading) return <Loading label="Đang phân tích khách hàng…" />
  if (result.error) return <RequestError error={result.error} retry={result.retry} />
  const data = result.value
  if (!data) return null

  return <>
    <AnalysisPeriod scope={data.scope} />
    <MetricCards fluid items={[
      { label: 'Tổng khách hàng', value: count(data.customers), icon: Users, color: 'blue', note: 'Khách có đơn trong kỳ' },
      { label: 'Khách mới', value: count(data.new_customers), icon: UserPlus, color: 'cyan', note: 'Đơn đầu tiên nằm trong kỳ' },
      { label: 'Khách quay lại', value: count(data.returning_customers), icon: UserRoundCheck, color: 'green',
        note: 'Đã có đơn trước kỳ' },
      { label: 'Tỷ lệ quay lại', value: percentage(data.returning_rate_pct), icon: Percent, color: 'violet',
        note: data.returning_rate_pct === null ? 'Chưa có khách trong kỳ' : 'Tính trên số khách trong kỳ' },
      { label: 'Doanh thu mỗi khách', value: optionalMoney(data.average_customer_revenue), icon: Wallet, color: 'blue',
        note: data.average_customer_revenue === null ? 'Chưa có khách trong kỳ' : 'Doanh thu trung bình trong kỳ' },
      { label: 'Tỷ lệ mua lặp', value: percentage(data.repeat_rate_pct), icon: Repeat2, color: 'green',
        note: data.repeat_rate_pct === null ? 'Chưa có khách trong kỳ' : count(data.repeat_customers) + ' khách có từ 2 đơn trong kỳ' },
    ]} />
    <div className="customer-charts">
      <section className="panel trend">
        <div className="chart-head"><div><h2>Xu hướng khách hàng</h2>
          <p>{data.scope.source_name} · Khách phân biệt mỗi ngày, theo nhóm của kỳ</p></div>
        </div>
        {data.scope.has_data ? <TrendChart points={data.series.map(point => ({
          key: point.date, label: displayDay(point.date), first: point.new_customers, second: point.returning_customers,
        }))} labels={['Khách mới', 'Khách quay lại']} format={value => count(Number(value))}
          tableLabel="Xem bảng khách hàng theo ngày" /> : <p className="empty-inline">Không có khách trong kỳ. Hãy chọn khoảng ngày khác.</p>}
      </section>
      <section className="panel trend">
        <div className="chart-head"><div><h2>Tần suất mua hàng</h2><p>Số khách theo số đơn phân biệt trong kỳ</p></div></div>
        {data.scope.has_data ? <ul className="frequency-list">
          {data.frequency.map(row => <li key={row.bucket}>
            <div><span id={'frequency-' + row.bucket}>{row.bucket} đơn</span><b>{count(row.customers)} khách</b></div>
            <meter aria-labelledby={'frequency-' + row.bucket} max={data.customers} value={row.customers} />
          </li>)}
        </ul> : <p className="empty-inline">Chưa có giao dịch để tính tần suất.</p>}
      </section>
    </div>
    <CustomerRanking key={path} path={path} initial={data} />
  </>
}

export function Customers({ search }: { search: URLSearchParams }) {
  return <AnalyticsFrame search={search} path="/customers">
    {(base, dates) => <CustomerDashboard base={base} dates={dates} />}
  </AnalyticsFrame>
}
