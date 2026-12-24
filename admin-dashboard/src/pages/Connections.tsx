import { useEffect, useState } from 'react'
import { STOREFRONT_ORIGIN, apiClient } from '../utils/api'

type State = {
  test_mode_available: boolean
  sms: Record<'provider' | 'owner_mobile' | 'api_key_hint' | 'username' | 'template' | 'param' | 'sender' | 'url', string> & { ready: boolean; customer_news: boolean }
  payment: { provider: string; sandbox: boolean; ready: boolean; merchant_id_hint: string }
  installments: Service[]
}
type Service = { slug: string; name: string; enabled: boolean; complete: boolean; ready: boolean; base_url: string; default_url: string; client_id: string; username: string; note: string; min_amount: number; max_amount: number; client_secret_hint: string; password_hint: string }
type Box = { key: string; label: string; help?: string; optional?: boolean }

const line: Box = { key: 'sender', label: 'شمارهٔ خط ارسال', help: 'برای پیامک سفارش‌ها به شما و مشتری. کد ورود بدون آن هم می‌رود.', optional: true }
const SMS: Record<string, { name: string; site?: string; boxes: Box[]; template?: string }> = {
  kavenegar: { name: 'کاوه‌نگار', site: 'https://panel.kavenegar.com', template: 'کد ورود شما: \u2066%token\u2069', boxes: [
    { key: 'api_key', label: 'کلید API' }, { key: 'template', label: 'نام الگوی اعتبارسنجی', help: 'بدون الگو، کد با پیامک معمولی می‌رود و به بعضی شماره‌ها نمی‌رسد.', optional: true }, line] },
  smsir: { name: 'SMS.ir', site: 'https://app.sms.ir', template: 'کد ورود شما: \u2066#Code#\u2069', boxes: [
    { key: 'api_key', label: 'کلید API' }, { key: 'template', label: 'شناسهٔ قالب' }, { key: 'param', label: 'نام متغیر کد در قالب', help: 'خالی باشد، Code در نظر گرفته می‌شود.', optional: true }, line] },
  melipayamak: { name: 'ملی پیامک', site: 'https://www.melipayamak.com', template: 'کد ورود شما: \u2066{0}\u2069', boxes: [
    { key: 'username', label: 'نام کاربری' }, { key: 'api_key', label: 'ApiKey یا رمز وب‌سرویس' }, { key: 'template', label: 'کد متن (bodyId)' }, line] },
  ghasedak: { name: 'قاصدک', site: 'https://ghasedak.me', template: 'کد ورود شما، با یک متغیر به نام Code', boxes: [
    { key: 'api_key', label: 'کلید API' }, { key: 'template', label: 'نام قالب' }, { key: 'param', label: 'نام متغیر کد در قالب', help: 'خالی باشد، Code در نظر گرفته می‌شود.', optional: true }, line] },
  custom: { name: 'سرویس دیگر', boxes: [{ key: 'url', label: 'نشانی سرویس', help: 'mobile و message با JSON به این نشانی فرستاده می‌شود.' }, { key: 'api_key', label: 'توکن' }] },
  console: { name: 'آزمایشی؛ کد روی صفحه می‌آید', boxes: [] },
}

function problem(error: any): string {
  if (error.response?.status === 429) return 'تلاش‌ها زیاد شد. یک ربع دیگر دوباره امتحان کنید.'
  const first = Object.values(error.response?.data ?? {}).flat()[0]
  return typeof first === 'string' && /[آ-ی]/.test(first) ? first : 'ذخیره نشد. اتصال را بررسی کنید.'
}

const Badge = ({ ready, test }: { ready: boolean; test: boolean }) => <span className={`rounded-full px-3 py-1 text-sm font-semibold ${!ready ? 'bg-red-100 text-red-800' : test ? 'bg-amber-100 text-amber-900' : 'bg-green-100 text-green-800'}`}>{!ready ? 'وصل نیست' : test ? 'حالت آزمایشی' : 'آمادهٔ کار'}</span>
const field = 'mt-1 block w-full rounded-lg border p-2.5'

