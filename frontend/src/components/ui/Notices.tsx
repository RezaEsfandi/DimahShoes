'use client'

import { useNotices } from '@/lib/shopper'

export default function Notices() {
  const list = useNotices((state) => state.list)
  return (
    <div role="status" aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-20 z-[70] flex flex-col items-center gap-2 px-4 sm:bottom-8">
      {list.map((notice) => (
        <p key={notice.id} className={`rise max-w-md rounded border-s-[6px] bg-ink px-4 py-3 text-sm font-medium text-white shadow-[0_0_0_1px_rgb(255_255_255/0.35),0_8px_24px_rgb(42_23_28/0.3)] ${notice.tone === 'ok' ? 'border-brass' : 'border-[#e2637a]'}`}>{notice.text}</p>
      ))}
    </div>
  )
}
