// Local development secrets stay out of the browser bundle.
const envPath = require('node:path').resolve(__dirname, '../.env')
if (require('node:fs').existsSync(envPath)) process.loadEnvFile(envPath)
const express = require('express')
const fs = require('node:fs')
const path = require('node:path')
const { randomUUID, randomBytes, createHmac, createHash, timingSafeEqual } = require('node:crypto')
const catalog = require('./catalog.cjs')
const { pool, DATABASE_URL, withTransaction, initSchema } = require('./db.cjs')

process.chdir(path.resolve(__dirname, '..'))
fs.mkdirSync('data', { recursive: true })

let members
let renderer

function httpError(message, status = 400) {
  const e = Error(message)
  e.status = status
  return e
}

const adminAttempts = new Map()
const checkoutAttempts = new Map()
const passwordAttempts = new Map()

function audit(actor, action, target, outcome = 'success') {
  pool
    .query('INSERT INTO audit_logs (actor, action, target, outcome) VALUES ($1, $2, $3, $4)', [
      actor,
      action,
      target,
      outcome,
    ])
    .catch(() => {})
}

function rateLimit(map, key, max, windowMs) {
  const now = Date.now()
  for (const [id, times] of map) {
    if (times.at(-1) <= now - windowMs) map.delete(id)
  }
  const recent = (map.get(key) || []).filter((time) => time > now - windowMs)
  if (recent.length >= max) {
    const seconds = Math.ceil((recent[0] + windowMs - now) / 1000)
    const error = httpError('Too many attempts. Try again in ' + seconds + ' seconds.', 429)
    error.retryAfter = seconds
    throw error
  }
  recent.push(now)
  map.set(key, recent)
}

const sha256 = (s) => createHash('sha256').update(String(s)).digest()

function verifyAdminKey(input) {
  if (typeof input !== 'string' || !input) return false
  return timingSafeEqual(sha256(input), sha256(admin))
}

async function identifyAdmin(req) {
  const sid = (req.headers.cookie || '').match(/(?:^|; *)oh_admin_session=([a-f0-9]{64})(?:;|$)/)?.[1] || ''
  if (!sid) return { sid: '', authenticated: false }
  const { rows } = await pool.query('SELECT sid FROM admin_sessions WHERE sid = $1 AND expires > $2', [sid, Date.now()])
  return { sid, authenticated: rows.length > 0 }
}

function setAdminCookie(res, value, maxAge) {
  const prev = res.getHeader('Set-Cookie')
  const cookie =
    'oh_admin_session=' +
    value +
    '; HttpOnly; Path=/; SameSite=Strict; Max-Age=' +
    maxAge +
    (process.env.PUBLIC_URL ? '; Secure' : '')
  if (!prev) res.setHeader('Set-Cookie', cookie)
  else if (Array.isArray(prev)) res.setHeader('Set-Cookie', [...prev, cookie])
  else res.setHeader('Set-Cookie', [prev, cookie])
}

async function requireAdmin(req) {
  const { authenticated } = await identifyAdmin(req)
  if (!authenticated) throw httpError('Admin session expired. Please sign in again.', 401)
}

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
    if (ov.imageUrl) customImageMap.set(row.idx, ov.imageUrl)
    if (Array.isArray(ov.gallery) && ov.gallery.length) customGalleryMap.set(row.idx, ov.gallery)
    if (ov.color) customColorMap.set(row.idx, ov.color)
  }
}

const GALLERY_SLOTS = [
  ['model', 'On model'],
  ['model2', 'On model — full length'],
  ['model3', 'On model — back'],
  ['model4', 'On model — seated'],
  ['front', 'Front'],
  ['back', 'Back'],
  ['detail', 'Detail'],
]

function saveDataUrlImage(skuCode, dataUrl, slot = 'front') {
  if (typeof dataUrl !== 'string' || !dataUrl.startsWith('data:image/')) return ''
  const match = dataUrl.match(/^data:image\/(png|jpeg|jpg|webp);base64,([A-Za-z0-9+/=]+)$/)
  if (!match) throw Error('Image must be PNG, JPG, or WebP')
  const buf = Buffer.from(match[2], 'base64')
  if (buf.length > 4 * 1024 * 1024) throw Error('Each image must be under 4 MB')
  const safeSlot = String(slot).replace(/[^a-z0-9]/gi, '').toLowerCase() || 'front'
  const ext = match[1] === 'webp' ? 'webp' : match[1] === 'png' ? 'png' : 'jpg'
  const filename = `custom-${skuCode}-${safeSlot}.${ext}`
  fs.writeFileSync(path.join('public/images', filename), buf)
  return `/images/${filename}?v=${Date.now()}`
}

