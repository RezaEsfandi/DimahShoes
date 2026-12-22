'use client'

import Image from 'next/image'
import { useRouter, useSearchParams } from 'next/navigation'
import { Suspense, useEffect, useState, type FormEvent } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { Field, Loading } from '@/components/ui/bits'
import { authAPI, errorText } from '@/lib/api'
import { ascii, fa } from '@/lib/catalog'
import { safeRedirect } from '@/lib/safe-redirect'
import { openSession, useSession } from '@/lib/session'
import { notify } from '@/lib/shopper'
import { mergeGuestCart } from '@/lib/use-cart-sync'

export default function LoginPage() { return <Suspense fallback={<Loading />}><Login /></Suspense> }

function Login() {
  const router = useRouter()
  const target = safeRedirect(useSearchParams().get('redirect'), '/profile')
  const status = useSession((state) => state.status)
  const client = useQueryClient()
  const [mobile, setMobile] = useState('')
  const [code, setCode] = useState('')
  const [step, setStep] = useState<'mobile' | 'code'>('mobile')
  const [wait, setWait] = useState(0)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [demoCode, setDemoCode] = useState('')

  useEffect(() => { if (status === 'member' && !busy) router.replace(target) }, [status, busy, router, target])
  useEffect(() => { if (wait <= 0) return; const timer = setTimeout(() => setWait(wait - 1), 1000); return () => clearTimeout(timer) }, [wait])

  const send = async (event?: FormEvent) => {
    event?.preventDefault()
    if (!/^09\d{9}$/.test(mobile)) return setError('شمارهٔ موبایل ۱۱ رقم است و با ۰۹ شروع می‌شود.')
    setBusy(true); setError('')
    try {
      const data = await authAPI.sendCode(mobile)
      setDemoCode(data.development_code ?? ''); setCode(''); setStep('code'); setWait(60)
    } catch (cause) { setError(errorText(cause, 'پیامک فرستاده نشد. کمی بعد دوباره امتحان کنید.')) } finally { setBusy(false) }
  }
  const verify = async (event: FormEvent) => {
    event.preventDefault()
    if (!/^\d{6}$/.test(code)) return setError('کد شش رقم است.')
    setBusy(true); setError('')
    try {
      const data = await authAPI.verifyCode(mobile, code)
      client.clear()
      openSession(data.access, data.user)
      const skipped = await mergeGuestCart().catch(() => 0)
      if (skipped) notify(`${fa(skipped)} کفش از سبدتان دیگر موجود نبود.`, 'bad')
      router.replace(target)
    } catch (cause) { setError(errorText(cause, 'کد درست نیست یا مهلتش گذشته است.')); setBusy(false) }
  }

  return (
    <div className="shop grid pt-10 lg:grid-cols-2 lg:gap-16 lg:pt-16">
      <div className="mx-auto w-full max-w-sm">
        <h1 className="sign text-5xl">{step === 'mobile' ? 'ورود' : 'کد پیامک‌شده'}</h1>
        {step === 'mobile' ? (
          <form onSubmit={send} className="mt-3" noValidate>
            <p className="mb-6">با شمارهٔ موبایل وارد شوید. اگر حساب نداشته باشید همین‌جا ساخته می‌شود.</p>
            <Field id="login-mobile" label="شمارهٔ موبایل" value={fa(mobile)} onChange={(event) => { setMobile(ascii(event.target.value).replace(/\D/g, '').slice(0, 11)); setError('') }} inputMode="tel" autoComplete="tel" dir="ltr" placeholder="۰۹۱۲ ۳۴۵ ۶۷۸۹" error={error} autoFocus />
            <button type="submit" disabled={busy} className="btn-main mt-5 min-h-[52px] w-full">{busy ? 'در حال فرستادن…' : 'کد را بفرست'}</button>
          </form>
        ) : (
          <form onSubmit={verify} className="mt-3" noValidate>
            <p className="mb-6">کد شش‌رقمی را به {fa(mobile)} فرستادیم. <button type="button" onClick={() => { setStep('mobile'); setError('') }} className="underline">تغییر شماره</button></p>
            {demoCode && <p className="mb-4 rounded bg-box-gum px-3 py-2 text-sm">حالت آزمایشی: پیامکی فرستاده نشده و کد <b dir="ltr">{fa(demoCode)}</b> است.</p>}
            <Field id="login-code" label="کد" value={fa(code)} onChange={(event) => { setCode(ascii(event.target.value).replace(/\D/g, '').slice(0, 6)); setError('') }} inputMode="numeric" autoComplete="one-time-code" dir="ltr" style={{ fontSize: 24, textAlign: 'center' }} error={error} autoFocus />
            <button type="submit" disabled={busy} className="btn-main mt-5 min-h-[52px] w-full">{busy ? 'در حال بررسی…' : 'ورود'}</button>
            <p className="mt-4 text-center text-sm">{wait > 0 ? `تا ${fa(wait)} ثانیهٔ دیگر می‌توانید کد تازه بگیرید.` : <button type="button" onClick={() => send()} disabled={busy} className="underline">کد تازه بفرست</button>}</p>
          </form>
        )}
      </div>
      <div className="hidden items-end rounded-box bg-box-blue lg:flex"><Image src="/images/storefront/boxes.webp" alt="" width={1400} height={1000} className="w-full" /></div>
    </div>
  )
}
