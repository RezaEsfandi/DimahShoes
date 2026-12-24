'use client'

import Link from 'next/link'
import { useState } from 'react'
import { useContent } from '@/app/providers'
import { errorText, siteAPI } from '@/lib/api'
import { isPublishedStorefrontLink } from '@/lib/storefront-content'

const SOCIAL = [['instagram', 'اینستاگرام'], ['telegram', 'تلگرام'], ['whatsapp', 'واتساپ']] as const

export default function Footer() {
  const content = useContent()
  const { footer, contact, brand } = content
  const groups = [[footer.customer_title, footer.customer_links], [footer.about_title, footer.about_links]] as const
  const year = new Intl.DateTimeFormat('fa-IR-u-ca-persian', { year: 'numeric' }).format(new Date()).replace(/[^\u06f0-\u06f9]/g, '')
  return (
    <footer className="mt-24 bg-ink text-white">
      <div className="shop grid gap-10 py-14 sm:grid-cols-2 lg:grid-cols-[1.4fr_.7fr_.7fr_1.4fr]">
        <div>
          <p className="sign text-5xl">{brand.name}</p>
          <p className="mt-3 max-w-xs text-white/80">{footer.description}</p>
          <address className="mt-4 space-y-1 text-sm not-italic text-white/80">
            {[contact.phone, contact.mobile].filter(Boolean).map((phone) => <p key={phone}><a href={`tel:${phone}`} dir="ltr" className="hover:underline">{phone}</a></p>)}
            {contact.email && <p><a href={`mailto:${contact.email}`} className="hover:underline">{contact.email}</a></p>}
            {contact.address && <p>{contact.address}</p>}
          </address>
          <Enamad href={footer.enamad} />
          <p className="mt-3 flex gap-4 text-sm">{SOCIAL.map(([key, label]) => contact[key] && <a key={key} href={contact[key]} target="_blank" rel="noopener noreferrer" className="underline">{label}</a>)}</p>
        </div>
        {groups.map(([title, links]) => (
          <nav key={title} aria-label={title}>
            <h2 className="font-bold">{title}</h2>
            <ul className="mt-3 text-white/80">{links.filter((item) => isPublishedStorefrontLink(content, item.href)).map((item) => <li key={item.label}><Link href={item.href} className="inline-block py-1.5 hover:text-white hover:underline">{item.label}</Link></li>)}</ul>
          </nav>
        ))}
        <Newsletter title={footer.newsletter_title} text={footer.newsletter_text} />
      </div>
      <p className="shop border-t border-white/20 py-5 text-[13px] text-white/70">{year}، {footer.copyright} {footer.credit_text}</p>
    </footer>
  )
}

/** eNAMAD serves its logo only to the registered domain, so both the link and the picture must send our address. */
function Enamad({ href }: { href: string }) {
  if (!href) return null
  return (
    <a href={href} target="_blank" rel="noopener" referrerPolicy="origin" className="mt-5 grid h-[152px] w-[141px] place-items-center rounded bg-white p-2 text-center text-sm font-bold text-ink">
      {/* eslint-disable-next-line @next/next/no-img-element -- must be fetched by the visitor's browser, from eNAMAD itself */}
      <img src={href.replace('/?', '/logo.aspx?')} alt="نماد اعتماد الکترونیکی" width={125} height={136} loading="lazy" referrerPolicy="origin" />
    </a>
  )
}

function Newsletter({ title, text }: { title: string; text: string }) {
  const [state, setState] = useState<'idle' | 'busy' | 'done'>('idle')
  const [error, setError] = useState('')
  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const email = String(new FormData(event.currentTarget).get('email') ?? '').trim()
    setState('busy'); setError('')
    try { await siteAPI.newsletter(email); setState('done') } catch (cause) { setError(errorText(cause, 'ایمیل ثبت نشد. نشانی را بررسی کنید.')); setState('idle') }
  }
  return (
    <div>
      <h2 className="font-bold">{title}</h2>
      <p className="mt-2 text-sm text-white/80">{text}</p>
      {state === 'done' ? <p role="status" className="mt-4 font-bold text-brass">ثبت شد. خبرتان می‌کنیم.</p> : (
        <form onSubmit={submit} className="mt-4 flex gap-2">
          <label htmlFor="newsletter" className="sr-only">ایمیل</label>
          <input id="newsletter" name="email" type="email" required dir="ltr" autoComplete="email" placeholder="name@example.com" className="field min-w-0 text-ink" />
          <button type="submit" disabled={state === 'busy'} className="btn shrink-0 bg-brass text-ink hover:bg-white">خبرم کن</button>
        </form>
      )}
      {error && <p role="alert" className="mt-2 text-sm text-[#f3a8b4]">{error}</p>}
    </div>
  )
}