function resolveGalleryInput(skuCode, imagesInput, fallbackUrl = '') {
  const gallery = []
  if (imagesInput && typeof imagesInput === 'object') {
    for (const [slot, label] of GALLERY_SLOTS) {
      const val = imagesInput[slot]
      if (!val || typeof val !== 'string') continue
      let url = ''
      if (val.startsWith('data:image/')) url = saveDataUrlImage(skuCode, val, slot)
      else if (/^(\/|https:\/\/)/.test(val.trim())) url = val.trim()
      if (url) gallery.push({ slot, label, url })
    }
  }
  if (!gallery.length && fallbackUrl && /^(\/|https:\/\/)/.test(fallbackUrl.trim())) {
    gallery.push({ slot: 'front', label: 'Product', url: fallbackUrl.trim() })
  }
  const primaryFront = gallery.find((g) => g.slot === 'front')?.url || gallery[0]?.url || ''
  return { gallery, imageUrl: primaryFront }
}

function buildAdminSnapshot(orders, stock) {
  const removed = getRemovedSet()
  const products = []
  for (let i = 0; i < catalog.names.length; i++) {
    if (!catalog.names[i]) continue
    const s = catalog.sku(i)
    const sizeRows = stock.filter((x) => x.sku === s)
    const totalStock = sizeRows.reduce((sum, x) => sum + x.qty, 0)
    products.push({
      idx: i,
      sku: s,
      name: catalog.names[i],
      price: catalog.prices[i],
      mrp: catalog.mrp[i],
      type: catalog.types[i],
      tone: catalog.tones[i],
      cut: catalog.cuts[i],
      description: catalog.descriptions[i],
      color: customColorMap.get(i) || '',
      sizes: catalog.sizes(i),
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
    pendingOrders: orders.filter((o) => ['Confirmed', 'Packed', 'Awaiting payment'].includes(o.status)).length,
    deliveredOrders: orders.filter((o) => o.status === 'Delivered').length,
    revenue: activeOrders.reduce((sum, o) => sum + (o.total || 0), 0),
    activeProducts: products.filter((p) => !p.removed).length,
    removedProducts: products.filter((p) => p.removed).length,
    lowStockCount: stock.filter((x) => x.qty <= 3).length,
  }
  return { orders, stock, products, stats }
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
      const upd = await pool.query(
        'UPDATE stock SET qty = $1 WHERE sku = $2 AND size = $3 AND qty = $4',
        [data.qty, data.sku, data.size, data.old]
      )
      if (!upd.rowCount) throw Error('Stock changed. Refresh first.')
      audit('admin', 'stock.update', data.sku)
    }
    if (apiPath.endsWith('/status')) {
      const { rows } = await pool.query('SELECT * FROM orders WHERE id = $1', [data.id])
      if (!rows.length) throw Error('Order not found')
      const order = rowToOrder(rows[0])
      const allowed = { Confirmed: ['Packed', 'Cancelled'], Packed: ['Shipped', 'Cancelled'], Shipped: ['Delivered'] }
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
      const price = Number(data.price)
      const mrpVal = Number(data.mrp || data.price)
      const type = String(data.type || 'Shirts').trim()
      const tone = String(data.tone || '').trim()
      const cut = String(data.cut || 'Relaxed fit').trim()
      const color = String(data.color || 'Black').trim()
      const description = String(data.description || '').trim()
      const initialStock = Math.max(0, Math.min(9999, Math.floor(Number(data.initialStock ?? 10))))
      const sizePreset = data.sizePreset || 'tops'
      const sizes =
        sizePreset === 'waist'
          ? ['28', '30', '32', '34', '36']
          : sizePreset === 'onesize'
            ? ['One size']
            : ['S', 'M', 'L', 'XL', 'XXL']

      if (!name || name.length > 80) throw Error('Enter a valid product name (max 80 chars)')
      if (!Number.isInteger(price) || price < 1 || price > 999999) throw Error('Enter a valid price in INR')
      if (!Number.isInteger(mrpVal) || mrpVal < price || mrpVal > 999999) throw Error('MRP must be equal to or greater than price')
      if (!tone) throw Error('Enter a colour tone')
      if (!description) throw Error('Enter a product description')

      const nextIdx = Math.max(catalog.names.length, builtIn.count)
      const newSku = catalog.sku(nextIdx)
      const { gallery, imageUrl } = resolveGalleryInput(
        newSku,
        data.images,
        data.imageData ? saveDataUrlImage(newSku, data.imageData, 'front') : data.imageUrl || ''
      )
      const record = { name, price, mrp: mrpVal, type, tone, cut, color, description, sizes, imageUrl, gallery }
      await withTransaction(async (client) => {
        await client.query('INSERT INTO custom_products (idx, sku, data) VALUES ($1, $2, $3::jsonb)', [
          nextIdx,
          newSku,
          JSON.stringify(record),
        ])
        for (const sz of sizes) {
          await client.query(
            `INSERT INTO stock (sku, size, qty) VALUES ($1, $2, $3)
             ON CONFLICT (sku, size) DO UPDATE SET qty = EXCLUDED.qty`,
            [newSku, sz, initialStock]
          )
        }
      })
      await syncCatalogFromDb()
      audit('admin', 'product.create', newSku)
    }
    if (apiPath.endsWith('/product/update')) {
      const idx = Number(data.idx)
      if (!Number.isInteger(idx) || !catalog.names[idx]) throw Error('Unknown product')
      const ov = {}
      if (typeof data.name === 'string' && data.name.trim()) ov.name = data.name.trim().slice(0, 80)
      if (data.price !== undefined) {
        const p = Number(data.price)
        if (!Number.isInteger(p) || p < 1 || p > 999999) throw Error('Invalid price')
        ov.price = p
      }
      if (data.mrp !== undefined) {
        const m = Number(data.mrp)
        const minP = ov.price ?? catalog.prices[idx]
        if (!Number.isInteger(m) || m < minP || m > 999999) throw Error('MRP must be >= price')
        ov.mrp = m
      }
      if (typeof data.type === 'string' && data.type.trim()) ov.type = data.type.trim()
      if (typeof data.tone === 'string' && data.tone.trim()) ov.tone = data.tone.trim()
      if (typeof data.cut === 'string' && data.cut.trim()) ov.cut = data.cut.trim()
      if (typeof data.color === 'string' && data.color.trim()) ov.color = data.color.trim()
      if (typeof data.description === 'string' && data.description.trim()) ov.description = data.description.trim()
      if (data.images && typeof data.images === 'object') {
        const { gallery, imageUrl } = resolveGalleryInput(catalog.sku(idx), data.images)
        if (gallery.length) {
          ov.gallery = gallery
          ov.imageUrl = imageUrl
        }
      } else if (data.imageData) {
        ov.imageUrl = saveDataUrlImage(catalog.sku(idx), data.imageData, 'front')
      }
      const { rows } = await pool.query('SELECT data FROM product_overrides WHERE idx = $1', [idx])
      const merged = { ...(rows[0]?.data || {}), ...ov }
      await pool.query(
        `INSERT INTO product_overrides (idx, data) VALUES ($1, $2::jsonb)
         ON CONFLICT (idx) DO UPDATE SET data = EXCLUDED.data`,
        [idx, JSON.stringify(merged)]
      )
      await syncCatalogFromDb()
      audit('admin', 'product.edit', catalog.sku(idx))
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
    const { rows: orderRows } = await pool.query('SELECT * FROM orders ORDER BY seq DESC')
    const orders = orderRows.map(rowToOrder)
    await Promise.allSettled(orders.filter((x) => x.status === 'Awaiting payment').map(sync))
    const { rows: stock } = await pool.query('SELECT sku, size, qty FROM stock ORDER BY sku, size')
    return buildAdminSnapshot(orders, stock)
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

async function publicCatalog() {
  const removed = [...getRemovedSet()]
  const { rows: ovRows } = await pool.query('SELECT idx, data FROM product_overrides')
  const { rows: cuRows } = await pool.query('SELECT idx, data FROM custom_products ORDER BY idx ASC')
  const overrides = ovRows.map((r) => ({ idx: r.idx, ...r.data }))
  const customs = cuRows.map((r) => ({ idx: r.idx, ...r.data }))
  return { builtInCount: builtIn.count, removed, overrides, customs }
}
app.get('/api/catalog', async (req, res) => res.json(await publicCatalog()))

app.post(/^\/api\/.+/, async (req, res) => {
  res.setHeader('Content-Type', 'application/json')
  try {
    const expectedOrigin = process.env.PUBLIC_URL || 'http://' + req.headers.host
    if (req.headers['content-type'] !== 'application/json' || req.headers.origin !== expectedOrigin) {
      throw Error('Invalid request')
    }
    const maxBytes = req.path.includes('/product/') ? 24_000_000 : 40_000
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

app.get('/', async (req, res, next) => {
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

  members = require('./members.cjs')(pool, catalog, audit, (uid) => rateLimit(passwordAttempts, uid, 5, 900000))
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
