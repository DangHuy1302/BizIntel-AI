import { expect, test, type APIRequestContext } from '@playwright/test'
import { mkdir, readFile } from 'node:fs/promises'
import path from 'node:path'

async function importDemo(request: APIRequestContext, name: string) {
  const buffer = await readFile(path.resolve('../fixtures/synthetic', name))
  const response = await request.post('/api/v1/datasets', {
    multipart: { file: { name, mimeType: 'text/csv', buffer } },
  })
  expect(response.ok()).toBeTruthy()
  return (await response.json()).dataset.id as string
}

test('keeps the dataset and period across all three dashboards', async ({ page, request }) => {
  const id = await importDemo(request, 'sales-demo.csv')
  const query = new URLSearchParams({ dataset: id, from: '2025-01-04', to: '2025-01-06' })
  const browserErrors: string[] = []
  const failedApi: string[] = []
  page.on('pageerror', error => browserErrors.push(error.message))
  page.on('console', message => { if (message.type() === 'error') browserErrors.push(message.text()) })
  page.on('response', response => { if (response.url().includes('/api/') && !response.ok()) failedApi.push(response.url()) })

  await page.goto('/?' + query)
  await expect(page.getByText('550 ₫', { exact: true })).toBeVisible()
  await page.getByRole('link', { name: 'Sales', exact: true }).click()
  await expect(page.getByText('550 ₫', { exact: true })).toBeVisible()
  await expect(page.getByText('138 ₫', { exact: true })).toBeVisible()
  await page.getByLabel('Nhóm thời gian').selectOption('month')
  await page.getByText('Xem bảng số liệu theo tháng').click()
  await expect(page.getByRole('cell', { name: '2025-01' })).toBeVisible()
  await page.getByLabel('Nhóm xếp hạng').selectOption('category')
  await expect(page.getByRole('cell', { name: 'Chưa phân loại' })).toBeVisible()
  await page.getByLabel('Xếp theo').selectOption('gross_profit')
  await expect(page.getByRole('cell', { name: '150 ₫' }).first()).toBeVisible()

  await page.getByRole('link', { name: 'Customers', exact: true }).click()
  await expect(page.getByText('183 ₫', { exact: true })).toBeVisible()
  await expect(page.getByText('33,33%', { exact: true })).toHaveCount(2)
  await expect(page.getByRole('cell', { name: 'C3' })).toBeVisible()
  await expect(page.getByLabel('Từ ngày')).toHaveValue('2025-01-04')
  await page.getByText('Xem bảng khách hàng theo ngày').click()
  await expect(page.getByRole('cell', { name: '06/01/2025' }).first()).toBeVisible()

  await page.setViewportSize({ width: 360, height: 800 })
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360)
  await page.getByRole('button', { name: 'Menu điều hướng' }).click()
  await page.getByRole('link', { name: 'Sales', exact: true }).click()
  await expect(page.getByText('138 ₫', { exact: true })).toBeVisible()
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360)
  expect(browserErrors).toEqual([])
  expect(failedApi).toEqual([])
})

test('shows loading, empty period, error, and retry', async ({ page, request }) => {
  const id = await importDemo(request, 'sales-demo.csv')
  const query = new URLSearchParams({ dataset: id, from: '2025-02-01', to: '2025-02-02' })
  let release!: () => void
  const gate = new Promise<void>(resolve => { release = resolve })
  let attempted = false
  await page.route('**/analytics/customers?*', async route => {
    if (attempted) return route.continue()
    attempted = true
    await gate
    await route.fulfill({ status: 503, json: { error: { code: 'SERVICE_UNAVAILABLE', request_id: 'test-503' } } })
  })
  await page.goto('/customers?' + query)
  try {
    await expect(page.getByText('Đang phân tích khách hàng…')).toBeVisible()
  } finally {
    release()
  }
  await expect(page.getByRole('alert')).toContainText('test-503')
  await page.getByRole('button', { name: 'Thử lại' }).click()
  await expect(page.getByText('Không có khách hàng trong kỳ này.')).toBeVisible()
  await expect(page.getByLabel('Từ ngày')).toHaveValue('2025-02-01')
  await page.getByRole('link', { name: 'Sales', exact: true }).click()
  await expect(page.getByText('Không có đơn hàng trong kỳ này.', { exact: false })).toBeVisible()
})

