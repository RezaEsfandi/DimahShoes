import Link from 'next/link'
import type { InputHTMLAttributes, ReactNode } from 'react'
import { fa, toman } from '@/lib/catalog'

export function Price({ value, was, large = false }: { value: number | string; was?: number | string | null; large?: boolean }) {
  return (
    <span className="inline-flex flex-wrap items-baseline gap-x-2">
      {was ? <del className={`text-ink-soft decoration-anar ${large ? 'text-lg' : 'text-[13px]'}`}><span className="sr-only">قیمت قبلی: </span>{toman(was)}</del> : null}
      <span className={`font-extrabold ${was ? 'text-anar' : ''} ${large ? 'text-[26px]' : 'text-[15px]'}`}>{toman(value)}<span className={`ms-1 font-normal ${large ? 'text-base' : 'text-xs'}`}>تومان</span></span>
    </span>
  )
}

export function Crumbs({ items }: { items: { label: string; href?: string }[] }) {
  return (
    <nav aria-label="مسیر صفحه" className="text-[13px] text-ink-soft">
      <ol className="flex flex-wrap items-center">
        {[{ label: 'دیماه', href: '/' }, ...items].map((item, index) => (
          <li key={item.label} className="flex items-center">
            {index > 0 && <span aria-hidden="true" className="mx-2 opacity-50">/</span>}
            {item.href ? <Link href={item.href} className="hover:text-ink hover:underline">{item.label}</Link> : <span aria-current="page">{item.label}</span>}
          </li>
        ))}
      </ol>
    </nav>
  )
}

/** An empty shoebox: the lid is off and there is nothing inside. */
export function EmptyBox({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="mx-auto max-w-md py-14 text-center">
      <svg viewBox="0 0 220 110" className="mx-auto w-40" aria-hidden="true">
        <path d="M20 44h180v56a6 6 0 0 1-6 6H26a6 6 0 0 1-6-6z" className="fill-line" /><path d="M20 44h180v12H20z" className="fill-line" />
        <path d="M34 8h176l-8 24H26z" className="fill-oxblood" /><circle cx="110" cy="76" r="8" className="fill-page" />
      </svg>
      <h2 className="sign mt-6 text-2xl">{title}</h2>
      {children && <p className="mt-2 text-ink-soft">{children}</p>}
      {action && <div className="mt-6 flex justify-center gap-3">{action}</div>}
    </div>
  )
}

export function Stars({ value, count }: { value: number; count?: number }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-sm">
      <span className="relative inline-block leading-none text-ink/20" dir="ltr" aria-hidden="true">★★★★★<span className="absolute inset-y-0 left-0 overflow-hidden text-brass" style={{ width: `${(value / 5) * 100}%` }}>★★★★★</span></span>
      <span className="sr-only">{fa(value)} از ۵</span>
      {count !== undefined && <span className="text-ink-soft">{fa(value)} از {fa(count)} نظر</span>}
    </span>
  )
}

export function Field({ label, hint, error, id, className = '', ...props }: InputHTMLAttributes<HTMLInputElement> & { label: string; hint?: string; error?: string; id: string }) {
  return (
    <div className={className}>
      <label htmlFor={id} className="mb-1.5 block text-sm font-bold">{label}</label>
      <input id={id} className="field" aria-invalid={error ? true : undefined} aria-describedby={hint || error ? `${id}-note` : undefined} {...props} />
      {(error || hint) && <p id={`${id}-note`} className={`mt-1.5 text-[13px] ${error ? 'font-medium text-anar' : 'text-ink-soft'}`}>{error || hint}</p>}
    </div>
  )
}

export function Loading({ label = 'در حال بارگذاری' }: { label?: string }) {
  return <p role="status" className="py-20 text-center text-ink-soft">{label}…</p>
}
