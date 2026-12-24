import { expect, test } from '@playwright/test'
import { admin, api, signInCustomer, signInRealStaff, store } from './helpers'

test('the session cookie is out of reach of scripts and no token is stored', async ({ page, context }) => {
  await page.goto(`${store}/auth/login`)
  await signInCustomer(page)
  await expect(page.getByRole('heading', { name: 'مشخصات من' })).toBeVisible()
  const cookie = (await context.cookies(`${api}/auth/`)).find((item) => item.name === 'dimah_session')
  expect(cookie).toMatchObject({ httpOnly: true, sameSite: 'Strict', path: '/api/v1/auth/' })
  const visible = await page.evaluate(() => JSON.stringify({ ...localStorage }) + JSON.stringify({ ...sessionStorage }) + document.cookie)
  expect(visible).not.toContain('eyJ')
  await page.reload()
  await expect(page.getByRole('heading', { name: 'مشخصات من' })).toBeVisible()
  await page.getByRole('button', { name: 'خروج' }).click()
  await expect(page).toHaveURL(`${store}/`)
  await page.goto(`${store}/orders`)
  await expect(page).toHaveURL(/auth\/login/)
})

for (const target of ['https://evil.example/', '//evil.example/', '/\\evil.example/', 'javascript:alert(1)', '/%09/evil.example']) {
  test(`sign-in does not send the customer to ${target}`, async ({ page }) => {
    await page.goto(`${store}/auth/login?redirect=${encodeURIComponent(target)}`)
    await signInCustomer(page)
    expect(new URL(page.url()).origin).toBe(store)
  })
}

test('other sites cannot use the session endpoints', async ({ request }) => {
  for (const path of ['/auth/refresh/', '/auth/logout/', '/auth/admin/refresh/', '/auth/admin/logout/']) {
    for (const headers of [{ Origin: 'https://evil.example' }, {}]) expect((await request.post(api + path, { headers })).status(), path).toBe(403)
  }
})

test('pages carry a nonce policy and framing protection', async ({ request }) => {
  const read = async () => (await request.get(store)).headers()
  const [first, second] = [await read(), await read()]
  const nonce = (headers: Record<string, string>) => /'nonce-([^']+)'/.exec(headers['content-security-policy'])?.[1]
  expect(nonce(first)).toBeTruthy()
  expect(nonce(first)).not.toBe(nonce(second))
  expect(first['content-security-policy']).toMatch(/frame-ancestors 'none'/)
  expect(first['content-security-policy']).toMatch(/object-src 'none'/)
  expect(first['x-content-type-options']).toBe('nosniff')
  expect(first['x-powered-by']).toBeUndefined()
})

test('only the panel may frame the shop, and only its editing copy', async ({ page, request }) => {
  const ancestors = async (path: string) => { const response = await request.get(store + path); return [/frame-ancestors ([^;]*)/.exec(response.headers()['content-security-policy'])?.[1], response.headers()['x-frame-options']] }
  expect(await ancestors('/preview')).toEqual([admin, undefined])
  for (const path of ['/', '/checkout', '/auth/login', '/products']) expect((await ancestors(path)).includes(admin), path).toBe(false)
  // Opened on its own, the copy shows nothing to edit and takes no messages.
  await page.goto(`${store}/preview`)
  await expect(page.getByText('فقط داخل پنل مدیریت باز می‌شود')).toBeVisible()
  await page.evaluate(() => window.postMessage({ type: 'content', content: { version: 1, brand: { name: 'HACKED' } } }, '*'))
  await expect(page.getByText('HACKED')).toHaveCount(0)
  await page.route('https://evil.example/', (route) => route.fulfill({ contentType: 'text/html', body: `<iframe src="${store}/preview"></iframe>` }))
  await page.goto('https://evil.example/')
  await page.waitForTimeout(1500)
  expect(page.frames().slice(1).every((frame) => !frame.url().startsWith(store))).toBe(true)
})

test('staff sign in, stay signed in after a reload, and store no token', async ({ page }) => {
  const email = await signInRealStaff(page)
  await page.reload()
  await expect(page.getByText(email)).toBeVisible()
  expect(await page.evaluate(() => JSON.stringify({ ...localStorage }) + JSON.stringify({ ...sessionStorage }))).not.toContain('eyJ')
  await page.getByText(email).click()
  await page.getByRole('button', { name: 'خروج از سیستم' }).click()
  await expect(page).toHaveURL(`${admin}/login`)
  await page.goto(`${admin}/orders`)
  await expect(page).toHaveURL(`${admin}/login`)
})
