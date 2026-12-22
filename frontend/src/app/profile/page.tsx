'use client'

import { useMutation } from '@tanstack/react-query'
import type { FormEvent } from 'react'
import AccountShell from '@/components/account/AccountShell'
import { Field } from '@/components/ui/bits'
import { authAPI, errorText } from '@/lib/api'
import { fa } from '@/lib/catalog'
import { updateSessionUser, useSession } from '@/lib/session'
import { notify } from '@/lib/shopper'

export default function ProfilePage() { return <AccountShell title="مشخصات من"><Profile /></AccountShell> }

function Profile() {
  const user = useSession((state) => state.user)!
  const save = useMutation({ mutationFn: (data: unknown) => authAPI.updateProfile(data), onSuccess: (data) => { updateSessionUser(data); notify('ذخیره شد.') }, onError: (error) => notify(errorText(error, 'ذخیره نشد. ایمیل را بررسی کنید.'), 'bad') })
  const submit = (event: FormEvent<HTMLFormElement>) => { event.preventDefault(); const form = new FormData(event.currentTarget); save.mutate({ full_name: String(form.get('full_name')).trim(), email: String(form.get('email')).trim() }) }
  return (
    <form onSubmit={submit} className="max-w-md space-y-5">
      <Field id="profile-name" name="full_name" label="نام و نام خانوادگی" defaultValue={user.full_name} maxLength={255} autoComplete="name" hint="کنار نظرهایی که می‌نویسید همین نام دیده می‌شود." />
      <Field id="profile-email" name="email" type="email" label="ایمیل (اختیاری)" defaultValue={user.email ?? ''} dir="ltr" autoComplete="email" />
      <Field id="profile-mobile" label="موبایل" value={fa(user.mobile)} dir="ltr" disabled readOnly hint="شمارهٔ ورود است و تغییر نمی‌کند." />
      <button type="submit" disabled={save.isPending} className="btn-main">{save.isPending ? 'در حال ذخیره…' : 'ذخیره'}</button>
    </form>
  )
}
