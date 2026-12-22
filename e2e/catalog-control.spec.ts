import { test, expect } from '@playwright/test'

import { admin, signInStaff } from './helpers'

test.beforeEach(async ({ page }) => {
  await signInStaff(page)
})

test('option edits persist names, ordering and activation', async ({ page }) => {
  let color = { id: 12, name: 'Old blue', hex_code: '#112233', order: 2, is_active: true }
  await page.route('**/api/v1/sizes/**', route => route.fulfill({ json: { count: 0, results: [] } }))
  await page.route('**/api/v1/colors/**', async route => {
    if (route.request().method() === 'PATCH') {
      color = { ...color, ...route.request().postDataJSON() }
      await route.fulfill({ json: color })
    } else await route.fulfill({ json: { count: 1, results: [color] } })
  })
  await page.goto(`${admin}/options`)
  await page.getByRole('button', { name: 'ویرایش رنگ Old blue' }).click()
  await page.getByLabel('نام رنگ', { exact: true }).fill('Ocean blue')
  await page.getByLabel('ترتیب رنگ', { exact: true }).fill('7')
  await page.getByLabel('رنگ فعال', { exact: true }).uncheck()
  await page.getByRole('button', { name: 'ذخیره رنگ', exact: true }).click()
  await page.reload()
  await page.getByRole('button', { name: 'ویرایش رنگ Ocean blue' }).click()
  await expect(page.getByLabel('ترتیب رنگ', { exact: true })).toHaveValue('7')
  await expect(page.getByLabel('رنگ فعال', { exact: true })).not.toBeChecked()
})

test('media metadata and primary image can be edited', async ({ page }) => {
  let image = { id: 4, product_id: 8, product_name: 'Shoe', product_slug: 'shoe', image: '/images/sample.png', alt_text: 'Old alt', order: 0, is_primary: false }
  await page.route('**/api/v1/admin/media/**', async route => {
    if (route.request().method() === 'PATCH') {
      image = { ...image, ...route.request().postDataJSON() }
      await route.fulfill({ json: image })
    } else await route.fulfill({ json: { count: 1, results: [image] } })
  })
  await page.route('**/api/v1/admin/products/**', route => route.fulfill({ json: { count: 1, results: [{ id: 8, name: 'Shoe' }] } }))
  await page.goto(`${admin}/media`)
  await page.getByLabel('متن جایگزین تصویر 4').fill('Side view')
  await page.getByLabel('ترتیب تصویر 4').fill('3')
  await page.getByLabel('تصویر اصلی 4').check()
  await page.getByRole('button', { name: 'ذخیره تصویر 4' }).click()
  await page.reload()
  await expect(page.getByLabel('متن جایگزین تصویر 4')).toHaveValue('Side view')
  await expect(page.getByLabel('ترتیب تصویر 4')).toHaveValue('3')
  await expect(page.getByLabel('تصویر اصلی 4')).toBeChecked()
})

test('categories edit ancestry, slug and ordering across all pages', async ({ page }) => {
  let child = { id: 3, name: 'Child', slug: 'child', description: '', order: 0, parent: null as any, is_active: true, products_count: 0 }
  const parent = { ...child, id: 2, name: 'Parent', slug: 'parent' }
  await page.route('**/api/v1/admin/categories/**', async route => {
    if (route.request().method() === 'PATCH') {
      const values = route.request().postDataJSON()
      child = { ...child, ...values, parent: values.parent_id === 2 ? { id: 2, name: 'Parent', slug: 'parent' } : null }
      await route.fulfill({ json: child })
    } else {
      const second = new URL(route.request().url()).searchParams.get('page') === '2'
      await route.fulfill({ json: { count: 2, next: second ? null : '/api/v1/admin/categories/?page=2', results: second ? [child] : [parent] } })
    }
  })
  await page.goto(`${admin}/categories`)
  await page.getByRole('button', { name: 'ویرایش دسته Child' }).click()
  await page.getByText('نشانی و ترتیب').click()
  await page.getByLabel('نشانی دسته').fill('updated-child')
  await page.getByLabel('ترتیب دسته').fill('4')
  await page.getByLabel('دسته‌بندی والد', { exact: true }).selectOption('2')
  await page.getByRole('button', { name: 'ذخیره تغییرات', exact: true }).click()
  await page.reload()
  await page.getByRole('button', { name: 'ویرایش دسته Child' }).click()
  await page.getByText('نشانی و ترتیب').click()
  await expect(page.getByLabel('نشانی دسته')).toHaveValue('updated-child')
  await expect(page.getByLabel('ترتیب دسته')).toHaveValue('4')
  await expect(page.getByLabel('دسته‌بندی والد', { exact: true })).toHaveValue('2')
})

