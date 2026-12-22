import { expect, test } from '@playwright/test'
import { admin, api, signInCustomer, signInRealStaff, store, watchErrors } from './helpers'

// These run against the real local shop: python scripts/dev.py

type Variant = { id: number; available_stock: number; size: { name: string }; color: { id: number; name: string } }

test('choosing a size on the ruler shows only shoes in stock in that size', async ({ page, request }) => {
  await page.goto(store)
  await page.locator('label', { has: page.getByRole('radio', { name: 'شمارهٔ ۴۳' }) }).click()
  const stage = page.getByRole('region', { name: 'اول شمارهٔ پا، بعد کفش' })
  const available = await (await request.get(`${api}/products/?size=43&in_stock=true&page_size=50`)).json()
  await expect(stage.getByText(`۱ از ${available.count.toLocaleString('fa-IR')}`)).toBeVisible()
  await stage.getByRole('button', { name: 'مردانه' }).click()
  await stage.getByRole('button', { name: 'همه' }).click()
  await stage.getByRole('link', { name: 'همهٔ کفش‌های شمارهٔ ۴۳' }).click()
  await expect(page).toHaveURL(/sizes=43/)
  await expect(page.getByRole('button', { name: /شمارهٔ من/ })).toContainText('۴۳')
  const expected = await (await request.get(`${api}/products/?size=43&in_stock=true&page_size=50`)).json()
  await expect(page.getByText(new RegExp(`^${expected.count.toLocaleString('fa-IR')} مدل`))).toBeVisible()
  await page.reload()
  await expect(page.getByRole('button', { name: /شمارهٔ من/ })).toContainText('۴۳')
})

test('a sold-out size cannot be chosen and points to the colour that has it', async ({ page, request }) => {
  const { variants } = await (await request.get(`${api}/products/yalda/`)).json() as { variants: Variant[] }
  const gone = variants.find((item) => item.available_stock === 0 && variants.some((other) => other.size.name === item.size.name && other.available_stock > 0))
  test.skip(!gone, 'The demo stock has changed')
  await page.goto(store)
  await page.evaluate((size) => localStorage.setItem('dimah-size', JSON.stringify({ state: { size }, version: 0 })), gone!.size.name)
  await page.goto(`${store}/products/yalda`)
  await page.locator('label', { has: page.getByRole('radio', { name: gone!.color.name }) }).click()
  await expect(page.getByRole('radio', { name: new RegExp(`${Number(gone!.size.name).toLocaleString('fa-IR')} تمام شده`) })).toBeDisabled()
  await expect(page.getByText(/در این رنگ تمام شده/)).toBeVisible()
})

test('guest cart, sign-in, address, coupon, payment and the finished order', async ({ page }) => {
  test.setTimeout(90_000)
  const errors = watchErrors(page)
  await page.goto(`${store}/products/toska`)
  await page.getByRole('button', { name: 'افزودن به سبد' }).click()
  await expect(page.getByText('اول شماره را انتخاب کنید.')).toBeVisible()
  await page.locator('fieldset label', { has: page.locator('input[name=size]:not(:disabled)') }).first().click()
  await page.getByRole('button', { name: 'افزودن به سبد' }).click()
  await page.getByRole('link', { name: 'دیدن سبد' }).click()
  await expect(page.getByRole('heading', { name: 'کتانی توسکا' })).toBeVisible()
  await page.getByRole('link', { name: 'ادامه و ثبت نشانی' }).click()

  await expect(page).toHaveURL(/auth\/login\?redirect=%2Fcheckout/)
  await signInCustomer(page)
  await expect(page).toHaveURL(`${store}/checkout`)

  await page.getByLabel('نام گیرنده').fill('مریم احمدی')
  await page.getByLabel('موبایل گیرنده').fill('۰۹۱۲۳۴۵۶۷۸۹')
  await page.getByLabel('استان').fill('تهران')
  await page.getByLabel('شهر').fill('تهران')
  await page.getByLabel('نشانی کامل').fill('خیابان بهار، پلاک ۱۲')
  await page.getByLabel('کد پستی').fill('123')
  await page.getByLabel('اسم این نشانی').fill('خانه')
  await page.getByRole('button', { name: 'ذخیرهٔ نشانی' }).click()
  await expect(page.getByText('کد پستی ۱۰ رقم است.')).toBeVisible()
  await page.getByLabel('کد پستی').fill('۱۲۳۴۵۶۷۸۹۰')
  await page.getByRole('button', { name: 'ذخیرهٔ نشانی' }).click()
  await expect(page.getByRole('radio', { name: /خانه/ })).toBeChecked()

  await page.getByLabel('کد تخفیف').fill('DEMO10')
  await page.getByRole('button', { name: 'ثبت', exact: true }).click()
  await expect(page.getByText('تخفیف DEMO10')).toBeVisible()
  const total = (await page.locator('aside dd').last().innerText()).replace(/[^۰-۹]/g, '')
  await page.getByRole('button', { name: 'رفتن به درگاه بانک' }).click()

  await expect(page.getByRole('heading', { name: 'درگاه آزمایشی' })).toBeVisible()
  expect((await page.locator('p:has-text("مبلغ") b').innerText()).replace(/[^۰-۹]/g, '')).toBe(total)
  await page.getByRole('button', { name: 'پرداخت موفق' }).click()
  await expect(page.getByRole('heading', { name: 'مبارک باشد' })).toBeVisible()
  await page.getByRole('link', { name: 'دیدن سفارش' }).click()
  await expect(page.locator('li[aria-current=step]')).toHaveText('پرداخت شد')
  await page.goto(`${store}/cart`)
  await expect(page.getByRole('heading', { name: 'سبدتان خالی است' })).toBeVisible()
  expect(errors).toEqual([])
})

