'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import ContactPage from '@/app/contact/page'
import { useContent, useReplaceContent } from '@/app/providers'
import { mergeStorefrontContent, type StorefrontContent } from '@/lib/storefront-content'
import { themeVariables } from '@/lib/theme'
import FaqView from '@/views/FaqView'
import HomeView, { type HomeData } from '@/views/HomeView'
import InfoView from '@/views/InfoView'
import type { PreviewPage } from './pages'

type Json = Record<string, unknown>
const read = (content: unknown, path: string): unknown => path.split('.').reduce<unknown>((value, key) => (value as Json | undefined)?.[key], content)
function write<T>(content: T, path: string, value: unknown): T {
  const [key, ...rest] = path.split('.')
  const copy = (Array.isArray(content) ? [...content] : { ...content }) as Json
  copy[key] = rest.length ? write(copy[key], rest.join('.'), value) : value
  return copy as T
}
const MULTILINE = /(description|subtitle|body|answer|[._](?<!credit_)text|address|hours|copyright)$/

/** Finds what a click means: a text or picture of the page itself, or something kept elsewhere in the panel. */
function targetOf(node: EventTarget | null): { element: HTMLElement; path?: string; manage?: string } | null {
  const element = node instanceof Element ? node.closest<HTMLElement>('[data-edit], [data-manage]') : null
  return element && { element, path: element.dataset.edit, manage: element.dataset.manage }
}

export default function Preview({ page, panel, home }: { page: PreviewPage; panel: string; home: HomeData | null }) {
  const content = useContent()
  const replace = useReplaceContent()
  const [hover, setHover] = useState<HTMLElement | null>(null)
  const [section, setSection] = useState<HTMLElement | null>(null)
  const [editing, setEditing] = useState<{ element: HTMLElement; path: string } | null>(null)
  const [framed, setFramed] = useState(true)
  const latest = useRef(content)
  useEffect(() => { latest.current = content }, [content])
  useEffect(() => { for (const [name, value] of Object.entries(themeVariables(content.theme))) document.documentElement.style.setProperty(name, value) }, [content.theme])
  const tell = useCallback((message: Json) => window.parent.postMessage({ source: 'dimah-preview', ...message }, panel), [panel])
  const show = useCallback((next: StorefrontContent) => { latest.current = next; replace(next) }, [replace])

  useEffect(() => {
    if (window.parent === window) { setFramed(false); return }
    const onMessage = (event: MessageEvent) => {
      if (event.origin !== panel || event.source !== window.parent || typeof event.data !== 'object' || !event.data) return
      if (event.data.type === 'content') show(mergeStorefrontContent(event.data.content))
      if (event.data.type === 'focus' && typeof event.data.path === 'string') {
        const mark = [...document.querySelectorAll<HTMLElement>('[data-edit]')].find((item) => (event.data.path && item.dataset.edit === event.data.path) || (event.data.path && item.dataset.edit?.startsWith(`${event.data.path}.`)))
        const place = typeof event.data.section === 'string' ? document.querySelector<HTMLElement>(`[data-section="${CSS.escape(event.data.section)}"]`) : null
        if (!mark && place) place.scrollIntoView({ block: 'start', behavior: 'smooth' })
        if (mark) { mark.scrollIntoView({ block: 'center', behavior: 'smooth' }); setHover(mark) }
      }
    }
    window.addEventListener('message', onMessage)
    tell({ type: 'ready', page })
    return () => window.removeEventListener('message', onMessage)
  }, [page, panel, show, tell])

  useEffect(() => {
    if (!framed) return
    const inside = (event: Event) => event.target instanceof Element && Boolean(event.target.closest('[data-editor]'))
    const onClick = (event: MouseEvent) => {
      if (inside(event)) return
      // Nothing on the page may act like the shop here: no links, no cart, no forms.
      event.preventDefault(); event.stopPropagation()
      const target = targetOf(event.target)
      if (!target) { setEditing(null); return }
      if (!target.path) { setEditing(null); tell({ type: 'manage', to: target.manage }); return }
      tell({ type: 'select', path: target.path })
      const plain = target.element.tagName !== 'IMG' && target.path !== 'footer.enamad' && typeof read(latest.current, target.path) === 'string' && !/^contact\.(instagram|telegram|whatsapp)$/.test(target.path)
      setEditing(plain ? { element: target.element, path: target.path } : null)
    }
    const stop = (event: Event) => { if (!inside(event)) { event.preventDefault(); event.stopPropagation() } }
    const onMove = (event: PointerEvent) => { if (!inside(event)) { setHover(targetOf(event.target)?.element ?? null); setSection(event.target instanceof Element ? event.target.closest<HTMLElement>('[data-section]') : null) } }
    const onLeave = () => { setHover(null); setSection(null) }
    document.addEventListener('click', onClick, true)
    document.addEventListener('submit', stop, true)
    document.addEventListener('pointermove', onMove)
    document.documentElement.addEventListener('pointerleave', onLeave)
    return () => {
      document.removeEventListener('click', onClick, true); document.removeEventListener('submit', stop, true)
      document.removeEventListener('pointermove', onMove); document.documentElement.removeEventListener('pointerleave', onLeave)
    }
  }, [framed, tell])

  if (!framed) return <p className="shop py-32 text-center text-lg">این نسخهٔ قابل ویرایش سایت است و فقط داخل پنل مدیریت باز می‌شود.</p>
  return (
    <>
      {page === 'home' && home ? <HomeView content={content} {...home} /> : page === 'faq' ? <FaqView content={content} editing /> : page === 'contact' ? <ContactPage /> : page !== 'home' && <InfoView content={content} name={page} />}
      {hover && !editing && <Frame element={hover} />}
      {section && !editing && <SectionBar element={section} onMove={(to) => tell({ type: 'move', id: section.dataset.section, to })} />}
      {editing && <TextBox key={editing.path} {...editing} value={String(read(content, editing.path) ?? '')} onClose={() => setEditing(null)}
        onChange={(value) => { show(write(latest.current, editing.path, value)); tell({ type: 'change', path: editing.path, value }) }} />}
    </>
  )
}

