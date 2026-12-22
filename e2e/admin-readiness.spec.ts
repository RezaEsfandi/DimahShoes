import { test, expect } from '@playwright/test'

import { admin, signInStaff } from './helpers'

test.beforeEach(async ({ page }) => {
  await signInStaff(page)
})

test('customer messages can be marked read from administration', async ({ page }) => {
  let read = false
  await page.route('**/api/v1/auth/admin/contact-messages/**', async route => {
    if (route.request().method() === 'PATCH') { read = route.request().postDataJSON().is_read; await route.fulfill({ json: {} }) }
    else await route.fulfill({ json: { count: 1, results: [{ id: 1, name: 'Test Buyer', email: 'buyer@example.test', subject: 'Order question', message: 'Please check my order', is_read: read }] } })
  })
  await page.goto(`${admin}/messages`)
  await expect(page.getByText('Please check my order')).toBeVisible()
  await page.getByRole('button', { name: 'علامت خوانده‌شده' }).click()
  await expect.poll(() => read).toBe(true)
})

test('staff can add a size option used by the product form', async ({ page }) => {
  let saved = false
  await page.route('**/api/v1/sizes/**', async route => {
    if (route.request().method() === 'POST') { saved = route.request().postDataJSON().name === '6Y'; await route.fulfill({ status: 201, json: { id: 1, name: '6Y', order: 1 } }) }
    else await route.fulfill({ json: { count: saved ? 1 : 0, results: saved ? [{ id: 1, name: '6Y', order: 1 }] : [] } })
  })
  await page.route('**/api/v1/colors/**', route => route.fulfill({ json: { count: 0, results: [] } }))
  await page.goto(`${admin}/options`)
  await page.getByLabel('نام سایز').fill('6Y')
  await page.getByRole('button', { name: 'افزودن سایز' }).click()
  await expect(page.getByRole('button', { name: 'حذف سایز 6Y' })).toBeVisible()
  expect(saved).toBe(true)
})
