import { useState } from 'react'
import { Percent, Repeat2, UserPlus, UserRoundCheck, Users, Wallet } from 'lucide-react'
import { AnalysisPeriod, AnalyticsFrame, MetricCards, TablePager } from './AnalyticsFrame'
import type { CustomerData } from './api'
import { useLocale } from './localization'
import { useResource } from './resource'
import { Loading, RequestError } from './shared'
import { TrendChart } from './TrendChart'

const pageSize = 8

function CustomerRanking({ path, initial }: { path: string; initial: CustomerData }) {
  const { t, displayDay, money, count } = useLocale()
  const [offset, setOffset] = useState(0)
  const result = useResource<CustomerData>(offset ? path + '&offset=' + offset : null)
  const data = offset ? result.value : initial
  return <section className="panel ranking">
    <div className="chart-head ranking-head">
      <div><h2>{t("Xếp hạng khách hàng", "Customer ranking")}</h2><p>{t("Doanh thu và số đơn trong kỳ · Mã khách từ bộ dữ liệu", "Revenue and orders in the selected period · Customer ID from the dataset")}</p></div>
    </div>
    {result.loading && <Loading label={t("Đang tải xếp hạng khách hàng…", "Loading customer rankings…")} />}
    {result.error && <RequestError error={result.error} retry={result.retry} />}
    {data && (data.items.length ? <>
      <div className="table-scroll" tabIndex={0} role="region" aria-label={t("Bảng xếp hạng khách hàng", "Customer ranking table")}><table>
        <thead><tr><th>{t("Hạng", "Rank")}</th><th>{t("Mã khách", "Customer ID")}</th><th>{t("Nhóm khách", "Segment")}</th><th>{t("Doanh thu", "Revenue")}</th><th>{t("Đơn hàng", "Orders")}</th>
          <th>{t("Đơn đầu trong dữ liệu", "First order in dataset")}</th><th>{t("Đơn cuối trong kỳ", "Last order in period")}</th></tr></thead>
        <tbody>{data.items.map((row, index) => <tr key={row.customer_id}>
          <td>{count(offset + index + 1)}</td><td><b>{row.customer_id}</b></td>
          <td>{row.segment === 'new' ? t("Khách mới", "New customers") : t("Khách quay lại", "Returning customers")}</td>
          <td>{money(row.revenue)}</td><td>{count(row.orders)}</td>
          <td>{displayDay(row.first_order_date)}</td><td>{displayDay(row.last_order_date)}</td>
        </tr>)}</tbody>
      </table></div>
      <TablePager page={data.pagination} change={setOffset} />
    </> : <p className="empty-inline">{t("Không có khách hàng trong kỳ này.", "No customers in this period.")}</p>)}
  </section>
}

function CustomerDashboard({ base, dates }: { base: string; dates: URLSearchParams }) {
  const { t, count, displayDay, optionalMoney, percentage } = useLocale()
  const params = new URLSearchParams(dates)
  params.set('limit', String(pageSize))
  const path = base + '/customers?' + params
  const result = useResource<CustomerData>(path)
  if (result.loading) return <Loading label={t("Đang phân tích khách hàng…", "Analyzing customers…")} />
  if (result.error) return <RequestError error={result.error} retry={result.retry} />
  const data = result.value
  if (!data) return null

  return <>
    <AnalysisPeriod scope={data.scope} />
    <MetricCards fluid items={[
      { label: t("Tổng khách hàng", "Total customers"), value: count(data.customers), icon: Users, color: 'blue', note: t("Khách có đơn trong kỳ", "Customers with orders in this period") },
      { label: t("Khách mới", "New customers"), value: count(data.new_customers), icon: UserPlus, color: 'cyan', note: t("Đơn đầu tiên nằm trong kỳ", "First purchase in this period") },
      { label: t("Khách quay lại", "Returning customers"), value: count(data.returning_customers), icon: UserRoundCheck, color: 'green',
        note: t("Đã có đơn trước kỳ", "Purchased before this period") },
      { label: t("Tỷ lệ quay lại", "Returning customer rate"), value: percentage(data.returning_rate_pct), icon: Percent, color: 'violet',
        note: data.returning_rate_pct === null ? t("Chưa có khách trong kỳ", "No customers in this period") : t("Tính trên số khách trong kỳ", "Share of customers in this period") },
      { label: t("Doanh thu mỗi khách", "Revenue per customer"), value: optionalMoney(data.average_customer_revenue), icon: Wallet, color: 'blue',
        note: data.average_customer_revenue === null ? t("Chưa có khách trong kỳ", "No customers in this period") : t("Doanh thu trung bình trong kỳ", "Average revenue in this period") },
      { label: t("Tỷ lệ mua lặp", "Repeat purchase rate"), value: percentage(data.repeat_rate_pct), icon: Repeat2, color: 'green',
        note: data.repeat_rate_pct === null ? t("Chưa có khách trong kỳ", "No customers in this period") : count(data.repeat_customers) + t(" khách có từ 2 đơn trong kỳ", " customers placed 2 or more orders in this period") },
    ]} />
    <div className="customer-charts">
      <section className="panel trend">
        <div className="chart-head"><div><h2>{t("Xu hướng khách hàng", "Customer trend")}</h2>
          <p>{data.scope.source_name} · {t("Khách phân biệt mỗi ngày, theo nhóm của kỳ", "Daily unique customers by period segment")}</p></div>
        </div>
        {data.scope.has_data ? <TrendChart points={data.series.map(point => ({
          key: point.date, label: displayDay(point.date), first: point.new_customers, second: point.returning_customers,
        }))} labels={[t("Khách mới", "New customers"), t("Khách quay lại", "Returning customers")]} format={value => count(Number(value))}
          tableLabel={t("Xem bảng khách hàng theo ngày", "View daily customer figures")} /> : <p className="empty-inline">{t("Không có khách trong kỳ. Hãy chọn khoảng ngày khác.", "No customers in this period. Choose a different date range.")}</p>}
      </section>
      <section className="panel trend">
        <div className="chart-head"><div><h2>{t("Tần suất mua hàng", "Purchase frequency")}</h2><p>{t("Số khách theo số đơn phân biệt trong kỳ", "Customers by distinct orders in this period")}</p></div></div>
        {data.scope.has_data ? <ul className="frequency-list">
          {data.frequency.map(row => <li key={row.bucket}>
            <div><span id={'frequency-' + row.bucket}>{row.bucket} {t('đơn', 'orders')}</span><b>{count(row.customers)} {t('khách', 'customers')}</b></div>
            <meter aria-labelledby={'frequency-' + row.bucket} max={data.customers} value={row.customers} />
          </li>)}
        </ul> : <p className="empty-inline">{t("Chưa có giao dịch để tính tần suất.", "There are no transactions to show frequency.")}</p>}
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
