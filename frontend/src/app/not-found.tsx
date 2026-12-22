import Link from 'next/link'
import { EmptyBox } from '@/components/ui/bits'

export const metadata = { title: 'پیدا نشد' }

export default function NotFound() {
  return <div className="shop pt-10"><EmptyBox title="این جعبه خالی است" action={<><Link href="/products" className="btn-main">دیدن کفش‌ها</Link><Link href="/" className="btn-line">صفحهٔ اول</Link></>}>صفحه‌ای که دنبالش بودید جابه‌جا شده یا دیگر وجود ندارد.</EmptyBox></div>
}
