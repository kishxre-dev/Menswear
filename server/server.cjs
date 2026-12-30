// Local development secrets stay out of the browser bundle.
const envPath = require('node:path').resolve(__dirname, '../.env')
if (require('node:fs').existsSync(envPath)) process.loadEnvFile(envPath)
const express = require('express')
const fs = require('node:fs')
const path = require('node:path')
const { randomUUID, randomBytes, createHmac, createHash, timingSafeEqual } = require('node:crypto')
const catalog = require('./catalog.cjs')
const { pool, DATABASE_URL, withTransaction, initSchema } = require('./db.cjs')
const { httpError, rateLimit, createAuthMiddleware } = require('./middleware/auth.cjs')
const { createCatalogService } = require('./services/catalogService.cjs')

process.chdir(path.resolve(__dirname, '..'))
fs.mkdirSync('data', { recursive: true })

let members
let renderer
let auth

const adminAttempts = new Map()
const checkoutAttempts = new Map()
const passwordAttempts = new Map()

const audit = (...args) => auth?.audit(...args)
const verifyAdminKey = (input) => auth.verifyAdminKey(input)
const identifyAdmin = (req) => auth.identifyAdmin(req)
const setAdminCookie = (res, value, maxAge) => auth.setAdminCookie(res, value, maxAge)
const requireAdmin = (req) => auth.requireAdmin(req)

const catalogSvc = createCatalogService({ pool, catalog })
const {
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
} = catalogSvc

const DEFAULT_OUTFITS = [
  { idx: 0, title: 'Last Train', items: [0, 6] },
  { idx: 1, title: 'Concrete', items: [1, 7] },
  { idx: 2, title: 'Daybreak', items: [2, 8] },
  { idx: 3, title: 'Red Line', items: [3, 9] },
  { idx: 4, title: 'Midnight', items: [4, 10] },
  { idx: 5, title: 'Coast', items: [5, 11] },
  { idx: 6, title: 'Pier Walk', items: [12, 10] },
  { idx: 7, title: 'After Hours', items: [13, 6] },
  { idx: 8, title: 'Green Room', items: [14, 8] },
  { idx: 9, title: 'Pulse', items: [15, 6] },
  { idx: 10, title: 'Wine Hour', items: [17, 8] },
]

function buildAdminSnapshot(orders, stock, { customers = [], bestSellers = [], salesOverview = [], variantStock = [], outfits = [] } = {}) {
  const removed = getRemovedSet()
  const products = []
  for (let i = 0; i < catalog.names.length; i++) {
    if (!catalog.names[i]) continue
    const s = catalog.sku(i)
    const sizeRows = stock.filter((x) => x.sku === s)
    const totalStock = sizeRows.reduce((sum, x) => sum + x.qty, 0)
    const sizeStock = Object.fromEntries(sizeRows.map((x) => [x.size, x.qty]))
    const meta = customMetaMap.get(i) || {}
    const price = catalog.prices[i]
    const mrpVal = catalog.mrp[i]
    const discount = mrpVal > price ? Math.round(((mrpVal - price) / mrpVal) * 100) : 0
    const status = removed.has(i) ? 'archived' : meta.status || 'published'
    products.push({
      idx: i,
      sku: s,
      name: catalog.names[i],
      price,
      mrp: mrpVal,
      discount,
      type: catalog.types[i],
      subcategory: meta.subcategory || '',
      sleeve: meta.sleeve || '',
      fabric: meta.fabric || '',
      collar: meta.collar || '',
      brand: meta.brand || 'OFFHOUR',
      tone: catalog.tones[i],
      cut: catalog.cuts[i],
      description: catalog.descriptions[i],
      color: customColorMap.get(i) || '',
      colors: Array.isArray(meta.colors) && meta.colors.length ? meta.colors : customColorMap.get(i) ? [customColorMap.get(i)] : [],
      sizes: catalog.sizes(i),
      sizeStock,
      status,
      featured: Boolean(meta.featured),
      imageUrl: customImageMap.get(i) || '',
      gallery: customGalleryMap.get(i) || [],
      isCustom: i >= builtIn.count,
      removed: removed.has(i),
      totalStock,
    })
  }
  const activeOrders = orders.filter((o) => o.status !== 'Cancelled')
  const stats = {
    totalOrders: orders.length,
    pendingOrders: orders.filter((o) => ['Pending', 'Confirmed', 'Processing', 'Packed', 'Awaiting payment'].includes(o.status)).length,
    deliveredOrders: orders.filter((o) => o.status === 'Delivered').length,
    revenue: activeOrders.reduce((sum, o) => sum + (o.total || 0), 0),
    activeProducts: products.filter((p) => !p.removed && p.status === 'published').length,
    totalProducts: products.length,
    removedProducts: products.filter((p) => p.removed || p.status !== 'published').length,
    totalCustomers: customers.length,
    lowStockCount: stock.filter((x) => x.qty > 0 && x.qty <= 3).length,
    outOfStockCount: stock.filter((x) => x.qty === 0).length,
  }
  return { orders, stock, variantStock, products, outfits, customers, bestSellers, salesOverview, stats }
}

if (!process.env.OFFHOUR_ADMIN && !fs.existsSync('data/admin-key.txt')) {
  fs.writeFileSync('data/admin-key.txt', randomUUID(), { flag: 'wx', mode: 0o600 })
}
const admin = process.env.OFFHOUR_ADMIN || fs.readFileSync('data/admin-key.txt', 'utf8').trim()
if (!admin) throw Error('Set OFFHOUR_ADMIN')

const { RAZORPAY_KEY_ID: key, RAZORPAY_KEY_SECRET: secret } = process.env
const online = Boolean(key && secret)
const upiReady = online
const port = Number(process.env.PORT || 5173)
const previewPort = process.env.DEV_MODE === '1' && port === 3001 ? 5174 : null
const hostPort = Number(process.env.PUBLIC_PORT || previewPort || port)
if (process.env.PUBLIC_URL && !/^https:\/\/[a-zA-Z0-9.-]+$/.test(process.env.PUBLIC_URL)) {
  throw Error('Set a valid HTTPS origin')
}

