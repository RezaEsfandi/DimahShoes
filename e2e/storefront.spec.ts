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
    await page.getByRole('button', { name: 'حذف برای همیشه' }).click()
    await expect(page.getByText(name)).toHaveCount(0)
  }
})

test('a whole department, its sizes and its shoe are run from the panel', async ({ browser, page }) => {
  test.setTimeout(120_000)
  const name = `بچگانه ${Date.now() % 100000}`
  const shoeName = `کتانی ${name}`
  await signInRealStaff(page)
  await page.goto(`${admin}/categories`)
  await page.getByRole('button', { name: 'دستهٔ اصلی تازه' }).click()
  await page.getByRole('textbox', { name: 'نام دسته', exact: true }).fill(name)
  await page.getByLabel('از شمارهٔ').fill('۳۱')
  await page.getByLabel('تا شمارهٔ').fill('۳۳')
  await page.getByRole('button', { name: 'همین بازه' }).click()
  await expect(page.getByRole('button', { name: 'شمارهٔ ۳۳', pressed: true })).toBeVisible()
  await page.getByRole('button', { name: 'ساختن دسته' }).click()
  await expect(page.getByRole('button', { name: 'شمارهٔ ۳۱، ۳۲، ۳۳' })).toBeVisible()

  // One click lists every size of the department for the new shoe.
  page.on('dialog', (dialog) => dialog.accept())
  await page.goto(`${admin}/products/add`)
  await page.getByPlaceholder('نام محصول را وارد کنید').fill(shoeName)
  await page.locator('select').filter({ has: page.locator('optgroup') }).selectOption({ label: `خود «${name}»، بدون زیردسته` })
  await page.getByPlaceholder('توضیحات کامل محصول را وارد کنید').fill('برای آزمایش')
  await page.getByPlaceholder('مثال: 100000').fill('900000')
  await page.getByRole('button', { name: `افزودن همهٔ شماره‌های ${name}` }).click()
  await expect(page.getByLabel('سایز تنوع 3')).toBeVisible()
  const created = page.waitForResponse((response) => response.url().includes('/admin/products/') && response.request().method() === 'POST')
  await page.getByRole('button', { name: 'ذخیره محصول' }).click()
  expect((await created).status()).toBe(201)

  const shop = await browser.newPage()
  try {
    const sizes = shop.getByRole('navigation', { name: 'فیلتر شمارهٔ پا' }).getByRole('link')
    await expect(async () => {
      await shop.goto(store)
      await shop.getByRole('navigation', { name: 'دسته‌ها' }).getByRole('link', { name }).click({ timeout: 1000 })
      await expect(sizes).toHaveText(['۳۱', '۳۲', '۳۳'], { timeout: 2000 })
    }).toPass({ timeout: 40_000 })
    await expect(shop.getByRole('link', { name: shoeName })).toBeVisible()

    await page.goto(`${admin}/categories`)
    await page.getByRole('button', { name: 'شمارهٔ ۳۱، ۳۲، ۳۳' }).click()
    await page.getByRole('button', { name: 'شمارهٔ ۳۱', exact: true }).click()
    await page.getByRole('button', { name: 'ذخیره تغییرات' }).click()
    await expect(page.getByRole('button', { name: 'شمارهٔ ۳۲، ۳۳' })).toBeVisible()
    await expect(async () => { await shop.reload(); await expect(sizes).toHaveText(['۳۲', '۳۳'], { timeout: 1000 }) }).toPass({ timeout: 40_000 })
  } finally {
    await page.goto(`${admin}/categories`)
    await page.getByRole('button', { name: `حذف دسته ${name}` }).click()
    await expect(page.getByRole('button', { name: 'حذف برای همیشه' })).toBeDisabled()
    await page.getByText('با دسته حذف شوند').click()
    await page.getByRole('button', { name: 'حذف برای همیشه' }).click()
    await expect(page.getByText(name)).toHaveCount(0)
  }
  await expect(async () => {
    await shop.goto(store)
    await expect(shop.getByText(name)).toHaveCount(0, { timeout: 500 })
    await expect(shop.getByRole('radio', { name: 'شمارهٔ ۳۲' })).toHaveCount(0, { timeout: 500 })
  }).toPass({ timeout: 40_000 })
  await shop.close()
})

test('connections ask for the password and report what is running', async ({ page }) => {
  await signInRealStaff(page)
  await page.goto(`${admin}/connections`)
  const sms = page.getByRole('region', { name: 'پیامک و کد ورود' })
  await sms.getByLabel('رمز ورود شما به پنل').fill('wrong')
  await sms.getByRole('button', { name: 'ذخیره' }).click()
  await expect(sms.getByRole('status')).toHaveText('رمز عبور درست نیست.')
  await sms.getByLabel('موبایل برای آزمایش').fill('09120000000')
  await sms.getByRole('button', { name: 'فرستادن کد آزمایشی' }).click()
  await expect(sms.getByRole('status').last()).toContainText('پیامکی فرستاده نشد')
  const payment = page.getByRole('region', { name: 'درگاه پرداخت' })
  await payment.getByRole('button', { name: 'بررسی اتصال' }).click()
  await expect(payment.getByRole('status')).toContainText('به بانک وصل نمی‌شود')
})