test('a refused payment keeps one order that can be paid again', async ({ page }) => {
  test.setTimeout(90_000)
  await page.goto(`${store}/auth/login?redirect=/products/mahoor`)
  await signInCustomer(page)
  await page.locator('fieldset label', { has: page.locator('input[name=size]:not(:disabled)') }).first().click()
  await page.getByRole('button', { name: 'افزودن به سبد' }).click()
  await page.getByRole('link', { name: 'دیدن سبد' }).click()
  await page.getByRole('link', { name: 'ادامه و ثبت نشانی' }).click()
  for (const [label, value] of [['نام گیرنده', 'رضا کریمی'], ['موبایل گیرنده', '09123456789'], ['استان', 'فارس'], ['شهر', 'شیراز'], ['نشانی کامل', 'خیابان زند، پلاک ۴'], ['کد پستی', '1234567890'], ['اسم این نشانی', 'کار']])
    await page.getByLabel(label).fill(value)
  await page.getByRole('button', { name: 'ذخیرهٔ نشانی' }).click()
  await page.getByRole('button', { name: 'رفتن به درگاه بانک' }).click()
  await page.getByRole('button', { name: 'پرداخت ناموفق' }).click()
  await page.getByRole('link', { name: 'سفارش‌ها و پرداخت دوباره' }).click()
  const orders = page.locator('main li a[href^="/orders/"]')
  await expect(orders).toHaveCount(1)
  await orders.first().click()
  await page.getByRole('button', { name: /^پرداخت .* تومان$/ }).click()
  await page.getByRole('button', { name: 'پرداخت موفق' }).click()
  await expect(page.getByRole('heading', { name: 'مبارک باشد' })).toBeVisible()
})

for (const width of [360, 768, 1360]) {
  test(`no page scrolls sideways or logs an error at ${width}px`, async ({ page }) => {
    test.setTimeout(90_000)
    const errors = watchErrors(page)
    await page.setViewportSize({ width, height: 800 })
    for (const path of ['/', '/products', '/products?categories=men-boots&sizes=43', '/products/yalda', '/cart', '/auth/login', '/about', '/contact', '/faq', '/shipping', '/returns', '/privacy']) {
      const response = await page.goto(store + path)
      expect(response?.status(), path).toBe(200)
      await page.waitForLoadState('networkidle')
      expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), path).toBeLessThanOrEqual(0)
      expect(await page.locator('h1').count(), path).toBe(1)
    }
    expect(errors).toEqual([])
  })
}

test('unknown pages and shoes answer 404', async ({ page }) => {
  for (const path of ['/nope', '/products/no-such-shoe']) expect((await page.goto(store + path))?.status(), path).toBe(404)
})

test('a category made in the panel appears in the shop, can be hidden, moved and deleted', async ({ browser, page }) => {
  test.setTimeout(120_000)
  const name = `زیره‌نرم ${Date.now() % 100000}`
  await signInRealStaff(page)
  await page.goto(`${admin}/categories`)
  await page.getByRole('button', { name: 'زیردسته', exact: true }).first().click()
  await page.getByRole('textbox', { name: 'نام دسته', exact: true }).fill(name)
  await page.getByLabel('یک خط توضیح').fill('برای آزمایش')
  await page.getByRole('button', { name: 'ساختن دسته' }).click()
  const row = page.getByRole('listitem').filter({ hasText: name }).last()
  await expect(row).toBeVisible()

  const shop = await browser.newPage()
  const inShop = async (visible: boolean) => expect(async () => {
    await shop.goto(store)
    await expect(shop.locator('main').getByText(name)).toHaveCount(visible ? 1 : 0, { timeout: 500 })
  }).toPass({ timeout: 40_000 })
  try {
    await inShop(true)
    await shop.getByRole('navigation', { name: 'دسته‌ها' }).getByRole('button', { name: 'زنانه' }).click()
    await shop.locator('header').getByRole('link', { name }).click()
    await expect(shop.getByRole('heading', { level: 1 })).toHaveText(name)

    const up = page.getByRole('button', { name: `بالا بردن دسته ${name}` })
    const moved = page.waitForResponse('**/categories/reorder/')
    await up.click()
    expect((await moved).status()).toBe(204)
    await expect(page.getByRole('button', { name: `پایین بردن دسته ${name}` })).toBeEnabled()

    page.on('dialog', (dialog) => dialog.accept())
    await page.getByRole('button', { name: `پنهان کردن دسته ${name}` }).click()
    await expect(page.getByRole('button', { name: `نمایش دادن دسته ${name}` })).toBeVisible()
    await inShop(false)
  } finally {
    await shop.close()
    await page.getByRole('button', { name: `حذف دسته ${name}` }).click()
    await expect(page.getByText(name)).toHaveCount(0)
  }
})