function rowToOrder(row) {
  if (!row) return null
  const order = {
    lines: row.lines,
    total: row.total,
    savings: row.savings,
    id: row.id,
    customer: row.customer,
    date: row.date instanceof Date ? row.date.toISOString() : row.date,
    payment: row.payment,
    status: row.status,
  }
  if (row.link_id) order.linkId = row.link_id
  if (row.url) order.url = row.url
  return order
}

async function save(order) {
  await pool.query(
    `UPDATE orders
     SET customer = $2::jsonb, lines = $3::jsonb, total = $4, savings = $5,
         date = $6, payment = $7, status = $8, link_id = $9, url = $10
     WHERE id = $1`,
    [
      order.id,
      JSON.stringify(order.customer),
      JSON.stringify(order.lines),
      order.total,
      order.savings || 0,
      order.date,
      order.payment,
      order.status,
      order.linkId || null,
      order.url || null,
    ]
  )
}

async function gateway(apiPath, body) {
  const response = await fetch('https://api.razorpay.com/v1/payment_links' + apiPath, {
    method: body ? 'POST' : 'GET',
    headers: {
      Authorization: 'Basic ' + Buffer.from(key + ':' + secret).toString('base64'),
      'Content-Type': 'application/json',
    },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(12000),
  })
  if (!response.ok) throw Error('Payment service unavailable. Refresh order status.')
  return response.json()
}

async function cancel(order) {
  if (order.status === 'Cancelled') return
  await withTransaction(async (client) => {
    for (const x of order.lines) {
      await client.query('UPDATE stock SET qty = qty + 1 WHERE sku = $1 AND size = $2', [x.sku, x.size])
    }
    order.status = 'Cancelled'
    await client.query('UPDATE orders SET status = $2, url = $3 WHERE id = $1', [
      order.id,
      order.status,
      order.url || null,
    ])
  })
}

async function sync(order) {
  if (order.status !== 'Awaiting payment') return
  const link = order.linkId
    ? await gateway('/' + order.linkId)
    : (await gateway('?reference_id=' + order.id)).payment_links?.find((l) => l.reference_id === order.id)
  const { rows } = await pool.query('SELECT status FROM orders WHERE id = $1', [order.id])
  const freshStatus = rows[0]?.status || null
  if (!link && Date.now() - Date.parse(order.date) > 3600000 && freshStatus === 'Awaiting payment') {
    await cancel(order)
    return
  }
  if (!link || link.reference_id !== order.id || link.amount !== order.total * 100 || link.currency !== 'INR') return
  if (order.status !== freshStatus) return
  order.linkId = link.id
  order.url = link.short_url
  if (link.status === 'paid') {
    order.status = 'Confirmed'
    order.payment = 'Paid'
    delete order.url
  }
  if (['expired', 'cancelled'].includes(link.status)) {
    delete order.url
    await cancel(order)
  } else {
    await save(order)
  }
}

