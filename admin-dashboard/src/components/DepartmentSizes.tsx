import { useState } from 'react'
import { apiClient } from '../utils/api'

export type Size = { id: number; name: string; order: number; is_active?: boolean }
const persian = (value: string) => value.replace(/\d/g, digit => '۰۱۲۳۴۵۶۷۸۹'[Number(digit)])
const ascii = (value: string) => value.trim().replace(/[۰-۹]/g, digit => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(digit)))

/** The size run of one department. The rulers in the shop show exactly what is on here. */
export default function DepartmentSizes({ sizes, value, onChange, onCreated }: { sizes: Size[]; value: number[]; onChange: (value: number[]) => void; onCreated: (sizes: Size[]) => void }) {
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [extra, setExtra] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  /** Turns names into sizes, creating the ones the shop has never had. */
  const resolve = async (names: string[]) => {
    const created: Size[] = []
    const ids: number[] = []
    for (const name of names) {
      let size = sizes.find(item => item.name === name)
      if (!size) { size = (await apiClient.post('/sizes/', { name })).data as Size; created.push(size) }
      else if (size.is_active === false) { await apiClient.patch(`/sizes/${size.id}/`, { is_active: true }); size.is_active = true }
      ids.push(size.id)
    }
    if (created.length) onCreated(created)
    return ids
  }
  const attempt = async (names: string[], apply: (ids: number[]) => void) => {
    setBusy(true); setError('')
    try { apply(await resolve(names)) } catch { setError('شماره ساخته نشد. دوباره امتحان کنید.') } finally { setBusy(false) }
  }
  const range = () => {
    const [first, last] = [Number(ascii(from)), Number(ascii(to))]
    if (!Number.isInteger(first) || !Number.isInteger(last) || first < 1 || last < first || last - first > 30) { setError('از شمارهٔ کوچک‌تر به بزرگ‌تر بنویسید؛ مثلاً ۳۷ تا ۴۲.'); return }
    void attempt(Array.from({ length: last - first + 1 }, (_, index) => String(first + index)), onChange)
  }
  const add = () => { if (extra.trim()) void attempt([ascii(extra)], ids => { onChange([...new Set([...value, ...ids])]); setExtra('') }) }
  const enter = (act: () => void) => (event: React.KeyboardEvent) => { if (event.key === 'Enter') { event.preventDefault(); act() } }

  return <fieldset className="rounded-lg border p-3">
    <legend className="px-1">شماره‌های این دسته</legend>
    <div className="flex flex-wrap gap-1.5">{sizes.filter(size => size.is_active !== false || value.includes(size.id)).map(size => {
      const on = value.includes(size.id)
      return <button key={size.id} type="button" aria-pressed={on} aria-label={`شمارهٔ ${persian(size.name)}`} onClick={() => onChange(on ? value.filter(id => id !== size.id) : [...value, size.id])}
        className={`min-w-[44px] rounded border px-2 py-1.5 font-semibold ${on ? 'border-primary-700 bg-primary-700 text-white' : 'border-gray-300 text-gray-500 hover:border-gray-500'}`}>{persian(size.name)}</button>
    })}</div>
    <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
      از <input aria-label="از شمارهٔ" inputMode="numeric" value={from} onChange={e => setFrom(e.target.value)} onKeyDown={enter(range)} className="w-14 rounded border p-1.5 text-center" /> تا <input aria-label="تا شمارهٔ" inputMode="numeric" value={to} onChange={e => setTo(e.target.value)} onKeyDown={enter(range)} className="w-14 rounded border p-1.5 text-center" />
      <button type="button" disabled={busy} onClick={range} className="btn-secondary !py-1.5">همین بازه</button>
      <span className="mx-2 h-5 border-s" />
      <input aria-label="شمارهٔ دیگر" placeholder="مثلاً ۳۷.۵" value={extra} onChange={e => setExtra(e.target.value)} onKeyDown={enter(add)} className="w-24 rounded border p-1.5 text-center" /><button type="button" disabled={busy || !extra.trim()} onClick={add} className="btn-secondary !py-1.5">افزودن</button>
    </div>
    {error && <p role="alert" className="mt-2 text-sm text-red-700">{error}</p>}
    <p className="mt-2 text-sm text-gray-500">خط‌کش فروشگاه همین شماره‌ها را نشان می‌دهد. اگر محصول این دسته شماره ندارد، مثل کیف، خالی بگذارید.</p>
  </fieldset>
}
