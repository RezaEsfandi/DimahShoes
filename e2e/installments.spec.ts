import { expect, test, type Page } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { admin, api, signInCustomer, signInRealStaff, store } from './helpers'

// A stand-in for SnappPay that follows its published document: sign in, offer, open, a page that
// posts the customer back, then verify and settle. The real company cannot be reached without a contract.
let company: Server
let address = ''
let asked: string[] = []
let states: Record<string, { reference: string; back: string; amount: number; status: string }> = {}

test.describe.configure({ mode: 'serial' })

test.beforeAll(async () => {
  company = createServer(async (request, response) => {
    let body = ''
    for await (const part of request) body += part
    const url = new URL(request.url!, 'http://company')
    const json = (value: unknown) => { response.setHeader('Content-Type', 'application/json'); response.end(JSON.stringify(value)) }
    const good = (value: object) => json({ successful: true, response: value })
    const bad = () => json({ successful: false, errorData: { errorCode: 1011, message: 'invalid status' } })
    const name = url.pathname.split('/').pop()!
    if (name === 'pay') {
      const deal = states[url.searchParams.get('t')!]
      const form = (state: string, label: string) => `<form method="post" action="${deal.back}"><input type="hidden" name="transactionId" value="${deal.reference}"><input type="hidden" name="state" value="${state}"><input type="hidden" name="amount" value="${deal.amount}"><button>${label}</button></form>`
      response.setHeader('Content-Type', 'text/html; charset=utf-8')
      return response.end(`<h1>company page</h1>${form('OK', 'approve')}${form('FAILED', 'refuse')}`)
    }
    // Browsers also ask for an icon.
    if (!url.pathname.startsWith('/api/')) { response.statusCode = 404; return response.end() }
    asked.push(name)
    if (url.pathname.endsWith('/oauth/token')) return json({ access_token: 'T', expires_in: 3600 })
    if (name === 'eligible') return good({ eligible: true, description: 'چهار قسط' })
    if (name === 'status') return good({ status: states[url.searchParams.get('paymentToken')!]?.status })
    const sent = JSON.parse(body)
    if (name === 'token') {
      const token = `PT${Object.keys(states).length + 1}`
      states[token] = { reference: sent.transactionId, back: sent.returnURL, amount: sent.amount, status: 'PENDING' }
      return good({ paymentToken: token, paymentPageUrl: `${address}/pay?t=${token}` })
    }
    const deal = states[sent.paymentToken]
    if (name === 'verify') { if (deal.status !== 'PENDING') return bad(); deal.status = 'VERIFY' }
    if (name === 'settle') { if (deal.status !== 'VERIFY') return bad(); deal.status = 'SETTLE' }
    if (name === 'revert') deal.status = 'REVERT'
    good({ transactionId: deal.reference })
  })
  await new Promise<void>((done) => company.listen(0, '127.0.0.1', done))
  // 127.0.0.1 and localhost are different sites to a browser, as the company and the shop will be.
  address = `http://127.0.0.1:${(company.address() as AddressInfo).port}`
})

const card = (page: Page) => page.getByRole('region', { name: 'اسنپ‌پی' })
const password = () => (JSON.parse(readFileSync('.local/demo-access.json', 'utf8')) as { password: string }).password

test.afterAll(async ({ browser }) => {
  // The shop is left as it was found: with this way of paying switched off.
  const page = await browser.newPage()
  await signInRealStaff(page)
  await page.goto(`${admin}/connections`)
  await card(page).getByText('سقف مبلغ و نشانی سرویس').click()
  await card(page).getByLabel('به مشتری نشان بده').uncheck()
  await card(page).getByLabel('نشانی سرویس', { exact: true }).fill('')
  await card(page).getByLabel('Client ID').fill('')
  await card(page).getByLabel('نام کاربری').fill('')
  await card(page).getByLabel('رمز ورود شما به پنل').fill(password())
  await card(page).getByRole('button', { name: 'ذخیره' }).click()
  await expect(card(page).getByText('ذخیره شد.')).toBeVisible()
  await expect(card(page).getByText('وصل نیست')).toBeVisible()
  await page.close()
  company.close()
})

test('staff connect an installment company from the panel', async ({ page }) => {
  await signInRealStaff(page)
  await page.goto(`${admin}/connections`)
  await expect(card(page).getByText('وصل نیست')).toBeVisible()
  await expect(card(page).getByText(`${store}/payment/return/snapppay`)).toBeVisible()
  await card(page).getByText('سقف مبلغ و نشانی سرویس').click()
  await card(page).getByLabel('نشانی سرویس', { exact: true }).fill(address)
  await card(page).getByLabel('Client ID').fill('shop')
  await card(page).getByLabel('Client Secret').fill('test-secret')
  await card(page).getByLabel('نام کاربری').fill('user')
  await card(page).getByLabel('رمز سرویس اسنپ‌پی').fill('test-pass')
  await card(page).getByLabel('رمز ورود شما به پنل').fill(password())
  await card(page).getByRole('button', { name: 'ذخیره' }).click()
  await expect(card(page).getByText('خاموش')).toBeVisible()
  await card(page).getByRole('button', { name: 'بررسی اتصال' }).click()
  await expect(card(page).getByText(/کلیدها پذیرفته شد/)).toBeVisible()
  await card(page).getByLabel('به مشتری نشان بده').check()
  await card(page).getByLabel('رمز ورود شما به پنل').fill(password())
  await card(page).getByRole('button', { name: 'ذخیره' }).click()
  await expect(card(page).getByText('آمادهٔ کار')).toBeVisible()
})