async function api(apiPath, data, req, res) {
  if (['/api/login', '/api/register', '/api/logout', '/api/favourite', '/api/profile', '/api/change-password'].includes(apiPath)) {
    return members.handle(apiPath, data, req, res)
  }
  const uid = (await members.identify(req)).uid
  if (apiPath === '/api/quote') return catalog.quote(data.lines)
  if (apiPath === '/api/stock') {
    const { rows } = await pool.query('SELECT sku, size, qty FROM stock ORDER BY sku, size')
    return { online: upiReady, stock: rows }
  }
  if (apiPath === '/api/admin/login') {
    const ip = req.socket?.remoteAddress || 'local'
    const now = Date.now()
    for (const [k, v] of adminAttempts) if (v.until < now) adminAttempts.delete(k)
    const rate = adminAttempts.get(ip) || { n: 0, until: now + 900000 }
    adminAttempts.set(ip, rate)
    if (rate.n >= 5) throw httpError('Too many failed admin login attempts. Try again in 15 minutes.', 429)
    if (!verifyAdminKey(data.password)) {
      rate.n++
      throw httpError('Invalid admin key.', 401)
    }
    adminAttempts.delete(ip)
    const prevSid = (await identifyAdmin(req)).sid
    const freshSid = randomBytes(32).toString('hex')
    const ttlSeconds = 28800
    await pool.query('DELETE FROM admin_sessions WHERE sid = $1 OR expires <= $2', [prevSid || '', now])
    await pool.query('INSERT INTO admin_sessions (sid, expires, created) VALUES ($1, $2, $3)', [
      freshSid,
      now + ttlSeconds * 1000,
      now,
    ])
    setAdminCookie(res, freshSid, ttlSeconds)
    audit('admin', 'admin.login', 'session')
    return { authenticated: true, role: 'admin' }
  }
  if (apiPath === '/api/admin/logout') {
    const { sid } = await identifyAdmin(req)
    if (sid) await pool.query('DELETE FROM admin_sessions WHERE sid = $1', [sid])
    setAdminCookie(res, '', 0)
    if (sid) audit('admin', 'admin.logout', 'session')
    return { authenticated: false, role: null }
  }
  if (apiPath.startsWith('/api/admin')) {
    await requireAdmin(req)
    if (apiPath.endsWith('/stock')) {
      if (!Number.isInteger(data.qty) || data.qty < 0 || data.qty > 99999) throw Error('Invalid stock count')
      if (data.color) {
        await withTransaction(async (client) => {
          await client.query(
            `INSERT INTO variant_stock (sku, color, size, qty) VALUES ($1, $2, $3, $4)
             ON CONFLICT (sku, color, size) DO UPDATE SET qty = EXCLUDED.qty`,
            [data.sku, String(data.color), data.size, data.qty]
          )
          const { rows: sumRows } = await client.query(
            'SELECT COALESCE(SUM(qty), 0)::int AS total FROM variant_stock WHERE sku = $1 AND size = $2',
            [data.sku, data.size]
          )
          await client.query('UPDATE stock SET qty = $1 WHERE sku = $2 AND size = $3', [
            sumRows[0].total,
            data.sku,
            data.size,
          ])
        })
      } else {
        const upd = await pool.query(
          'UPDATE stock SET qty = $1 WHERE sku = $2 AND size = $3 AND qty = $4',
          [data.qty, data.sku, data.size, data.old]
        )
        if (!upd.rowCount) throw Error('Stock changed. Refresh first.')
      }
      audit('admin', 'stock.update', data.sku)
    }
    if (apiPath.endsWith('/status')) {
      const { rows } = await pool.query('SELECT * FROM orders WHERE id = $1', [data.id])
      if (!rows.length) throw Error('Order not found')
      const order = rowToOrder(rows[0])
      const allowed = {
        Pending: ['Confirmed', 'Processing', 'Shipped', 'Cancelled'],
        Confirmed: ['Processing', 'Packed', 'Shipped', 'Cancelled'],
        Processing: ['Shipped', 'Delivered', 'Cancelled'],
        Packed: ['Shipped', 'Delivered', 'Cancelled'],
        Shipped: ['Delivered'],
      }
      if (!allowed[order.status]?.includes(data.status)) throw Error('Refresh the order before updating')
      if (data.status === 'Cancelled') {
        if (order.payment === 'Paid') throw Error('Refund the payment through Razorpay before cancelling')
        await cancel(order)
      } else {
        order.status = data.status
        if (data.status === 'Delivered' && order.payment === 'COD') order.payment = 'Collected'
        await save(order)
      }
      audit('admin', 'order.status', order.id)
    }
    if (apiPath.endsWith('/product/add')) {
      const name = String(data.name || '').trim()
      const price = Math.round(Number(data.price))
      const mrpVal = Math.round(Number(data.mrp || data.price))
      const type = String(data.type || 'Shirts').trim()
      const subcategory = String(data.subcategory || '').trim().slice(0, 60)
      const sleeve = String(data.sleeve || '').trim().slice(0, 60)
      const fabric = String(data.fabric || '').trim().slice(0, 80)
      const collar = String(data.collar || '').trim().slice(0, 80)
      const brand = String(data.brand || 'OFFHOUR').trim().slice(0, 60) || 'OFFHOUR'
      const tone = String(data.tone || '').trim()
      const cut = String(data.cut || 'Relaxed fit').trim()
      const colors = Array.isArray(data.colors)
        ? [...new Set(data.colors.map((c) => String(c).trim()).filter(Boolean))]
        : []
      const color = String(data.color || colors[0] || 'Black').trim()
      if (!colors.length && color) colors.push(color)
      const description = String(data.description || '').trim()
      const initialStock = Math.max(0, Math.min(9999, Math.floor(Number(data.initialStock ?? 10))))
      const status = ['published', 'draft', 'archived'].includes(data.status) ? data.status : 'published'
      const featured = Boolean(data.featured)
      const sizePreset = data.sizePreset || 'tops'
      const customSizes = Array.isArray(data.sizes)
        ? [...new Set(data.sizes.map((s) => String(s).trim()).filter(Boolean))]
        : []
      const sizes = customSizes.length
        ? customSizes
        : sizePreset === 'waist'
          ? ['28', '30', '32', '34', '36']
          : sizePreset === 'onesize'
            ? ['One size']
            : ['S', 'M', 'L', 'XL', 'XXL']

      if (!name || name.length > 80) throw Error('Enter a valid product name (max 80 chars)')
      if (!Number.isInteger(price) || price < 1 || price > 999999) throw Error('Enter a valid selling price in INR')
      if (!Number.isInteger(mrpVal) || mrpVal < price || mrpVal > 999999) throw Error('Original price must be equal to or greater than selling price')
      if (!tone) throw Error('Enter a colour tone')
      if (!description) throw Error('Enter a product description')

      const nextIdx = Math.max(catalog.names.length, builtIn.count)
      const newSku = catalog.sku(nextIdx)
      const { gallery, imageUrl } = await resolveGalleryInput(
        newSku,
        data.images,
        data.imageData ? await saveDataUrlImage(newSku, data.imageData, 'front') : data.imageUrl || '',
        data.extraImages
      )
      const record = {
        name,
        price,
        mrp: mrpVal,
        type,
        subcategory,
        sleeve,
        fabric,
        collar,
        brand,
        tone,
        cut,
        color,
        colors,
        description,
        sizes,
        status,
        featured,
        imageUrl,
        gallery,
      }
      const sizeStock = data.sizeStock && typeof data.sizeStock === 'object' ? data.sizeStock : {}
      await withTransaction(async (client) => {
        await client.query('INSERT INTO custom_products (idx, sku, data) VALUES ($1, $2, $3::jsonb)', [
          nextIdx,
          newSku,
          JSON.stringify(record),
        ])
        for (const sz of sizes) {
          const qty = Number.isFinite(Number(sizeStock[sz]))
            ? Math.max(0, Math.min(99999, Math.floor(Number(sizeStock[sz]))))
            : initialStock
          await client.query(
            `INSERT INTO stock (sku, size, qty) VALUES ($1, $2, $3)
             ON CONFLICT (sku, size) DO UPDATE SET qty = EXCLUDED.qty`,
            [newSku, sz, qty]
          )
          await client.query(
            `INSERT INTO variant_stock (sku, color, size, qty) VALUES ($1, $2, $3, $4)
             ON CONFLICT (sku, color, size) DO UPDATE SET qty = EXCLUDED.qty`,
            [newSku, color, sz, qty]
          )
        }
        if (status === 'archived') {
          await client.query('INSERT INTO removed_products (idx) VALUES ($1) ON CONFLICT (idx) DO NOTHING', [nextIdx])
        }
      })
      await syncCatalogFromDb()
      await syncRemovedFromDb()
      audit('admin', 'product.create', newSku)
    }
    if (apiPath.endsWith('/product/update')) {
      const idx = Number(data.idx)
      if (!Number.isInteger(idx) || !catalog.names[idx]) throw Error('Unknown product')
      const ov = {}
      if (typeof data.name === 'string' && data.name.trim()) ov.name = data.name.trim().slice(0, 80)
      if (data.price !== undefined) {
        const p = Math.round(Number(data.price))
        if (!Number.isInteger(p) || p < 1 || p > 999999) throw Error('Invalid selling price')
        ov.price = p
      }
      if (data.mrp !== undefined) {
        const m = Math.round(Number(data.mrp))
        const minP = ov.price ?? catalog.prices[idx]
        if (!Number.isInteger(m) || m < minP || m > 999999) throw Error('Original price must be >= selling price')
        ov.mrp = m
      }
      if (typeof data.type === 'string' && data.type.trim()) ov.type = data.type.trim()
      if (typeof data.subcategory === 'string') ov.subcategory = data.subcategory.trim().slice(0, 60)
      if (typeof data.sleeve === 'string') ov.sleeve = data.sleeve.trim().slice(0, 60)
      if (typeof data.fabric === 'string') ov.fabric = data.fabric.trim().slice(0, 80)
      if (typeof data.collar === 'string') ov.collar = data.collar.trim().slice(0, 80)
      if (typeof data.brand === 'string' && data.brand.trim()) ov.brand = data.brand.trim().slice(0, 60)
      if (typeof data.tone === 'string' && data.tone.trim()) ov.tone = data.tone.trim()
      if (typeof data.cut === 'string' && data.cut.trim()) ov.cut = data.cut.trim()
      if (Array.isArray(data.colors)) {
        ov.colors = [...new Set(data.colors.map((c) => String(c).trim()).filter(Boolean))]
      }
      if (typeof data.color === 'string' && data.color.trim()) ov.color = data.color.trim()
      if (typeof data.description === 'string' && data.description.trim()) ov.description = data.description.trim()
      if (Array.isArray(data.sizes) && data.sizes.length) {
        ov.sizes = [...new Set(data.sizes.map((s) => String(s).trim()).filter(Boolean))]
      }
      if (['published', 'draft', 'archived'].includes(data.status)) ov.status = data.status
      if (data.featured !== undefined) ov.featured = Boolean(data.featured)

      if ((data.images && typeof data.images === 'object') || (Array.isArray(data.extraImages) && data.extraImages.length)) {
        const { gallery, imageUrl } = await resolveGalleryInput(catalog.sku(idx), data.images, '', data.extraImages)
        if (gallery.length) {
          ov.gallery = gallery
          ov.imageUrl = imageUrl
        }
      } else if (data.imageData) {
        ov.imageUrl = await saveDataUrlImage(catalog.sku(idx), data.imageData, 'front')
      }
      const { rows } = await pool.query('SELECT data FROM product_overrides WHERE idx = $1', [idx])
      const merged = { ...(rows[0]?.data || {}), ...ov }
      await withTransaction(async (client) => {
        await client.query(
          `INSERT INTO product_overrides (idx, data) VALUES ($1, $2::jsonb)
           ON CONFLICT (idx) DO UPDATE SET data = EXCLUDED.data`,
          [idx, JSON.stringify(merged)]
        )
        if (data.sizeStock && typeof data.sizeStock === 'object') {
          const skuCode = catalog.sku(idx)
          for (const [sz, rawQty] of Object.entries(data.sizeStock)) {
            const qty = Math.max(0, Math.min(99999, Math.floor(Number(rawQty))))
            if (!Number.isFinite(qty)) continue
            await client.query(
              `INSERT INTO stock (sku, size, qty) VALUES ($1, $2, $3)
               ON CONFLICT (sku, size) DO UPDATE SET qty = EXCLUDED.qty`,
              [skuCode, sz, qty]
            )
          }
        }
        if (ov.status === 'archived') {
          await client.query('INSERT INTO removed_products (idx) VALUES ($1) ON CONFLICT (idx) DO NOTHING', [idx])
        } else if (ov.status === 'published' || ov.status === 'draft') {
          await client.query('DELETE FROM removed_products WHERE idx = $1', [idx])
        }
      })
      await syncCatalogFromDb()
      await syncRemovedFromDb()
      audit('admin', 'product.edit', catalog.sku(idx))
    }
    if (apiPath.endsWith('/product/delete')) {
      const idx = Number(data.idx)
      if (!Number.isInteger(idx) || !catalog.names[idx]) throw Error('Unknown product')
      const skuCode = catalog.sku(idx)
      if (idx >= builtIn.count) {
        await withTransaction(async (client) => {
          await client.query('DELETE FROM custom_products WHERE idx = $1', [idx])
          await client.query('DELETE FROM product_overrides WHERE idx = $1', [idx])
          await client.query('DELETE FROM removed_products WHERE idx = $1', [idx])
          await client.query('DELETE FROM stock WHERE sku = $1', [skuCode])
          await client.query('DELETE FROM variant_stock WHERE sku = $1', [skuCode])
        })
      } else {
        await pool.query('INSERT INTO removed_products (idx) VALUES ($1) ON CONFLICT (idx) DO NOTHING', [idx])
      }
      await syncCatalogFromDb()
      await syncRemovedFromDb()
      audit('admin', 'product.delete', skuCode)
    }
    if (apiPath.endsWith('/product/remove')) {
      const idx = Number(data.idx)
      if (!Number.isInteger(idx) || !catalog.names[idx]) throw Error('Unknown product')
      await pool.query('INSERT INTO removed_products (idx) VALUES ($1) ON CONFLICT (idx) DO NOTHING', [idx])
      await syncRemovedFromDb()
      audit('admin', 'product.remove', catalog.sku(idx))
    }
    if (apiPath.endsWith('/product/restore')) {
      const idx = Number(data.idx)
      if (!Number.isInteger(idx)) throw Error('Unknown product')
      await pool.query('DELETE FROM removed_products WHERE idx = $1', [idx])
      await syncRemovedFromDb()
      audit('admin', 'product.restore', String(idx))
    }
    if (apiPath.endsWith('/outfit/add')) {
      const title = String(data.title || '').trim().slice(0, 80)
      const items = Array.isArray(data.items) ? data.items.map(Number).filter((i) => Number.isInteger(i) && catalog.names[i]) : []
      if (!title) throw Error('Enter an outfit title')
      if (items.length < 2) throw Error('Select at least 2 products for the outfit')
      const { rows: maxRows } = await pool.query('SELECT COALESCE(MAX(idx), -1)::int AS m FROM outfits')
      const nextIdx = Math.max(maxRows[0].m + 1, DEFAULT_OUTFITS.length)
      const imageUrl = data.imageData ? await saveDataUrlImage(`OUTFIT-${nextIdx}`, data.imageData, 'model') : ''
      const published = data.published !== false
      await pool.query(
        'INSERT INTO outfits (idx, title, items, image_url, published, sort_order) VALUES ($1, $2, $3::jsonb, $4, $5, $6)',
        [nextIdx, title, JSON.stringify(items), imageUrl, published, nextIdx]
      )
      audit('admin', 'outfit.create', `OUTFIT-${nextIdx}`)
    }
    if (apiPath.endsWith('/outfit/update')) {
      const idx = Number(data.idx)
      if (!Number.isInteger(idx) || idx < 0) throw Error('Unknown outfit')
      const { rows: curRows } = await pool.query('SELECT * FROM outfits WHERE idx = $1', [idx])
      if (!curRows.length) throw Error('Outfit not found')
      const cur = curRows[0]
      const title = typeof data.title === 'string' && data.title.trim() ? data.title.trim().slice(0, 80) : cur.title
      const items = Array.isArray(data.items)
        ? data.items.map(Number).filter((i) => Number.isInteger(i) && catalog.names[i])
        : cur.items
      if (items.length < 2) throw Error('Select at least 2 products for the outfit')
      let imageUrl = cur.image_url
      if (data.resetImage) imageUrl = ''
      else if (data.imageData) imageUrl = await saveDataUrlImage(`OUTFIT-${idx}`, data.imageData, 'model')
      const published = data.published !== undefined ? Boolean(data.published) : cur.published
      await pool.query(
        'UPDATE outfits SET title = $2, items = $3::jsonb, image_url = $4, published = $5 WHERE idx = $1',
        [idx, title, JSON.stringify(items), imageUrl, published]
      )
      audit('admin', 'outfit.update', `OUTFIT-${idx}`)
    }
    if (apiPath.endsWith('/outfit/delete')) {
      const idx = Number(data.idx)
      if (!Number.isInteger(idx) || idx < 0) throw Error('Unknown outfit')
      if (idx >= DEFAULT_OUTFITS.length) {
        await pool.query('DELETE FROM outfits WHERE idx = $1', [idx])
      } else {
        await pool.query('UPDATE outfits SET published = false WHERE idx = $1', [idx])
      }
      audit('admin', 'outfit.delete', `OUTFIT-${idx}`)
    }
    const { rows: orderRows } = await pool.query('SELECT * FROM orders ORDER BY seq DESC')
    const orders = orderRows.map(rowToOrder)
    await Promise.allSettled(orders.filter((x) => x.status === 'Awaiting payment').map(sync))
    const { rows: stock } = await pool.query('SELECT sku, size, qty FROM stock ORDER BY sku, size')
    const { rows: variantStock } = await pool.query('SELECT sku, color, size, qty FROM variant_stock ORDER BY sku, color, size')
    const { rows: customerRows } = await pool.query(`
      SELECT
        m.uid, m.name, m.email, m.phone, m.role, m.created_at, m.addresses,
        COUNT(o.id)::int AS total_orders,
        COALESCE(SUM(CASE WHEN o.status != 'Cancelled' THEN o.total ELSE 0 END), 0)::int AS total_spent
      FROM members m
      LEFT JOIN orders o ON o.token = m.uid
      WHERE m.role != 'admin'
      GROUP BY m.uid
      ORDER BY m.created_at DESC
    `)
    const { rows: bestSellerRows } = await pool.query(`
      SELECT
        (item->>'i')::int AS idx,
        MAX(item->>'sku') AS sku,
        MAX(item->>'name') AS name,
        COUNT(*)::int AS units_sold,
        COALESCE(SUM((item->>'amount')::int), 0)::int AS revenue
      FROM orders, jsonb_array_elements(lines) AS item
      WHERE status != 'Cancelled'
      GROUP BY (item->>'i')::int
      ORDER BY units_sold DESC, revenue DESC
      LIMIT 6
    `)
    const { rows: salesRows } = await pool.query(`
      SELECT
        TO_CHAR(date AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM-DD') AS day,
        COUNT(*)::int AS orders,
        COALESCE(SUM(total), 0)::int AS revenue
      FROM orders
      WHERE status != 'Cancelled' AND date >= NOW() - INTERVAL '14 days'
      GROUP BY day
      ORDER BY day ASC
    `)
    const customers = customerRows.map((c) => ({
      uid: c.uid,
      name: c.name || 'Member',
      email: c.email || '',
      phone: c.phone,
      createdAt: c.created_at instanceof Date ? c.created_at.toISOString() : c.created_at,
      addresses: Array.isArray(c.addresses) ? c.addresses : [],
      totalOrders: c.total_orders,
      totalSpent: c.total_spent,
    }))
    const { rows: outfitRows } = await pool.query('SELECT idx, title, items, image_url, published, sort_order FROM outfits ORDER BY sort_order ASC, idx ASC')
    const outfits = outfitRows.map((o) => ({
      idx: o.idx,
      title: o.title,
      items: o.items,
      imageUrl: o.image_url || '',
      published: o.published,
      sortOrder: o.sort_order,
      isCustom: o.idx >= DEFAULT_OUTFITS.length,
    }))
    return buildAdminSnapshot(orders, stock, {
      customers,
      bestSellers: bestSellerRows,
      salesOverview: salesRows,
      variantStock,
      outfits,
    })
  }

  if (apiPath === '/api/checkout') {
    rateLimit(checkoutAttempts, 'ip:' + req.socket.remoteAddress, 10, 300000)
    if (uid) rateLimit(checkoutAttempts, 'member:' + uid, 10, 300000)
  }
  if (typeof data.token !== 'string' || !/^[-0-9a-f]{36}$/.test(data.token)) throw httpError('Session required', 401)
  if (apiPath === '/api/orders' && !uid) throw httpError('Sign in to see your orders.', 401)
  if (uid) data.token = uid

  if (apiPath === '/api/payment-return') {
    if (!online) throw httpError('Payment verification is unavailable.', 503)
    const { id, linkId, paymentId, signature, status } = data
    if (![id, linkId, paymentId, signature, status].every((value) => typeof value === 'string' && value)) {
      throw httpError('Incomplete payment return.')
    }
    const { rows } = await pool.query('SELECT * FROM orders WHERE id = $1 AND token = $2', [id, data.token])
    if (!rows.length) throw httpError('Order unavailable for this session.', 404)
    const order = rowToOrder(rows[0])
    const expected = createHmac('sha256', secret).update([order.linkId, order.id, status, paymentId].join('|')).digest()
    if (
      linkId !== order.linkId ||
      !/^[a-f0-9]{64}$/.test(signature) ||
      !timingSafeEqual(expected, Buffer.from(signature, 'hex'))
    ) {
      throw httpError('Unable to verify payment return.', 403)
    }
    if (status !== 'paid') return { paid: false }
    await sync(order)
    const { rows: curRows } = await pool.query('SELECT * FROM orders WHERE id = $1 AND token = $2', [id, data.token])
    const current = rowToOrder(curRows[0])
    if (current.payment !== 'Paid' || current.status === 'Cancelled') return { paid: false }
    return {
      paid: true,
      id,
      date: current.date,
      customer: current.customer,
      total: current.total,
      lines: current.lines.map((line) => [line.i, line.size]),
    }
  }

  if (apiPath === '/api/orders') {
    const { rows } = await pool.query('SELECT * FROM orders WHERE token = $1 ORDER BY seq DESC', [data.token])
    const orders = rows.map(rowToOrder)
    await Promise.allSettled(orders.filter((x) => x.status === 'Awaiting payment').map(sync))
    return orders
  }

  if (apiPath !== '/api/checkout' || !/^[-0-9a-f]{36}$/.test(data.id)) throw Error('Invalid order')
  const { rows: oldRows } = await pool.query('SELECT * FROM orders WHERE id = $1', [data.id])
  if (oldRows.length) {
    if (oldRows[0].token !== data.token) throw Error('Invalid order')
    return rowToOrder(oldRows[0])
  }

  const customer = {}
  for (const field of ['name', 'phone', 'address', 'city', 'state', 'pin']) {
    const value = data[field]
    if (typeof value !== 'string' || !value.trim() || value.length > 300) throw Error('Check delivery details')
    customer[field] = value.trim()
  }
  if (!/^[6-9]\d{9}$/.test(customer.phone) || !/^\d{6}$/.test(customer.pin)) throw Error('Check phone and PIN')
  if (!['COD', 'Online', 'UPI'].includes(data.method) || customer.pin.startsWith('0')) {
    throw Error('Check payment method and PIN')
  }
  const pay = data.method === 'Online' || data.method === 'UPI'
  if (pay && !online) throw Error('Choose cash on delivery')

  const order = {
    ...catalog.quote(data.lines),
    id: data.id,
    customer,
    date: new Date().toISOString(),
    payment: pay ? 'Online' : 'COD',
    status: pay ? 'Awaiting payment' : 'Confirmed',
  }
  if (data.expected !== order.total) throw Error('Prices changed. Refresh your bag.')

  await withTransaction(async (client) => {
    for (const line of order.lines) {
      const upd = await client.query(
        'UPDATE stock SET qty = qty - 1 WHERE sku = $1 AND size = $2 AND qty > 0',
        [line.sku, line.size]
      )
      if (!upd.rowCount) throw Error(line.name + ' / ' + line.size + ' has insufficient stock')
    }
    await client.query(
      `INSERT INTO orders (id, token, customer, lines, total, savings, date, payment, status)
       VALUES ($1, $2, $3::jsonb, $4::jsonb, $5, $6, $7, $8, $9)`,
      [
        order.id,
        data.token,
        JSON.stringify(order.customer),
        JSON.stringify(order.lines),
        order.total,
        order.savings || 0,
        order.date,
        order.payment,
        order.status,
      ]
    )
  })

  if (pay) {
    try {
      const link = await gateway('', {
        amount: order.total * 100,
        currency: 'INR',
        reference_id: order.id,
        callback_url: (process.env.PUBLIC_URL || 'http://127.0.0.1:' + hostPort) + '/?page=checkout&paymentReturn=1',
        callback_method: 'get',
        expire_by: Math.floor(Date.now() / 1000) + 1800,
      })
      order.linkId = link.id
      order.url = link.short_url
      await save(order)
    } catch {
      await sync(order).catch(() => {})
    }
  }
  return order
}

