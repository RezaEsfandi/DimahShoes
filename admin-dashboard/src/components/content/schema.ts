/** What staff can change about the site, in the small pieces they see on the page. */
export type Value = string | boolean | number | Content | Value[]
export interface Content { [key: string]: Value }
export type Kind = 'text' | 'long' | 'amount' | 'image' | 'toggle' | 'link' | 'list'
export interface Field { path: string; label: string; kind: Kind; help?: string; fields?: Field[]; blank?: Content; code?: boolean }
export interface Block { id: string; section?: string; label: string; help?: string; fields: Field[]; elsewhere?: { to: string; label: string } }

const text = (path: string, label: string, help?: string): Field => ({ path, label, kind: 'text', help })
const long = (path: string, label: string, help?: string): Field => ({ path, label, kind: 'long', help })
const image = (path: string, label = 'عکس', help?: string): Field => ({ path, label, kind: 'image', help })
const toggle = (path: string, label = 'در سایت دیده شود'): Field => ({ path, label, kind: 'toggle' })
const link = (path: string, label = 'با کلیک کجا برود؟'): Field => ({ path, label, kind: 'link' })
const list = (path: string, label: string, fields: Field[], blank: Content): Field => ({ path, label, kind: 'list', fields, blank })
const code = (field: Field): Field => ({ ...field, code: true })

const banner = (path: string): Field[] => [toggle(`${path}.enabled`), text(`${path}.title`, 'عنوان'), long(`${path}.description`, 'متن'), image(`${path}.image`, 'عکس', 'JPG تمام کادر را پر می‌کند؛ PNG یا WebP بی‌زمینه روی رنگ می‌ایستد.'),
  text(`${path}.eyebrow`, 'نوشتهٔ کوچک بالای عنوان', 'لازم نیست پر شود.'), text(`${path}.cta_label`, 'نوشتهٔ دکمه'), link(`${path}.cta_href`)]
const links = (path: string, label: string) => list(path, label, [text('label', 'نوشته'), link('href')], { label: 'پیوند تازه', href: '/products' })

const info = (key: string, label: string): Block => ({ id: `pages.${key}`, label: `صفحهٔ ${label}`, fields: [
  toggle(`pages.${key}.enabled`, 'این صفحه در سایت باشد'), text(`pages.${key}.title`, 'عنوان'), long(`pages.${key}.description`, 'معرفی کوتاه'),
  list(`pages.${key}.sections`, 'بخش‌ها', [text('title', 'عنوان بخش'), long('body', 'متن')], { title: 'بخش تازه', body: '' }),
  image(`pages.${key}.image`), text(`pages.${key}.eyebrow`, 'نوشتهٔ کوچک بالای عنوان', 'لازم نیست پر شود.'), text(`pages.${key}.cta_label`, 'نوشتهٔ دکمه'), link(`pages.${key}.cta_href`),
] })

const contact: Block = { id: 'contact', label: 'تلفن، نشانی و شبکه‌ها', help: 'هر کدام خالی باشد، در سایت دیده نمی‌شود.', fields: [
  code(text('contact.phone', 'تلفن')), code(text('contact.mobile', 'موبایل')), code(text('contact.email', 'ایمیل')), long('contact.address', 'نشانی'), long('contact.hours', 'ساعت پاسخ‌گویی'),
  code(text('contact.instagram', 'اینستاگرام', 'نشانی کامل، با https')), code(text('contact.telegram', 'تلگرام')), code(text('contact.whatsapp', 'واتساپ'))] }