/** Follows an element on every frame, because the page around it reflows while it is being written. */
function useRect(element: HTMLElement) {
  const [rect, setRect] = useState(() => element.getBoundingClientRect())
  useEffect(() => {
    let frame = 0
    const follow = () => {
      if (element.isConnected) setRect((old) => { const now = element.getBoundingClientRect(); return old.top === now.top && old.left === now.left && old.width === now.width && old.height === now.height ? old : now })
      frame = requestAnimationFrame(follow)
    }
    follow()
    return () => cancelAnimationFrame(frame)
  }, [element])
  return rect
}

function Frame({ element }: { element: HTMLElement }) {
  const rect = useRect(element)
  if (!element.isConnected) return null
  const label = element.dataset.edit ? (element.tagName === 'IMG' ? 'عوض کردن عکس' : 'ویرایش') : element.dataset.manage?.startsWith('products') ? 'این محصول' : element.dataset.manage === 'reviews' ? 'نظرها' : 'دسته‌ها'
  return (
    <div aria-hidden="true" className="pointer-events-none fixed z-[90] rounded border-2 border-[#1668dc]" style={{ top: rect.top - 4, left: rect.left - 4, width: rect.width + 8, height: rect.height + 8 }}>
      <span className="absolute end-0 whitespace-nowrap rounded bg-[#1668dc] px-2 py-0.5 text-xs font-bold text-white" style={rect.top > 34 ? { bottom: '100%' } : { top: 0 }}>{label}</span>
    </div>
  )
}