const app = express()
app.disable('x-powered-by')

const allowedHosts = new Set(['localhost:' + port, '127.0.0.1:' + port, 'localhost:' + hostPort, '127.0.0.1:' + hostPort])
if (process.env.PUBLIC_URL) allowedHosts.add(new URL(process.env.PUBLIC_URL).host)
const isAllowedHost = (host) =>
  allowedHosts.has(host) || (process.env.DEV_MODE === '1' && /^(localhost|127\.0\.0\.1):\d+$/.test(host || ''))
app.use((req, res, next) => {
  res.setHeader('X-Frame-Options', 'DENY')
  res.setHeader(
    'Content-Security-Policy',
    [
      "default-src 'self'",
      "script-src 'self' 'unsafe-inline'",
      "style-src 'self' 'unsafe-inline'",
      "img-src 'self' data: https:",
      "connect-src 'self'",
      "frame-ancestors 'none'",
      "object-src 'none'",
      "base-uri 'self'",
    ].join('; ')
  )
  if (process.env.PUBLIC_URL?.startsWith('https://')) {
    res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains')
  }
  res.setHeader('X-Content-Type-Options', 'nosniff')
  res.setHeader('Referrer-Policy', 'same-origin')
  res.setHeader('Cache-Control', 'no-store')
  if (!isAllowedHost(req.headers.host)) {
    return res.status(403).end()
  }
  next()
})

