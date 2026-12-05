import { api } from './api'

export type CopilotMode = 'local' | 'gemini'
export type CopilotLocale = 'vi' | 'en'
export type ToolQuery =
  | { name: 'get_overview' | 'get_customer_summary'; arguments: Record<string, never> }
  | { name: 'get_sales_trend'; arguments: { group_by: 'day' | 'month' } }
  | { name: 'get_sales_breakdown'; arguments: { group_by: 'product' | 'category'; metric: 'revenue' | 'gross_profit'; limit: number } }

export type Question = { question: string; mode: CopilotMode } | { query: ToolQuery; mode: 'local' }
export type CopilotRequest = Question & { from?: string; to?: string; locale?: CopilotLocale }

export type MetricEvidence = {
  id: string; kind: 'metric'; metric: string; period: 'current' | 'comparison'
  value: string | number | null; unit: 'count' | 'VND' | 'percent'
}
type Amount = { id: string; revenue: string; gross_profit: string }
export type TimeEvidence = Amount & { kind: 'time_bucket'; group_by: 'day' | 'month'; group_key: string }
export type RankedEvidence = Amount & { kind: 'ranked_group'; group_by: 'product' | 'category'; group_key: string | null
  label: string | null; rank: number }
export type Evidence = MetricEvidence | TimeEvidence | RankedEvidence

export type CopilotResult = {
  status: 'answered' | 'no_data' | 'clarification'
  mode: CopilotMode
  locale: CopilotLocale
  scope: { dataset_id: string; source_name: string; from: string; to: string; currency: 'VND'; has_data: boolean }
  answer: string
  evidence: Evidence[]
  fallback_reason: 'gemini_disabled' | 'gemini_unconfigured' | 'gemini_quota' | 'gemini_timeout' | 'gemini_unavailable'
    | 'invalid_tool_call' | 'invalid_structured_output' | null
}

export function askCopilot(datasetId: string, payload: CopilotRequest, signal: AbortSignal) {
  return api<CopilotResult>('/datasets/' + encodeURIComponent(datasetId) + '/copilot', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload), signal,
  })
}
