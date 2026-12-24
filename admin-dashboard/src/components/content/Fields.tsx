import { useEffect, useRef, useState } from 'react'
import { ArrowDown, ArrowUp, ImagePlus, Plus, Trash2 } from 'lucide-react'
import { storefrontAssetUrl } from '../../utils/api'
import { getAt, type Content, type Field, type Value } from './schema'

export type LinkChoice = { href: string; label: string }
type Shared = { choices: LinkChoice[]; onUpload: (file: File, apply: (url: string) => void) => void; busy: boolean; active: string }
const box = 'mt-1 block w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm focus:border-primary-600 focus:outline-none focus:ring-2 focus:ring-primary-100'
const digits = (value: number) => value.toLocaleString('fa-IR')

export default function Fields({ fields, content, base = '', onChange, ...shared }: { fields: Field[]; content: Content; base?: string; onChange: (path: string, value: Value) => void } & Shared) {
  return <div className="space-y-4">{fields.map(field => {
    const path = base ? `${base}.${field.path}` : field.path
    return <One key={path} field={field} path={path} content={content} value={getAt(content, path)} onChange={onChange} {...shared} />
  })}</div>
}

function One({ field, path, content, value, onChange, ...shared }: { field: Field; path: string; content: Content; value?: Value; onChange: (path: string, value: Value) => void } & Shared) {
  const { active, busy, choices, onUpload } = shared
  const spot = useRef<HTMLDivElement>(null)
  const on = active === path
  useEffect(() => { if (on) spot.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }) }, [on])
  const mark = `rounded-lg transition-shadow ${on ? 'ring-2 ring-primary-600 ring-offset-4' : ''}`
  const help = field.help && <span className="mt-1 block text-xs leading-5 text-gray-500">{field.help}</span>

  if (field.kind === 'list') return <Rows field={field} path={path} content={content} rows={Array.isArray(value) ? value as Content[] : []} onChange={onChange} {...shared} />
  if (field.kind === 'toggle') return <div ref={spot} className={mark}><label className="flex items-center gap-2 text-sm font-medium"><input type="checkbox" checked={value === true} onChange={event => onChange(path, event.target.checked)} className="h-4 w-4 accent-primary-700" />{field.label}</label>{help}</div>
  if (field.kind === 'link') return <div ref={spot} className={mark}><Destination label={field.label} value={String(value ?? '')} choices={choices} onChange={next => onChange(path, next)} /></div>
  if (field.kind === 'image') {
    const src = String(value ?? '')
    return <div ref={spot} className={mark}>
      <p className="text-sm font-medium">{field.label}</p>
      {src && <img src={storefrontAssetUrl(src)} alt="" className="mt-1 max-h-40 w-full rounded-lg border bg-gray-100 object-contain" />}
      <div className="mt-2 flex items-center gap-2">
        <label className={`btn-secondary flex cursor-pointer items-center gap-2 text-sm focus-within:ring-2 focus-within:ring-primary-600 ${busy ? 'pointer-events-none opacity-50' : ''}`}><ImagePlus className="h-4 w-4" />{src ? 'عوض کردن عکس' : 'گذاشتن عکس'}
          <input type="file" accept="image/png,image/jpeg,image/webp,image/gif" aria-label={`${field.label}: انتخاب فایل`} className="sr-only" onChange={event => { const file = event.target.files?.[0]; event.target.value = ''; if (file) onUpload(file, url => onChange(path, url)) }} /></label>
        {src && <button type="button" onClick={() => onChange(path, '')} className="px-2 py-1 text-sm text-red-700 hover:underline">برداشتن</button>}
      </div>{help}
    </div>
  }
  if (field.kind === 'amount') return <label className="block text-sm font-medium">{field.label}<input type="number" min={1} dir="ltr" className={box} value={Number(value) || ''} onChange={event => onChange(path, Math.round(Number(event.target.value)))} /></label>
  const typing = { 'aria-label': field.label, className: box, dir: field.code ? 'ltr' : undefined, value: String(value ?? ''), onChange: (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => onChange(path, event.target.value) }
  return <div ref={spot} className={mark}><label className="block text-sm font-medium">{field.label}
    {field.kind === 'long' ? <textarea rows={/body|answer/.test(field.path) ? 6 : 3} maxLength={/body|answer/.test(field.path) ? 12000 : 4000} {...typing} /> : <input type="text" maxLength={field.code ? 2048 : 300} {...typing} />}</label>{help}</div>
}

