import { useRef, useState } from 'react'
import { ArrowLeft, ArrowRight, Star, Trash2, Upload } from 'lucide-react'
import { apiClient } from '../utils/api'

export type Photo = { key: string; id?: number; file?: File; src: string; color: number | null }
export const MAX_PHOTOS = 20
const TYPES = ['image/jpeg', 'image/png', 'image/webp']
const digits = (value: number) => value.toLocaleString('fa-IR')

/** Phone photos are 5–12 MB and carry the place they were taken. Redrawing keeps the picture and drops both. */
async function prepare(file: File): Promise<File> {
  try {
    const bitmap = await createImageBitmap(file)
    const scale = Math.min(1, 2000 / Math.max(bitmap.width, bitmap.height))
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(bitmap.width * scale); canvas.height = Math.round(bitmap.height * scale)
    canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
    bitmap.close()
    // JPEG stays JPEG; the rest may have a transparent ground, which only WebP keeps small.
    const type = file.type === 'image/jpeg' ? 'image/jpeg' : 'image/webp'
    const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, type, 0.88))
    // Browsers that cannot write WebP answer with PNG.
    return blob ? new File([blob], `${file.name.replace(/\.[^.]*$/, '') || 'photo'}.${blob.type.split('/')[1].replace('jpeg', 'jpg')}`, { type: blob.type }) : file
  } catch { return file }
}

/** Sends new photos one by one, then stores the order, colours and removals together. Returns the photos still unsent. */
export async function savePhotos(productId: number, photos: Photo[], removed: number[], onProgress: (text: string) => void, onUploaded: (photos: Photo[]) => void): Promise<Photo[]> {
  const waiting = photos.filter(photo => photo.file).length
  const saved: Photo[] = []
  let sent = 0
  for (const photo of photos) {
    if (!photo.file) { saved.push(photo); continue }
    onProgress(`در حال فرستادن عکس ${digits(++sent)} از ${digits(waiting)}…`)
    const data = new FormData()
    data.append('product_id', String(productId)); data.append('image', await prepare(photo.file)); data.append('order', '999')
    try { saved.push({ ...photo, file: undefined, id: (await apiClient.post('/admin/media/', data, { timeout: 120_000 })).data.id }) } catch { saved.push(photo) }
  }
  onUploaded(saved) // Trying again after this point must not send the same photo twice.
  onProgress('در حال ذخیرهٔ ترتیب عکس‌ها…')
  await apiClient.post(`/admin/products/${productId}/photos/`, { photos: saved.filter(photo => photo.id).map(({ id, color }) => ({ id, color })), removed })
  return saved
}