test('product editor sends business and search fields while retaining the variant identity', async ({ page }) => {
  const category = { id: 1, name: 'Shoes', slug: 'shoes' }
  const color = { id: 2, name: 'Blue', hex_code: '#123456' }
  const size = { id: 3, name: 'Small' }
  let saved = ''
  await page.route('**/api/v1/admin/categories/**', route => route.fulfill({ json: { count: 1, results: [category] } }))
  await page.route('**/api/v1/admin/brands/**', route => route.fulfill({ json: { count: 0, results: [] } }))
  await page.route('**/api/v1/colors/**', route => route.fulfill({ json: { count: 1, results: [color] } }))
  await page.route('**/api/v1/sizes/**', route => route.fulfill({ json: { count: 1, results: [size] } }))
  await page.route('**/api/v1/admin/products/8/**', async route => {
    if (route.request().method() === 'PUT') {
      saved = route.request().postData() || ''
      await route.fulfill({ json: { id: 8 } })
    } else await route.fulfill({ json: { id: 8, name: 'Shoe', slug: 'shoe', description: 'Description', short_description: 'Short',
      gender: 'men', meta_title: 'Old title', meta_description: 'Old description', category, brand: null, base_price: 100,
      images: [], is_active: true, variants: [{ id: 99, color, size, sku: 'SKU', price: 100, stock: 0, reserved_stock: 0, is_active: true }] } })
  })
  page.on('dialog', dialog => dialog.accept())
  await page.goto(`${admin}/products/edit/8`)
  await page.getByLabel('عنوان سئو').fill('Search title')
  await page.getByLabel('توضیحات سئو').fill('Search description')
  await page.getByLabel('توضیح کوتاه').fill('New short')
  await page.getByLabel('برای چه کسی').selectOption('women')
  await expect(page.getByLabel('رنگ تنوع 1')).toBeDisabled()
  await expect(page.getByLabel('سایز تنوع 1')).toBeDisabled()
  await page.getByRole('button', { name: 'به‌روزرسانی محصول', exact: true }).click()
  await expect.poll(() => saved).toContain('Search title')
  expect(saved).toContain('Search description')
  expect(saved).toContain('New short')
  expect(saved).toContain('"id":99')
  expect(saved).toMatch(/name="gender"\r\n\r\nwomen/)
  await expect(page).toHaveURL(`${admin}/products/8`)
})

test('brand editor retains custom slug and description after saving', async ({ page }) => {
  let brand = { id: 6, name: 'Brand', slug: 'brand', description: 'Old', is_active: true, logo: null, products_count: 0 }
  await page.route('**/api/v1/admin/brands/**', async route => {
    if (route.request().method() === 'PATCH') { brand = { ...brand, ...route.request().postDataJSON() }; await route.fulfill({ json: brand }) }
    else await route.fulfill({ json: { count: 1, results: [brand] } })
  })
  await page.goto(`${admin}/brands`)
  await page.getByRole('button', { name: 'ویرایش برند Brand' }).click()
  await page.getByLabel('نشانی برند').fill('custom-brand')
  await page.getByLabel('توضیحات برند').fill('New description')
  await page.getByLabel('برند فعال').uncheck()
  await page.getByRole('button', { name: 'ذخیره برند' }).click()
  await page.reload()
  await page.getByRole('button', { name: 'ویرایش برند Brand' }).click()
  await expect(page.getByLabel('نشانی برند')).toHaveValue('custom-brand')
  await expect(page.getByLabel('توضیحات برند')).toHaveValue('New description')
  await expect(page.getByLabel('برند فعال')).not.toBeChecked()
})
