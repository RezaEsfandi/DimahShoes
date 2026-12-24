/** Facts laced together: each row is a pair of eyelets, and the lace pulls through as the page scrolls. */
export default function LaceList({ items }: { items: { title: string; description: string; edit?: string }[] }) {
  return (
    <dl>
      {items.map((item) => (
        <div key={item.edit ?? item.title} className="grid grid-cols-[72px_1fr] gap-x-6 sm:grid-cols-[132px_1fr] sm:gap-x-12">
          <div aria-hidden="true" className="relative">
            <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="lace absolute inset-x-2.5 top-3 h-full w-[calc(100%-20px)] overflow-visible">
              <path d="M0 0 100 100" /><path d="M100 0 0 100" className="over" /><path d="M100 0 0 100" />
            </svg>
            <span className="eyelet absolute start-0 top-0" /><span className="eyelet absolute end-0 top-0" />
          </div>
          <div className="pb-12 sm:grid sm:grid-cols-[1fr_1.4fr] sm:gap-x-10 sm:pb-16"><dt data-edit={item.edit && `${item.edit}.title`} className="sign text-2xl sm:text-3xl">{item.title}</dt><dd data-edit={item.edit && `${item.edit}.description`} className="mt-1 max-w-prose leading-8 text-ink-soft">{item.description}</dd></div>
        </div>
      ))}
      <div aria-hidden="true" className="relative h-12 w-[72px] sm:w-[132px]">
        <span className="eyelet absolute start-0 top-0" /><span className="eyelet absolute end-0 top-0" />
        <svg viewBox="0 0 132 48" className="bow absolute inset-0 h-full w-full overflow-visible"><path d="M12 12C34 34 52 30 66 22 80 30 98 34 120 12M66 22C44-6 18 26 66 22 114 26 88-6 66 22M66 22 48 50M66 22 86 48" /></svg>
      </div>
    </dl>
  )
}
