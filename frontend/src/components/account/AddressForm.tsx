'use client'

import { useState, type FormEvent } from 'react'
import { Field } from '@/components/ui/bits'
import { ascii } from '@/lib/catalog'

export type Address = { id: number; title: string; full_name: string; mobile: string; province: string; city: string; address: string; postal_code: string; is_default: boolean }

export default function AddressForm({ initial, busy, onSave, onCancel }: { initial?: Partial<Address>; busy: boolean; onSave: (data: Omit<Address, 'id'>) => void; onCancel?: () => void }) {
  const [errors, setErrors] = useState<Record<string, string>>({})
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const text = (key: string) => String(form.get(key) ?? '').trim()
    const data = { title: text('title'), full_name: text('full_name'), mobile: ascii(text('mobile')), province: text('province'), city: text('city'), address: text('address'), postal_code: ascii(text('postal_code')).replace(/\D/g, ''), is_default: form.get('is_default') === 'on' }
    const next: Record<string, string> = {}
    if (!/^09\d{9}$/.test(data.mobile)) next.mobile = 'شمارهٔ موبایل باید ۱۱ رقم باشد و با ۰۹ شروع شود.'
    if (!/^\d{10}$/.test(data.postal_code)) next.postal_code = 'کد پستی ۱۰ رقم است.'
    setErrors(next)
    if (!Object.keys(next).length) onSave(data)
  }
  return (
    <form onSubmit={submit} className="grid gap-4 rounded-box border border-line bg-white p-4 sm:grid-cols-2 sm:p-5">
      <Field id="full_name" name="full_name" label="نام گیرنده" required maxLength={255} autoComplete="name" defaultValue={initial?.full_name} />
      <Field id="mobile" name="mobile" label="موبایل گیرنده" required inputMode="tel" dir="ltr" autoComplete="tel" defaultValue={initial?.mobile} error={errors.mobile} />
      <Field id="province" name="province" label="استان" required maxLength={100} autoComplete="address-level1" defaultValue={initial?.province} />
      <Field id="city" name="city" label="شهر" required maxLength={100} autoComplete="address-level2" defaultValue={initial?.city} />
      <div className="sm:col-span-2"><label htmlFor="address" className="mb-1.5 block text-sm font-bold">نشانی کامل</label><textarea id="address" name="address" required maxLength={600} rows={3} autoComplete="street-address" defaultValue={initial?.address} placeholder="خیابان، کوچه، پلاک، واحد" className="field" /></div>
      <Field id="postal_code" name="postal_code" label="کد پستی" required inputMode="numeric" dir="ltr" autoComplete="postal-code" defaultValue={initial?.postal_code} error={errors.postal_code} />
      <Field id="title" name="title" label="اسم این نشانی" required maxLength={100} placeholder="خانه، محل کار" defaultValue={initial?.title} />
      <label className="flex items-center gap-2.5 sm:col-span-2"><input type="checkbox" name="is_default" defaultChecked={initial?.is_default} className="h-5 w-5 accent-oxblood" />نشانی پیش‌فرض باشد</label>
      <div className="flex gap-3 sm:col-span-2"><button type="submit" disabled={busy} className="btn-main">{busy ? 'در حال ذخیره…' : 'ذخیرهٔ نشانی'}</button>{onCancel && <button type="button" onClick={onCancel} className="btn">انصراف</button>}</div>
    </form>
  )
}
