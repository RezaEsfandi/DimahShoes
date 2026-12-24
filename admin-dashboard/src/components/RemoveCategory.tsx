import { useEffect, useState } from 'react'
import type { Category } from '../pages/Categories'
import { apiClient } from '../utils/api'

const digits = (value: number) => value.toLocaleString('fa-IR')

/** Deleting a category says exactly what goes with it, and asks what to do with its shoes. */
export default function RemoveCategory({ category, targets, onClose, onDone }: { category: Category; targets: Category[]; onClose: () => void; onDone: () => void }) {
  const [impact, setImpact] = useState<{ subcategories: number; products: number; sold: number } | null>(null)
  const [plan, setPlan] = useState<'move' | 'delete' | ''>('')
  const [target, setTarget] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const url = `/admin/categories/${category.id}/removal/`
  useEffect(() => { apiClient.get(url).then(({ data }) => setImpact(data)).catch(() => setError('اطلاعات دسته خوانده نشد. پنجره را ببندید و دوباره امتحان کنید.')) }, [url])
  const ready = impact && (!impact.products || plan === 'delete' || (plan === 'move' && target))
  const remove = async () => {
    setBusy(true); setError('')
    try { await apiClient.post(url, plan === 'move' ? { move_to: Number(target) } : { delete_products: plan === 'delete' }); onDone() }
    catch { setError('حذف نشد. صفحه را تازه کنید و دوباره امتحان کنید.'); setBusy(false) }
  }
  return <div className="fixed inset-0 z-50 !mt-0 flex items-center justify-center bg-black/50 p-4" onKeyDown={e => { if (e.key === 'Escape') onClose() }}>
    <div role="dialog" aria-modal="true" aria-labelledby="remove-title" className="max-h-[90vh] w-full max-w-lg space-y-4 overflow-y-auto rounded-xl bg-white p-6">
      <h2 id="remove-title" className="text-xl font-bold">حذف «{category.name}»</h2>
      {!impact && !error && <p>در حال بررسی…</p>}
      {impact && <>
        <p>{impact.subcategories > 0 && <>{digits(impact.subcategories)} زیردسته‌اش هم حذف می‌شود. </>}{impact.products ? <>{digits(impact.products)} کفش در آن هست. با آن‌ها چه کنیم؟</> : 'کفشی در آن نیست.'}</p>
        {impact.products > 0 && <div className="space-y-3">
          {targets.length > 0 && <label className="flex gap-2 rounded-lg border p-3"><input type="radio" name="plan" checked={plan === 'move'} onChange={() => setPlan('move')} /><span className="flex-1">به دستهٔ دیگری بروند
            {plan === 'move' && <select aria-label="دستهٔ مقصد" value={target} onChange={e => setTarget(e.target.value)} className="mt-2 block w-full rounded-lg border p-2"><option value="">انتخاب کنید</option>{targets.map(item => <option key={item.id} value={item.id}>{item.parent ? `${item.parent.name}، ${item.name}` : item.name}</option>)}</select>}</span></label>}
          <label className="flex gap-2 rounded-lg border p-3"><input type="radio" name="plan" checked={plan === 'delete'} onChange={() => setPlan('delete')} /><span>با دسته حذف شوند
            {plan === 'delete' && <span className="mt-1 block text-sm text-gray-600">عکس‌ها و موجودی‌شان هم پاک می‌شود و برنمی‌گردد.{impact.sold > 0 && ` ${digits(impact.sold)} کفش قبلاً فروخته شده؛ آن‌ها از فروشگاه برداشته می‌شوند ولی در پنل می‌مانند تا سفارش‌های قدیمی درست بمانند.`}</span>}</span></label>
        </div>}
      </>}
      {error && <p role="alert" className="text-red-700">{error}</p>}
      <div className="flex gap-3"><button type="button" autoFocus onClick={onClose} className="btn-secondary">انصراف</button><button type="button" disabled={!ready || busy} onClick={() => void remove()} className="rounded-lg bg-red-700 px-4 py-2 font-medium text-white hover:bg-red-800 disabled:opacity-40">حذف برای همیشه</button></div>
    </div>
  </div>
}
