import { useState, type FormEvent } from 'react'
import { ArrowUpRight, CheckCircle2, Database, Download, FileSpreadsheet, UploadCloud } from 'lucide-react'
import { api, ApiError, type DatasetPage, type ImportResult } from './api'
import { count, displayDay } from './format'
import { useResource } from './resource'
import { Loading, RequestError } from './shared'

const messages: Record<string, string> = {
  MISSING_REQUIRED_VALUE: 'Thiếu giá trị bắt buộc',
  INVALID_VALUE: 'Giá trị không hợp lệ',
  FORMULA_NOT_ALLOWED: 'Ô chứa công thức',
  UNKNOWN_COLUMN: 'Có tên cột ngoài mẫu',
  MISSING_REQUIRED_COLUMN: 'Thiếu cột bắt buộc',
  DUPLICATE_COLUMN: 'Tên cột xuất hiện nhiều lần',
  CONFLICTING_LINE: 'Dòng trùng mã nhưng khác dữ liệu',
  CONFLICTING_ORDER: 'Thông tin không thống nhất trong cùng đơn',
  CONFLICTING_PRODUCT: 'Tên hoặc danh mục sản phẩm không thống nhất',
  INVALID_WORKSHEET_COUNT: 'Tệp cần đúng một worksheet',
  EMPTY_DATASET: 'Tệp không có dòng dữ liệu',
}

export function DataSources() {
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
      setError(new ApiError('Tệp vượt quá 10 MiB.'))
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
        <h2>Nhập tệp bán hàng</h2>
        <p>CSV UTF-8 hoặc Excel XLSX · tối đa 10 MiB và 50.000 dòng.</p>
        <form onSubmit={submit} aria-busy={busy}>
          <div className="upload-area"><span className="tile-icon blue"><UploadCloud size={23} /></span>
            <label htmlFor="sales-file">Chọn tệp CSV hoặc XLSX</label>
            <input id="sales-file" type="file" accept=".csv,.xlsx" required disabled={busy}
              onChange={event => { setFile(event.target.files?.[0] ?? null); setError(undefined); setResult(undefined) }} />
          </div>
          <button className="button primary mt-4" disabled={!file || busy} type="submit">
            <UploadCloud size={17} /> {busy ? 'Đang nhập…' : 'Nhập dữ liệu'}
          </button>
          {busy && <span role="status" className="sr-only">Đang kiểm tra tệp và lưu dữ liệu</span>}
        </form>
      </section>
      <aside className="panel source-panel">
        <span className="tile-icon green"><FileSpreadsheet size={22} /></span>
        <h2 className="mt-4">Tệp mẫu giả lập</h2>
        <p>Dùng cùng bảy dòng bán hàng ở cả hai định dạng để kiểm tra quy trình nhập.</p>
        <div className="sample-links">
          <a className="button secondary" href="/sales-demo.csv" download><Download size={16} /> CSV</a>
          <a className="button secondary" href="/sales-demo.xlsx" download><Download size={16} /> XLSX</a>
        </div>
        <p>Bộ bán hàng tổng hợp cả năm 2025 dùng để xem xu hướng và xếp hạng.</p>
        <div className="sample-links">
          <a className="button secondary" href="/business-demo.csv" download><Download size={16} /> CSV bán hàng 2025</a>
        </div>
        <details className="schema"><summary>Hợp đồng cột đầu vào</summary>
          <p><code>order_id, line_id, order_date, customer_id, product_id, product_name, quantity, unit_price, unit_cost</code></p>
          <p><code>category</code> là tùy chọn. Dùng ngày YYYY-MM-DD và giá nguyên VND. Trong XLSX, lưu mã dưới dạng văn bản.</p>
        </details>
      </aside>
    </div>
    {result && <section className="panel result-box" role="status">
      <CheckCircle2 size={21} /><div><h2>{result.reused ? 'Bộ dữ liệu đã tồn tại' : 'Nhập dữ liệu thành công'}</h2>
        <p>{result.dataset.original_name} · {count(result.dataset.row_count)} dòng hợp lệ · {result.dataset.duplicate_rows} trùng
          · {result.dataset.skipped_blank_rows} dòng trống · {result.dataset.missing_category_rows} chưa phân loại</p>
      </div><a className="button secondary" href={'/?dataset=' + result.dataset.id}>Mở Overview <ArrowUpRight size={16} /></a>
    </section>}
    {error && <RequestError error={error} />}
    {error instanceof ApiError && error.issues.length > 0 && <section className="panel diagnostics">
      <h2>Chi tiết lỗi nhập liệu</h2><div className="table-scroll"><table>
        <thead><tr><th>Dòng</th><th>Cột</th><th>Vấn đề</th></tr></thead>
        <tbody>{error.issues.map((issue, index) => <tr key={index}>
          <td>{issue.row}</td><td>{issue.column ?? '—'}</td><td>{messages[issue.code] ?? issue.code}</td>
        </tr>)}</tbody></table></div>
      {error.truncated && <p>Chỉ hiển thị 50 vấn đề đầu tiên.</p>}
    </section>}
    <section className="panel dataset-panel">
      <div className="section-heading"><Database size={20} /><div><h2>Bộ dữ liệu đã nhập</h2>
        <p>{list.value ? count(list.value.total) + ' bộ dữ liệu' : 'Lịch sử nhập dữ liệu'}</p></div></div>
      {list.loading && <Loading label="Đang tải danh sách…" />}
      {list.error && <RequestError error={list.error} retry={list.retry} />}
      {list.value?.total === 0 && <p className="empty-inline">Chưa có bộ dữ liệu. Hãy nhập tệp bán hàng ở trên.</p>}
      {list.value && list.value.items.length > 0 && <div className="table-scroll"><table>
        <thead><tr><th>Tệp nguồn</th><th>Định dạng</th><th>Phạm vi ngày</th><th>Ngày nhập</th><th>Dòng</th><th>Phân tích</th></tr></thead>
        <tbody>{list.value.items.map(dataset => <tr key={dataset.id}><td className="file-name">{dataset.original_name}</td>
          <td>{dataset.source_format.toUpperCase()}</td><td>{displayDay(dataset.min_order_date)} – {displayDay(dataset.max_order_date)}</td>
          <td>{new Intl.DateTimeFormat('vi-VN', { dateStyle: 'short' }).format(new Date(dataset.imported_at))}</td>
          <td>{count(dataset.row_count)}</td><td><a aria-label={'Mở ' + dataset.original_name} href={'/?dataset=' + dataset.id}>Mở <ArrowUpRight size={14} /></a></td>
        </tr>)}</tbody></table></div>}
      {list.value && list.value.total > list.value.limit && <div className="pagination">
        <button className="button secondary" disabled={offset === 0} onClick={() => setOffset(offset - 20)}>Trang trước</button>
        <button className="button secondary" disabled={offset + 20 >= list.value.total} onClick={() => setOffset(offset + 20)}>Trang sau</button>
      </div>}
    </section>
  </>
}
