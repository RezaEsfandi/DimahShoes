export default function Pagination({ page, pageSize = 20, total, onChange }: { page: number; pageSize?: number; total: number; onChange: (page: number) => void }) {
  const pages = Math.max(1, Math.ceil(total / pageSize))
  return <nav aria-label="صفحه‌بندی" className="flex items-center justify-between gap-3 mt-4">
    <button className="btn-secondary disabled:opacity-40" disabled={page <= 1} onClick={() => onChange(page - 1)}>صفحه قبل</button>
    <span>صفحه {page.toLocaleString('fa-IR')} از {pages.toLocaleString('fa-IR')} · {total.toLocaleString('fa-IR')} مورد</span>
    <button className="btn-secondary disabled:opacity-40" disabled={page >= pages} onClick={() => onChange(page + 1)}>صفحه بعد</button>
  </nav>
}
