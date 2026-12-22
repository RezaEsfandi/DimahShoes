import React, { useEffect, useState } from 'react'
import { apiUtils } from '../utils/api'
import Pagination from '../components/Pagination'

const Reviews: React.FC = () => {
  const [items, setItems] = useState<any[]>([])
  const [page, setPage] = useState(1)
  const [total, setTotal] = useState(0)
  const [error, setError] = useState('')

  const load = async () => {
    try {
    const result = await apiUtils.reviews.list({ page, page_size: 20 })
    setItems(result.data || [])
    setTotal(result.total)
    if (!result.data.length && page > 1) setPage(page - 1)
    } catch { setError('دریافت یا ذخیره نظرات انجام نشد.') }
  }

  useEffect(() => { load() }, [page])
  const action = async (operation: () => Promise<any>) => {
    setError('')
    try { await operation(); await load() } catch { setError('ذخیره تغییر نظر انجام نشد.') }
  }

  return (
    <div className="p-6 space-y-6">
      {error && <p role="alert" className="text-red-700">{error}</p>}
      <div>
        <h1 className="text-3xl font-bold">مدیریت نظرات</h1>
        <p className="text-gray-600 mt-1">بررسی و تایید نظرات کاربران</p>
      </div>
      <div className="dashboard-card space-y-4">
        {items.map((review) => (
          <div key={review.id} className="border rounded-lg p-4">
            <div className="flex justify-between gap-4">
              <div>
                <div className="font-bold">{review.product_name}</div>
                <div className="text-sm text-gray-500">{review.user?.full_name || review.user?.mobile}</div>
              </div>
              <span className={review.is_approved ? 'text-green-600' : 'text-yellow-600'}>
                {review.is_approved ? 'تایید شده' : 'در انتظار تایید'}
              </span>
            </div>
            <div className="mt-2 text-amber-500">امتیاز: {review.rating} از ۵</div>
            <div className="font-semibold mt-2">{review.title}</div>
            <p className="text-gray-600 mt-1">{review.comment}</p>
            <div className="flex gap-4 mt-4">
              {!review.is_approved && (
                <button className="text-green-600" onClick={() => action(() => apiUtils.reviews.approve(review.id))}>تایید</button>
              )}
              {review.is_approved && (
                <button className="text-yellow-700" onClick={() => action(() => apiUtils.reviews.reject(review.id))}>عدم نمایش</button>
              )}
              <button className="text-red-600" onClick={() => { if (confirm('نظر حذف شود؟')) action(() => apiUtils.reviews.delete(review.id)) }}>پاک کردن</button>
            </div>
          </div>
        ))}
        <Pagination page={page} total={total} onChange={setPage} />
      </div>
    </div>
  )
}

export default Reviews
