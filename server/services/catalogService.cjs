const fs = require('node:fs')
const path = require('node:path')
const sharp = require('sharp')

const GALLERY_SLOTS = [
  ['model', 'On model'],
  ['model2', 'On model — full length'],
  ['model3', 'On model — back'],
  ['model4', 'On model — seated'],
  ['front', 'Front'],
  ['back', 'Back'],
  ['detail', 'Detail'],
]

async function saveDataUrlImage(skuCode, dataUrl, slot = 'front') {
  if (typeof dataUrl !== 'string' || !dataUrl.startsWith('data:image/')) return ''
  const match = dataUrl.match(/^data:image\/(png|jpeg|jpg|webp);base64,([A-Za-z0-9+/=]+)$/)
  if (!match) throw Error('Image must be PNG, JPG, or WebP')
  const buf = Buffer.from(match[2], 'base64')
  if (buf.length > 4 * 1024 * 1024) throw Error('Each image must be under 4 MB')
  const safeSlot = String(slot).replace(/[^a-z0-9]/gi, '').toLowerCase() || 'front'
  const filename = `custom-${skuCode}-${safeSlot}.webp`
  fs.mkdirSync(path.join('public', 'images'), { recursive: true })
  await sharp(buf)
    .rotate()
    .resize(1600, 1600, { fit: 'inside', withoutEnlargement: true })
    .webp({ quality: 84, effort: 4 })
    .toFile(path.join('public/images', filename))
  return `/images/${filename}?v=${Date.now()}`
}

async function resolveGalleryInput(skuCode, imagesInput, fallbackUrl = '', extraImages = []) {
  const gallery = []
  if (imagesInput && typeof imagesInput === 'object') {
    for (const [slot, label] of GALLERY_SLOTS) {
      const val = imagesInput[slot]
      if (!val || typeof val !== 'string') continue
      let url = ''
      if (val.startsWith('data:image/')) url = await saveDataUrlImage(skuCode, val, slot)
      else if (/^(\/|https:\/\/)/.test(val.trim())) url = val.trim()
      if (url) gallery.push({ slot, label, url })
    }
  }
  if (Array.isArray(extraImages)) {
    for (let idx = 0; idx < extraImages.length; idx++) {
      const val = extraImages[idx]
      if (!val || typeof val !== 'string') continue
      let url = ''
      if (val.startsWith('data:image/')) url = await saveDataUrlImage(skuCode, val, `extra${idx + 1}`)
      else if (/^(\/|https:\/\/)/.test(val.trim())) url = val.trim()
      if (url) gallery.push({ slot: `extra${idx + 1}`, label: `Photo ${gallery.length + 1}`, url })
    }
  }
  if (!gallery.length && fallbackUrl && /^(\/|https:\/\/)/.test(fallbackUrl.trim())) {
    gallery.push({ slot: 'front', label: 'Product', url: fallbackUrl.trim() })
  }
  const primaryFront = gallery.find((g) => g.slot === 'front')?.url || gallery[0]?.url || ''
  return { gallery, imageUrl: primaryFront }
}

