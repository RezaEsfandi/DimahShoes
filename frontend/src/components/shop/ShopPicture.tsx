'use client'

import Image from 'next/image'
import { useContent } from '@/app/providers'
import { isPhoto, mediaUrl } from '@/lib/catalog'

/** The shop's own picture from the panel (home page story), reused beside sign-in and the paid message. */
export default function ShopPicture({ className = '' }: { className?: string }) {
  const { image } = useContent().home.story
  if (!image) return null
  return <Image src={mediaUrl(image)} alt="" width={1400} height={1000} sizes="(min-width: 1024px) 50vw, 100vw" className={`w-full ${isPhoto(image) ? 'h-full object-cover' : ''} ${className}`} />
}