app.get('/api/me', async (req, res) => {
  const uid = (await members.identify(req)).uid
  const prof = await members.profile(uid)
  res.json({
    logged: !!uid,
    role: uid ? 'member' : 'guest',
    ...prof,
    saved: await members.saved(uid),
  })
})

app.get('/api/admin/me', async (req, res) => {
  const { authenticated } = await identifyAdmin(req)
  res.json({ authenticated, role: authenticated ? 'admin' : null })
})

app.get('/api/bestsellers', async (req, res) => {
  const { rows } = await pool.query(`
    SELECT (item->>'i')::int AS product, COUNT(*)::int AS cnt
    FROM orders, jsonb_array_elements(lines) AS item
    WHERE status IN ('Confirmed', 'Packed', 'Shipped', 'Delivered')
    GROUP BY (item->>'i')::int
    ORDER BY cnt DESC, product ASC
    LIMIT 32
  `)
  res.set('Cache-Control', 'public, max-age=300').json(rows.map((r) => r.product))
})

app.get('/api/catalog', async (req, res) => res.json(await publicCatalog()))

app.post(/^\/api\/.+/, async (req, res) => {
  res.setHeader('Content-Type', 'application/json')
  try {
    const expectedOrigin = process.env.PUBLIC_URL || 'http://' + req.headers.host
    if (req.headers['content-type'] !== 'application/json' || req.headers.origin !== expectedOrigin) {
      throw Error('Invalid request')
    }
    const maxBytes = req.path.includes('/product/') || req.path.includes('/outfit/') ? 24_000_000 : 40_000
    let body = ''
    req.setEncoding('utf8')
    for await (const chunk of req) {
      body += chunk
      if (body.length > maxBytes) throw Error('Too large')
    }
    const result = await api(req.path, JSON.parse(body), req, res)
    res.end(JSON.stringify(result))
  } catch (e) {
    res.status(e.status || 400).end(JSON.stringify({ error: e.message }))
  }
})

