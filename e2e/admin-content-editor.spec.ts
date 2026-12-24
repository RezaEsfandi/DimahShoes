import { test, expect, type Page } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { admin, signInRealStaff, signInStaff, store, watchErrors } from './helpers'

const site = (page: Page) => page.frameLocator('iframe[title="سایت، قابل ویرایش"]')
const opened = (page: Page) => expect(page.locator('iframe[data-ready=true]')).toBeVisible({ timeout: 15_000 })
const status = (page: Page) => page.locator('header').getByRole('status')

test('texts, lists and pictures are edited on the page itself, kept as a draft, and published together', async ({ page }) => {
  test.setTimeout(60_000)
  const errors = watchErrors(page)
  let published = JSON.parse(readFileSync('backend/accounts/storefront_defaults.json', 'utf8'))
  let writes = 0
  await signInStaff(page)
  await page.route('**/api/v1/auth/admin/storefront/', async (route) => {
    if (route.request().method() === 'PUT') { published = route.request().postDataJSON(); writes += 1 }
    await route.fulfill({ json: published })
  })
  await page.route('**/api/v1/auth/admin/storefront/assets/', (route) => route.fulfill({ status: 201, json: { url: '/images/storefront/boxes.webp' } }))
  await page.route('**/api/v1/admin/categories/**', (route) => route.fulfill({ json: { count: 1, results: [{ id: 1, name: 'کیف', slug: 'bags', parent: null }] } }))
  await page.goto(`${admin}/site-content`)
  await opened(page)

  // Writing in place shows at once in the page and in the side form.
  await site(page).getByRole('heading', { level: 1 }).click()
  await site(page).getByRole('textbox', { name: 'متن', exact: true }).fill('تیتر تازه')
  await expect(page.getByLabel('عنوان', { exact: true })).toHaveValue('تیتر تازه')
  await site(page).getByRole('button', { name: 'تمام' }).click()
  await expect(site(page).getByRole('heading', { level: 1 })).toHaveText('تیتر تازه')
  await expect(status(page)).toContainText('هنوز منتشر نشده')

  // One step back, then again.
  await page.getByRole('button', { name: 'یک قدم برگرد' }).click()
  await expect(site(page).getByRole('heading', { level: 1 })).not.toHaveText('تیتر تازه')
  await page.getByLabel('عنوان', { exact: true }).fill('تیتر دوم')
  await expect(site(page).getByRole('heading', { level: 1 })).toHaveText('تیتر دوم')

  // A click on a picture leads to its own box.
  await site(page).locator('[data-edit="home.story.image"]').click()
  await expect(page.getByRole('heading', { name: 'معرفی فروشگاه' })).toBeVisible()
  await page.getByLabel('عکس: انتخاب فایل').setInputFiles('frontend/public/images/storefront/boxes.webp')
  await expect(site(page).locator('[data-edit="home.story.image"]')).toHaveAttribute('src', /boxes\.webp/)
  await page.getByLabel('با کلیک کجا برود؟').selectOption({ label: 'دستهٔ کیف' })

  // A menu link opens its own row in the list.
  await site(page).locator('header [data-edit="navigation.1.label"]').click()
  await expect(page.getByRole('button', { name: published.navigation[1].label, exact: true })).toHaveAttribute('aria-expanded', 'true')
  await page.getByRole('button', { name: `بالا: ${published.navigation[1].label}` }).click()
  const [first, second] = [published.navigation[0].label, published.navigation[1].label]

  // Hiding a section removes it from the page.
  await page.getByRole('button', { name: 'همهٔ بخش‌ها' }).click()
  await page.getByRole('button', { name: 'پنهان کردن بنر فصل' }).click()
  await expect(site(page).locator('[data-edit="home.seasonal.title"]')).toHaveCount(0)

  // Shoes lead to the shoe; nothing on the page behaves like a shop.
  await site(page).locator('article').first().click()
  await page.getByRole('button', { name: 'ویرایش این محصول' }).click()
  await expect(page).toHaveURL(/\/products\/edit\/\d+$/)
  await page.goto(`${admin}/site-content`)
  await opened(page)
  await expect(status(page)).toContainText('برگشت')
  await expect(site(page).getByRole('heading', { level: 1 })).toHaveText('تیتر دوم')
  expect(writes).toBe(0)

  await page.getByRole('button', { name: 'انتشار' }).click()
  await expect(status(page)).toContainText('منتشر شد')
  expect(writes).toBe(1)
  expect(published.home.hero.title).toBe('تیتر دوم')
  expect(published.home.story).toMatchObject({ image: '/images/storefront/boxes.webp', cta_href: '/products?categories=bags' })
  expect(published.home.seasonal.enabled).toBe(false)
  expect(published.navigation.slice(0, 2).map((item: { label: string }) => item.label)).toEqual([second, first])
  await expect(page.getByRole('button', { name: 'انتشار' })).toBeDisabled()
  expect(errors.filter((text) => !text.includes('401') && !text.includes('403'))).toEqual([])
})

