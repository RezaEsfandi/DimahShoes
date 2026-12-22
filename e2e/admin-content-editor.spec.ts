import { test, expect } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { admin, signInStaff } from './helpers'

test('content drafts survive sidebar navigation and publish ordered menu entries', async ({ page }) => {
  let published = JSON.parse(readFileSync('backend/accounts/storefront_defaults.json', 'utf8'))
  await signInStaff(page)
  await page.route('**/api/v1/auth/admin/storefront/', async route => {
    if (route.request().method() === 'PUT') published = route.request().postDataJSON()
    await route.fulfill({ json: published })
  })
  await page.route('**/api/v1/auth/admin/customers/**', route => route.fulfill({ json: { count: 0, results: [] } }))
  await page.goto(`${admin}/site-content`)
  const preview = page.getByRole('img', { name: 'پیش‌نمایش تصویر بنر اصلی', exact: true })
  if (process.env.E2E_PUBLIC_STOREFRONT_URL) {
    await expect(preview).toHaveAttribute('src', `${process.env.E2E_PUBLIC_STOREFRONT_URL}${published.home.hero.image}`)
  } else {
    await expect(preview).toHaveAttribute('src', new RegExp(`:3300${published.home.hero.image.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`))
  }
  await page.getByLabel('نام فروشگاه', { exact: true }).fill('پیش‌نویس حفظ‌شده')
  const secondLabel = published.navigation[1].label
  await page.getByRole('button', { name: 'بالا بردن پیوندهای منوی اصلی 2', exact: true }).click()
  // Real sidebar navigation unmounts the editor without a full page load.
  await page.locator('a[href="/customers"]').click()
  await expect(page.getByRole('heading', { name: 'مدیریت مشتریان', exact: true })).toBeVisible()
  await page.locator('a[href="/site-content"]').click()
  await expect(page.getByLabel('نام فروشگاه', { exact: true })).toHaveValue('پیش‌نویس حفظ‌شده')
  expect(published.brand.name).not.toBe('پیش‌نویس حفظ‌شده')
  await page.getByRole('button', { name: 'ذخیره محتوای سایت', exact: true }).click()
  await expect(page.getByRole('status')).toContainText('ذخیره و منتشر شد')
  expect(published.brand.name).toBe('پیش‌نویس حفظ‌شده')
  expect(published.navigation[0].label).toBe(secondLabel)
  await page.reload()
  await expect(page.getByLabel('نام فروشگاه', { exact: true })).toHaveValue('پیش‌نویس حفظ‌شده')
  await expect(page.getByText('تغییرهای ذخیره‌نشده دارید', { exact: true })).toHaveCount(0)
})
