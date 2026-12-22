import { test, expect } from '@playwright/test'

import { admin, signInStaff } from './helpers'
test.beforeEach(async ({ page }) => {
  await signInStaff(page)
})

test('administration header search opens real filtered products and messages', async ({ page }) => {
  let search = ''
  await page.route('**/api/v1/admin/products/**', route => { search = new URL(route.request().url()).searchParams.get('search') || ''; return route.fulfill({ json: { count: 0, results: [] } }) })
  await page.route('**/api/v1/admin/categories/**', route => route.fulfill({ json: { count: 0, results: [] } }))
  await page.route('**/api/v1/auth/admin/customers/**', route => route.fulfill({ json: { count: 0, results: [] } }))
  await page.goto(`${admin}/customers`)
  await page.getByRole('textbox', { name: 'جستجوی محصولات در پنل', exact: true }).fill('SKU-TEST')
  await page.getByRole('button', { name: 'جستجوی محصولات در پنل', exact: true }).click()
  await expect(page).toHaveURL(`${admin}/products?search=SKU-TEST`)
  await expect.poll(() => search).toBe('SKU-TEST')
  await expect(page.locator('header').getByRole('link', { name: 'پیام‌های مشتریان', exact: true })).toHaveAttribute('href', '/messages')
})

test('order status filters and pagination reach the API', async ({ page }) => {
  const urls: URL[] = []
  await page.route('**/api/v1/admin/orders/**', route => {
    const url = new URL(route.request().url())
    urls.push(url)
    return route.fulfill({ json: { count: 45, results: [{ id: Number(url.searchParams.get('page') || 1), order_number: `ORDER-${url.searchParams.get('page') || 1}`, customer_name: 'Buyer', total: '100', status: 'paid', payment_status: 'paid', created_at: new Date().toISOString() }] } })
  })
  await page.goto(`${admin}/orders`)
  await expect(page.getByText('ORDER-1', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'صفحه بعد' }).click()
  await expect(page.getByText('ORDER-2', { exact: true })).toBeVisible()
  await page.getByLabel('فیلتر وضعیت سفارش').selectOption('paid')
  await expect.poll(() => urls.at(-1)?.searchParams.get('status')).toBe('paid')
  expect(urls.at(-1)?.searchParams.get('page')).toBe('1')
  expect(urls.at(-1)?.searchParams.has('filters')).toBe(false)
})

test('customer profile edits persist and all customer pages are reachable', async ({ page }) => {
  let customer = { id: 1, full_name: 'Old name', email: 'old@example.test', mobile: '09120000000', is_active: true }
  let saved: any
  await page.route('**/api/v1/auth/admin/customers/**', async route => {
    if (route.request().method() === 'PATCH') { saved = route.request().postDataJSON(); customer = { ...customer, ...saved }; return route.fulfill({ json: customer }) }
    return route.fulfill({ json: { count: 25, results: [customer] } })
  })
  await page.goto(`${admin}/customers`)
  await page.getByRole('button', { name: 'ویرایش اطلاعات مشتری' }).click()
  await page.getByLabel('نام کامل مشتری').fill('Edited name')
  await page.getByLabel('ایمیل مشتری').fill('edited@example.test')
  await page.getByRole('button', { name: 'ذخیره اطلاعات مشتری' }).click()
  await expect(page.getByText('Edited name', { exact: true })).toBeVisible()
  expect(saved).toEqual({ full_name: 'Edited name', email: 'edited@example.test' })
  const next = page.waitForRequest(req => req.url().includes('/auth/admin/customers/') && new URL(req.url()).searchParams.get('page') === '2')
  await page.getByRole('button', { name: 'صفحه بعد' }).click()
  await next
})
