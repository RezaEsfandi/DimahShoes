import { useEffect, useState } from 'react'
import { getAt, type Content, type Value } from './schema'

type Role = 'primary' | 'accent' | 'dark' | 'sale'
const PALETTES: { name: string; colours: Record<Role, string> }[] = [
  { name: 'زرشکی و طلایی', colours: { primary: '#5e1a27', accent: '#c8ad7c', dark: '#211a1c', sale: '#a01f36' } },
  { name: 'سبز بطری', colours: { primary: '#1f4a3a', accent: '#d3b67f', dark: '#17201c', sale: '#a8322a' } },
  { name: 'سرمه‌ای', colours: { primary: '#1d3557', accent: '#d8b46e', dark: '#171c26', sale: '#b3261e' } },
  { name: 'چرم قهوه‌ای', colours: { primary: '#6b3f22', accent: '#d9c09a', dark: '#231a14', sale: '#a5281f' } },
  { name: 'ذغالی', colours: { primary: '#2f3136', accent: '#cfc9bc', dark: '#1a1b1d', sale: '#a8212f' } },
  { name: 'بادمجانی', colours: { primary: '#4a2c5e', accent: '#d3bfe0', dark: '#1f1826', sale: '#a3234e' } },
]
const ROLES: { role: Role; label: string; help: string }[] = [
  { role: 'primary', label: 'رنگ اصلی', help: 'دکمه‌ها، نام فروشگاه و بنر فصل' },
  { role: 'accent', label: 'رنگ دوم', help: 'خط زیر پیوندها و دکمهٔ روی زمینهٔ تیره' },
  { role: 'dark', label: 'رنگ نوشته و زمینهٔ تیره', help: 'همهٔ نوشته‌ها، نوار بالا و پایین سایت' },
  { role: 'sale', label: 'رنگ حراج', help: 'قیمت حراجی و هشدارها' },
]
const FONTS: Record<'heading_font' | 'body_font', [value: string, label: string][]> = {
  heading_font: [['markazi', 'مرکزی؛ رسمی و کشیده'], ['vazirmatn', 'وزیرمتن؛ ساده و امروزی'], ['estedad', 'استعداد؛ هندسی'], ['naskh', 'نسخ؛ کلاسیک'], ['kufi', 'کوفی؛ محکم'], ['lalezar', 'لاله‌زار؛ پوستری']],
  body_font: [['vazirmatn', 'وزیرمتن'], ['estedad', 'استعداد']],
}

type Rgb = [number, number, number]
const parts = (hex: string) => [1, 3, 5].map(at => parseInt(hex.slice(at, at + 2), 16)) as Rgb
const hexOf = (rgb: number[]) => `#${rgb.map(part => Math.round(Math.max(0, Math.min(255, part))).toString(16).padStart(2, '0')).join('')}`
const light = (hex: string) => { const [r, g, b] = parts(hex).map(part => { const share = part / 255; return share <= 0.03928 ? share / 12.92 : ((share + 0.055) / 1.055) ** 2.4 }); return 0.2126 * r + 0.7152 * g + 0.0722 * b }
const contrast = (a: string, b: string) => { const [high, low] = [light(a), light(b)].sort((x, y) => y - x); return (high + 0.05) / (low + 0.05) }
/** The nearest shade that keeps the text on it readable; the server refuses anything less. */
function readable(hex: string, against: string, toward: 0 | 255): string {
  let next = hex
  for (let step = 0; step < 60 && contrast(next, against) < 4.6; step += 1) next = hexOf(parts(next).map(part => part + (toward - part) * 0.05))
  return next
}

export default function Theme({ content, onChange }: { content: Content; onChange: (path: string, value: Value) => void }) {
  const theme = getAt(content, 'theme') as Record<string, string>
  const [note, setNote] = useState('')
  const chosen = PALETTES.find(item => ROLES.every(({ role }) => item.colours[role] === theme[role]))
  const pick = (role: Role, hex: string) => {
    const next = { ...theme, [role]: role === 'accent' ? readable(hex, theme.dark, 255) : readable(hex, '#ffffff', 0) }
    if (role === 'dark') next.accent = readable(theme.accent, next.dark, 255)
    setNote(next[role] !== hex ? `کمی ${role === 'accent' ? 'روشن‌تر' : 'تیره‌تر'} شد تا نوشتهٔ رویش خوانا بماند.` : '')
    onChange('theme', next)
  }
  return <div className="space-y-6">
    <fieldset><legend className="text-sm font-medium">ترکیب‌های آماده</legend>
      <div className="mt-2 grid grid-cols-2 gap-2">{PALETTES.map(item => <button key={item.name} type="button" aria-pressed={item === chosen} onClick={() => { setNote(''); onChange('theme', { ...theme, ...item.colours }) }}
        className={`overflow-hidden rounded-lg border text-start text-sm ${item === chosen ? 'border-primary-700 ring-1 ring-primary-700' : 'border-gray-200 hover:border-gray-400'}`}>
        <span className="flex h-9">{(['primary', 'accent', 'dark', 'sale'] as const).map((role, index) => <span key={role} className={index ? 'flex-1' : 'flex-[2]'} style={{ background: item.colours[role] }} />)}</span><span className="block px-2 py-1.5">{item.name}</span></button>)}</div>
    </fieldset>
    <fieldset><legend className="text-sm font-medium">رنگ دلخواه</legend>
      <div className="mt-2 space-y-3">{ROLES.map(({ role, label, help }) => <Swatch key={role} label={label} help={help} value={theme[role]} onPick={hex => pick(role, hex)} />)}</div>
      {note && <p role="status" className="mt-2 text-sm text-amber-800">{note}</p>}
    </fieldset>
    {([['heading_font', 'فونت عنوان‌ها'], ['body_font', 'فونت متن‌ها']] as const).map(([key, label]) => <label key={key} className="block text-sm font-medium">{label}
      <select aria-label={label} value={theme[key]} onChange={event => onChange(`theme.${key}`, event.target.value)} className="mt-1 block w-full rounded-lg border border-gray-300 bg-white px-3 py-2">{FONTS[key].map(([value, name]) => <option key={value} value={value}>{name}</option>)}</select></label>)}
  </div>
}

/** The picker follows the pointer; the shop only repaints when it rests, so one choice is one step to undo. */
function Swatch({ label, help, value, onPick }: { label: string; help: string; value: string; onPick: (hex: string) => void }) {
  const [draft, setDraft] = useState(value)
  useEffect(() => setDraft(value), [value])
  useEffect(() => {
    if (draft === value || !/^#[0-9a-f]{6}$/i.test(draft)) return
    const timer = setTimeout(() => onPick(draft.toLowerCase()), 250)
    return () => clearTimeout(timer)
  }, [draft]) // eslint-disable-line react-hooks/exhaustive-deps
  return <div className="flex items-center gap-3">
    <input type="color" aria-label={label} value={/^#[0-9a-f]{6}$/i.test(draft) ? draft : value} onChange={event => setDraft(event.target.value)} className="h-10 w-12 shrink-0 cursor-pointer rounded border" />
    <span className="min-w-0 flex-1 text-sm"><span className="block font-medium">{label}</span><span className="block text-xs leading-5 text-gray-500">{help}</span></span>
    <input aria-label={`کد ${label}`} dir="ltr" value={draft} maxLength={7} onChange={event => setDraft(event.target.value)} onBlur={() => { if (!/^#[0-9a-f]{6}$/i.test(draft)) setDraft(value) }} className="w-[84px] rounded border px-2 py-1.5 text-sm" />
  </div>
}
