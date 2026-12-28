const express = require('express')
const fs = require('node:fs')
const path = require('node:path')
const { MongoClient } = require('mongodb')
const { randomUUID, randomBytes, createHmac, createHash, timingSafeEqual } = require('node:crypto')
const catalog = require('./catalog.cjs')

process.chdir(path.resolve(__dirname, '..'))
fs.mkdirSync('data', { recursive: true })

const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/'
const MONGODB_DB = process.env.MONGODB_DB || 'offhour'
const mongoClient = new MongoClient(MONGODB_URI)

let db
let stockCol
let ordersCol
let customCol
let overridesCol
let removedCol
let auditCol
let adminSessionsCol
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
  if (!auditCol) return
  auditCol
    .insertOne({ ts: new Date().toISOString(), actor, action, target, outcome })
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
  const row = await adminSessionsCol.findOne({ sid, expires: { $gt: Date.now() } })
  return { sid, authenticated: Boolean(row) }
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
  const rows = await removedCol.find({}).toArray()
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

  const customs = await customCol.find({}).sort({ idx: 1 }).toArray()
  for (const row of customs) {
    const p = JSON.parse(row.body)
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

  const overrides = await overridesCol.find({}).toArray()
  for (const row of overrides) {
    if (catalog.names[row.idx] === undefined) continue
    const ov = JSON.parse(row.body)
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

const parseOrderDoc = (doc) => {
  if (!doc) return null
  if (doc.body && typeof doc.body === 'string') return JSON.parse(doc.body)
  const { _id, token, seq, ...order } = doc
  return order
}

async function save(order) {
  await ordersCol.updateOne(
    { id: order.id },
    { $set: { ...order, body: JSON.stringify(order) } }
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
  for (const x of order.lines) {
    await stockCol.updateOne({ sku: x.sku, size: x.size }, { $inc: { qty: 1 } })
  }
  order.status = 'Cancelled'
  await save(order)
}

async function sync(order) {
  if (order.status !== 'Awaiting payment') return
  const link = order.linkId
    ? await gateway('/' + order.linkId)
    : (await gateway('?reference_id=' + order.id)).payment_links?.find((l) => l.reference_id === order.id)
  const freshRow = await ordersCol.findOne({ id: order.id })
  const freshStatus = freshRow ? parseOrderDoc(freshRow).status : null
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
    const stock = await stockCol.find({}, { projection: { _id: 0 } }).toArray()
    return { online: upiReady, stock }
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
    if (prevSid) await adminSessionsCol.deleteOne({ sid: prevSid })
    await adminSessionsCol.deleteMany({ expires: { $lte: now } })
    const freshSid = randomBytes(32).toString('hex')
    const ttlSeconds = 28800
    await adminSessionsCol.insertOne({ sid: freshSid, expires: now + ttlSeconds * 1000, created: now })
    setAdminCookie(res, freshSid, ttlSeconds)
    audit('admin', 'admin.login', 'session')
    return { authenticated: true, role: 'admin' }
  }
  if (apiPath === '/api/admin/logout') {
    const { sid } = await identifyAdmin(req)
    if (sid) await adminSessionsCol.deleteOne({ sid })
    setAdminCookie(res, '', 0)
    if (sid) audit('admin', 'admin.logout', 'session')
    return { authenticated: false, role: null }
  }
  if (apiPath.startsWith('/api/admin')) {
    await requireAdmin(req)
    if (apiPath.endsWith('/stock')) {
      if (!Number.isInteger(data.qty) || data.qty < 0 || data.qty > 99999) throw Error('Invalid stock count')
      const upd = await stockCol.updateOne({ sku: data.sku, size: data.size, qty: data.old }, { $set: { qty: data.qty } })
      if (!upd.matchedCount) throw Error('Stock changed. Refresh first.')
      audit('admin', 'stock.update', data.sku)
    }
    if (apiPath.endsWith('/status')) {
      const row = await ordersCol.findOne({ id: data.id })
      if (!row) throw Error('Order not found')
      const order = parseOrderDoc(row)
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
      await customCol.insertOne({ idx: nextIdx, sku: newSku, body: JSON.stringify(record) })
      await stockCol.bulkWrite(
        sizes.map((sz) => ({
          updateOne: {
            filter: { sku: newSku, size: sz },
            update: { $set: { sku: newSku, size: sz, qty: initialStock } },
            upsert: true,
          },
        }))
      )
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
      const existing = await overridesCol.findOne({ idx })
      const merged = { ...(existing ? JSON.parse(existing.body) : {}), ...ov }
      await overridesCol.updateOne({ idx }, { $set: { idx, body: JSON.stringify(merged) } }, { upsert: true })
      await syncCatalogFromDb()
      audit('admin', 'product.edit', catalog.sku(idx))
    }
    if (apiPath.endsWith('/product/remove')) {
      const idx = Number(data.idx)
      if (!Number.isInteger(idx) || !catalog.names[idx]) throw Error('Unknown product')
      await removedCol.updateOne({ idx }, { $setOnInsert: { idx } }, { upsert: true })
      await syncRemovedFromDb()
      audit('admin', 'product.remove', catalog.sku(idx))
    }
    if (apiPath.endsWith('/product/restore')) {
      const idx = Number(data.idx)
      if (!Number.isInteger(idx)) throw Error('Unknown product')
      await removedCol.deleteOne({ idx })
      await syncRemovedFromDb()
      audit('admin', 'product.restore', String(idx))
    }
    const orderRows = await ordersCol.find({}).sort({ seq: -1 }).toArray()
    const orders = orderRows.map(parseOrderDoc)
    await Promise.allSettled(orders.filter((x) => x.status === 'Awaiting payment').map(sync))
    const stock = await stockCol.find({}, { projection: { _id: 0 } }).toArray()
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
    const row = await ordersCol.findOne({ id, token: data.token })
    if (!row) throw httpError('Order unavailable for this session.', 404)
    const order = parseOrderDoc(row)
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
    const currentRow = await ordersCol.findOne({ id, token: data.token })
    const current = parseOrderDoc(currentRow)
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
    const rows = await ordersCol.find({ token: data.token }).sort({ seq: -1 }).toArray()
    const orders = rows.map(parseOrderDoc)
    await Promise.allSettled(orders.filter((x) => x.status === 'Awaiting payment').map(sync))
    return orders
  }

  if (apiPath !== '/api/checkout' || !/^[-0-9a-f]{36}$/.test(data.id)) throw Error('Invalid order')
  const old = await ordersCol.findOne({ id: data.id })
  if (old) {
    if (old.token !== data.token) throw Error('Invalid order')
    return parseOrderDoc(old)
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

  const decremented = []
  try {
    for (const line of order.lines) {
      const upd = await stockCol.updateOne({ sku: line.sku, size: line.size, qty: { $gt: 0 } }, { $inc: { qty: -1 } })
      if (!upd.matchedCount) throw Error(line.name + ' / ' + line.size + ' has insufficient stock')
      decremented.push(line)
    }
    const last = await ordersCol.find({}).sort({ seq: -1 }).limit(1).toArray()
    const seq = (last[0]?.seq || 0) + 1
    await ordersCol.insertOne({ ...order, token: data.token, seq, body: JSON.stringify(order) })
  } catch (err) {
    for (const line of decremented) {
      await stockCol.updateOne({ sku: line.sku, size: line.size }, { $inc: { qty: 1 } }).catch(() => {})
    }
    throw err
  }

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
  const rows = await ordersCol.find({}).toArray()
  const counts = new Map()
  for (const row of rows) {
    const o = parseOrderDoc(row)
    if (!['Confirmed', 'Packed', 'Shipped', 'Delivered'].includes(o.status)) continue
    for (const item of o.lines || []) {
      counts.set(item.i, (counts.get(item.i) || 0) + 1)
    }
  }
  const ranked = [...counts.entries()]
    .sort((a, b) => b[1] - a[1] || a[0] - b[0])
    .slice(0, 32)
    .map(([product]) => product)
  res.set('Cache-Control', 'public, max-age=300').json(ranked)
})

async function publicCatalog() {
  const removed = [...getRemovedSet()]
  const overrides = (await overridesCol.find({}).toArray()).map((r) => ({ idx: r.idx, ...JSON.parse(r.body) }))
  const customs = (await customCol.find({}).sort({ idx: 1 }).toArray()).map((r) => ({ idx: r.idx, ...JSON.parse(r.body) }))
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

app.get('/', async (req, res) => {
  const uid = (await members.identify(req)).uid
  const prof = await members.profile(uid)
  req.member = {
    logged: !!uid,
    ...prof,
    saved: await members.saved(uid),
  }
  req.storeCatalog = await publicCatalog()
  renderer.renderPage(req, res)
})

app.use((req, res) => {
  res.status(404).set('Content-Type', 'text/html; charset=utf-8').send('<h1>Page not found</h1><a href="/">OFFHOUR home</a>')
})

async function start() {
  await mongoClient.connect()
  db = mongoClient.db(MONGODB_DB)
  stockCol = db.collection('stock')
  ordersCol = db.collection('orders')
  customCol = db.collection('custom_products')
  overridesCol = db.collection('product_overrides')
  removedCol = db.collection('removed_products')
  auditCol = db.collection('audit_logs')
  adminSessionsCol = db.collection('admin_sessions')

  await stockCol.createIndex({ sku: 1, size: 1 }, { unique: true })
  await ordersCol.createIndex({ id: 1 }, { unique: true })
  await ordersCol.createIndex({ token: 1 })
  await db.collection('members').createIndex({ uid: 1 }, { unique: true })
  await db.collection('members').createIndex({ phone: 1 }, { unique: true })
  await db.collection('logins').createIndex({ sid: 1 }, { unique: true })
  await db.collection('favourites').createIndex({ uid: 1, item: 1 }, { unique: true })
  await customCol.createIndex({ idx: 1 }, { unique: true })
  await customCol.createIndex({ sku: 1 }, { unique: true })
  await overridesCol.createIndex({ idx: 1 }, { unique: true })
  await removedCol.createIndex({ idx: 1 }, { unique: true })
  await adminSessionsCol.createIndex({ sid: 1 }, { unique: true })
  await auditCol.createIndex({ ts: -1 })

  await syncCatalogFromDb()
  await syncRemovedFromDb()

  const stockSeed = []
  for (let i = 0; i < catalog.names.length; i++) {
    if (!catalog.names[i]) continue
    for (const size of catalog.sizes(i)) {
      stockSeed.push({
        updateOne: {
          filter: { sku: catalog.sku(i), size },
          update: { $setOnInsert: { sku: catalog.sku(i), size, qty: 10 } },
          upsert: true,
        },
      })
    }
  }
  if (stockSeed.length) await stockCol.bulkWrite(stockSeed)

  members = require('./members.cjs')(db, catalog, audit, (uid) => rateLimit(passwordAttempts, uid, 5, 900000))
  renderer = require('./render.cjs')(catalog, getRemovedSet, hostPort, customImageMap)

  if (online) {
    setInterval(async () => {
      try {
        const rows = await ordersCol.find({}).toArray()
        for (const row of rows) {
          const order = JSON.parse(row.body)
          if (order.status === 'Awaiting payment') await sync(order).catch(() => {})
        }
      } catch {}
    }, 120000).unref()
  }

  app.listen(port, '127.0.0.1', () => {
    console.log('OFFHOUR http://127.0.0.1:' + port + '   MongoDB: ' + MONGODB_URI + MONGODB_DB)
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
