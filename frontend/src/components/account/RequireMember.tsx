'use client'

import { usePathname, useRouter } from 'next/navigation'
import { useEffect, type ReactNode } from 'react'
import { Loading } from '@/components/ui/bits'
import { useSession } from '@/lib/session'

export default function RequireMember({ children }: { children: ReactNode }) {
  const status = useSession((state) => state.status)
  const router = useRouter()
  const pathname = usePathname()
  useEffect(() => { if (status === 'guest') router.replace(`/auth/login?redirect=${encodeURIComponent(pathname + window.location.search)}`) }, [status, pathname, router])
  return status === 'member' ? children : <Loading />
}