export default function ProductPhotos({ photos, onChange, onRemoveSaved, colors }: {
  photos: Photo[]; onChange: (photos: Photo[]) => void; onRemoveSaved: (id: number) => void; colors: { id: number; name: string }[]
}) {
  const [over, setOver] = useState(false)
  const [notice, setNotice] = useState('')
  const dragged = useRef<number | null>(null)

  const add = (list: FileList | null) => {
    const files = Array.from(list ?? [])
    const usable = files.filter(file => TYPES.includes(file.type) && file.size <= 30 * 1024 * 1024)
    const taken = usable.slice(0, MAX_PHOTOS - photos.length)
    setNotice(usable.length < files.length ? 'بعضی فایل‌ها عکس JPG، PNG یا WebP تا ۳۰ مگابایت نبودند و کنار گذاشته شدند.' : taken.length < usable.length ? `هر کفش تا ${digits(MAX_PHOTOS)} عکس می‌گیرد؛ بقیه کنار گذاشته شدند.` : '')
    onChange([...photos, ...taken.map(file => ({ key: crypto.randomUUID(), file, src: URL.createObjectURL(file), color: null }))])
  }
  const move = (from: number, to: number) => {
    if (to < 0 || to >= photos.length || from === to) return
    const next = [...photos]
    next.splice(to, 0, ...next.splice(from, 1))
    onChange(next)
  }
  const remove = (photo: Photo) => {
    if (photo.id) onRemoveSaved(photo.id)
    else URL.revokeObjectURL(photo.src)
    onChange(photos.filter(item => item.key !== photo.key))
  }

  return <div className="space-y-4">
    <label onDragOver={event => { event.preventDefault(); if (dragged.current === null) setOver(true) }} onDragLeave={() => setOver(false)}
      onDrop={event => { event.preventDefault(); setOver(false); if (dragged.current === null) add(event.dataTransfer.files) }}
      className={`flex cursor-pointer flex-col items-center gap-1 rounded-lg border-2 border-dashed p-6 text-center focus-within:border-primary-600 ${over ? 'border-primary-600 bg-primary-50' : 'border-gray-300 hover:border-gray-400'}`}>
      <Upload className="h-6 w-6 text-gray-500" />
      <span className="font-semibold">عکس‌ها را اینجا رها کنید یا برای انتخاب بزنید</span>
      <span className="text-sm text-gray-500">چند عکس را با هم انتخاب کنید؛ تا {digits(MAX_PHOTOS)} عکس برای هر کفش. عکس‌های بزرگ خودکار کوچک می‌شوند.</span>
      <input type="file" multiple accept={TYPES.join(',')} aria-label="انتخاب عکس‌های محصول" className="sr-only" onChange={event => { add(event.target.files); event.target.value = '' }} />
    </label>
    {notice && <p role="alert" className="text-sm text-red-700">{notice}</p>}
    {photos.length > 0 && <>
      <p className="text-sm text-gray-600">عکس اول، عکس اصلی کفش در فروشگاه است. برای جابه‌جایی بکشید یا فلش‌ها را بزنید. اگر برای عکسی رنگ بگذارید، فقط با همان رنگ نشان داده می‌شود.</p>
      <ul aria-label="عکس‌های محصول" className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-5">
        {photos.map((photo, index) => <li key={photo.key} draggable
          onDragStart={event => { dragged.current = index; event.dataTransfer.effectAllowed = 'move' }} onDragEnd={() => { dragged.current = null }}
          onDragOver={event => { if (dragged.current !== null) event.preventDefault() }}
          onDrop={event => { event.preventDefault(); if (dragged.current !== null) move(dragged.current, index); dragged.current = null }}
          className={`rounded-lg border bg-white p-2 ${index === 0 ? 'border-primary-600 ring-1 ring-primary-600' : 'border-gray-200'}`}>
          <div className="relative cursor-grab">
            <img src={photo.src} alt={`عکس ${digits(index + 1)}`} draggable={false} className="aspect-square w-full rounded bg-gray-100 object-contain" />
            {index === 0 && <span className="absolute start-1.5 top-1.5 rounded bg-primary-700 px-2 py-0.5 text-xs font-semibold text-white">عکس اصلی</span>}
            {photo.file && <span className="absolute end-1.5 top-1.5 rounded bg-amber-100 px-2 py-0.5 text-xs text-amber-900">ذخیره نشده</span>}
          </div>
          <div className="mt-1.5 flex items-center justify-between">
            <button type="button" title="جلوتر" aria-label={`جلوتر بردن عکس ${digits(index + 1)}`} disabled={index === 0} onClick={() => move(index, index - 1)} className="rounded p-1.5 text-gray-600 hover:bg-gray-100 disabled:opacity-25"><ArrowRight className="h-4 w-4" /></button>
            <button type="button" title="عکس اصلی شود" aria-label={`عکس ${digits(index + 1)} عکس اصلی شود`} disabled={index === 0} onClick={() => move(index, 0)} className="rounded p-1.5 text-gray-600 hover:bg-gray-100 disabled:opacity-25"><Star className="h-4 w-4" /></button>
            <button type="button" title="حذف" aria-label={`حذف عکس ${digits(index + 1)}`} onClick={() => remove(photo)} className="rounded p-1.5 text-red-700 hover:bg-red-50"><Trash2 className="h-4 w-4" /></button>
            <button type="button" title="عقب‌تر" aria-label={`عقب‌تر بردن عکس ${digits(index + 1)}`} disabled={index === photos.length - 1} onClick={() => move(index, index + 1)} className="rounded p-1.5 text-gray-600 hover:bg-gray-100 disabled:opacity-25"><ArrowLeft className="h-4 w-4" /></button>
          </div>
          <select aria-label={`رنگ عکس ${digits(index + 1)}`} value={photo.color ?? ''} onChange={event => onChange(photos.map(item => item.key === photo.key ? { ...item, color: Number(event.target.value) || null } : item))} className="mt-1 w-full rounded border p-1.5 text-sm">
            <option value="">همهٔ رنگ‌ها</option>{colors.map(color => <option key={color.id} value={color.id}>{color.name}</option>)}
          </select>
        </li>)}
      </ul>
    </>}
  </div>
}
