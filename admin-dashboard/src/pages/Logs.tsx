import React, { useEffect, useState } from 'react'
import { apiUtils } from '../utils/api'

const Logs: React.FC = () => {
  const [lines, setLines] = useState<string[]>([])
  const [loading, setLoading] = useState(true)

  const load = async () => {
    setLoading(true)
    try {
      const data = await apiUtils.logs.tail(200)
      setLines(data.lines || [])
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { load() }, [])

  return (
    <div className="p-6 space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold">لاگ‌های سیستم</h1>
          <p className="text-gray-600 mt-1">آخرین ۲۰۰ خط لاگ Django</p>
        </div>
        <button className="btn-primary" onClick={load}>تازه‌سازی</button>
      </div>

      <div className="dashboard-card">
        {loading ? (
          <p>در حال بارگذاری...</p>
        ) : lines.length === 0 ? (
          <p className="text-gray-500">لاگی ثبت نشده است.</p>
        ) : (
          <pre className="text-xs leading-6 bg-gray-950 text-gray-100 p-4 rounded-lg overflow-auto max-h-[70vh]" dir="ltr">
            {lines.join('\n')}
          </pre>
        )}
      </div>
    </div>
  )
}

export default Logs