export const PAGES: { id: string; label: string; blocks: Block[] }[] = [
  { id: 'home', label: 'صفحهٔ اول', blocks: [
    { id: 'home.hero', section: 'hero', label: 'ویترین بالای صفحه', elsewhere: { to: '/products', label: 'کفش‌های ویترین از محصولات می‌آیند' }, fields: [
      toggle('home.hero.enabled'), text('home.hero.title', 'عنوان'), long('home.hero.description', 'متن'),
      { ...toggle('home.hero.live', 'ویترین زنده'), help: 'روشن: کفش‌های موجود هر شماره جلو می‌آیند. خاموش: عکس ثابت زیر دیده می‌شود.' },
      image('home.hero.image', 'عکس ثابت'), text('home.hero.primary_label', 'پیوند اول کنار عکس ثابت'), link('home.hero.primary_href'), text('home.hero.secondary_label', 'پیوند دوم کنار عکس ثابت'), link('home.hero.secondary_href')] },
    { id: 'home.categories', section: 'departments', label: 'دسته‌ها', elsewhere: { to: '/categories', label: 'ساختن و تغییر دسته‌ها' }, fields: [toggle('home.categories_enabled'), text('home.categories_title', 'عنوان'), long('home.categories_subtitle', 'متن زیر عنوان')] },
    { id: 'home.best_sellers', section: 'best_sellers', label: 'کفش‌های پیشنهادی', elsewhere: { to: '/products', label: 'محصول‌های «ویژه» اینجا می‌آیند' }, fields: [toggle('home.best_sellers.enabled'), text('home.best_sellers.title', 'عنوان'), long('home.best_sellers.subtitle', 'متن زیر عنوان'), text('home.best_sellers.link_label', 'نوشتهٔ پیوند'), link('home.best_sellers.href')] },
    { id: 'home.seasonal', section: 'seasonal', label: 'بنر فصل', fields: banner('home.seasonal') },
    { id: 'home.size', section: 'size', label: 'پایتان چند است؟', help: 'به خریدار کمک می‌کند شمارهٔ پایش را از طول پا پیدا کند.', fields: [toggle('home.size_enabled')] },
    { id: 'home.story', section: 'story', label: 'معرفی فروشگاه', help: 'عکس این بخش در صفحهٔ ورود هم می‌آید.', fields: banner('home.story') },
    { id: 'home.testimonials', section: 'testimonials', label: 'نظر خریدارها', elsewhere: { to: '/reviews', label: 'تأیید نظرها' }, fields: [toggle('home.testimonials.enabled'), text('home.testimonials.title', 'عنوان')] },
    { id: 'benefits', section: 'benefits', label: 'قبل از خرید بدانید', help: 'این‌ها در صفحهٔ هر محصول هم می‌آیند.', fields: [text('home.benefits_title', 'عنوان'), list('benefits', 'نکته‌ها', [text('title', 'عنوان'), long('description', 'توضیح'), toggle('enabled')], { title: 'نکتهٔ تازه', description: '', icon: 'shield', enabled: true })] },
  ] },
  { id: 'about', label: 'دربارهٔ ما', blocks: [info('about', 'دربارهٔ ما')] },
  { id: 'contact', label: 'تماس', blocks: [{ id: 'pages.contact', label: 'صفحهٔ تماس', fields: [text('pages.contact.title', 'عنوان'), long('pages.contact.description', 'متن'), text('pages.contact.form_title', 'عنوان فرم'), long('pages.contact.form_description', 'راهنمای فرم')] }, contact] },
  { id: 'faq', label: 'پرسش‌های رایج', blocks: [{ id: 'pages.faq', label: 'پرسش‌های رایج', fields: [text('pages.faq.title', 'عنوان'), long('pages.faq.description', 'متن'),
    list('pages.faq.items', 'پرسش‌ها', [text('question', 'پرسش'), long('answer', 'پاسخ')], { question: 'پرسش تازه', answer: '' }), text('pages.faq.cta_title', 'جملهٔ پایانی'), long('pages.faq.cta_description', 'ادامهٔ جمله'), text('pages.faq.cta_label', 'نوشتهٔ پیوند'), link('pages.faq.cta_href')] }] },
  { id: 'shipping', label: 'ارسال', blocks: [info('shipping', 'ارسال')] },
  { id: 'returns', label: 'مرجوعی', blocks: [info('returns', 'مرجوعی')] },
  { id: 'privacy', label: 'حریم خصوصی', blocks: [info('privacy', 'حریم خصوصی')] },
]