app.get(['/favicon.ico', '/favicon.svg'], (req, res) => {
  res.set('Cache-Control', 'public,max-age=86400').sendFile(path.resolve('public/favicon.svg'))
})
app.get('/llms.txt', (req, res) => {
  const base = renderer.base
  res.type('text/plain').send(
    [
      '# OFFHOUR',
      '',
      '> Menswear from Chennai, India. Prices in INR. Check product pages for current sizes and prices.',
      '',
      '## Shopping',
      '',
      '- [Catalogue](' + base + '/?page=shop)',
      '- [Outfits](' + base + '/?page=outfits): Choose top and bottom sizes independently.',
      '- [Fit finder](' + base + '/#find-your-fit)',
      '- [Shopping questions](' + base + '/#shoppingHelp)',
      '- [Public pages](' + base + '/sitemap.xml)',
      '',
    ].join('\n')
  )
})
app.get('/shopping/SKILL.md', (req, res) => {
  res.set('Content-Type', 'application/agent-skills+md; charset=utf-8').send(
    [
      '---',
      'name: offhour-shopping',
      'description: Find and compare OFFHOUR clothing by fit, price and available sizes.',
      '---',
      '',
      '# Comparing OFFHOUR clothing',
      '',
      'Browse ' + renderer.base + '/?page=shop for categories and use ' + renderer.base + '/sitemap.xml for product URLs.',
      'Compare current product prices in INR against the requested per-piece budget. Check product details for fit and sizes. If stock is unclear, say so.',
      'Use ' + renderer.base + '/?page=outfits for paired looks. Top sizes and bottom waists are chosen independently.',
      'Link directly to each matching product. Leave size selection and checkout to the shopper.',
    ].join('\n')
  )
})
app.get('/.well-known/ard.json', (req, res) => {
  res.json({
    entries: [
      {
        identifier: 'urn:air:' + new URL(renderer.base).hostname + ':offhour:shopping',
        displayName: 'OFFHOUR shopping guide',
        type: 'application/agent-skills+md',
        url: renderer.base + '/shopping/SKILL.md',
        representativeQueries: ['Which OFFHOUR shirts are under ₹2,000?', 'How can I choose sizes for an OFFHOUR outfit?'],
      },
    ],
  })
})

