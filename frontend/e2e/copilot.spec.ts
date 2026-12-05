import { expect, test, type APIRequestContext } from '@playwright/test'
import { mkdir, readFile } from 'node:fs/promises'
import path from 'node:path'

async function importDataset(request: APIRequestContext, name: string) {
  const buffer = await readFile(path.resolve('../fixtures/synthetic', name))
  const response = await request.post('/api/v1/datasets', {
    multipart: { file: { name, mimeType: 'text/csv', buffer } },
  })
  expect(response.ok()).toBeTruthy()
  return (await response.json()).dataset.id as string
}

function copilotPath(id: string, from = '2025-01-04', to = '2025-01-06') {
  return '/copilot?' + new URLSearchParams({ dataset: id, from, to })
}

test('directs the user to Data Sources when no dataset is available', async ({ page }) => {
  await page.route('**/api/v1/datasets?limit=50', route =>
    route.fulfill({ json: { items: [], total: 0, limit: 50, offset: 0 } }))
  await page.goto('/copilot')
  await expect(page.getByRole('heading', { name: 'Chưa có bộ dữ liệu' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Nhập dữ liệu' })).toHaveAttribute('href', '/sources')
})

test('answers a real bilingual turn, shows evidence, copies text and fits a mobile viewport', async ({ page, request, context }) => {
  const id = await importDataset(request, 'sales-demo.csv')
  const scriptErrors: string[] = []
  const apiFailures: string[] = []
  page.on('pageerror', error => scriptErrors.push(error.message))
  page.on('console', message => { if (message.type() === 'error') scriptErrors.push(message.text()) })
  page.on('response', response => {
    if (response.url().includes('/api/') && !response.ok()) apiFailures.push(response.url())
  })
  await page.goto(copilotPath(id))
  await expect(page.getByRole('heading', { name: 'Phạm vi phân tích' })).toBeVisible()
  await expect(page.getByText('04/01/2025 – 06/01/2025', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Doanh thu và lợi nhuận kỳ này?' }).click()
  const firstAnswer = page.getByRole('article', { name: 'Câu trả lời Copilot' }).first()
  await expect(firstAnswer).toContainText('550 VND')
  await expect(firstAnswer.getByRole('definition').filter({ hasText: '550 ₫' })).toBeVisible()
  await firstAnswer.getByText(/Xem chi tiết bằng chứng/).click()
  await expect(firstAnswer.getByRole('cell', { name: '250 ₫', exact: true })).toBeVisible()
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await firstAnswer.getByRole('button', { name: 'Sao chép câu trả lời' }).click()
  await expect(firstAnswer.getByText('Đã sao chép')).toBeVisible()
  expect(await page.evaluate(() => navigator.clipboard.readText())).toContain('550 VND')

  await page.getByRole('textbox', { name: 'Câu hỏi', exact: true }).fill('How often did customers buy again?')
  await page.getByRole('button', { name: 'Gửi câu hỏi' }).click()
  const secondAnswer = page.getByRole('article', { name: 'Câu trả lời Copilot' }).nth(1)
  await expect(secondAnswer).toContainText('Repeat purchase rate: 33.33%')
  expect(scriptErrors).toEqual([])
  expect(apiFailures).toEqual([])

  await page.setViewportSize({ width: 360, height: 800 })
  await expect(secondAnswer).toBeVisible()
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360)
})

test('gemini falls back, clears the conversation on period and dataset changes, and explains empty periods', async ({ page, request }) => {
  const first = await importDataset(request, 'sales-demo.csv')
  const other = await importDataset(request, 'business-demo.csv')
  await page.goto(copilotPath(first))
  await page.getByRole('combobox', { name: 'Chế độ' }).selectOption('gemini')
  await expect(page.getByText('Lượt này có thể gửi tín hiệu nghiệp vụ', { exact: false })).toBeVisible()
  await page.getByRole('textbox', { name: 'Câu hỏi', exact: true }).fill('What is revenue?')
  await page.getByRole('button', { name: 'Gửi câu hỏi' }).click()
  await expect(page.getByText('Đã chuyển sang Local.', { exact: false })).toBeVisible()
  await expect(page.getByRole('combobox', { name: 'Chế độ' })).toHaveValue('local')

  await page.getByLabel('Từ ngày', { exact: true }).fill('2025-02-01')
  await page.getByLabel('Đến hết ngày', { exact: true }).fill('2025-02-02')
  await page.getByRole('button', { name: 'Áp dụng' }).click()
  await expect(page.getByRole('article', { name: 'Câu trả lời Copilot' })).toHaveCount(0)
  await page.getByRole('button', { name: 'Doanh thu và lợi nhuận kỳ này?' }).click()
  await expect(page.getByText('Không có dữ liệu trong kỳ', { exact: true })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Bằng chứng từ dữ liệu' })).toHaveCount(0)
  await page.getByRole('combobox', { name: 'Bộ dữ liệu' }).selectOption(other)
  await expect(page.getByLabel('Đến hết ngày', { exact: true })).toHaveValue('2025-12-31')
  await expect(page.getByRole('article', { name: 'Câu trả lời Copilot' })).toHaveCount(0)
  await expect(page.locator('.copilot-scope')).toContainText('business-demo.csv')
})

test('shows pending and retry states, then renders the real answer', async ({ page, request }) => {
  const id = await importDataset(request, 'sales-demo.csv')
  let release!: () => void
  const gate = new Promise<void>(resolve => { release = resolve })
  let attempted = false
  await page.route('**/api/v1/datasets/*/copilot', async route => {
    if (attempted) return route.continue()
    attempted = true
    await gate
    await route.fulfill({ status: 503, json: { error: { code: 'SERVICE_UNAVAILABLE', request_id: 'test-copilot-503' } } })
  })
  await page.goto(copilotPath(id))
  await page.getByRole('button', { name: 'Xu hướng doanh thu theo tháng' }).click()
  try {
    await expect(page.getByText('Đang truy vấn và phân tích…')).toBeVisible()
  } finally {
    release()
  }
  await expect(page.getByRole('alert')).toContainText('test-copilot-503')
  await page.getByRole('button', { name: 'Thử lại' }).click()
  await expect(page.getByRole('cell', { name: '2025-01' })).toBeVisible()
})

test('renders actual Copilot and ranking evidence for the synthetic business dataset', async ({ page, request }) => {
  const id = await importDataset(request, 'business-demo.csv')
  const screenshots = process.env.BIZINTEL_COPILOT_SCREENSHOTS
  await page.setViewportSize({ width: 1440, height: 1050 })
  const url = copilotPath(id, '2025-12-01', '2025-12-31')
  await page.goto(url)
  await page.getByRole('button', { name: 'Doanh thu và lợi nhuận kỳ này?' }).click()
  await expect(page.getByRole('heading', { name: 'Bằng chứng từ dữ liệu' })).toBeVisible()
  await expect(page.getByRole('article', { name: 'Câu trả lời Copilot' })).toContainText('business-demo.csv')
  if (screenshots) {
    await mkdir(screenshots, { recursive: true })
    await page.screenshot({ path: path.join(screenshots, 'copilot.png'), fullPage: true })
  }
  await page.goto(url)
  await page.getByRole('button', { name: 'Top 5 sản phẩm theo lợi nhuận' }).click()
  const evidence = page.getByRole('region', { name: 'Bảng bằng chứng Copilot' })
  await expect(evidence.locator('tbody tr')).toHaveCount(5)
  if (screenshots) await page.screenshot({ path: path.join(screenshots, 'copilot-evidence.png'), fullPage: true })
})