export default function Connections() {
  const [state, setState] = useState<State | null>(null)
  const [error, setError] = useState('')
  useEffect(() => { apiClient.get('/auth/admin/integrations/').then(({ data }) => setState(data)).catch(() => setError('تنظیمات خوانده نشد. صفحه را تازه کنید.')) }, [])
  return <div className="space-y-6 p-6">
    <div><h1 className="text-3xl font-bold">پیامک و درگاه پرداخت</h1><p className="mt-1 text-gray-600">کلیدها رمزنگاری‌شده ذخیره می‌شوند و بعد از ذخیره دیگر نمایش داده نمی‌شوند.</p></div>
    {error && <p role="alert" className="text-red-700">{error}</p>}
    {state && <div className="grid items-start gap-6 xl:grid-cols-2"><Payment state={state} onSaved={setState} /><Sms state={state} onSaved={setState} /></div>}
    {state && <div><h2 className="text-2xl font-bold">پرداخت قسطی</h2><p className="mt-1 text-gray-600">کنار درگاه اصلی به مشتری نشان داده می‌شود. اول با هر شرکت قرارداد ببندید، بعد کلیدهایی را که می‌دهد اینجا وارد کنید.</p>
      <div className="mt-4 grid items-start gap-6 xl:grid-cols-3">{state.installments.map(item => <Installment key={item.slug} item={item} state={state} onSaved={setState} />)}</div></div>}
  </div>
}

/** Saving, the password that guards it, and trying the saved connection: the same for both cards. */
function Card({ title, section, ready, off = false, test, state, values, onSaved, children, testBody, testLabel }: {
  title: string; section: string; ready: boolean; off?: boolean; test: boolean; state: State; values: Record<string, unknown>
  onSaved: (state: State) => void; children: React.ReactNode; testBody: React.ReactNode; testLabel: string
}) {
  const [password, setPassword] = useState('')
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null)
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null)
  const [busy, setBusy] = useState(false)
  const save = async (event: React.FormEvent) => {
    event.preventDefault(); setBusy(true); setMessage(null); setResult(null)
    try { onSaved((await apiClient.patch('/auth/admin/integrations/', { section, password, values })).data); setPassword(''); setMessage({ ok: true, text: 'ذخیره شد.' }) }
    catch (cause) { setMessage({ ok: false, text: problem(cause) }) } finally { setBusy(false) }
  }
  const attempt = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault(); setBusy(true); setResult(null)
    try { const { data } = await apiClient.post(`/auth/admin/integrations/${section}/test/`, Object.fromEntries(new FormData(event.currentTarget))); setResult({ ok: data.ok, text: data.message }) }
    catch (cause) { setResult({ ok: false, text: problem(cause) }) } finally { setBusy(false) }
  }
  const note = (value: { ok: boolean; text: string } | null) => value && <p role="status" className={`text-sm font-semibold ${value.ok ? 'text-green-800' : 'text-red-700'}`}>{value.text}</p>
  return <section aria-label={title} className="rounded-xl border border-gray-200 bg-white p-5">
    <div className="flex items-center justify-between gap-3"><h2 className="text-xl font-bold">{title}</h2>{off ? <span className="rounded-full bg-gray-100 px-3 py-1 text-sm font-semibold text-gray-700">خاموش</span> : <Badge ready={ready} test={test} />}</div>
    <form onSubmit={save} className="mt-5 space-y-4">
      {children}
      <label className="block">رمز ورود شما به پنل<input type="password" required autoComplete="current-password" value={password} onChange={e => setPassword(e.target.value)} className={field} /><span className="text-sm text-gray-500">چون این بخش مسیر پول و کد ورود مشتری را تعیین می‌کند.</span></label>
      <div className="flex items-center gap-4"><button disabled={busy} className="btn-primary">ذخیره</button>{note(message)}</div>
    </form>
    <form onSubmit={attempt} className="mt-5 space-y-3 border-t pt-4">{testBody}<div className="flex flex-wrap items-center gap-4"><button disabled={busy || !(ready || off) || !state} className="btn-secondary disabled:opacity-40">{testLabel}</button>{note(result)}</div></form>
  </section>
}

