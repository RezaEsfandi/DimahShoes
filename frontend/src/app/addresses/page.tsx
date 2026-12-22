'use client'

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import AccountShell from '@/components/account/AccountShell'
import AddressForm, { type Address } from '@/components/account/AddressForm'
import { EmptyBox, Loading } from '@/components/ui/bits'
import { addressAPI, errorText, rows } from '@/lib/api'
import { fa } from '@/lib/catalog'
import { notify } from '@/lib/shopper'

export default function AddressesPage() { return <AccountShell title="نشانی‌ها"><Addresses /></AccountShell> }

function Addresses() {
  const client = useQueryClient()
  const [editing, setEditing] = useState<Partial<Address> | null>(null)
  const { data, isPending, isError, refetch } = useQuery({ queryKey: ['addresses'], queryFn: async () => rows<Address>(await addressAPI.list()) })
  const done = () => { client.invalidateQueries({ queryKey: ['addresses'] }); setEditing(null) }
  const save = useMutation({ mutationFn: (form: unknown) => (editing?.id ? addressAPI.update(editing.id, form) : addressAPI.create(form)), onSuccess: done, onError: (error) => notify(errorText(error, 'نشانی ذخیره نشد.'), 'bad') })
  const remove = useMutation({ mutationFn: (id: number) => addressAPI.remove(id), onSuccess: done, onError: (error) => notify(errorText(error, 'نشانی پاک نشد.'), 'bad') })
  if (isPending) return <Loading />
  if (isError) return <EmptyBox title="نشانی‌ها باز نشد" action={<button type="button" onClick={() => refetch()} className="btn-main">دوباره امتحان کن</button>} />
  if (editing) return <AddressForm key={editing.id ?? 'new'} initial={editing} busy={save.isPending} onSave={(form) => save.mutate(form)} onCancel={() => setEditing(null)} />
  if (!data.length) return <EmptyBox title="نشانی ثبت نکرده‌اید" action={<button type="button" onClick={() => setEditing({ is_default: true })} className="btn-main">ثبت نشانی</button>} />
  return (
    <>
      <ul className="grid gap-4 sm:grid-cols-2">
        {data.map((item) => (
          <li key={item.id} className="flex flex-col rounded-box border border-ink/25 bg-white p-4">
            <h2 className="font-bold">{item.title}{item.is_default && <span className="ms-2 rounded bg-box-moss px-2 py-0.5 text-xs font-normal">پیش‌فرض</span>}</h2>
            <p className="mt-1 leading-7">{item.province}، {item.city}، {item.address}</p><p className="text-sm text-ink-soft">{item.full_name}، {fa(item.mobile)}</p>
            <p className="mt-auto flex gap-5 pt-3 text-sm"><button type="button" onClick={() => setEditing(item)} className="underline">ویرایش</button><button type="button" disabled={remove.isPending} onClick={() => { if (window.confirm(`نشانی «${item.title}» پاک شود؟`)) remove.mutate(item.id) }} className="text-anar underline">پاک کردن</button></p>
          </li>
        ))}
      </ul>
      <button type="button" onClick={() => setEditing({})} className="btn-line mt-6">نشانی تازه</button>
    </>
  )
}