/** Seen on every page. */
export const SHARED: Block[] = [
  { id: 'theme', label: 'رنگ و فونت', help: 'هر تغییر را همان لحظه روی سایت می‌بینید.', fields: [] },
  { id: 'announcement', label: 'نوار بالای سایت', fields: [toggle('announcement.enabled'), long('announcement.text', 'متن'), link('announcement.href')] },
  { id: 'brand', label: 'نام و نشان فروشگاه', fields: [text('brand.name', 'نام فروشگاه'), image('brand.logo', 'نشان (لوگو)', 'خالی باشد، نام فروشگاه نوشته می‌شود.'), text('brand.logo_alt', 'نام نشان برای نابینایان')] },
  { id: 'navigation', label: 'منو', elsewhere: { to: '/categories', label: 'دسته‌های منو' }, fields: [toggle('navigation_auto_categories', 'دسته‌ها در منو باشند'),
    list('navigation', 'پیوندهای منو', [text('label', 'نوشته'), link('href'), toggle('accent', 'رنگی باشد'), toggle('enabled')], { label: 'پیوند تازه', href: '/products', accent: false, enabled: true }),
    list('service_navigation', 'پیوندهای پایین منوی موبایل', [text('label', 'نوشته'), link('href'), toggle('enabled')], { label: 'پیوند تازه', href: '/faq', enabled: true })] },
  { id: 'footer', label: 'پایین سایت', fields: [long('footer.description', 'معرفی کوتاه'), text('footer.customer_title', 'عنوان ستون اول'), links('footer.customer_links', 'پیوندهای ستون اول'), text('footer.about_title', 'عنوان ستون دوم'), links('footer.about_links', 'پیوندهای ستون دوم'),
    text('footer.newsletter_title', 'عنوان خبرنامه'), long('footer.newsletter_text', 'متن خبرنامه'), long('footer.copyright', 'متن حقوق سایت'), text('footer.credit_text', 'نوشتهٔ پایانی')] },
  { ...contact, id: 'contact-shared' },
  { id: 'enamad', label: 'نماد اعتماد (اینماد)', fields: [code(long('footer.enamad', 'کد نماد اعتماد', 'کدی را که سایت اینماد می‌دهد کامل بچسبانید.')), code(text('footer.enamad_meta', 'عدد متا تگ', 'فقط اگر برای تأیید مالکیت سایت خواستند.'))] },
  { id: 'catalog', label: 'فیلتر قیمت', help: 'بازه‌های قیمت در صفحهٔ محصولات از این مبلغ‌ها ساخته می‌شود.', fields: [list('catalog.price_steps', 'مرزها', [{ path: 'amount', label: 'مبلغ (تومان)', kind: 'amount' }], { amount: 1000000 })] },
  { id: 'seo', label: 'نمایش در گوگل', fields: [text('seo.title', 'عنوان سایت در نتیجهٔ جست‌وجو'), long('seo.description', 'توضیح زیر عنوان')] },
]

export function getAt(content: Value | undefined, path: string): Value | undefined {
  return path.split('.').reduce<Value | undefined>((value, key) => (value !== null && typeof value === 'object' ? (value as Content)[key] : undefined), content)
}
export function setAt<T extends Value>(content: T, path: string, value: Value): T {
  const [key, ...rest] = path.split('.')
  const copy = (Array.isArray(content) ? [...content] : { ...(content as Content) }) as Content
  copy[key] = rest.length ? setAt(copy[key], rest.join('.'), value) : value
  return copy as T
}

const holds = (field: Field, path: string) => path === field.path || path.startsWith(`${field.path}.`)
/** The block that owns a clicked text, looking at the open page before the shared parts. */
export function blockFor(page: string, path: string): Block | undefined {
  return [...(PAGES.find(item => item.id === page)?.blocks ?? []), ...SHARED].find(block => block.fields.some(field => holds(field, path)))
}