function Payment({ state, onSaved }: { state: State; onSaved: (state: State) => void }) {
  const { payment, test_mode_available: testing } = state
  const [provider, setProvider] = useState(payment.provider)
  const [sandbox, setSandbox] = useState(payment.sandbox)
  const [merchant, setMerchant] = useState('')
  return <Card title="درگاه پرداخت" section="payment" ready={payment.ready} test={payment.provider === 'demo' || payment.sandbox} state={state} onSaved={next => { setMerchant(''); onSaved(next) }}
    values={{ provider, sandbox: provider === 'zarinpal' && testing && sandbox, merchant_id: merchant }} testLabel="بررسی اتصال" testBody={<p className="text-sm text-gray-600">یک درخواست ۱۰٬۰۰۰ تومانی ساخته می‌شود ولی پرداخت نمی‌شود.</p>}>
    <label className="block">درگاه<select aria-label="درگاه" value={provider} onChange={e => setProvider(e.target.value)} className={field}><option value="zarinpal">زرین‌پال</option>{testing && <option value="demo">آزمایشی داخلی؛ بدون بانک</option>}</select></label>
    {provider === 'zarinpal' && <>
      <label className="block">کد پذیرنده (مرچنت)<input dir="ltr" autoComplete="off" spellCheck={false} maxLength={36} value={merchant} onChange={e => setMerchant(e.target.value.trim())} required={!payment.merchant_id_hint} placeholder={payment.merchant_id_hint ? `${payment.merchant_id_hint}   (ذخیره شده)` : 'xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx'} className={field} /><span className="text-sm text-gray-500">در پنل زرین‌پال، بخش درگاه پرداخت. دامنهٔ سایت باید همان دامنهٔ ثبت‌شده در درگاه باشد.</span></label>
      {testing && <label className="flex gap-2"><input type="checkbox" checked={sandbox} onChange={e => setSandbox(e.target.checked)} />سندباکس زرین‌پال؛ پرداخت واقعی نیست</label>}
    </>}
  </Card>
}

function Sms({ state, onSaved }: { state: State; onSaved: (state: State) => void }) {
  const { sms } = state
  const [provider, setProvider] = useState(sms.provider in SMS ? sms.provider : 'kavenegar')
  const [values, setValues] = useState<Record<string, string>>({ username: sms.username, template: sms.template, param: sms.param, sender: sms.sender, url: sms.url, api_key: '' })
  const set = (key: string) => (event: React.ChangeEvent<HTMLInputElement>) => setValues({ ...values, [key]: event.target.value })
  const [news, setNews] = useState(sms.customer_news)
  const [owners, setOwners] = useState(sms.owner_mobile ? sms.owner_mobile.split(',') : [''])
  const chosen = SMS[provider]
  const stored = provider === sms.provider
  return <Card title="پیامک و کد ورود" section="sms" ready={sms.ready} test={sms.provider === 'console'} state={state} onSaved={next => { setValues(current => ({ ...current, api_key: '' })); setOwners(next.sms.owner_mobile ? next.sms.owner_mobile.split(',') : ['']); onSaved(next) }}
    values={{ provider, customer_news: news, owner_mobile: owners.join(','), ...Object.fromEntries(chosen.boxes.map(box => [box.key, values[box.key]])) }} testLabel="فرستادن کد آزمایشی"
    testBody={<label className="block text-sm">موبایل برای آزمایش<input name="mobile" required inputMode="tel" dir="ltr" placeholder="09123456789" className={field} /></label>}>
    <label className="block">سرویس پیامک<select aria-label="سرویس پیامک" value={provider} onChange={e => { setProvider(e.target.value); setValues({ ...values, api_key: '', template: '', param: '', sender: '', username: '' }) }} className={field}>{Object.entries(SMS).filter(([key]) => key !== 'console' || state.test_mode_available).map(([key, item]) => <option key={key} value={key}>{item.name}</option>)}</select></label>
    {chosen.template && <p className="rounded-lg bg-gray-50 p-3 text-sm">اول در <a href={chosen.site} target="_blank" rel="noreferrer" className="text-primary-700 underline">پنل {chosen.name}</a> الگویی با این متن بسازید و منتظر تأییدش بمانید: <b dir="auto">{chosen.template}</b></p>}
    {chosen.boxes.map(box => <label key={box.key} className="block">{box.label}{box.optional && <span className="text-sm text-gray-500"> (اختیاری)</span>}
      <input dir="ltr" type={box.key === 'api_key' ? 'password' : 'text'} autoComplete="off" spellCheck={false} value={values[box.key]} onChange={set(box.key)} required={!box.optional && !(box.key === 'api_key' && stored && sms.api_key_hint)} placeholder={box.key === 'api_key' && stored && sms.api_key_hint ? `${sms.api_key_hint}   (ذخیره شده)` : ''} className={field} />
      {box.help && <span className="text-sm text-gray-500">{box.help}</span>}</label>)}
    <fieldset><legend>چه کسانی از سفارش تازه با پیامک خبردار شوند؟ <span className="text-sm text-gray-500">(اختیاری، تا ۵ شماره)</span></legend>
      {owners.map((mobile, index) => <div key={index} className="flex items-center gap-2"><input dir="ltr" inputMode="tel" maxLength={20} aria-label={`موبایل ${(index + 1).toLocaleString('fa')} برای خبر سفارش`} value={mobile} onChange={e => setOwners(owners.map((old, at) => at === index ? e.target.value : old))} placeholder="09123456789" className={field} />
        {owners.length > 1 && <button type="button" aria-label={`حذف موبایل ${(index + 1).toLocaleString('fa')}`} onClick={() => setOwners(owners.filter((_, at) => at !== index))} className="mt-1 shrink-0 rounded-lg px-3 py-2.5 text-sm text-red-700 hover:bg-red-50">حذف</button>}</div>)}
      {owners.length < 5 && <button type="button" onClick={() => setOwners([...owners, ''])} className="mt-2 text-sm font-semibold text-primary-700 underline">افزودن شماره</button>}
    </fieldset>
    <label className="flex gap-2"><input type="checkbox" checked={news} onChange={e => setNews(e.target.checked)} className="mt-1.5 self-start" /><span>پیامک خودکار به مشتری<span className="block text-sm text-gray-500">بعد از پرداخت، و موقع ارسال همراه کد رهگیری. هزینهٔ هر پیامک از پنل پیامک شما کم می‌شود.</span></span></label>
  </Card>
}