/** People pick a page by its name; only an outside address has to be typed. */
function Destination({ label, value, choices, onChange }: { label: string; value: string; choices: LinkChoice[]; onChange: (value: string) => void }) {
  const known = choices.some(choice => choice.href === value)
  const [custom, setCustom] = useState(!known && value !== '')
  useEffect(() => { if (known) setCustom(false) }, [known])
  return <div><label className="block text-sm font-medium">{label}<select className={box} value={custom || !known && value !== '' ? 'custom' : value} onChange={event => { if (event.target.value === 'custom') setCustom(true); else { setCustom(false); onChange(event.target.value) } }}>
    <option value="">هیچ‌جا</option>{choices.map(choice => <option key={choice.href} value={choice.href}>{choice.label}</option>)}<option value="custom">نشانی دیگر…</option></select></label>
    {(custom || !known && value !== '') && <input aria-label="نشانی دیگر" dir="ltr" maxLength={2048} placeholder="https://…" className={box} value={value} onChange={event => onChange(event.target.value)} />}</div>
}

function Rows({ field, path, content, rows, onChange, ...shared }: { field: Field; path: string; content: Content; rows: Content[]; onChange: (path: string, value: Value) => void } & Shared) {
  const [open, setOpen] = useState<number | null>(null)
  const pointed = shared.active.startsWith(`${path}.`) ? Number(shared.active.slice(path.length + 1).split('.')[0]) : null
  useEffect(() => { if (pointed !== null) setOpen(pointed) }, [pointed, shared.active])
  const title = (row: Content) => String(row.title ?? row.label ?? row.question ?? (row.amount ? `${digits(Number(row.amount))} تومان` : '')) || 'بدون عنوان'
  const move = (index: number, step: number) => {
    const next = [...rows]
    ;[next[index], next[index + step]] = [next[index + step], next[index]]
    onChange(path, next); setOpen(open === index ? index + step : open === index + step ? index : open)
  }
  const limit = field.path.endsWith('items') ? 100 : 40
  return <fieldset className="min-w-0"><legend className="text-sm font-medium">{field.label}</legend>
    <ul className="mt-1 divide-y rounded-lg border">{rows.map((row, index) => <li key={index}>
      <div className="flex items-center gap-0.5 pe-1">
        <button type="button" aria-expanded={open === index} onClick={() => setOpen(open === index ? null : index)} className={`min-w-0 flex-1 truncate px-3 py-2.5 text-start text-sm ${row.enabled === false ? 'text-gray-400 line-through' : ''} ${open === index ? 'font-bold' : ''}`}>{title(row)}</button>
        {([['بالا', ArrowUp, () => move(index, -1), index === 0], ['پایین', ArrowDown, () => move(index, 1), index === rows.length - 1], ['حذف', Trash2, () => { onChange(path, rows.filter((_, at) => at !== index)); setOpen(null) }, false]] as const)
          .map(([label, Icon, act, off]) => <button key={label} type="button" title={label} aria-label={`${label}: ${title(row)}`} disabled={off} onClick={act} className={`rounded p-1.5 hover:bg-gray-100 disabled:opacity-25 ${label === 'حذف' ? 'text-red-700' : 'text-gray-500'}`}><Icon className="h-4 w-4" /></button>)}
      </div>
      {open === index && <div className="border-t bg-gray-50 p-3"><Fields fields={field.fields ?? []} content={content} base={`${path}.${index}`} onChange={onChange} {...shared} /></div>}
    </li>)}{!rows.length && <li className="p-3 text-sm text-gray-500">چیزی اینجا نیست.</li>}</ul>
    <button type="button" disabled={rows.length >= limit} onClick={() => { onChange(path, [...rows, { ...field.blank }]); setOpen(rows.length) }} className="mt-2 flex items-center gap-1 text-sm font-semibold text-primary-700 hover:underline disabled:opacity-40"><Plus className="h-4 w-4" />افزودن</button>
  </fieldset>
}
