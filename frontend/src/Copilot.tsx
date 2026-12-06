import { useEffect, useRef, useState, type FormEvent } from 'react'
import { ArrowUpRight, CalendarDays, Copy, Database, Send, Sparkles } from 'lucide-react'
import { AnalyticsFrame, defaultDays } from './AnalyticsFrame'
import type { Dataset } from './api'
import { askCopilot, type CopilotLocale, type CopilotMode, type CopilotRequest, type CopilotResult, type Question, type ToolQuery } from './copilotApi'
import { CopilotEvidence } from './CopilotEvidence'
import { shiftDay } from './format'
import { useLocale } from './localization'
import { Loading, RequestError } from './shared'

const samples: { label: [string, string]; query: ToolQuery }[] = [
  { label: ["Doanh thu và lợi nhuận kỳ này?","Revenue and gross profit this period?"], query: { name: 'get_overview', arguments: {} } },
  { label: ["Xu hướng doanh thu theo tháng","Monthly revenue trend"], query: { name: 'get_sales_trend', arguments: { group_by: 'month' } } },
  { label: ["Top 5 sản phẩm theo lợi nhuận","Top 5 products by gross profit"], query: { name: 'get_sales_breakdown',
    arguments: { group_by: 'product', metric: 'gross_profit', limit: 5 } } },
  { label: ["Khách mới, quay lại và mua lặp","New, returning and repeat customers"], query: { name: 'get_customer_summary', arguments: {} } },
]

const fallbackCopy: Record<NonNullable<CopilotResult['fallback_reason']>, [string, string]> = {
  gemini_disabled: ["Gemini đang tắt ở máy chủ.","Gemini is disabled."],
  gemini_unconfigured: ["Gemini chưa có khóa hoặc model.","Gemini has no key or model."],
  gemini_quota: ["Gemini đã hết hạn mức.","Gemini quota was exhausted."],
  gemini_timeout: ["Gemini phản hồi quá thời gian cho phép.","Gemini timed out."],
  gemini_unavailable: ["Gemini hiện không khả dụng.","Gemini is temporarily unavailable."],
  invalid_tool_call: ["Gemini trả về yêu cầu công cụ không hợp lệ.","Gemini selected an invalid tool request."],
  invalid_structured_output: ["Gemini trả về cấu trúc bằng chứng không hợp lệ.","Gemini returned invalid evidence structure."],
}

type Turn = {
  id: string; label: string; payload: CopilotRequest; pending: boolean; result?: CopilotResult; error?: Error
}

function Answer({ result }: { result: CopilotResult }) {
  const { t } = useLocale()
  const [copyState, setCopyState] = useState('')
  async function copy() {
    try {
      await navigator.clipboard.writeText(result.answer)
      setCopyState(t("Đã sao chép", "Copied"))
    } catch {
      setCopyState(t("Không thể sao chép tự động. Hãy chọn văn bản để sao chép.", "Clipboard access failed. Select the text to copy it."))
    }
  }

  return <article className="copilot-answer" aria-label={t("Câu trả lời Copilot", "Copilot answer")}>
    <div className="copilot-answer-header">
      <div className="copilot-identity"><span className="tile-icon blue"><Sparkles size={17} /></span><b>BizIntel Copilot</b>
        <span className={'copilot-mode ' + result.mode}>{result.mode === 'local' ? 'Local' : 'Gemini'}</span>
      </div>
      <button className="button secondary copy-answer" aria-label={t("Sao chép câu trả lời", "Copy answer")} onClick={copy}><Copy size={15} />
        <span>{t("Sao chép", "Copy")}</span></button>
    </div>
    <span role="status" className="copy-status">{copyState}</span>
    {result.fallback_reason && <p className="copilot-notice" role="status">
      {t(...fallbackCopy[result.fallback_reason])} {t('Đã chuyển sang Local.', 'Switched to Local.')}
    </p>}
    {result.status !== 'answered' && <div className="copilot-result-state">
      {result.status === 'no_data' ? t("Không có dữ liệu trong kỳ", "No data in this period") : t("Cần làm rõ câu hỏi", "Clarification needed")}
    </div>}
    <div className="copilot-answer-text" lang={result.locale}>{result.answer}</div>
    <CopilotEvidence items={result.evidence} />
  </article>
}

function Chat({ dataset, params }: { dataset: Dataset; params: URLSearchParams }) {
  const { t, displayPeriod } = useLocale()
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
        <div><h2>{t("Phạm vi phân tích", "Analysis scope")}</h2><p>{dataset.original_name}</p></div>
      </div>
      <div className="copilot-dates"><CalendarDays size={16} /><b>{displayPeriod(from, to)}</b></div>
    </header>
    <div className="copilot-workspace">
      <div className="conversation" role="log" aria-label={t("Hội thoại phân tích", "Analysis conversation")}>
        {turns.length === 0 && <div className="copilot-placeholder">
          <span className="tile-icon blue"><Sparkles size={21} /></span>
          <div><h2>{t("Bạn muốn phân tích điều gì?", "What would you like to analyze?")}</h2>
            <p>{t("Hỏi bằng tiếng Việt hoặc tiếng Anh về KPI, xu hướng, sản phẩm và khách hàng.", "Ask about KPIs, trends, products or customers in Vietnamese or English.")}</p></div>
        </div>}
        {turns.map(turn => <div className="copilot-turn" key={turn.id}>
          <div className="copilot-question">{turn.label}</div>
          {turn.pending && <Loading label={t("Đang truy vấn và phân tích…", "Querying and analyzing data…")} />}
          {turn.error && <RequestError error={turn.error} retry={() => { void send(turn, true) }} />}
          {turn.result && <Answer result={turn.result} />}
        </div>)}
      </div>
      <div className="copilot-samples" aria-label={t("Câu hỏi mẫu", "Sample questions")}>
        {samples.map(item => <button className="sample-question" type="button" key={item.query.name} disabled={pending}
          onClick={() => start(t(...item.label), { query: item.query, mode: 'local' })}>
          {t(...item.label)}<ArrowUpRight size={14} aria-hidden="true" />
        </button>)}
      </div>
      <form className="copilot-form" onSubmit={submit}>
        <label htmlFor="copilot-question">{t("Câu hỏi", "Question")}</label>
        <textarea id="copilot-question" value={draft} onChange={event => setDraft(event.target.value)}
          placeholder={t("Ví dụ: How often did customers buy again?", "Example: How often did customers buy again?")} maxLength={500} rows={2} required />
        <div className="copilot-actions">
          <label>{t('Chế độ', 'Mode')}<select value={mode} onChange={event => setMode(event.target.value as CopilotMode)}>
            <option value="local">Local</option><option value="gemini">Gemini</option>
          </select></label>
          <label>{t('Ngôn ngữ', 'Language')}<select value={locale} onChange={event => setLocale(event.target.value as CopilotLocale | '')}>
            <option value="">{t("Tự nhận diện", "Auto-detect")}</option><option value="vi">Tiếng Việt</option><option value="en">English</option>
          </select></label>
          <button className="button primary" type="submit" disabled={pending || !draft.trim()}>
            <Send size={16} /> {t('Gửi câu hỏi', 'Send question')}
          </button>
        </div>
        {mode === 'gemini' && <p className="copilot-notice">
          {t('Lượt này có thể gửi tín hiệu nghiệp vụ và số liệu tổng hợp đến Google Gemini. Văn bản câu hỏi được xử lý tại máy chủ BizIntel.', 'This request may send business signals and aggregate metrics to Google Gemini. BizIntel keeps the question text on the backend.')}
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
