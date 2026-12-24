'use client'

import Image from 'next/image'
import Link from 'next/link'
import { useState } from 'react'
import { isPhoto, mediaUrl, type Category } from '@/lib/catalog'

const TONES = ['bg-[color-mix(in_oklab,rgb(var(--c-primary))_15%,white)]', 'bg-[#d3dde3]', 'bg-[#dbe2d6]', 'bg-[#e5dcc9]']

/** One department as a row of doors. Narrow doors show a slice of shoe; the open one shows all of it. */
export default function CategoryWall({ department, index }: { department: Category; index: number }) {
  const doors = department.children.length ? department.children : [department]
  const [open, setOpen] = useState(0)
  return (
    <div>
      <div className="flex items-baseline justify-between gap-6 border-b border-ink pb-2">
        <h3 className="sign text-4xl sm:text-5xl">{department.name}</h3>
        <Link href={`/products?categories=${encodeURIComponent(department.slug)}`} className="link">همهٔ کفش‌های {department.name}</Link>
      </div>
      <ul className="no-bar -mx-4 flex snap-x snap-mandatory gap-1.5 overflow-x-auto px-4 pt-1.5 sm:-mx-6 sm:px-6 lg:mx-0 lg:px-0">
        {doors.map((door, position) => {
          const on = position === open
          const scene = isPhoto(door.image)
          return (
            <li key={door.id} onPointerEnter={(event) => { if (event.pointerType === 'mouse') setOpen(position) }}
              className={`relative h-[300px] w-[72vw] max-w-[330px] shrink-0 snap-center overflow-hidden transition-[flex-grow,background-color] duration-500 ease-[cubic-bezier(.3,.8,.3,1)] lg:h-[400px] lg:w-0 lg:min-w-[124px] lg:max-w-none lg:shrink ${on ? `lg:grow-[3.4] ${TONES[index % TONES.length]}` : `lg:grow ${TONES[index % TONES.length]} lg:bg-well`}`}>
              <Link href={`/products?categories=${encodeURIComponent(door.slug)}`} onFocus={() => setOpen(position)} className="absolute inset-0 focus-visible:-outline-offset-4">
                {scene && <>
                  {/* The picture keeps one width while the door moves, so opening it reveals more instead of zooming. */}
                  <Image src={mediaUrl(door.image)} alt="" width={1100} height={1000} sizes="(min-width: 1024px) 560px, 75vw" className="absolute left-1/2 top-0 h-full w-full max-w-none -translate-x-1/2 object-cover lg:w-[560px]" />
                  <span className="absolute inset-x-0 bottom-0 h-3/5 bg-gradient-to-t from-ink/85 to-transparent" />
                </>}
                {door.image && !scene && <Image src={mediaUrl(door.image)} alt="" width={900} height={635} sizes="380px" className={`absolute left-1/2 top-[40%] w-[250px] lg:top-[44%] max-w-none -translate-x-1/2 -translate-y-1/2 mix-blend-multiply transition-transform duration-500 lg:w-[360px] ${on ? '' : 'lg:scale-[.86]'}`} />}
                <span className={`absolute inset-x-4 bottom-4 ${scene ? 'text-white' : ''}`}>
                  <span className="block text-lg font-bold leading-7">{door.name}</span>
                  {door.description && <span className={`mt-0.5 line-clamp-2 w-[260px] text-sm leading-6 transition-opacity duration-300 ${on ? 'delay-150' : 'lg:hidden'}`}>{door.description}</span>}
                </span>
              </Link>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