test('every page of the site opens in the editor and each block shows its own short form', async ({ page }) => {
  test.setTimeout(60_000)
  await signInRealStaff(page)
  await page.goto(`${admin}/site-content`)
  await opened(page)
  for (const [name, mark] of [['دربارهٔ ما', 'pages.about.sections.0.body'], ['تماس', 'pages.contact.form_title'], ['پرسش‌های رایج', 'pages.faq.items.0.answer'], ['ارسال', 'pages.shipping.title'], ['مرجوعی', 'pages.returns.title'], ['حریم خصوصی', 'pages.privacy.title']]) {
    await page.getByLabel('صفحه', { exact: true }).selectOption({ label: name })
    await opened(page)
    await site(page).locator(`[data-edit="${mark}"]`).click()
    await expect(site(page).getByRole('textbox', { name: 'متن', exact: true })).toBeFocused()
    await page.keyboard.press('Escape')
    await expect(site(page).getByRole('textbox', { name: 'متن', exact: true })).toHaveCount(0)
  }
  await page.getByRole('button', { name: 'همهٔ بخش‌ها' }).click()
  for (const name of ['نوار بالای سایت', 'نام و نشان فروشگاه', 'منو', 'پایین سایت', 'تلفن، نشانی و شبکه‌ها', 'نماد اعتماد (اینماد)', 'فیلتر قیمت', 'نمایش در گوگل']) {
    await page.getByRole('button', { name, exact: true }).click()
    await expect(page.getByRole('heading', { name })).toBeVisible()
    await page.getByRole('button', { name: 'همهٔ بخش‌ها' }).click()
  }
  await expect(page.getByRole('button', { name: 'انتشار' })).toBeDisabled()
})

