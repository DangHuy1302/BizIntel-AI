import { useState, type FormEvent } from 'react'
import { ArrowUpRight, CheckCircle2, Database, Download, FileSpreadsheet, UploadCloud } from 'lucide-react'
import { api, ApiError, type DatasetPage, type ImportResult } from './api'
import { locales } from './format'
import { useLocale } from './localization'
import { useResource } from './resource'
import { Loading, RequestError } from './shared'

const messages: Record<string, [string, string]> = {
  MISSING_REQUIRED_VALUE: ["Thiếu giá trị bắt buộc", "Missing required value"],
  INVALID_VALUE: ["Giá trị không hợp lệ", "Invalid value"],
  FORMULA_NOT_ALLOWED: ["Ô chứa công thức", "Formula in cell"],
  UNKNOWN_COLUMN: ["Có tên cột ngoài mẫu", "Unknown header"],
  MISSING_REQUIRED_COLUMN: ["Thiếu cột bắt buộc", "Missing required column"],
  DUPLICATE_COLUMN: ["Tên cột xuất hiện nhiều lần", "Duplicate header"],
  CONFLICTING_LINE: ["Dòng trùng mã nhưng khác dữ liệu", "Conflicting duplicate line"],
  CONFLICTING_ORDER: ["Thông tin không thống nhất trong cùng đơn", "Conflicting order details"],
  CONFLICTING_PRODUCT: ["Tên hoặc danh mục sản phẩm không thống nhất", "Conflicting product details"],
  INVALID_WORKSHEET_COUNT: ["Tệp cần đúng một worksheet", "Expected exactly one worksheet"],
  EMPTY_DATASET: ["Tệp không có dòng dữ liệu", "No data rows"],
}