test('links the date-range error and opens the trend table by keyboard', async ({ page, request }) => {
  const id = await importDemo(request, 'sales-demo.csv')
  await page.setViewportSize({ width: 360, height: 800 })
  await page.goto('/?' + new URLSearchParams({ dataset: id, from: '2025-01-04', to: '2025-01-06' }))

  const start = page.getByLabel('Từ ngày')
  const end = page.getByLabel('Đến hết ngày')
  await start.fill('2025-01-07')
  await page.getByRole('button', { name: 'Áp dụng' }).press('Enter')
  await expect(page.getByRole('alert')).toBeVisible()
  for (const input of [start, end]) {
    await expect(input).toHaveAttribute('aria-invalid', 'true')
    await expect(input).toHaveAccessibleDescription('Chọn khoảng ngày hợp lệ từ 1 đến 366 ngày.')
  }
  await start.fill('2025-01-04')
  await expect(page.getByRole('alert')).toHaveCount(0)
  const trendTable = page.getByText('Xem bảng số liệu theo ngày')
  await trendTable.press('Enter')
  await page.keyboard.press('Tab')
  const tableRegion = page.getByRole('region', { name: 'Xem bảng số liệu theo ngày' })
  await expect(tableRegion).toBeFocused()
  await expect(tableRegion.getByRole('cell', { name: '300 ₫' })).toBeVisible()
})

test('keeps the current chart when a previous grouping request is delayed', async ({ page, request }) => {
  const id = await importDemo(request, 'sales-demo.csv')
  let release!: () => void
  const delayed = new Promise<void>(resolve => { release = resolve })
  const monthly = page.waitForRequest(url => url.url().includes('group_by=month'))
  await page.route('**/analytics/sales?**group_by=month', async route => {
    await delayed
    await route.continue().catch(() => undefined)
  })
  await page.goto('/sales?' + new URLSearchParams({ dataset: id, from: '2025-01-04', to: '2025-01-06' }))
  const grain = page.getByLabel('Nhóm thời gian')
  const dailyTable = page.getByText('Xem bảng số liệu theo ngày')
  await expect(dailyTable).toBeVisible()
  try {
    await grain.selectOption('month')
    await monthly
    await expect(page.getByText('Đang tính KPI bán hàng…')).toBeVisible()
    await grain.selectOption('day')
    await expect(dailyTable).toBeVisible()
  } finally {
    release()
  }
  await page.unrouteAll({ behavior: 'wait' })
  await dailyTable.click()
  await expect(page.getByRole('cell', { name: '06/01/2025' })).toBeVisible()
  await expect(page.getByText('Xem bảng số liệu theo tháng')).toHaveCount(0)
})

test('loads and pages the synthetic business dataset', async ({ page, request }) => {
  const id = await importDemo(request, 'business-demo.csv')
  const screenshotFolder = process.env.BIZINTEL_SCREENSHOTS
  await page.setViewportSize({ width: 1440, height: 1280 })
  const salesQuery = new URLSearchParams({ dataset: id, from: '2025-07-01', to: '2025-12-31' })
  const customerQuery = new URLSearchParams({ dataset: id, from: '2025-12-01', to: '2025-12-31' })
  await page.goto('/sales?' + salesQuery)
  await page.getByLabel('Nhóm thời gian').selectOption('month')
  const rank = page.getByRole('region', { name: 'Bảng xếp hạng bán hàng' })
  await expect(rank.locator('tbody tr')).toHaveCount(8)
  await expect(page.getByText('business-demo.csv · VND', { exact: true })).toBeVisible()
  if (screenshotFolder) {
    await mkdir(screenshotFolder, { recursive: true })
    await page.screenshot({ path: path.join(screenshotFolder, 'sales.png'), fullPage: true })
  }
  await page.getByRole('button', { name: 'Trang sau' }).click()
  await expect(rank.getByRole('cell', { name: '9', exact: true })).toBeVisible()

  await page.goto('/customers?' + customerQuery)
  const buyers = page.getByRole('region', { name: 'Bảng xếp hạng khách hàng' })
  await expect(buyers.locator('tbody tr')).toHaveCount(8)
  await expect(page.getByRole('heading', { name: 'Tần suất mua hàng' })).toBeVisible()
  if (screenshotFolder) {
    await page.screenshot({ path: path.join(screenshotFolder, 'customers.png'), fullPage: true })
  }
  await page.getByRole('button', { name: 'Trang sau' }).click()
  await expect(buyers.locator('tbody tr').first().getByRole('cell').first()).toHaveText('9')
})
