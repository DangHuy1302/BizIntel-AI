import { useEffect, useRef, useState, type FormEvent } from 'react'
import { ArrowUpRight, CalendarDays, Copy, Database, Send, Sparkles } from 'lucide-react'
import { AnalyticsFrame, defaultDays } from './AnalyticsFrame'
import type { Dataset } from './api'
import { askCopilot, type CopilotLocale, type CopilotMode, type CopilotRequest, type CopilotResult, type Question, type ToolQuery } from './copilotApi'
import { CopilotEvidence } from './CopilotEvidence'
import { displayPeriod, shiftDay } from './format'
import { Loading, RequestError } from './shared'

const samples: { label: string; query: ToolQuery }[] = [
  { label: 'Doanh thu và lợi nhuận kỳ này?', query: { name: 'get_overview', arguments: {} } },
  { label: 'Xu hướng doanh thu theo tháng', query: { name: 'get_sales_trend', arguments: { group_by: 'month' } } },
  { label: 'Top 5 sản phẩm theo lợi nhuận', query: { name: 'get_sales_breakdown',
    arguments: { group_by: 'product', metric: 'gross_profit', limit: 5 } } },
  { label: 'Khách mới, quay lại và mua lặp', query: { name: 'get_customer_summary', arguments: {} } },
]

const fallbackCopy: Record<NonNullable<CopilotResult['fallback_reason']>, string> = {
  gemini_disabled: 'Gemini đang tắt ở máy chủ.',
  gemini_unconfigured: 'Gemini chưa có khóa hoặc model.',
  gemini_quota: 'Gemini đã hết hạn mức.',
  gemini_timeout: 'Gemini phản hồi quá thời gian cho phép.',
  gemini_unavailable: 'Gemini hiện không khả dụng.',
  invalid_tool_call: 'Gemini trả về yêu cầu công cụ không hợp lệ.',
  invalid_structured_output: 'Gemini trả về cấu trúc bằng chứng không hợp lệ.',
}

type Turn = {
  id: string; label: string; payload: CopilotRequest; pending: boolean; result?: CopilotResult; error?: Error
}

function Answer({ result }: { result: CopilotResult }) {
  const [copyState, setCopyState] = useState('')
  async function copy() {
    try {
      await navigator.clipboard.writeText(result.answer)
      setCopyState('Đã sao chép')
    } catch {
      setCopyState('Không thể sao chép tự động. Hãy chọn văn bản để sao chép.')
    }
  }

  return <article className="copilot-answer" aria-label="Câu trả lời Copilot">
    <div className="copilot-answer-header">
      <div className="copilot-identity"><span className="tile-icon blue"><Sparkles size={17} /></span><b>BizIntel Copilot</b>
        <span className={'copilot-mode ' + result.mode}>{result.mode === 'local' ? 'Local' : 'Gemini'}</span>
      </div>
      <button className="button secondary copy-answer" aria-label="Sao chép câu trả lời" onClick={copy}><Copy size={15} />
        <span>Sao chép</span></button>
    </div>
    <span role="status" className="copy-status">{copyState}</span>
    {result.fallback_reason && <p className="copilot-notice" role="status">
      {fallbackCopy[result.fallback_reason]} Đã chuyển sang Local.
    </p>}
    {result.status !== 'answered' && <div className="copilot-result-state">
      {result.status === 'no_data' ? 'Không có dữ liệu trong kỳ' : 'Cần làm rõ câu hỏi'}
    </div>}
    <div className="copilot-answer-text">{result.answer}</div>
    <CopilotEvidence items={result.evidence} />
  </article>
}