test('the trust seal pasted in the panel shows in the footer and tells eNAMAD our address', async ({ browser, page }) => {
  const seal = 'https://trustseal.enamad.ir/?id=12345&Code=AbC123xyz789'
  const save = async (code: string, meta: string) => {
    await page.getByLabel(/^کد نماد اعتماد/).fill(code)
    await page.getByLabel(/^عدد متا تگ/).fill(meta)
    await page.getByRole('button', { name: 'ذخیره محتوای سایت', exact: true }).click()
  }
  await signInRealStaff(page)
  await page.goto(`${admin}/site-content`)
  await save('<b>not a seal</b>', '')
  await expect(page.getByText('کد اینماد شناخته نشد')).toBeVisible()
  await save(`<a href='${seal}'><img src='${seal.replace('/?', '/logo.aspx?')}' onerror='alert(1)'></a>`, '<meta name="enamad" content="998877">')
  await expect(page.getByRole('status')).toContainText('ذخیره و منتشر شد')
  const shop = await browser.newPage()
  const errors = watchErrors(shop)
  try {
    let referer: string | undefined
    await shop.route('https://trustseal.enamad.ir/**', async (route) => {
      referer = (await route.request().allHeaders()).referer
      await route.fulfill({ contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="125" height="136"/>' })
    })
    await shop.goto(store)
    const link = shop.getByRole('link', { name: 'نماد اعتماد الکترونیکی' })
    await link.scrollIntoViewIfNeeded()
    await expect(link).toHaveAttribute('href', seal)
    await expect.poll(() => referer).toBe(`${store}/`)
    await expect(shop.locator('meta[name=enamad]')).toHaveAttribute('content', '998877')
    expect(errors).toEqual([])
  } finally {
    await save('', '')
    await expect(page.getByRole('status')).toContainText('ذخیره و منتشر شد')
    await shop.close()
  }
})

test('several photos are added, arranged and coloured in the panel, and a dropped upload can be sent again', async ({ page, request }) => {
  test.setTimeout(90_000)
  type Picture = { id: number; color: number | null; is_primary: boolean }
  const read = async () => (await (await request.get(`${api}/products/rey/`)).json()) as { id: number; images: Picture[] }
  const before = await read()
  const files = ['side', 'pair', 'detail'].map((view) => `backend/products/demo_images/kaveh-1-${view}.webp`)
  await signInRealStaff(page)
  const edit = async () => {
    await page.goto(`${admin}/products/edit/${before.id}`)
    await expect(page.getByRole('list', { name: 'عکس‌های محصول' }).getByRole('listitem').first()).toBeVisible()
  }
  await edit()
  const photos = page.getByRole('list', { name: 'عکس‌های محصول' }).getByRole('listitem')
  const count = before.images.length
  await expect(photos).toHaveCount(count)
  await page.getByLabel('انتخاب عکس‌های محصول').setInputFiles([...files, 'package.json'])
  await expect(page.getByText('بعضی فایل‌ها عکس')).toBeVisible()
  await expect(photos).toHaveCount(count + 3)
  await photos.nth(count + 1).getByRole('button', { name: 'عکس اصلی شود' }).click()
  await photos.nth(1).getByRole('combobox').selectOption({ label: 'مشکی' })
  await photos.nth(0).getByRole('button', { name: /^عقب‌تر/ }).click()
  await photos.nth(1).getByRole('button', { name: /^جلوتر/ }).click()

  let dropped = false
  await page.route('**/api/v1/admin/media/', (route) => { if (dropped) return route.fallback(); dropped = true; return route.abort() })
  await page.getByRole('button', { name: 'به‌روزرسانی محصول' }).click()
  await expect(page.getByText('۱ عکس فرستاده نشد', { exact: false })).toBeVisible()
  await page.getByRole('button', { name: 'دوباره فرستادن' }).click()
  await expect(page).toHaveURL(`${admin}/products/${before.id}`)
  const after = await read()
  expect(after.images).toHaveLength(count + 3)
  const old = new Set(before.images.map((image) => image.id))
  expect(old.has(after.images[0].id)).toBe(false)
  expect(after.images.map((image) => image.is_primary)).toEqual([true, ...Array(count + 2).fill(false)])
  expect(after.images[1].color).not.toBeNull()

  await edit()
  for (let index = count + 2; index >= 0; index -= 1) if (!old.has(after.images[index].id)) await photos.nth(index).getByRole('button', { name: /^حذف عکس/ }).click()
  await page.getByRole('button', { name: 'به‌روزرسانی محصول' }).click()
  await expect(page).toHaveURL(`${admin}/products/${before.id}`)
  expect((await read()).images.map((image) => image.id)).toEqual(before.images.map((image) => image.id))
})