function createCatalogService({ pool, catalog }) {
  const builtIn = {
    count: catalog.names.length,
    names: [...catalog.names],
    prices: [...catalog.prices],
    mrp: [...catalog.mrp],
    types: [...catalog.types],
    tones: [...catalog.tones],
    cuts: [...catalog.cuts],
    descriptions: [...catalog.descriptions],
    sizes: catalog.sizes,
  }

  const customSizeMap = new Map()
  const customImageMap = new Map()
  const customGalleryMap = new Map()
  const customColorMap = new Map()
  const customMetaMap = new Map()
  let removedSet = new Set()

  catalog.sizes = (i) => customSizeMap.get(i) || builtIn.sizes(i)
  const getRemovedSet = () => removedSet

  async function syncRemovedFromDb() {
    const { rows } = await pool.query('SELECT idx FROM removed_products')
    removedSet = new Set(rows.map((r) => r.idx))
  }

  async function syncCatalogFromDb() {
    catalog.names.length = 0
    catalog.prices.length = 0
    catalog.mrp.length = 0
    catalog.types.length = 0
    catalog.tones.length = 0
    catalog.cuts.length = 0
    catalog.descriptions.length = 0
    customSizeMap.clear()
    customImageMap.clear()
    customGalleryMap.clear()
    customColorMap.clear()
    customMetaMap.clear()

    catalog.names.push(...builtIn.names)
    catalog.prices.push(...builtIn.prices)
    catalog.mrp.push(...builtIn.mrp)
    catalog.types.push(...builtIn.types)
    catalog.tones.push(...builtIn.tones)
    catalog.cuts.push(...builtIn.cuts)
    catalog.descriptions.push(...builtIn.descriptions)

    const { rows: customs } = await pool.query('SELECT idx, data FROM custom_products ORDER BY idx ASC')
    for (const row of customs) {
      const p = row.data
      catalog.names[row.idx] = p.name
      catalog.prices[row.idx] = p.price
      catalog.mrp[row.idx] = p.mrp
      catalog.types[row.idx] = p.type
      catalog.tones[row.idx] = p.tone
      catalog.cuts[row.idx] = p.cut
      catalog.descriptions[row.idx] = p.description
      if (Array.isArray(p.sizes) && p.sizes.length) customSizeMap.set(row.idx, p.sizes)
      if (p.imageUrl) customImageMap.set(row.idx, p.imageUrl)
      if (Array.isArray(p.gallery) && p.gallery.length) customGalleryMap.set(row.idx, p.gallery)
      if (p.color) customColorMap.set(row.idx, p.color)
      customMetaMap.set(row.idx, {
        subcategory: p.subcategory || '',
        sleeve: p.sleeve || '',
        fabric: p.fabric || '',
        collar: p.collar || '',
        brand: p.brand || 'OFFHOUR',
        status: p.status || 'published',
        featured: Boolean(p.featured),
        colors: Array.isArray(p.colors) ? p.colors : p.color ? [p.color] : [],
      })
    }

    const { rows: overrides } = await pool.query('SELECT idx, data FROM product_overrides')
    for (const row of overrides) {
      if (catalog.names[row.idx] === undefined) continue
      const ov = row.data
      if (ov.name) catalog.names[row.idx] = ov.name
      if (Number.isInteger(ov.price)) catalog.prices[row.idx] = ov.price
      if (Number.isInteger(ov.mrp)) catalog.mrp[row.idx] = ov.mrp
      if (ov.type) catalog.types[row.idx] = ov.type
      if (ov.tone) catalog.tones[row.idx] = ov.tone
      if (ov.cut) catalog.cuts[row.idx] = ov.cut
      if (ov.description) catalog.descriptions[row.idx] = ov.description
      if (Array.isArray(ov.sizes) && ov.sizes.length) customSizeMap.set(row.idx, ov.sizes)
      if (ov.imageUrl) customImageMap.set(row.idx, ov.imageUrl)
      if (Array.isArray(ov.gallery) && ov.gallery.length) customGalleryMap.set(row.idx, ov.gallery)
      if (ov.color) customColorMap.set(row.idx, ov.color)
      const prev = customMetaMap.get(row.idx) || {
        subcategory: '',
        sleeve: '',
        fabric: '',
        collar: '',
        brand: 'OFFHOUR',
        status: 'published',
        featured: false,
        colors: [],
      }
      customMetaMap.set(row.idx, {
        subcategory: ov.subcategory ?? prev.subcategory,
        sleeve: ov.sleeve ?? prev.sleeve,
        fabric: ov.fabric ?? prev.fabric,
        collar: ov.collar ?? prev.collar,
        brand: ov.brand ?? prev.brand,
        status: ov.status ?? prev.status,
        featured: ov.featured !== undefined ? Boolean(ov.featured) : prev.featured,
        colors: Array.isArray(ov.colors) ? ov.colors : prev.colors,
      })
    }
  }

  async function publicCatalog() {
    const removed = new Set(getRemovedSet())
    const { rows: ovRows } = await pool.query('SELECT idx, data FROM product_overrides')
    const { rows: cuRows } = await pool.query('SELECT idx, data FROM custom_products ORDER BY idx ASC')
    const { rows: outfitRows } = await pool.query(
      'SELECT idx, title, items, image_url FROM outfits WHERE published = true ORDER BY sort_order ASC, idx ASC'
    )
    for (const r of cuRows) {
      if (r.data?.status && r.data.status !== 'published') removed.add(r.idx)
    }
    for (const r of ovRows) {
      if (r.data?.status && r.data.status !== 'published') removed.add(r.idx)
    }
    const overrides = ovRows.map((r) => ({ idx: r.idx, ...r.data }))
    const customs = cuRows.map((r) => ({ idx: r.idx, ...r.data }))
    const outfits = outfitRows.map((r) => ({
      idx: r.idx,
      title: r.title,
      items: r.items,
      imageUrl: r.image_url || '',
    }))
    return { builtInCount: builtIn.count, removed: [...removed], overrides, customs, outfits, updatedAt: Date.now() }
  }

  return {
    builtIn,
    customImageMap,
    customGalleryMap,
    customColorMap,
    customMetaMap,
    getRemovedSet,
    syncRemovedFromDb,
    syncCatalogFromDb,
    publicCatalog,
    saveDataUrlImage,
    resolveGalleryInput,
  }
}

module.exports = { createCatalogService, GALLERY_SLOTS }
