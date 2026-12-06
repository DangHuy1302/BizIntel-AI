import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { locales } from './format'
import { useLocale } from './localization'

const compact = { vi: new Intl.NumberFormat(locales.vi, { notation: 'compact' }), en: new Intl.NumberFormat(locales.en, { notation: 'compact' }) }

export type TrendPoint = { key: string; label: string; first: string | number; second: string | number }

export function TrendChart({ points, labels, format, tableLabel, amounts = false }: {
  points: TrendPoint[]; labels: readonly [string, string]; format: (value: string | number) => string
  tableLabel: string; amounts?: boolean
}) {
  const { t, locale } = useLocale()
  return <>
    <div className="trend-toolbar">
      <div className="legend"><span><i />{labels[0]}</span><span><i />{labels[1]}</span></div>
    </div>
    <div className="chart">
      <ResponsiveContainer>
        <LineChart data={points} margin={{ top: 16, right: 18, bottom: 2, left: 2 }}>
          <CartesianGrid vertical={false} stroke="#e2e8f0" strokeDasharray="4 4" />
          <XAxis dataKey="label" tickLine={false} axisLine={false} minTickGap={24} />
          <YAxis width={55} allowDecimals={false} domain={amounts ? ['auto', 'auto'] : [0, 'auto']}
            tickFormatter={value => compact[locale].format(value)} tickLine={false} axisLine={false} />
          <Tooltip content={({ active, payload }) => {
            const point: TrendPoint | undefined = payload?.[0]?.payload
            return active && point ? <div className="panel chart-tooltip"><b>{point.label}</b>
              <p>{labels[0]} {format(point.first)}</p><p>{labels[1]} {format(point.second)}</p>
            </div> : null
          }} />
          <Line type="linear" dataKey={(point: TrendPoint) => Number(point.first)} name={labels[0]} stroke="#1d4ed8"
            strokeWidth={3} dot={points.length <= 12} isAnimationActive={false} />
          <Line type="linear" dataKey={(point: TrendPoint) => Number(point.second)} name={labels[1]} stroke="#0f766e"
            strokeWidth={2} strokeDasharray="7 3" dot={points.length <= 12} isAnimationActive={false} />
        </LineChart>
      </ResponsiveContainer>
    </div>
    <details className="trend-details"><summary>{tableLabel}</summary>
      <div className="table-scroll" tabIndex={0} role="region" aria-label={tableLabel}><table>
        <thead><tr><th scope="col">{t('Thời gian', 'Date')}</th><th scope="col">{labels[0]}</th><th scope="col">{labels[1]}</th></tr></thead>
        <tbody>{points.map(point => <tr key={point.key}><td>{point.label}</td>
          <td>{format(point.first)}</td><td>{format(point.second)}</td></tr>)}</tbody>
      </table></div>
    </details>
  </>
}