app.get('/robots.txt', (req, res) => {
  res.status(200).set('Content-Type', 'text/plain; charset=utf-8')
  res.send('User-agent: *\nAllow: /\nDisallow: /api/\nSitemap: ' + renderer.base + '/sitemap.xml')
})

app.get('/sitemap.xml', (req, res) => {
  res.status(200).set('Content-Type', 'application/xml; charset=utf-8')
  res.send(
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' +
      renderer.pages.map((p) => '<url><loc>' + renderer.base + p.replaceAll('&', '&amp;') + '</loc></url>').join('') +
      '</urlset>'
  )
})

app.use('/products', (req, res, next) => { res.set('Cache-Control', 'public,max-age=604800'); next() }, express.static(path.resolve('public/products'), { index: false }))
app.use('/images', (req, res, next) => { res.set('Cache-Control', 'public,max-age=604800'); next() }, express.static(path.resolve('public/images'), { index: false }))

app.get(/^\/(crew|wall|trio|chrome|clock|runway[1-4]|fits|stickers|off|first|second|moods|four|pieces|street|editorial|set[1-6]|street-royalty|too-much|own-time|off-duty|moss-shirt-(front|back|detail|model)|ash-hoodie-(front|back|detail|model)|palm-shirt-(front|back|detail|model)|rust-polo-(front|back|detail|model)|custom-OH-\d+(-[a-z0-9]+)?)\.(webp|png)$/, (req, res) => {
  res.set('Cache-Control', req.path.startsWith('/custom-') ? 'no-cache' : 'public,max-age=604800')
  const requested = path.resolve('public/images', req.path.slice(1))
  const filePath = fs.existsSync(requested) ? requested : requested.replace(/\.png$/i, '.webp')
  res.type(path.extname(filePath))
  res.sendFile(filePath, (err) => {
    if (err && !res.headersSent) res.sendStatus(err.statusCode || 500)
  })
})

