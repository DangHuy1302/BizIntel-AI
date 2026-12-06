import { ListChecks } from 'lucide-react'
import type { Evidence, MetricEvidence } from './copilotApi'
import { useLocale } from './localization'

const labels: Record<string, [string, string]> = {
  revenue: ["Doanh thu","Revenue"], gross_profit: ["Lợi nhuận gộp","Gross profit"], orders: ["Số đơn hàng","Orders"], customers: ["Số khách hàng","Customers"],
  gross_margin_pct: ["Biên lợi nhuận gộp","Gross margin"], revenue_growth_pct: ["Tăng trưởng doanh thu","Revenue growth"], new_customers: ["Khách mới","New customers"],
  returning_customers: ["Khách quay lại","Returning customers"], repeat_customers: ["Khách mua lặp","Repeat customers"], returning_rate_pct: ["Tỷ lệ quay lại","Returning customer rate"],
  repeat_rate_pct: ["Tỷ lệ mua lặp","Repeat purchase rate"], average_customer_revenue: ["Doanh thu bình quân mỗi khách","Average revenue per customer"],
}

export function CopilotEvidence({ items }: { items: Evidence[] }) {
  const { t, count, displayDay, money, percentage } = useLocale()
  function metricValue(item: MetricEvidence) {
    if (item.value === null) return '—'
    if (item.unit === 'percent') return percentage(String(item.value))
    if (item.unit === 'VND') return money(String(item.value))
    return count(Number(item.value))
  }
  if (!items.length) return null
  const kind = items[0].kind
  const metrics = items.filter(item => item.kind === 'metric')
  const cards = metrics.filter(item => item.period === 'current').slice(0, 4)
  const headings = kind === 'metric' ? [t("Chỉ số", "Metric"), t("Kỳ", "Period"), t("Giá trị", "Value")] :
    [kind === 'time_bucket' ? t("Thời gian", "Date") : t("Hạng và nhóm", "Rank and group"), t("Doanh thu", "Revenue"), t("Lợi nhuận gộp", "Gross profit")]
  return <section className="copilot-evidence">
    <h3><ListChecks size={17} /> {t('Bằng chứng từ dữ liệu', 'Data evidence')}</h3>
    {cards.length > 0 && <dl className="evidence-cards">
      {cards.map(item => <div key={item.id}>
        <dt>{labels[item.metric] ? t(...labels[item.metric]) : item.metric}</dt><dd>{metricValue(item)}</dd>
      </div>)}
    </dl>}
    <details className="evidence-details" open={kind !== 'metric'}>
      <summary>{t("Xem chi tiết bằng chứng", "View evidence details")} ({items.length})</summary>
      <div className="table-scroll" tabIndex={0} role="region" aria-label={t("Bảng bằng chứng Copilot", "Copilot evidence table")}>
        <table><thead><tr>{headings.map(heading => <th scope="col" key={heading}>{heading}</th>)}</tr></thead>
          <tbody>{items.map(item => item.kind === 'metric'
            ? <tr key={item.id}><td>{labels[item.metric] ? t(...labels[item.metric]) : item.metric}</td><td>{item.period === 'current' ? t("Kỳ hiện tại", "Current period") : t("Kỳ trước", "Previous period")}</td>
              <td>{metricValue(item)}</td></tr>
            : <tr key={item.id}><td>{item.kind === 'time_bucket'
              ? (item.group_by === 'day' ? displayDay(item.group_key) : item.group_key.slice(0, 7))
              : item.rank + '. ' + (item.label ?? t("Chưa phân loại", "Uncategorized"))}</td>
              <td>{money(item.revenue)}</td><td>{money(item.gross_profit)}</td></tr>)}</tbody>
        </table>
      </div>
    </details>
  </section>
}
