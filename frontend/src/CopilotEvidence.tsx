import { ListChecks } from 'lucide-react'
import type { Evidence, MetricEvidence } from './copilotApi'
import { count, displayDay, money, percentage } from './format'

const labels: Record<string, string> = {
  revenue: 'Doanh thu', gross_profit: 'Lợi nhuận gộp', orders: 'Số đơn hàng', customers: 'Số khách hàng',
  gross_margin_pct: 'Biên lợi nhuận gộp', revenue_growth_pct: 'Tăng trưởng doanh thu', new_customers: 'Khách mới',
  returning_customers: 'Khách quay lại', repeat_customers: 'Khách mua lặp', returning_rate_pct: 'Tỷ lệ quay lại',
  repeat_rate_pct: 'Tỷ lệ mua lặp', average_customer_revenue: 'Doanh thu bình quân mỗi khách',
}

function metricValue(item: MetricEvidence) {
  if (item.value === null) return '—'
  if (item.unit === 'percent') return percentage(String(item.value))
  if (item.unit === 'VND') return money(String(item.value))
  return count(Number(item.value))
}

export function CopilotEvidence({ items }: { items: Evidence[] }) {
  if (!items.length) return null
  const kind = items[0].kind
  const metrics = items.filter(item => item.kind === 'metric')
  const cards = metrics.filter(item => item.period === 'current').slice(0, 4)
  const headings = kind === 'metric' ? ['Chỉ số', 'Kỳ', 'Giá trị'] :
    [kind === 'time_bucket' ? 'Thời gian' : 'Hạng và nhóm', 'Doanh thu', 'Lợi nhuận gộp']
  return <section className="copilot-evidence">
    <h3><ListChecks size={17} /> Bằng chứng từ dữ liệu</h3>
    {cards.length > 0 && <dl className="evidence-cards">
      {cards.map(item => <div key={item.id}>
        <dt>{labels[item.metric]}</dt><dd>{metricValue(item)}</dd>
      </div>)}
    </dl>}
    <details className="evidence-details" open={kind !== 'metric'}>
      <summary>Xem chi tiết bằng chứng ({items.length})</summary>
      <div className="table-scroll" tabIndex={0} role="region" aria-label="Bảng bằng chứng Copilot">
        <table><thead><tr>{headings.map(heading => <th key={heading}>{heading}</th>)}</tr></thead>
          <tbody>{items.map(item => item.kind === 'metric'
            ? <tr key={item.id}><td>{labels[item.metric]}</td><td>{item.period === 'current' ? 'Kỳ hiện tại' : 'Kỳ trước'}</td>
              <td>{metricValue(item)}</td></tr>
            : <tr key={item.id}><td>{item.kind === 'time_bucket'
              ? (item.group_by === 'day' ? displayDay(item.group_key) : item.group_key.slice(0, 7))
              : item.rank + '. ' + (item.label ?? 'Chưa phân loại')}</td>
              <td>{money(item.revenue)}</td><td>{money(item.gross_profit)}</td></tr>)}</tbody>
        </table>
      </div>
    </details>
  </section>
}
