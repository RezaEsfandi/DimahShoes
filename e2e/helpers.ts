import { expect, type Page } from '@playwright/test'
import { readFileSync } from 'node:fs'

const url = (name: string, fallback: string) => (process.env[name] || fallback).replace(/\/$/, '')
export const store = url('E2E_STOREFRONT_URL', 'http://localhost:3300')
export const admin = url('E2E_ADMIN_URL', 'http://localhost:3302')
export const api = url('E2E_API_URL', 'http://localhost:8300/api/v1')

/** A staff session for specs that mock the API: the panel asks for one on every load. */
export const signInStaff = (page: Page) =>
  page.route('**/api/v1/auth/admin/refresh/', (route) =>
    route.fulfill({ json: { access: 'test-token', user: { id: 1, name: 'Admin', email: 'admin@example.test', role: 'admin' } } }))

/** Signs in through the real form with the account scripts/dev.py wrote down. */
export async function signInRealStaff(page: Page) {
  const { email, password } = JSON.parse(readFileSync('.local/demo-access.json', 'utf8')) as { email: string; password: string }
  await page.goto(`${admin}/orders`)
  await expect(page).toHaveURL(`${admin}/login`)
  await page.getByLabel('ایمیل').fill(email)
  await page.getByLabel('رمز عبور', { exact: true }).fill(password)
  await page.getByRole('button', { name: 'ورود به پنل' }).click()
  await expect(page).toHaveURL(`${admin}/dashboard`)
  return email
}

/** Collects anything the browser complained about, including blocked content. */
export function watchErrors(page: Page): string[] {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()) })
  return errors
}

export const randomMobile = () => '0912' + String(Math.floor(Math.random() * 1e7)).padStart(7, '0')
export const toPersian = (value: string) => value.replace(/\d/g, (digit) => '۰۱۲۳۴۵۶۷۸۹'[Number(digit)])

/** Signs a new customer in through the real form, using the code the demo API returns. */
export async function signInCustomer(page: Page, mobile = randomMobile()) {
  await page.getByLabel('شمارهٔ موبایل').fill(mobile)
  const sent = page.waitForResponse('**/auth/send-otp/')
  await page.getByRole('button', { name: 'کد را بفرست' }).click()
  const { development_code: code } = await (await sent).json()
  await page.getByLabel('کد', { exact: true }).fill(code)
  await page.getByRole('button', { name: 'ورود', exact: true }).click()
  await expect(page).not.toHaveURL(/auth\/login/)
  return mobile
}