test('a customer is refused once, pays in installments the second time, and staff see how', async ({ page, browser, request }) => {
  test.setTimeout(90_000)
  await page.goto(`${store}/auth/login?redirect=/products/toska`)
  await signInCustomer(page)
  await page.locator('fieldset label', { has: page.locator('input[name=size]:not(:disabled)') }).first().click()
  await page.getByRole('button', { name: 'افزودن به سبد' }).click()
  await page.getByRole('link', { name: 'دیدن سبد' }).click()
  await page.getByRole('link', { name: 'ادامه و ثبت نشانی' }).click()
  for (const [label, value] of [['نام گیرنده', 'سارا نادری'], ['موبایل گیرنده', '09123456789'], ['استان', 'یزد'], ['شهر', 'یزد'], ['نشانی کامل', 'خیابان کاشانی، پلاک ۸'], ['کد پستی', '1234567890'], ['اسم این نشانی', 'خانه']])
    await page.getByLabel(label).fill(value)
  await page.getByRole('button', { name: 'ذخیرهٔ نشانی' }).click()

  await expect(page.getByRole('radio', { name: /کارت بانکی/ })).toBeChecked()
  await expect(page.getByRole('button', { name: 'رفتن به درگاه بانک' })).toBeEnabled()
  await page.getByRole('radio', { name: /اسنپ‌پی/ }).check()
  await expect(page.getByText('چهار قسط')).toBeVisible()
  await page.getByRole('button', { name: 'رفتن به اسنپ‌پی' }).click()
  await page.getByRole('button', { name: 'refuse' }).click()
  await expect(page.getByRole('heading', { name: 'پرداخت انجام نشد' })).toBeVisible()
  expect(asked.at(-1)).toBe('revert')

  await page.getByRole('link', { name: 'سفارش‌ها و پرداخت دوباره' }).click()
  await page.locator('main li a[href^="/orders/"]').first().click()
  await page.getByRole('radio', { name: /اسنپ‌پی/ }).check()
  await page.getByRole('button', { name: /^پرداخت .* تومان با اسنپ‌پی$/ }).click()
  await page.getByRole('button', { name: 'approve' }).click()
  await expect(page.getByRole('heading', { name: 'مبارک باشد' })).toBeVisible()
  expect(asked.slice(-2)).toEqual(['verify', 'settle'])
  await page.reload()
  await expect(page.getByRole('heading', { name: 'مبارک باشد' })).toBeVisible()
  expect(asked.filter((name) => name === 'settle')).toHaveLength(1)
  await page.getByRole('link', { name: 'دیدن سفارش' }).click()
  await expect(page.locator('li[aria-current=step]')).toHaveText('پرداخت شد')

  const staff = await browser.newPage()
  await signInRealStaff(staff)
  await staff.goto(`${admin}/orders/${page.url().split('/').pop()}`)
  await expect(staff.getByText(/با اسنپ‌پی، کد پیگیری/)).toBeVisible()
  // The code is saved first, so the customer hears of the parcel and its code in one message.
  await staff.getByLabel('کد رهگیری ارسال').fill('900100200')
  await staff.getByRole('button', { name: 'ذخیره کد رهگیری' }).click()
  await expect(staff.getByRole('status')).toHaveText('کد رهگیری ذخیره شد.')
  for (const [next, note] of [['processing', 'وضعیت ذخیره شد.'], ['shipped', /پیامک مشتری در حالت آزمایشی/]] as const) {
    await staff.getByRole('button', { name: 'ویرایش' }).click()
    await staff.getByRole('combobox').selectOption(next)
    await staff.getByRole('button', { name: 'ذخیره', exact: true }).click()
    await expect(staff.getByRole('status')).toHaveText(note)
  }
  await staff.close()
  expect((await request.get(`${api}/payments/methods/?amount=100`)).status()).toBe(401)
})

test('the return page only accepts what a gateway sends', async ({ request }) => {
  const send = (gateway: string, form: Record<string, string>) => request.post(`${store}/payment/return/${gateway}`, { form, maxRedirects: 0 })
  const location = async (gateway: string, form: Record<string, string>) => (await send(gateway, form)).headers().location
  expect((await send('elsewhere', { state: 'OK' })).status()).toBe(404)
  expect(await location('snapppay', { transactionId: 'DM-1-ab', state: 'OK' })).toBe('/payment/verify?Authority=DM-1-ab&Status=OK')
  expect(await location('snapppay', { transactionId: '//evil.example/?a=1', state: 'OK' })).toBe('/payment/verify?Authority=&Status=OK')
  expect(await location('digipay', { providerId: 'DM-1-ab', trackingCode: '123456' })).toBe('/payment/verify?Authority=DM-1-ab&Status=OK&Receipt=123456')
  expect(await location('digipay', { providerId: 'DM-1-ab', result: 'SUCCESS' })).toBe('/payment/verify?Authority=DM-1-ab&Status=NOK')
  expect((await send('snapppay', { transactionId: 'a'.repeat(30_000) })).status()).toBe(413)
})
