// Renders the demo product images and storefront illustrations.
//   python3 artwork/catalog.py && node artwork/render.mjs
import { mkdirSync, readFileSync, rmSync } from 'node:fs'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
import { shoe, doc, dark, light } from './shoes.mjs'

const root = fileURLToPath(new URL('..', import.meta.url))
const sharp = createRequire(new URL('../frontend/package.json', import.meta.url))('sharp')
const catalog = JSON.parse(readFileSync(`${root}backend/products/demo_catalog.json`, 'utf8'))
const products = `${root}backend/products/demo_images/`
const store = `${root}frontend/public/images/storefront/`
rmSync(products, { recursive: true, force: true })
rmSync(store, { recursive: true, force: true })
mkdirSync(products, { recursive: true })
mkdirSync(store, { recursive: true })

const save = (w, h, body, path, quality = 84) => sharp(Buffer.from(doc(w, h, body))).webp({ quality, alphaQuality: 90, effort: 5 }).toFile(path)
const inked = (body) => `<g filter="url(#grain)">${body}</g>`
const contact = (cx, y, rx, opacity = 0.2) => `<ellipse cx="${cx}" cy="${y}" rx="${rx}" ry="${rx * 0.035}" fill="#1c0f14" opacity="${opacity}"/>`
const at = (x, y, s, body, flip = false) => `<g transform="translate(${flip ? x + 1000 * s : x} ${y}) scale(${flip ? -s : s} ${s})">${body}</g>`

function shoebox(x, y, w, h, color) {
  return `
    <rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${color}"/>
    <rect x="${x}" y="${y}" width="${w * 0.3}" height="${h}" fill="${dark(color, 0.16)}"/>
    <rect x="${x - 10}" y="${y - 6}" width="${w + 20}" height="58" fill="${light(color, 0.12)}"/>
    <rect x="${x - 10}" y="${y - 6}" width="${w * 0.3 + 10}" height="58" fill="${dark(color, 0.07)}"/>
    <rect x="${x}" y="${y + 52}" width="${w}" height="12" fill="#1c0f14" opacity=".16"/>
    <circle cx="${x + w * 0.15}" cy="${y + h * 0.64}" r="20" fill="${dark(color, 0.6)}"/>
    <rect x="${x + w * 0.62}" y="${y + 88}" width="${w * 0.31}" height="${h - 116}" fill="#fbfaf6"/>
    <rect x="${x + w * 0.65}" y="${y + 104}" width="${w * 0.13}" height="16" fill="${dark(color, 0.35)}"/>
    <rect x="${x + w * 0.65}" y="${y + 130}" width="${w * 0.2}" height="8" fill="#1c0f14" opacity=".35"/>`
}

const jobs = []
for (const product of catalog.products) {
  product.colors.forEach((color, index) => {
    const art = () => shoe(product.art, color.paint)
    const file = (view) => `${products}${product.slug}-${index + 1}-${view}.webp`
    // All side views share one baseline (y=780), so cards line up like a shelf.
    jobs.push(save(1000, 1000, contact(500, 782, 400) + inked(at(50, 150, 0.9, art())), file('side')))
    jobs.push(save(1000, 1000,
      contact(500, 962, 430, 0.24) + inked(shoebox(130, 690, 740, 268, index % 2 ? '#c9b48c' : '#5e1a27')
      + at(192, 162, 0.74, art()) + contact(440, 684, 270, 0.3) + at(70, 176, 0.74, art())), file('pair')))
    const tall = ['boot', 'tallboot', 'chelsea', 'hightop'].includes(product.art)
    jobs.push(save(1000, 1000, inked(tall ? at(-640, -330, 1.75, art()) : at(-190, -560, 1.75, art())), file('detail')))
  })
}
const find = (slug, i = 0) => { const p = catalog.products.find((x) => x.slug === slug); return () => shoe(p.art, p.colors[i].paint) }

// The two shoes of the hero are deliberately not a pair. The boot is bottle green to stand out on the gum wall.
const heroBoot = shoe('boot', { main: '#2f5d4c', second: '#2a171c', sole: '#4a3328', lace: '#e9d9b8', accent: '#f4f2ec', lining: '#ecd6b8' })
jobs.push(save(1800, 760, contact(1330, 742, 400) + contact(470, 742, 400) + inked(at(850, 12, 1.03, find('yalda')()) + at(-60, 12, 1.03, heroBoot, true)), `${store}hero.webp`))
jobs.push(sharp(Buffer.from(doc(1200, 630, '<rect width="1200" height="630" fill="#dfe3e1"/><rect width="470" height="630" fill="#5e1a27"/><rect y="600" width="1200" height="30" fill="#2a171c"/>' + inked(at(520, 60, 0.72, find('yalda')()) + at(-20, 60, 0.72, heroBoot, true))))).png({ palette: true, quality: 90 }).toFile(`${store}og.png`))
jobs.push(save(1600, 900, contact(800, 836, 660, 0.3) + inked(at(400, 62, 1.1, find("mahoor")()) + at(60, 10, 1.18, find('mahoor')())), `${store}giveh.webp`))
jobs.push(save(1400, 1000, contact(700, 950, 540, 0.25) + inked(shoebox(330, 640, 900, 300, '#5e1a27') + shoebox(400, 350, 760, 290, '#c9b48c') + at(410, -128, 0.68, find('narvan')()) + at(60, 440, 0.72, find('koocheh', 0)())), `${store}boxes.webp`))
for (const [slug, product, i] of [
  ['women-sneakers', 'toska', 1], ['women-heels', 'yalda', 0], ['women-flats', 'narvan', 0], ['women-boots', 'azar', 0], ['women-sandals', 'limoo', 0], ['women-giveh', 'mahoor', 1],
  ['men-sneakers', 'tondar', 0], ['men-formal', 'kaveh', 0], ['men-loafers', 'sepehr', 1], ['men-boots', 'dena', 0], ['men-sandals', 'kavir', 0], ['men-giveh', 'mahan', 1],
]) {
  // Cropped to the ground line so the shoe can stand directly on a CSS floor.
  jobs.push(sharp(Buffer.from(doc(1000, 706, inked(find(product, i)())))).resize(900).webp({ quality: 84, effort: 5 }).toFile(`${products}category-${slug}.webp`))
}
await Promise.all(jobs)
console.log(jobs.length, 'images rendered')