/** Two arrows on the section under the pointer. It trades places with the neighbour that is really on the page. */
function SectionBar({ element, onMove }: { element: HTMLElement; onMove: (to: string) => void }) {
  const rect = useRect(element)
  if (!element.isConnected) return null
  const neighbour = (step: 'previousElementSibling' | 'nextElementSibling') => { let next = element[step]; while (next && !(next instanceof HTMLElement && next.dataset.section)) next = next[step]; return (next as HTMLElement | null)?.dataset.section }
  const move = (to: string) => { onMove(to); setTimeout(() => element.scrollIntoView({ block: 'nearest', behavior: 'smooth' }), 150) }
  const [above, below] = [neighbour('previousElementSibling'), neighbour('nextElementSibling')]
  return (
    <div data-editor="" role="group" aria-label="جابه‌جا کردن این بخش" className="fixed z-[92] flex flex-col overflow-hidden rounded-lg bg-[#1668dc] text-white shadow-lg" style={{ left: 14, top: Math.max(96, Math.min(rect.top + 16, window.innerHeight - 110)) }}>
      {([['بردن بالاتر', '↑', above], ['بردن پایین‌تر', '↓', below]] as const).map(([label, sign, to]) => <button key={label} type="button" title={label} aria-label={label} disabled={!to} onClick={() => to && move(to)} className="grid h-11 w-11 place-items-center text-2xl hover:bg-black/20 disabled:opacity-30">{sign}</button>)}
    </div>
  )
}

/** A text box in the element's own type, laid exactly over it, so writing happens in place without touching React's nodes. */
function TextBox({ element, path, value, onChange, onClose }: { element: HTMLElement; path: string; value: string; onChange: (value: string) => void; onClose: () => void }) {
  const rect = useRect(element)
  const box = useRef<HTMLTextAreaElement>(null)
  const [look] = useState(() => {
    const style = getComputedStyle(element)
    let ground: HTMLElement | null = element
    while (ground && /^(transparent|rgba\(.*, 0\))$/.test(getComputedStyle(ground).backgroundColor)) ground = ground.parentElement
    return { fontFamily: style.fontFamily, fontSize: style.fontSize, fontWeight: style.fontWeight, lineHeight: style.lineHeight, color: style.color, textAlign: style.textAlign as 'start', background: ground ? getComputedStyle(ground).backgroundColor : '#fff' }
  })
  useEffect(() => { box.current?.focus(); box.current?.select() }, [])
  // Turning to the panel, to publish or to use the side form, means this text is done.
  const done = useRef(onClose)
  useEffect(() => { done.current = onClose })
  useEffect(() => { const leave = () => done.current(); window.addEventListener('blur', leave); return () => window.removeEventListener('blur', leave) }, [])
  const width = Math.max(rect.width, Math.min(200, window.innerWidth - 24)) + 16
  return (
    <div data-editor="" className="fixed z-[95]" style={{ top: rect.top - 6, left: Math.max(6, Math.min(rect.right + 8 - width, window.innerWidth - width - 6)), width }}>
      <textarea ref={box} aria-label="متن" value={value} rows={1} maxLength={/\.(body|answer)$/.test(path) ? 12000 : MULTILINE.test(path) ? 4000 : 300}
        onChange={(event) => onChange(MULTILINE.test(path) ? event.target.value : event.target.value.replace(/\n/g, ' '))}
        onKeyDown={(event) => { if (event.key === 'Escape' || (event.key === 'Enter' && !MULTILINE.test(path))) { event.preventDefault(); onClose() } }}
        className="block w-full resize-none rounded border-2 border-[#1668dc] p-1.5 shadow-[0_8px_24px_rgb(0_0_0/0.25)] outline-none [field-sizing:content]" style={{ ...look, minHeight: rect.height + 12 }} />
      <button type="button" onClick={onClose} className="mt-1 rounded bg-[#1668dc] px-3 py-1 text-sm font-bold text-white">تمام</button>
    </div>
  )
}
