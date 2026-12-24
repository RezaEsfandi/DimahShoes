'use client'

import { useState, type FormEvent } from 'react'
import { useContent } from '@/app/providers'
import { Field } from '@/components/ui/bits'
import { errorText, siteAPI } from '@/lib/api'
import { ascii } from '@/lib/catalog'

export default function ContactPage() {
  const { pages: { contact: page }, contact } = useContent()
  const [state, setState] = useState<'idle' | 'busy' | 'sent'>('idle')
  const [error, setError] = useState('')
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const text = (key: string) => String(form.get(key) ?? '').trim()
    setState('busy'); setError('')
    try {
      await siteAPI.contact({ name: text('name'), email: text('email'), mobile: ascii(text('mobile')), subject: text('subject'), message: text('message') })
      setState('sent')
    } catch (cause) { setError(errorText(cause, 'پیام فرستاده نشد. ایمیل و متن را بررسی کنید.')); setState('idle') }
  }
  const lines = [['تلفن', contact.phone, 'phone'], ['موبایل', contact.mobile, 'mobile'], ['ایمیل', contact.email, 'email'], ['نشانی', contact.address, 'address'], ['پاسخ‌گویی', contact.hours, 'hours']].filter((line) => line[1])
  return (
    <div className="shop grid gap-12 pt-12 lg:grid-cols-[1fr_1.3fr]">
      <div>
        <h1 data-edit="pages.contact.title" className="sign text-5xl sm:text-6xl">{page.title}</h1><p data-edit="pages.contact.description" className="mt-4 text-[17px]">{page.description}</p>
        <dl className="mt-8 divide-y divide-line border-y border-line">{lines.map(([label, value, key]) => <div key={label} className="grid grid-cols-[90px_1fr] gap-4 py-3"><dt className="text-ink-soft">{label}</dt><dd data-edit={`contact.${key}`}>{value}</dd></div>)}</dl>
      </div>
      {state === 'sent' ? <div role="status" className="self-start rounded-box bg-well p-6"><h2 className="sign text-3xl">پیامتان رسید</h2><p className="mt-2">به ترتیب رسیدن جواب می‌دهیم.</p></div> : (
        <form onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2"><h2 data-edit="pages.contact.form_title" className="sign text-3xl">{page.form_title}</h2><p data-edit="pages.contact.form_description" className="mt-1 text-ink-soft">{page.form_description}</p></div>
          <Field id="name" name="name" label="نام" required maxLength={200} autoComplete="name" />
          <Field id="email" name="email" label="ایمیل" type="email" required dir="ltr" autoComplete="email" />
          <Field id="contact-mobile" name="mobile" label="موبایل (اختیاری)" inputMode="tel" dir="ltr" maxLength={11} autoComplete="tel" />
          <Field id="subject" name="subject" label="موضوع" required maxLength={200} />
          <div className="sm:col-span-2"><label htmlFor="message" className="mb-1.5 block text-sm font-bold">متن پیام</label><textarea id="message" name="message" required rows={6} maxLength={4000} className="field" /></div>
          {error && <p role="alert" className="font-medium text-anar sm:col-span-2">{error}</p>}
          <button type="submit" disabled={state === 'busy'} className="btn-main sm:col-span-2 sm:justify-self-start">{state === 'busy' ? 'در حال فرستادن…' : 'فرستادن پیام'}</button>
        </form>
      )}
    </div>
  )
}