function Installment({ item, state, onSaved }: { item: Service; state: State; onSaved: (state: State) => void }) {
  const fresh = (from: Service) => ({ client_id: from.client_id, username: from.username, client_secret: '', password: '', note: from.note, base_url: from.base_url, min_amount: from.min_amount ? String(from.min_amount) : '', max_amount: from.max_amount ? String(from.max_amount) : '' })
  const [values, setValues] = useState<Record<string, string>>(fresh(item))
  const [enabled, setEnabled] = useState(item.enabled)
  const set = (key: string) => (event: React.ChangeEvent<HTMLInputElement>) => setValues({ ...values, [key]: event.target.value })
  const amount = (key: string) => Number(values[key].replace(/[۰-۹]/g, digit => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(digit))).replace(/[^0-9]/g, ''))
  const box = (key: string, label: string, hint = '') => <label className="block">{label}<input dir="ltr" type={key === 'client_secret' || key === 'password' ? 'password' : 'text'} autoComplete="off" spellCheck={false} value={values[key]} onChange={set(key)} placeholder={hint && `${hint}   (ذخیره شده)`} className={field} /></label>
  return <Card title={item.name} section={item.slug} ready={item.ready} off={item.complete && !item.enabled} test={false} state={state}
    onSaved={next => { setValues(fresh(next.installments.find(other => other.slug === item.slug)!)); onSaved(next) }}
    values={{ ...values, enabled, min_amount: amount('min_amount'), max_amount: amount('max_amount') }}
    testLabel="بررسی اتصال" testBody={<p className="text-sm text-gray-600">فقط کلیدها آزمایش می‌شود و خریدی ثبت نمی‌شود.</p>}>
    <label className="flex gap-2 font-semibold"><input type="checkbox" checked={enabled} onChange={e => setEnabled(e.target.checked)} />به مشتری نشان بده</label>
    <div className="rounded-lg bg-gray-50 p-3 text-sm leading-6">نشانی بازگشت، اگر خواستند:<b dir="ltr" className="block select-all break-all">{STOREFRONT_ORIGIN}/payment/return/{item.slug}</b>آی‌پی سرور سایت را هم به {item.name} بدهید؛ بعضی از این شرکت‌ها فقط به آی‌پی ثبت‌شده جواب می‌دهند.</div>
    {box('client_id', 'Client ID')}
    {box('client_secret', 'Client Secret', item.client_secret_hint)}
    {box('username', 'نام کاربری')}
    {box('password', `رمز سرویس ${item.name}`, item.password_hint)}
    <label className="block">جملهٔ زیر گزینه <span className="text-sm text-gray-500">(اختیاری)</span><input maxLength={200} value={values.note} onChange={set('note')} placeholder="مثلاً: در چند قسط، با شرایط همان شرکت" className={field} /></label>
    <details><summary className="cursor-pointer text-sm font-semibold">سقف مبلغ و نشانی سرویس</summary><div className="mt-3 space-y-4">
      <div className="grid grid-cols-2 gap-3">{box('min_amount', 'از (تومان)')}{box('max_amount', 'تا (تومان)')}</div>
      {box('base_url', 'نشانی سرویس')}<p className="text-sm text-gray-500">فقط اگر {item.name} نشانی دیگری داد عوضش کنید. پیش‌فرض: <span dir="ltr">{item.default_url}</span></p></div></details>
  </Card>
}