const commerce = fs.readFileSync('public/commerce.css')
const compressedCommerce = require('node:zlib').gzipSync(commerce)
app.get('/commerce.css', (req, res) => {
  if (process.env.DEV_MODE !== '1' || req.socket.localPort === previewPort) {
    res.vary('Accept-Encoding').type('text/css').set('Cache-Control', 'public,max-age=0,must-revalidate')
    if (req.acceptsEncodings('gzip')) return res.set('Content-Encoding', 'gzip').send(compressedCommerce)
    return res.send(commerce)
  }
  res.set('Cache-Control', 'no-cache')
  res.type('text/css')
  fs.createReadStream(path.join('public', 'commerce.css')).pipe(res)
})

const distAssets = path.resolve('dist/assets')
if (fs.existsSync(distAssets)) {
  app.use('/assets', (req, res, next) => {
    res.vary('Accept-Encoding').set('Cache-Control', 'public,max-age=31536000,immutable')
    if (!/^\/[a-zA-Z0-9_.-]+\.(js|css)$/.test(req.path) || !req.acceptsEncodings('gzip')) return next()
    const file = path.join(distAssets, req.path + '.gz')
    if (!fs.existsSync(file)) return next()
    res.type(path.extname(req.path)).set('Content-Encoding', 'gzip').sendFile(file)
  })
  app.use('/assets', express.static(distAssets, { maxAge: '1y', immutable: true }))
}

app.get(['/', '/admin', /^\/admin\/.*/], async (req, res, next) => {
  try {
    const uid = (await members.identify(req)).uid
    const prof = await members.profile(uid)
    req.member = {
      logged: !!uid,
      ...prof,
      saved: await members.saved(uid),
    }
    req.storeCatalog = await publicCatalog()
    await renderer.renderPage(req, res)
  } catch (err) {
    next(err)
  }
})

app.use((req, res) => {
  res.status(404).set('Content-Type', 'text/html; charset=utf-8').send('<h1>Page not found</h1><a href="/">OFFHOUR home</a>')
})

async function start() {
  await initSchema()
  await syncCatalogFromDb()
  await syncRemovedFromDb()

  const skus = []
  const sizes = []
  const qtys = []
  for (let i = 0; i < catalog.names.length; i++) {
    if (!catalog.names[i]) continue
    for (const size of catalog.sizes(i)) {
      skus.push(catalog.sku(i))
      sizes.push(size)
      qtys.push(10)
    }
  }
  if (skus.length) {
    await pool.query(
      `INSERT INTO stock (sku, size, qty)
       SELECT * FROM UNNEST($1::text[], $2::text[], $3::int[])
       ON CONFLICT (sku, size) DO NOTHING`,
      [skus, sizes, qtys]
    )
  }

  for (const o of DEFAULT_OUTFITS) {
    await pool.query(
      `INSERT INTO outfits (idx, title, items, image_url, published, sort_order)
       VALUES ($1, $2, $3::jsonb, '', true, $1)
       ON CONFLICT (idx) DO NOTHING`,
      [o.idx, o.title, JSON.stringify(o.items)]
    )
  }

  members = require('./members.cjs')(pool, catalog, audit, (uid) => rateLimit(passwordAttempts, uid, 5, 900000))
  auth = createAuthMiddleware({ pool, adminKey: admin, members })
  renderer = require('./render.cjs')(catalog, getRemovedSet, hostPort, customImageMap, pool)

  if (online) {
    setInterval(async () => {
      try {
        const { rows } = await pool.query("SELECT * FROM orders WHERE status = 'Awaiting payment'")
        for (const row of rows) {
          await sync(rowToOrder(row)).catch(() => {})
        }
      } catch {}
    }, 120000).unref()
  }

  app.listen(port, '127.0.0.1', () => {
    const safeUrl = DATABASE_URL.replace(/:([^:@]+)@/, ':****@')
    console.log('OFFHOUR http://127.0.0.1:' + port + '   PostgreSQL: ' + safeUrl)
  })

  if (previewPort) {
    const preview = app.listen(previewPort, '127.0.0.1', () => {
      console.log('OFFHOUR production preview http://localhost:' + previewPort + '/')
    })
    preview.on('error', (error) => {
      if (error.code !== 'EADDRINUSE') throw error
      console.warn('OFFHOUR preview port is occupied. Stop the standalone preview before restarting dev.')
    })
  }
}

start().catch((err) => {
  console.error('Failed to start OFFHOUR server:', err)
  process.exit(1)
})
