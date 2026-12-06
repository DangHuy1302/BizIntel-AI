import { expect, test, type APIRequestContext } from '@playwright/test'
import { mkdir, readFile } from 'node:fs/promises'
import path from 'node:path'

async function importDemo(request: APIRequestContext, name = 'sales-demo.csv') {
  const buffer = await readFile(path.resolve('../fixtures/synthetic', name))
  const response = await request.post('/api/v1/datasets', {
    multipart: { file: { name, mimeType: 'text/csv', buffer } },
  })
  expect(response.ok()).toBeTruthy()
  return (await response.json()).dataset.id as string
}

function reportPath(dataset: string, from = '2025-01-04', to = '2025-01-06') {
  return '/reports?' + new URLSearchParams({ dataset, from, to })
}

test('opens a report from Overview and downloads matching UTF-8 CSV, including an empty period', async ({ page, request }) => {
  const id = await importDemo(request)
  await page.goto('/?' + new URLSearchParams({ dataset: id, from: '2025-01-04', to: '2025-01-06' }))
  await page.getByRole('link', { name: 'Reports', exact: true }).click()
  await expect(page.locator('.report-scope')).toContainText('sales-demo.csv')
  await expect(page.locator('.report-scope')).toContainText('01/01/2025 – 03/01/2025')
  const table = page.getByRole('region', { name: 'Bảng chỉ số báo cáo' })
  await expect(table.getByRole('row', { name: /Doanh thu 550 ₫ 250 ₫/ })).toBeVisible()
  await expect(table.getByRole('row', { name: /Khách mua lặp 1 0/ })).toBeVisible()

  const downloadEvent = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Xuất CSV' }).click()
  const result = await downloadEvent
  const bytes = await readFile(await result.path())
  expect(bytes.subarray(0, 3)).toEqual(Buffer.from([0xef, 0xbb, 0xbf]))
  expect(result.suggestedFilename()).toBe(`bizintel-summary-${id}-2025-01-04-2025-01-07.csv`)
  const lines = bytes.toString('utf8').slice(1).trim().split(/\r?\n/)
  expect(lines[0]).toBe('dataset_id,from,to,comparison_from,comparison_to,currency,has_data,comparison_has_data,metric,current_value,previous_value')
  expect(lines).toContain(`${id},2025-01-04,2025-01-07,2025-01-01,2025-01-04,VND,true,true,revenue,550,250`)
  await expect(page.getByText('Đã tạo tệp CSV.')).toBeVisible()

  await page.goto(reportPath(id, '2025-01-07', '2025-01-07'))
  await expect(page.getByText('Kỳ hiện tại không có giao dịch.', { exact: false })).toBeVisible()
  await expect(table.getByRole('row', { name: /Doanh thu 0 ₫ 300 ₫/ })).toBeVisible()
  await expect(table.getByRole('row', { name: /Biên lợi nhuận gộp —/ })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Xuất CSV' })).toBeEnabled()
})

test('recovers from a report export failure', async ({ page, request }) => {
  const id = await importDemo(request)
  let fail = true
  await page.route('**/reports/summary.csv?*', route => {
    if (!fail) return route.continue()
    fail = false
    return route.fulfill({ status: 503, json: { error: { code: 'SERVICE_UNAVAILABLE', request_id: 'export-check' } } })
  })
  await page.goto(reportPath(id))
  await page.getByRole('button', { name: 'Xuất CSV' }).click()
  await expect(page.getByRole('alert')).toContainText('export-check')
  const download = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Thử lại' }).click()
  expect(await (await download).failure()).toBeNull()
  await expect(page.getByText('Đã tạo tệp CSV.')).toBeVisible()
})

test('saves settings, applies English across navigation and restores the preference', async ({ page, request }) => {
  const baseline = await (await request.get('/api/v1/settings')).json()
  try {
    expect((await request.patch('/api/v1/settings', { data: { default_locale: 'vi', gemini_enabled: false } })).ok()).toBeTruthy()
    await page.goto('/settings')
    await expect(page.getByText('Disabled', { exact: true })).toBeVisible()
    await page.getByLabel('Ngôn ngữ mặc định').selectOption('en')
    await page.getByRole('checkbox', { name: /Cho phép dùng Gemini/ }).check()
    await page.route('**/api/v1/settings', route => route.request().method() === 'PATCH'
      ? route.fulfill({ status: 503, json: { error: { code: 'SERVICE_UNAVAILABLE', request_id: 'settings-check' } } })
      : route.continue(), { times: 1 })
    await page.getByRole('button', { name: 'Lưu cấu hình' }).click()
    await expect(page.getByRole('alert')).toContainText('settings-check')
    await expect(page.getByLabel('Ngôn ngữ mặc định')).toHaveValue('en')
    await page.getByRole('button', { name: 'Lưu cấu hình' }).click()
    await expect(page.getByText('Preferences saved.')).toBeVisible()
    await expect(page.locator('html')).toHaveAttribute('lang', 'en')
    await expect(page.getByText(/^(Unconfigured|Configured)$/)).toBeVisible()
    await page.reload()
    await expect(page.getByLabel('Default language')).toHaveValue('en')
    await expect(page.getByRole('checkbox', { name: /Allow Gemini/ })).toBeChecked()
    await page.getByRole('link', { name: 'Overview', exact: true }).click()
    await expect(page.getByRole('heading', { name: 'Sales trend' })).toBeVisible()
    await expect(page.getByLabel('Dataset')).toBeVisible()
    for (const [name, heading] of [
      ['Data Sources', 'Import sales file'],
      ['Sales', 'Sales trend'],
      ['Customers', 'Customer trend'],
      ['AI Copilot', 'Analysis scope'],
      ['Reports', 'Report preview'],
    ]) {
      await page.getByRole('link', { name, exact: true }).click()
      await expect(page.getByRole('heading', { name: heading, exact: true })).toBeVisible()
      await expect(page.locator('html')).toHaveAttribute('lang', 'en')
    }
  } finally {
    expect((await request.patch('/api/v1/settings', { data: {
      default_locale: baseline.default_locale, gemini_enabled: baseline.gemini_enabled,
    } })).ok()).toBeTruthy()
  }
})

test('navigates all screens without overflow or errors on desktop, tablet and mobile', async ({ page, request }) => {
  const id = await importDemo(request)
  const problems: string[] = []
  page.on('pageerror', error => problems.push(error.message))
  page.on('console', message => { if (['error', 'warning'].includes(message.type())) problems.push(message.text()) })
  page.on('response', response => { if (response.url().includes('/api/') && !response.ok()) problems.push(response.url()) })
  const screens = [
    ['Overview', 'Xu hướng bán hàng'], ['Data Sources', 'Nhập tệp bán hàng'], ['Sales', 'Xu hướng bán hàng'],
    ['Customers', 'Xu hướng khách hàng'], ['AI Copilot', 'Phạm vi phân tích'],
    ['Reports', 'Bản xem trước báo cáo'], ['Settings', 'Tùy chọn ứng dụng'],
  ]
  for (const width of [1440, 900, 360]) {
    await page.setViewportSize({ width, height: 900 })
    await page.goto(reportPath(id))
    for (const [name, loadedHeading] of screens) {
      if (width === 360) {
        const menu = page.getByRole('button', { name: /Menu điều hướng|Navigation menu/ })
        await menu.press('Enter')
        if (name === 'Overview') {
          const link = page.getByRole('link', { name: 'Overview', exact: true })
          await link.focus()
          await link.press('Escape')
          await expect(menu).toBeFocused()
          await expect(menu).toHaveAttribute('aria-expanded', 'false')
          await menu.press('Enter')
        }
      }
      await page.getByRole('link', { name, exact: true }).click()
      await expect(page.getByRole('heading', { name, level: 1 })).toBeVisible()
      await expect(page.getByRole('heading', { name: loadedHeading, exact: true })).toBeVisible()
      await expect(page.getByRole('status').filter({ hasText: 'Hệ thống sẵn sàng' })).toBeVisible()
      await expect(page.locator('[aria-busy="true"]')).toHaveCount(0)
      if (name === 'Data Sources' && width === 360) {
        const sources = page.getByRole('region', { name: 'Bảng bộ dữ liệu đã nhập' })
        await sources.press('ArrowRight')
        await expect(sources).toBeFocused()
        await expect.poll(() => sources.evaluate(element => element.scrollLeft)).toBeGreaterThan(0)
      }
      await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width)
    }
  }
  expect(problems).toEqual([])
})

test('captures the real Reports and Settings screens', async ({ page, request }) => {
  const folder = process.env.BIZINTEL_M5_SCREENSHOTS
  const id = await importDemo(request, 'business-demo.csv')
  await page.goto(reportPath(id, '2025-12-01', '2025-12-31'))
  await expect(page.getByRole('region', { name: 'Bảng chỉ số báo cáo' })).toBeVisible()
  await expect(page.locator('.chart svg').first()).toBeVisible()
  if (folder) {
    await mkdir(folder, { recursive: true })
    await page.screenshot({ path: path.join(folder, 'reports.png'), fullPage: true })
  }
  await page.goto('/settings')
  await expect(page.getByRole('heading', { name: 'Tùy chọn ứng dụng' })).toBeVisible()
  if (folder) await page.screenshot({ path: path.join(folder, 'settings.png'), fullPage: true })
})
