import { expect, test } from '@playwright/test'
import { mkdir } from 'node:fs/promises'
import path from 'node:path'

const samples = path.resolve('../fixtures/synthetic')

test('imports a real dataset and verifies KPI, filter state and mobile layout', async ({ page }) => {
  await page.goto('/sources')
  await expect(page.getByText('Hệ thống sẵn sàng')).toBeVisible()
  await page.locator('#sales-file').setInputFiles(path.join(samples, 'sales-demo.csv'))
  await page.getByRole('button', { name: 'Nhập dữ liệu' }).click()
  await expect(page.getByRole('heading', { name: /Nhập dữ liệu thành công|Bộ dữ liệu đã tồn tại/ })).toBeVisible()
  const screenshotFolder = process.env.BIZINTEL_SCREENSHOTS
  if (screenshotFolder) {
    await mkdir(screenshotFolder, { recursive: true })
    await page.screenshot({ path: path.join(screenshotFolder, 'data-sources.png'), fullPage: true })
  }

  await page.getByRole('link', { name: 'Mở Overview' }).click()
  await page.getByLabel('Từ ngày', { exact: true }).fill('2025-01-04')
  await page.getByLabel('Đến hết ngày', { exact: true }).fill('2025-01-06')
  await page.getByRole('button', { name: 'Áp dụng' }).click()
  await expect(page.getByText('550 ₫', { exact: true })).toBeVisible()
  await expect(page.getByText('210 ₫', { exact: true })).toBeVisible()
  await expect(page.getByText('120,00% so với kỳ trước')).toBeVisible()
  await page.reload()
  await expect(page.getByText('550 ₫', { exact: true })).toBeVisible()
  await page.getByText('Xem bảng số liệu theo ngày').click()
  await expect(page.getByRole('cell', { name: '300 ₫' })).toBeVisible()
  await page.getByText('Xem bảng số liệu theo ngày').click()
  if (screenshotFolder) await page.screenshot({ path: path.join(screenshotFolder, 'overview.png'), fullPage: true })

  await page.setViewportSize({ width: 360, height: 800 })
  await page.getByRole('button', { name: 'Menu điều hướng' }).click()
  await expect(page.getByRole('link', { name: 'Data Sources', exact: true })).toBeVisible()
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360)
})

test('shows diagnostics for invalid rows', async ({ page }) => {
  await page.goto('/sources')
  await page.locator('#sales-file').setInputFiles({
    name: 'invalid.csv', mimeType: 'text/csv',
    buffer: Buffer.from('order_id,line_id,order_date,customer_id,product_id,product_name,quantity,unit_price,unit_cost\nO1,L1,2025-01-01,C1,P1,Alpha,1,100,'),
  })
  await page.getByRole('button', { name: 'Nhập dữ liệu' }).click()
  await expect(page.getByRole('heading', { name: 'Chi tiết lỗi nhập liệu' })).toBeVisible()
  await expect(page.getByRole('cell', { name: 'unit_cost' })).toBeVisible()
})
