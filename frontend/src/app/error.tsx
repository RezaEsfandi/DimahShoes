'use client'

import { EmptyBox } from '@/components/ui/bits'

export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return <div className="shop pt-10"><EmptyBox title="چیزی سر جایش نبود" action={<button type="button" onClick={reset} className="btn-main">دوباره امتحان کن</button>}>این صفحه درست باز نشد. سبد خریدتان سر جایش است.</EmptyBox></div>
}