function Chat({ dataset, params }: { dataset: Dataset; params: URLSearchParams }) {
  const fallbackDays = defaultDays(dataset)
  const from = params.get('from') ?? fallbackDays.from
  const to = params.get('to') ?? shiftDay(fallbackDays.to, 1)
  const [draft, setDraft] = useState('')
  const [mode, setMode] = useState<CopilotMode>('local')
  const [locale, setLocale] = useState<CopilotLocale | ''>('')
  const [turns, setTurns] = useState<Turn[]>([])
  const active = useRef<AbortController | null>(null)
  const pending = turns.some(turn => turn.pending)
  useEffect(() => () => active.current?.abort(), [])

  async function send(turn: Turn, retry = false) {
    if (active.current) return
    const controller = new AbortController()
    active.current = controller
    setTurns(items => retry ? items.map(item => item.id === turn.id ? { ...turn, pending: true, error: undefined } : item)
      : [...items, turn])
    try {
      const result = await askCopilot(dataset.id, turn.payload, controller.signal)
      if (!controller.signal.aborted) {
        setTurns(items => items.map(item => item.id === turn.id ? { ...item, pending: false, result } : item))
      }
    } catch (error) {
      if (!controller.signal.aborted) {
        setTurns(items => items.map(item => item.id === turn.id ? {
          ...item, pending: false, error: error instanceof Error ? error : new Error(),
        } : item))
      }
    } finally {
      if (active.current === controller) active.current = null
    }
  }

  function start(label: string, input: Question) {
    if (active.current) return
    setDraft('')
    setMode('local')
    void send({ id: crypto.randomUUID(), label, payload: { ...input, from, to, locale: locale || undefined }, pending: true })
  }

  function submit(event: FormEvent) {
    event.preventDefault()
    const question = draft.trim()
    if (question) start(question, { question, mode })
  }

  return <section className="panel copilot-panel">
    <header className="copilot-scope">
      <div className="copilot-identity"><span className="tile-icon blue"><Database size={18} /></span>
        <div><h2>Phạm vi phân tích</h2><p>{dataset.original_name}</p></div>
      </div>
      <div className="copilot-dates"><CalendarDays size={16} /><b>{displayPeriod(from, to)}</b></div>
    </header>
    <div className="copilot-workspace">
      <div className="conversation" role="log" aria-label="Hội thoại phân tích">
        {turns.length === 0 && <div className="copilot-placeholder">
          <span className="tile-icon blue"><Sparkles size={21} /></span>
          <div><h2>Bạn muốn phân tích điều gì?</h2>
            <p>Hỏi bằng tiếng Việt hoặc tiếng Anh về KPI, xu hướng, sản phẩm và khách hàng.</p></div>
        </div>}
        {turns.map(turn => <div className="copilot-turn" key={turn.id}>
          <div className="copilot-question">{turn.label}</div>
          {turn.pending && <Loading label="Đang truy vấn và phân tích…" />}
          {turn.error && <RequestError error={turn.error} retry={() => { void send(turn, true) }} />}
          {turn.result && <Answer result={turn.result} />}
        </div>)}
      </div>
      <div className="copilot-samples" aria-label="Câu hỏi mẫu">
        {samples.map(item => <button className="sample-question" type="button" key={item.label} disabled={pending}
          onClick={() => start(item.label, { query: item.query, mode: 'local' })}>
          {item.label}<ArrowUpRight size={14} aria-hidden="true" />
        </button>)}
      </div>
      <form className="copilot-form" onSubmit={submit}>
        <label htmlFor="copilot-question">Câu hỏi</label>
        <textarea id="copilot-question" value={draft} onChange={event => setDraft(event.target.value)}
          placeholder="Ví dụ: How often did customers buy again?" maxLength={500} rows={2} required />
        <div className="copilot-actions">
          <label>Chế độ<select value={mode} onChange={event => setMode(event.target.value as CopilotMode)}>
            <option value="local">Local</option><option value="gemini">Gemini</option>
          </select></label>
          <label>Ngôn ngữ<select value={locale} onChange={event => setLocale(event.target.value as CopilotLocale | '')}>
            <option value="">Tự nhận diện</option><option value="vi">Tiếng Việt</option><option value="en">English</option>
          </select></label>
          <button className="button primary" type="submit" disabled={pending || !draft.trim()}>
            <Send size={16} /> Gửi câu hỏi
          </button>
        </div>
        {mode === 'gemini' && <p className="copilot-notice">
          Lượt này có thể gửi tín hiệu nghiệp vụ và số liệu tổng hợp đến Google Gemini. Văn bản câu hỏi được xử lý tại máy chủ BizIntel.
        </p>}
      </form>
    </div>
  </section>
}

export function Copilot({ search }: { search: URLSearchParams }) {
  return <AnalyticsFrame search={search} path="/copilot">
    {(_base, params, dataset) => <Chat key={dataset.id + '?' + params} dataset={dataset} params={params} />}
  </AnalyticsFrame>
}