export function DataSources() {
  const { t, locale, count, displayDay } = useLocale()
  const [file, setFile] = useState<File | null>(null)
  const [result, setResult] = useState<ImportResult>()
  const [error, setError] = useState<Error>()
  const [busy, setBusy] = useState(false)
  const [offset, setOffset] = useState(0)
  const list = useResource<DatasetPage>('/datasets?offset=' + offset)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!file || busy) return
    setResult(undefined)
    setError(undefined)
    if (file.size > 10 * 1024 ** 2) {
      setError(new ApiError('Tệp vượt quá 10 MiB.', undefined, [], false, 'The file exceeds 10 MiB.'))
      return
    }
    const body = new FormData()
    body.set('file', file)
    setBusy(true)
    try {
      setResult(await api<ImportResult>('/datasets', { method: 'POST', body }))
      setOffset(0)
      list.retry()
    } catch (failure) {
      setError(failure instanceof Error ? failure : new Error())
    } finally {
      setBusy(false)
    }
  }

  return <>
    <div className="source-grid">
      <section className="panel source-panel">
        <h2>{t("Nhập tệp bán hàng", "Import sales file")}</h2>
        <p>{t("CSV UTF-8 hoặc Excel XLSX · tối đa 10 MiB và 50.000 dòng.", "UTF-8 CSV or Excel XLSX · up to 10 MiB and 50,000 rows.")}</p>
        <form onSubmit={submit} aria-busy={busy}>
          <div className="upload-area"><span className="tile-icon blue"><UploadCloud size={23} /></span>
            <label htmlFor="sales-file">{t("Chọn tệp CSV hoặc XLSX", "Choose CSV or XLSX file")}</label>
            <input id="sales-file" type="file" accept=".csv,.xlsx" required disabled={busy}
              onChange={event => { setFile(event.target.files?.[0] ?? null); setError(undefined); setResult(undefined) }} />
          </div>
          <button className="button primary mt-4" disabled={!file || busy} type="submit">
            <UploadCloud size={17} /> {busy ? t("Đang nhập…", "Importing…") : t("Nhập dữ liệu", "Import data")}
          </button>
          {busy && <span role="status" className="sr-only">{t("Đang kiểm tra tệp và lưu dữ liệu", "Validating and saving the file")}</span>}
        </form>
      </section>
      <aside className="panel source-panel">
        <span className="tile-icon green"><FileSpreadsheet size={22} /></span>
        <h2 className="mt-4">{t("Tệp mẫu giả lập", "Synthetic sample files")}</h2>
        <p>{t("Dùng cùng bảy dòng bán hàng ở cả hai định dạng để kiểm tra quy trình nhập.", "Both formats contain the same seven sales lines for import testing.")}</p>
        <div className="sample-links">
          <a className="button secondary" href="/sales-demo.csv" download><Download size={16} /> CSV</a>
          <a className="button secondary" href="/sales-demo.xlsx" download><Download size={16} /> XLSX</a>
        </div>
        <p>{t("Bộ bán hàng tổng hợp cả năm 2025 dùng để xem xu hướng và xếp hạng.", "Use the 2025 synthetic dataset to explore trends and rankings.")}</p>
        <div className="sample-links">
          <a className="button secondary" href="/business-demo.csv" download><Download size={16} /> {t('CSV bán hàng 2025', '2025 sales CSV')}</a>
        </div>
        <details className="schema"><summary>{t("Hợp đồng cột đầu vào", "Input column contract")}</summary>
          <p><code>order_id, line_id, order_date, customer_id, product_id, product_name, quantity, unit_price, unit_cost</code></p>
          <p><code>category</code>{t(' là tùy chọn. Dùng ngày YYYY-MM-DD và giá nguyên VND. Trong XLSX, lưu mã dưới dạng văn bản.', ' is optional. Use YYYY-MM-DD dates and whole VND amounts. Store identifiers as text in XLSX.')}</p>
        </details>
      </aside>
    </div>
    {result && <section className="panel result-box" role="status">
      <CheckCircle2 size={21} /><div><h2>{result.reused ? t("Bộ dữ liệu đã tồn tại", "Dataset already exists") : t("Nhập dữ liệu thành công", "Import completed")}</h2>
        <p>{result.dataset.original_name} · {count(result.dataset.row_count)} {t('dòng hợp lệ', 'valid rows')} · {count(result.dataset.duplicate_rows)} {t('trùng', 'duplicates')}
          · {count(result.dataset.skipped_blank_rows)} {t('dòng trống', 'blank rows')} · {count(result.dataset.missing_category_rows)} {t('chưa phân loại', 'uncategorized')}</p>
      </div><a className="button secondary" href={'/?dataset=' + result.dataset.id}>{t('Mở Overview', 'Open Overview')} <ArrowUpRight size={16} /></a>
    </section>}
    {error && <RequestError error={error} />}
    {error instanceof ApiError && error.issues.length > 0 && <section className="panel diagnostics">
      <h2>{t("Chi tiết lỗi nhập liệu", "Import errors")}</h2><div className="table-scroll" tabIndex={0} role="region" aria-label={t('Bảng nhập liệu', 'Import table')}><table>
        <thead><tr><th>{t("Dòng", "Rows")}</th><th>{t("Cột", "Column")}</th><th>{t("Vấn đề", "Issue")}</th></tr></thead>
        <tbody>{error.issues.map((issue, index) => <tr key={index}>
          <td>{issue.row}</td><td>{issue.column ?? '—'}</td><td>{messages[issue.code] ? t(...messages[issue.code]) : issue.code}</td>
        </tr>)}</tbody></table></div>
      {error.truncated && <p>{t("Chỉ hiển thị 50 vấn đề đầu tiên.", "Showing the first 50 issues.")}</p>}
    </section>}
    <section className="panel dataset-panel">
      <div className="section-heading"><Database size={20} /><div><h2>{t("Bộ dữ liệu đã nhập", "Imported datasets")}</h2>
        <p>{list.value ? count(list.value.total) + t(" bộ dữ liệu", " datasets") : t("Lịch sử nhập dữ liệu", "Import history")}</p></div></div>
      {list.loading && <Loading label={t("Đang tải danh sách…", "Loading datasets…")} />}
      {list.error && <RequestError error={list.error} retry={list.retry} />}
      {list.value?.total === 0 && <p className="empty-inline">{t("Chưa có bộ dữ liệu. Hãy nhập tệp bán hàng ở trên.", "No datasets yet. Import a sales file above.")}</p>}
      {list.value && list.value.items.length > 0 && <div className="table-scroll" tabIndex={0} role="region"
        aria-label={t('Bảng bộ dữ liệu đã nhập', 'Imported datasets table')}><table>
        <thead><tr><th>{t("Tệp nguồn", "Source file")}</th><th>{t("Định dạng", "Format")}</th><th>{t("Phạm vi ngày", "Date range")}</th><th>{t("Ngày nhập", "Imported")}</th><th>{t("Dòng", "Rows")}</th><th>{t("Phân tích", "Analysis")}</th></tr></thead>
        <tbody>{list.value.items.map(dataset => <tr key={dataset.id}><td className="file-name">{dataset.original_name}</td>
          <td>{dataset.source_format.toUpperCase()}</td><td>{displayDay(dataset.min_order_date)} – {displayDay(dataset.max_order_date)}</td>
          <td>{new Intl.DateTimeFormat(locales[locale], { dateStyle: 'short' }).format(new Date(dataset.imported_at))}</td>
          <td>{count(dataset.row_count)}</td><td><a aria-label={t("Mở ", "Open ") + dataset.original_name} href={'/?dataset=' + dataset.id}>{t("Mở ", "Open ")}<ArrowUpRight size={14} /></a></td>
        </tr>)}</tbody></table></div>}
      {list.value && list.value.total > list.value.limit && <div className="pagination">
        <button className="button secondary" disabled={offset === 0} onClick={() => setOffset(offset - 20)}>{t("Trang trước", "Previous page")}</button>
        <button className="button secondary" disabled={offset + 20 >= list.value.total} onClick={() => setOffset(offset + 20)}>{t("Trang sau", "Next page")}</button>
      </div>}
    </section>
  </>
}