// Both of these publish to the real shop, and a publication carries the whole text of the site.
test.describe.serial('published for real', () => {
test('a text written on the page reaches shoppers after publishing', async ({ browser, page }) => {
  test.setTimeout(60_000)
  await signInRealStaff(page)
  await page.goto(`${admin}/site-content`)
  await opened(page)
  const words = `گزیدهٔ ${Date.now() % 100000}`
  const write = async (text: string) => {
    await site(page).locator('[data-edit="home.best_sellers.title"]').click()
    await site(page).getByRole('textbox', { name: 'متن', exact: true }).fill(text)
    await page.getByRole('button', { name: 'انتشار' }).click()
    await expect(status(page)).toContainText('منتشر شد')
  }
  const old = await site(page).locator('[data-edit="home.best_sellers.title"]').innerText()
  await write(words)
  const shop = await browser.newPage()
  await shop.goto(store)
  await expect(shop.getByRole('heading', { name: words })).toBeVisible()
  await shop.close()
  await write(old)
})

test('colours, fonts and the order of sections are chosen in the panel and reach the shop', async ({ browser, page }) => {
  test.setTimeout(60_000)
  await signInRealStaff(page)
  await page.goto(`${admin}/site-content`)
  await opened(page)
  const publish = async () => { await page.getByRole('button', { name: 'انتشار' }).click(); await expect(status(page)).toContainText('منتشر شد') }
  const all = () => page.getByRole('button', { name: 'همهٔ بخش‌ها' }).click()
  const order = (frame: { locator: Page['locator'] }) => frame.locator('[data-section]').evaluateAll((items) => items.map((item) => (item as HTMLElement).dataset.section))

  await page.getByRole('button', { name: 'رنگ و فونت' }).click()
  await page.getByRole('button', { name: 'سبز بطری' }).click()
  await page.getByLabel('فونت عنوان‌ها').selectOption('kufi')
  await expect(site(page).locator('.btn-main').first()).toHaveCSS('background-color', 'rgb(31, 74, 58)')
  await expect(site(page).getByRole('heading', { level: 1 })).toHaveCSS('font-family', /Heading Kufi/)
  // Too light for white text, so it settles on the nearest readable shade.
  await page.getByLabel('کد رنگ حراج').fill('#ffd000')
  await expect(page.getByText('تیره‌تر شد تا نوشتهٔ رویش خوانا بماند')).toBeVisible()
  await expect(page.getByLabel('کد رنگ حراج')).not.toHaveValue('#ffd000')

  await all()
  const before = await order(site(page) as never)
  await site(page).locator('[data-section="best_sellers"] h2').hover()
  await site(page).getByRole('button', { name: 'بردن بالاتر' }).click()
  await expect.poll(() => order(site(page) as never)).toEqual(['hero', 'best_sellers', 'departments', ...before.slice(3)])
  await page.getByRole('button', { name: 'پایین‌تر بردن معرفی فروشگاه' }).click()
  await page.getByRole('button', { name: 'پنهان کردن پایتان چند است؟' }).click()
  await publish()

  const shop = await browser.newPage()
  const errors = watchErrors(shop)
  await shop.goto(store)
  await expect(shop.locator('.btn-main').first()).toHaveCSS('background-color', 'rgb(31, 74, 58)')
  await expect(shop.locator('meta[name=theme-color]')).toHaveAttribute('content', '#1f4a3a')
  expect(await shop.evaluate(async () => { await document.fonts.ready; return [...document.fonts].filter((face) => face.status === 'loaded').map((face) => face.family) })).toContain('Heading Kufi')
  expect((await order(shop)).slice(0, 3)).toEqual(['hero', 'best_sellers', 'departments'])
  expect(await order(shop)).not.toContain('size')
  await shop.goto(`${store}/products`)
  await expect(shop.getByRole('heading', { level: 1 })).toHaveCSS('font-family', /Heading Kufi/)
  expect(errors).toEqual([])
  await shop.close()

  await page.getByRole('button', { name: 'رنگ و فونت' }).click()
  await page.getByRole('button', { name: 'زرشکی و طلایی' }).click()
  await page.getByLabel('فونت عنوان‌ها').selectOption('markazi')
  await all()
  await page.getByRole('button', { name: 'بالاتر بردن دسته‌ها' }).click()
  await page.getByRole('button', { name: 'بالاتر بردن معرفی فروشگاه' }).click()
  await page.getByRole('button', { name: 'نشان دادن پایتان چند است؟' }).click()
  await publish()
  expect(await order(site(page) as never)).toEqual(before)
})

test('the trust seal pasted in the panel shows in the footer and tells eNAMAD our address', async ({ browser, page }) => {
  const seal = 'https://trustseal.enamad.ir/?id=12345&Code=AbC123xyz789'
  const save = async (code: string, meta: string) => {
    await page.getByLabel('کد نماد اعتماد', { exact: true }).fill(code)
    await page.getByLabel('عدد متا تگ', { exact: true }).fill(meta)
    await page.getByRole('button', { name: 'انتشار' }).click()
  }
  await signInRealStaff(page)
  await page.goto(`${admin}/site-content`)
  await page.getByRole('button', { name: 'نماد اعتماد (اینماد)' }).click()
  await save('<b>not a seal</b>', '')
  await expect(page.getByRole('alert')).toContainText('کد اینماد شناخته نشد')
  await save(`<a href='${seal}'><img src='${seal.replace('/?', '/logo.aspx?')}' onerror='alert(1)'></a>`, '<meta name="enamad" content="998877">')
  await expect(page.getByRole('status').first()).toContainText('منتشر شد')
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
    await expect(page.getByRole('status').first()).toContainText('منتشر شد')
    await shop.close()
  }
})
})
