import { useEffect, useRef, useState } from 'react'
import { money, link, flatHTML } from '../data/catalog'
import '../styles/admin.css'

const CATEGORIES = [
  'Shirts',
  'T-shirts',
  'Hoodies',
  'Sweatshirts',
  'Jackets',
  'Jeans',
  'Chinos',
  'Cargos',
  'Trousers',
  'Joggers',
  'Accessories',
]
const COLORS = ['Black', 'White', 'Grey', 'Blue', 'Green', 'Red', 'Beige', 'Burgundy']
const ORDER_STATUSES = ['All', 'Confirmed', 'Packed', 'Shipped', 'Delivered', 'Cancelled', 'Awaiting payment']

const STATUS_BADGE = {
  Confirmed: 'blue',
  Packed: 'amber',
  Shipped: 'blue',
  Delivered: 'green',
  Cancelled: 'red',
  'Awaiting payment': 'amber',
}

const NEXT_STATUS = {
  Confirmed: ['Packed', 'Cancelled'],
  Packed: ['Shipped', 'Cancelled'],
  Shipped: ['Delivered'],
}

const GALLERY_SLOTS = [
  { key: 'model', label: 'On model', hint: 'Model wearing product' },
  { key: 'model2', label: 'Full length', hint: 'Model wearing product' },
  { key: 'model3', label: 'Model back', hint: 'Rear angle' },
  { key: 'model4', label: 'Seated pose', hint: 'Alternate model pose' },
  { key: 'front', label: 'Front', hint: 'Card & listing shot' },
  { key: 'back', label: 'Back', hint: 'Back view / print' },
  { key: 'detail', label: 'Detail', hint: 'Close-up / fabric' },
]

const BLANK_IMAGES = Object.fromEntries(GALLERY_SLOTS.map(({ key }) => [key, '']))

const BLANK_PRODUCT = {
  name: '',
  type: 'Shirts',
  tone: '',
  color: 'Black',
  cut: 'Relaxed fit',
  price: '',
  mrp: '',
  sizePreset: 'tops',
  initialStock: '10',
  description: '',
  images: { ...BLANK_IMAGES },
}

function productThumbHTML(p) {
  if (p.imageUrl) {
    return `<div class="photo flat" style="background:url(${p.imageUrl}) center/cover #1a1a1a"></div>`
  }
  return flatHTML(p.idx)
}

export default function AdminPage() {
  const [authenticated, setAuthenticated] = useState(false)
  const [checkingAuth, setCheckingAuth] = useState(true)
  const [showKey, setShowKey] = useState(false)
  const [data, setData] = useState(null)
  const [tab, setTab] = useState('overview')
  const [toast, setToast] = useState(null)
  const [loading, setLoading] = useState(false)

  // Filters
  const [orderSearch, setOrderSearch] = useState('')
  const [orderFilter, setOrderFilter] = useState('All')
  const [prodSearch, setProdSearch] = useState('')
  const [prodCat, setProdCat] = useState('All')
  const [showHidden, setShowHidden] = useState(true)
  const [invSearch, setInvSearch] = useState('')
  const [lowOnly, setLowOnly] = useState(false)
  const [openSku, setOpenSku] = useState('')

  // Add Product form
  const [form, setForm] = useState(BLANK_PRODUCT)
  const [savingProduct, setSavingProduct] = useState(false)

  // Edit Product modal
  const editDialogRef = useRef(null)
  const [editing, setEditing] = useState(null)

  const flash = (text, type = 'success') => {
    setToast({ text, type })
  }

  async function callAdmin(action = 'list', payload = {}) {
    setLoading(true)
    try {
      const res = await fetch('/api/admin/' + action, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      const result = await res.json()
      if (res.status === 401 && action !== 'login') {
        setAuthenticated(false)
        setData(null)
        throw Error('Session expired. Please sign in again.')
      }
      if (!res.ok) throw Error(result.error)
      if (action !== 'login' && action !== 'logout') {
        setData(result)
      }
      return result
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    document.title = 'Store admin — OFFHOUR'
    fetch('/api/admin/me')
      .then((r) => r.json())
      .then((me) => {
        if (me.authenticated) {
          setAuthenticated(true)
          return callAdmin('list')
        }
      })
      .catch(() => {})
      .finally(() => setCheckingAuth(false))
  }, [])

  const handleLogin = async (e) => {
    e.preventDefault()
    const pw = e.currentTarget.elements.adminKey.value.trim()
    setToast(null)
    try {
      await callAdmin('login', { password: pw })
      setAuthenticated(true)
      await callAdmin('list')
      flash('Signed in to OFFHOUR Admin.')
    } catch (err) {
      flash(err.message, 'error')
    }
  }

  const handleLogout = async () => {
    try {
      await callAdmin('logout')
    } catch {}
    setAuthenticated(false)
    setData(null)
    setToast(null)
  }

  const handleOrderStatus = async (orderId, nextStatus) => {
    if (!confirm(`Mark order #${orderId.slice(0, 8).toUpperCase()} as ${nextStatus}?`)) return
    try {
      await callAdmin('status', { id: orderId, status: nextStatus })
      flash(`Order updated to ${nextStatus}.`)
    } catch (err) {
      flash(err.message, 'error')
    }
  }

  const handleStockSave = async (sku, size, oldQty, newQty) => {
    try {
      setOpenSku(sku)
      await callAdmin('stock', { sku, size, old: oldQty, qty: newQty })
      flash(`Updated ${sku} / ${size} stock to ${newQty}.`)
    } catch (err) {
      flash(err.message, 'error')
    }
  }

  const handleImagePick = (file, setter) => {
    if (!file) return
    if (!file.type.startsWith('image/')) {
      flash('Please select a PNG, JPG, or WebP image.', 'error')
      return
    }
    if (file.size > 4 * 1024 * 1024) {
      flash('Image must be under 4 MB.', 'error')
      return
    }
    const reader = new FileReader()
    reader.onload = () => setter(String(reader.result))
    reader.readAsDataURL(file)
  }

  const handleAddProduct = async (e) => {
    e.preventDefault()
    setSavingProduct(true)
    try {
      const payload = {
        ...form,
        price: Number(form.price),
        mrp: Number(form.mrp || form.price),
        initialStock: Number(form.initialStock || 10),
        images: form.images,
      }
      const res = await callAdmin('product/add', payload)
      const added = res.products[res.products.length - 1]
      setForm({ ...BLANK_PRODUCT, images: { ...BLANK_IMAGES } })
      flash(`Added "${added.name}" (${added.sku}) with ${added.gallery?.length || 0} photo(s)!`)
      setTab('products')
    } catch (err) {
      flash(err.message, 'error')
    } finally {
      setSavingProduct(false)
    }
  }

  const openEditModal = (p) => {
    const imgs = { ...BLANK_IMAGES }
    if (Array.isArray(p.gallery)) {
      for (const g of p.gallery) {
        if (g.slot && g.slot in imgs) imgs[g.slot] = g.url
      }
    } else if (p.imageUrl) {
      imgs.front = p.imageUrl
    }
    setEditing({ ...p, images: imgs })
    editDialogRef.current?.showModal()
  }

  const handleSaveEdit = async (e) => {
    e.preventDefault()
    if (!editing) return
    try {
      const hasAnyImage = Object.values(editing.images || {}).some(Boolean)
      await callAdmin('product/update', {
        idx: editing.idx,
        name: editing.name,
        price: Number(editing.price),
        mrp: Number(editing.mrp),
        type: editing.type,
        tone: editing.tone,
        cut: editing.cut,
        color: editing.color || 'Black',
        description: editing.description,
        images: hasAnyImage ? editing.images : undefined,
      })
      editDialogRef.current?.close()
      flash(`Saved changes to "${editing.name}".`)
    } catch (err) {
      flash(err.message, 'error')
    }
  }

  const handleRemoveProduct = async (p) => {
    if (!confirm(`Hide "${p.name}" (${p.sku}) from the store? You can restore it anytime.`)) return
    try {
      await callAdmin('product/remove', { idx: p.idx })
      flash(`Removed "${p.name}" from the storefront.`)
    } catch (err) {
      flash(err.message, 'error')
    }
  }

  const handleRestoreProduct = async (p) => {
    try {
      await callAdmin('product/restore', { idx: p.idx })
      flash(`Restored "${p.name}" to the storefront.`)
    } catch (err) {
      flash(err.message, 'error')
    }
  }

  if (checkingAuth) {
    return (
      <main className="wrap ohAdmin">
        <div className="ohAdminAuth">
          <div className="ohEmpty">Checking admin session…</div>
        </div>
      </main>
    )
  }

  if (!authenticated || !data) {
    return (
      <main className="wrap ohAdmin">
        <div className="ohAdminAuth">
          <form className="ohAdminAuthCard" onSubmit={handleLogin}>
            <span className="skuTag">OFFHOUR / CONSOLE</span>
            <h1>Store Admin</h1>
            <p>
              Enter your private admin key from <code>data/admin-key.txt</code> (or{' '}
              <code>OFFHOUR_ADMIN</code>) to manage orders, products, and inventory.
            </p>
            {toast && (
              <div className={`ohToast ${toast.type}`} role="alert">
                {toast.text}
              </div>
            )}
            <label>
              Admin key
              <div className="ohKeyWrap">
                <input
                  name="adminKey"
                  type={showKey ? 'text' : 'password'}
                  required
                  autoComplete="current-password"
                  placeholder="Paste your admin key"
                />
                <button type="button" onClick={() => setShowKey((v) => !v)}>
                  {showKey ? 'Hide' : 'Show'}
                </button>
              </div>
            </label>
            <button className="ohBtn primary" style={{ width: '100%', justifyContent: 'center', padding: '14px' }} disabled={loading}>
              {loading ? 'Verifying…' : 'Enter console →'}
            </button>
          </form>
        </div>
      </main>
    )
  }

  const { orders, stock, products, stats } = data

  const filteredOrders = orders.filter((o) => {
    if (orderFilter !== 'All' && o.status !== orderFilter) return false
    const q = orderSearch.trim().toLowerCase()
    if (!q) return true
    return (
      o.id.toLowerCase().includes(q) ||
      (o.customer?.name || '').toLowerCase().includes(q) ||
      (o.customer?.phone || '').includes(q) ||
      (o.customer?.city || '').toLowerCase().includes(q)
    )
  })

  const filteredProducts = products.filter((p) => {
    if (!showHidden && p.removed) return false
    if (prodCat !== 'All' && p.type !== prodCat) return false
    const q = prodSearch.trim().toLowerCase()
    if (!q) return true
    return (
      p.name.toLowerCase().includes(q) ||
      p.sku.toLowerCase().includes(q) ||
      p.tone.toLowerCase().includes(q) ||
      p.type.toLowerCase().includes(q)
    )
  })

  const lowStockRows = stock.filter((s) => s.qty <= 3)
  const invProducts = products.filter((p) => {
    const q = invSearch.trim().toLowerCase()
    const matchesQ = !q || p.name.toLowerCase().includes(q) || p.sku.toLowerCase().includes(q)
    if (!matchesQ) return false
    if (lowOnly) return stock.some((x) => x.sku === p.sku && x.qty <= 3)
    return true
  })

  return (
    <main className="wrap ohAdmin">
      <div className="ohAdminTop">
        <div>
          <span className="sub">OFFHOUR / STORE OPERATIONS</span>
          <h1>
            Admin<span className="burst">✸</span>
          </h1>
        </div>
        <div className="ohAdminActions">
          <button type="button" className="ohBtn" onClick={() => callAdmin('list').then(() => flash('Synced latest data.'))} disabled={loading}>
            ↻ Refresh
          </button>
          <button type="button" className="ohBtn primary" onClick={() => setTab('add')}>
            + Add product
          </button>
          <a className="ohBtn" href="?page=shop">
            View store ↗
          </a>
          <button type="button" className="ohBtn" onClick={handleLogout}>
            Sign out
          </button>
        </div>
      </div>

      <div className="ohTabs" role="tablist" aria-label="Admin sections">
        <button type="button" role="tab" aria-selected={tab === 'overview'} onClick={() => setTab('overview')}>
          Overview
        </button>
        <button type="button" role="tab" aria-selected={tab === 'orders'} onClick={() => setTab('orders')}>
          Orders <span className={`ohBadge ${stats.pendingOrders ? 'amber' : ''}`}>{stats.totalOrders}</span>
        </button>
        <button type="button" role="tab" aria-selected={tab === 'products'} onClick={() => setTab('products')}>
          Products <span className="ohBadge">{stats.activeProducts}</span>
        </button>
        <button type="button" role="tab" aria-selected={tab === 'inventory'} onClick={() => setTab('inventory')}>
          Inventory{' '}
          {stats.lowStockCount > 0 && <span className="ohBadge red">{stats.lowStockCount} low</span>}
        </button>
        <button type="button" role="tab" aria-selected={tab === 'add'} onClick={() => setTab('add')}>
          + Add product
        </button>
      </div>

      {toast && (
        <div className={`ohToast ${toast.type}`} role="alert">
          <span>{toast.text}</span>
          <button type="button" onClick={() => setToast(null)} aria-label="Dismiss">
            ×
          </button>
        </div>
      )}

      {/* OVERVIEW */}
      {tab === 'overview' && (
        <>
          <section className="ohStats">
            <div className="ohStat">
              <span>Revenue (Active)</span>
              <strong>{money(stats.revenue)}</strong>
              <small>{stats.deliveredOrders} delivered orders</small>
            </div>
            <div className="ohStat">
              <span>Total Orders</span>
              <strong>{stats.totalOrders}</strong>
              <small>{stats.pendingOrders} awaiting action</small>
            </div>
            <div className="ohStat">
              <span>Active Products</span>
              <strong>{stats.activeProducts}</strong>
              <small>{stats.removedProducts} hidden in catalog</small>
            </div>
            <div className="ohStat">
              <span>Low Stock SKUs</span>
              <strong style={{ color: stats.lowStockCount ? '#ff4e6d' : '#4ade80' }}>
                {stats.lowStockCount}
              </strong>
              <small>Sizes with 3 or fewer left</small>
            </div>
          </section>

          <div className="ohOverviewGrid">
            <section className="ohPanel">
              <div className="ohPanelHead">
                <h2>Recent Orders</h2>
                <button type="button" className="ohBtn small" onClick={() => setTab('orders')}>
                  View all →
                </button>
              </div>
              {orders.length === 0 ? (
                <div className="ohEmpty">No orders yet. Orders placed at checkout will appear here.</div>
              ) : (
                <div className="ohOrderList">
                  {orders.slice(0, 5).map((o) => (
                    <div className="ohOrderCard" key={o.id}>
                      <div className="ohOrderTop">
                        <span className="ohOrderId">
                          #{o.id.slice(0, 8).toUpperCase()} · {o.customer?.name}
                        </span>
                        <span className={`ohBadge ${STATUS_BADGE[o.status] || ''}`}>{o.status}</span>
                      </div>
                      <div className="ohOrderMeta">
                        <p>
                          {o.lines.length} item{o.lines.length === 1 ? '' : 's'} · {o.payment} ·{' '}
                          {new Date(o.date).toLocaleDateString('en-IN')}
                        </p>
                        <strong>{money(o.total)}</strong>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section className="ohPanel">
              <div className="ohPanelHead">
                <h2>Low Stock Alerts</h2>
                <button type="button" className="ohBtn small" onClick={() => { setLowOnly(true); setTab('inventory') }}>
                  Manage →
                </button>
              </div>
              {lowStockRows.length === 0 ? (
                <div className="ohEmpty">All sizes are well stocked!</div>
              ) : (
                <div className="ohOrderList">
                  {lowStockRows.slice(0, 6).map((x) => {
                    const p = products.find((pr) => pr.sku === x.sku)
                    return (
                      <div className="ohInvRow" key={x.sku + '_' + x.size}>
                        <div>
                          <div style={{ fontSize: '13px', fontWeight: 600 }}>{p?.name || x.sku}</div>
                          <small style={{ color: '#8f8f8f', fontFamily: 'monospace' }}>
                            {x.sku} · Size {x.size}
                          </small>
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                          <span className="ohBadge red">{x.qty} left</span>
                          <button
                            type="button"
                            className="ohBtn small"
                            onClick={() => handleStockSave(x.sku, x.size, x.qty, x.qty + 10)}
                          >
                            +10
                          </button>
                        </div>
                      </div>
                    )
                  })}
                </div>
              )}
            </section>
          </div>
        </>
      )}

      {/* ORDERS */}
      {tab === 'orders' && (
        <section className="ohPanel">
          <div className="ohPanelHead">
            <h2>Orders ({filteredOrders.length})</h2>
          </div>
          <div className="ohToolbar">
            <input
              className="ohSearch"
              placeholder="Search by order ID, customer name, phone, or city…"
              value={orderSearch}
              onChange={(e) => setOrderSearch(e.target.value)}
            />
          </div>
          <div className="ohFilterPills">
            {ORDER_STATUSES.map((st) => (
              <button
                key={st}
                type="button"
                aria-pressed={orderFilter === st}
                onClick={() => setOrderFilter(st)}
              >
                {st}
              </button>
            ))}
          </div>
          {filteredOrders.length === 0 ? (
            <div className="ohEmpty">No matching orders found.</div>
          ) : (
            <div className="ohOrderList">
              {filteredOrders.map((o) => {
                const nextOptions = (NEXT_STATUS[o.status] || []).filter(
                  (s) => s !== 'Cancelled' || o.payment !== 'Paid'
                )
                return (
                  <article className="ohOrderCard" key={o.id}>
                    <div className="ohOrderTop">
                      <span className="ohOrderId">
                        #{o.id.slice(0, 8).toUpperCase()} &nbsp;·&nbsp;{' '}
                        {new Date(o.date).toLocaleString('en-IN')}
                      </span>
                      <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                        <span className="ohBadge">{o.payment}</span>
                        <span className={`ohBadge ${STATUS_BADGE[o.status] || ''}`}>{o.status}</span>
                      </div>
                    </div>
                    <div className="ohOrderLines">
                      {o.lines.map((l, idx) => (
                        <div className="ohOrderLine" key={idx}>
                          <span>
                            {l.name} · Size {l.size} <small style={{ color: '#777' }}>({l.sku})</small>
                          </span>
                          <b>{money(l.amount)}</b>
                        </div>
                      ))}
                    </div>
                    <div className="ohOrderMeta">
                      <p>
                        <strong style={{ color: '#fff' }}>{o.customer.name}</strong> ({o.customer.phone})
                        <br />
                        {o.customer.address}, {o.customer.city}, {o.customer.state} — {o.customer.pin}
                      </p>
                      <div className="ohOrderActions">
                        <strong style={{ fontSize: 18, marginRight: 8 }}>{money(o.total)}</strong>
                        {nextOptions.map((next) => (
                          <button
                            key={next}
                            type="button"
                            className={`ohBtn small ${next === 'Cancelled' ? 'danger' : 'primary'}`}
                            onClick={() => handleOrderStatus(o.id, next)}
                          >
                            Mark {next}
                          </button>
                        ))}
                      </div>
                    </div>
                  </article>
                )
              })}
            </div>
          )}
        </section>
      )}

      {/* PRODUCTS */}
      {tab === 'products' && (
        <section className="ohPanel">
          <div className="ohPanelHead">
            <h2>Catalog ({filteredProducts.length})</h2>
            <button type="button" className="ohBtn primary small" onClick={() => setTab('add')}>
              + New product
            </button>
          </div>
          <div className="ohToolbar">
            <input
              className="ohSearch"
              placeholder="Search products by name, SKU, or colour…"
              value={prodSearch}
              onChange={(e) => setProdSearch(e.target.value)}
            />
            <select className="ohSelect" value={prodCat} onChange={(e) => setProdCat(e.target.value)}>
              <option value="All">All categories</option>
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12, color: '#bbb' }}>
              <input
                type="checkbox"
                checked={showHidden}
                onChange={(e) => setShowHidden(e.target.checked)}
                style={{ width: 'auto', margin: 0 }}
              />
              Show hidden
            </label>
          </div>
          <div className="ohProdGrid">
            {filteredProducts.map((p) => (
              <article className={`ohProdCard${p.removed ? ' removed' : ''}`} key={p.sku}>
                <div className="ohProdThumb">
                  <span dangerouslySetInnerHTML={{ __html: productThumbHTML(p) }} />
                  <span className={`tag ohBadge ${p.removed ? 'red' : p.isCustom ? 'green' : ''}`}>
                    {p.removed ? 'Hidden' : p.isCustom ? 'Custom' : `${p.totalStock} in stock`}
                  </span>
                </div>
                <div className="ohProdBody">
                  <span className="sku">
                    {p.sku} · {p.type}
                  </span>
                  <strong>{p.name}</strong>
                  <small>
                    {p.tone} · {p.cut}
                  </small>
                  <div className="ohProdPrice">
                    <b>{money(p.price)}</b>
                    {p.mrp > p.price && <s>{money(p.mrp)}</s>}
                  </div>
                  <div className="ohProdFoot">
                    <button type="button" className="ohBtn small" onClick={() => openEditModal(p)}>
                      Edit
                    </button>
                    {p.removed ? (
                      <button type="button" className="ohBtn small primary" onClick={() => handleRestoreProduct(p)}>
                        Restore
                      </button>
                    ) : (
                      <button type="button" className="ohBtn small danger" onClick={() => handleRemoveProduct(p)}>
                        Remove
                      </button>
                    )}
                  </div>
                </div>
              </article>
            ))}
          </div>
        </section>
      )}

      {/* INVENTORY */}
      {tab === 'inventory' && (
        <section className="ohPanel">
          <div className="ohPanelHead">
            <h2>Inventory ({invProducts.length})</h2>
          </div>
          <div className="ohToolbar">
            <input
              className="ohSearch"
              placeholder="Filter inventory by SKU or product name…"
              value={invSearch}
              onChange={(e) => setInvSearch(e.target.value)}
            />
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12, color: '#bbb' }}>
              <input
                type="checkbox"
                checked={lowOnly}
                onChange={(e) => setLowOnly(e.target.checked)}
                style={{ width: 'auto', margin: 0 }}
              />
              Low stock only (≤ 3)
            </label>
          </div>
          <div className="ohInvList">
            {invProducts.map((p) => {
              const rows = stock.filter((x) => x.sku === p.sku)
              const hasLow = rows.some((x) => x.qty <= 3)
              return (
                <details className="ohInvItem" key={p.sku} open={openSku === p.sku || lowOnly}>
                  <summary>
                    <div>
                      <span style={{ fontFamily: 'monospace', color: '#8f8f8f', marginRight: 10 }}>{p.sku}</span>
                      <strong>{p.name}</strong>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      {hasLow && <span className="ohBadge red">Low</span>}
                      <span className="ohBadge">{p.totalStock} total</span>
                    </div>
                  </summary>
                  <div className="ohInvSizes">
                    {rows.map((x) => (
                      <form
                        className="ohInvRow"
                        key={p.sku + '_' + x.size + '_' + x.qty}
                        onSubmit={(e) => {
                          e.preventDefault()
                          const qty = e.currentTarget.querySelector('input').valueAsNumber
                          handleStockSave(p.sku, x.size, x.qty, qty)
                        }}
                      >
                        <span style={{ fontSize: 13, fontWeight: 600 }}>Size {x.size}</span>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                          <input
                            aria-label={`Stock for ${p.name} ${x.size}`}
                            type="number"
                            required
                            min={0}
                            max={99999}
                            defaultValue={x.qty}
                          />
                          <button type="submit" className="ohBtn small">
                            Save
                          </button>
                        </div>
                      </form>
                    ))}
                  </div>
                </details>
              )
            })}
          </div>
        </section>
      )}

      {/* ADD PRODUCT */}
      {tab === 'add' && (
        <section className="ohPanel">
          <div className="ohPanelHead">
            <h2>Add New Product</h2>
          </div>
          <form className="ohFormGrid" onSubmit={handleAddProduct}>
            <div className="ohFormFields">
              <label className="full">
                Product name
                <input
                  required
                  maxLength={80}
                  placeholder="e.g. Dusk Utility Jacket"
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                />
              </label>
              <label>
                Category
                <select value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })}>
                  {CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Colour tone
                <input
                  required
                  placeholder="e.g. Olive green"
                  value={form.tone}
                  onChange={(e) => setForm({ ...form, tone: e.target.value })}
                />
              </label>
              <label>
                Filter colour
                <select value={form.color} onChange={(e) => setForm({ ...form, color: e.target.value })}>
                  {COLORS.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Fit / Cut
                <input
                  required
                  placeholder="e.g. Relaxed fit"
                  value={form.cut}
                  onChange={(e) => setForm({ ...form, cut: e.target.value })}
                />
              </label>
              <label>
                Selling price (₹)
                <input
                  required
                  type="number"
                  min={1}
                  placeholder="1899"
                  value={form.price}
                  onChange={(e) => setForm({ ...form, price: e.target.value })}
                />
              </label>
              <label>
                MRP / List price (₹)
                <input
                  type="number"
                  min={1}
                  placeholder="2299"
                  value={form.mrp}
                  onChange={(e) => setForm({ ...form, mrp: e.target.value })}
                />
              </label>
              <label>
                Size range
                <select value={form.sizePreset} onChange={(e) => setForm({ ...form, sizePreset: e.target.value })}>
                  <option value="tops">Tops (S, M, L, XL, XXL)</option>
                  <option value="waist">Bottoms (28, 30, 32, 34, 36)</option>
                  <option value="onesize">One size</option>
                </select>
              </label>
              <label>
                Initial stock per size
                <input
                  type="number"
                  min={0}
                  max={9999}
                  value={form.initialStock}
                  onChange={(e) => setForm({ ...form, initialStock: e.target.value })}
                />
              </label>
              <label className="full">
                Description
                <textarea
                  required
                  placeholder="Fabric details, fit notes, and styling tips…"
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                />
              </label>
              <div className="full" style={{ gridColumn: '1 / -1', display: 'flex', gap: 10, marginTop: 6 }}>
                <button type="submit" className="ohBtn primary" disabled={savingProduct}>
                  {savingProduct ? 'Adding…' : 'Publish product →'}
                </button>
                <button type="button" className="ohBtn" onClick={() => setForm({ ...BLANK_PRODUCT, images: { ...BLANK_IMAGES } })}>
                  Reset
                </button>
              </div>
            </div>

            <div className="ohUploadBox" style={{ alignItems: 'stretch', textAlign: 'left' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ font: '600 11px monospace', letterSpacing: '0.1em', color: '#cfcfcf', textTransform: 'uppercase' }}>
                  Product Gallery (4 views)
                </span>
                <small style={{ color: '#888' }}>PNG/JPG/WebP · max 4 MB each</small>
              </div>
              <div className="ohGalleryGrid">
                {GALLERY_SLOTS.map((slot) => {
                  const val = form.images[slot.key]
                  const inputId = `add-img-${slot.key}`
                  return (
                    <div className="ohSlot" key={slot.key}>
                      <div className="ohSlotHead">
                        <span>{slot.label}</span>
                        {val && (
                          <button
                            type="button"
                            aria-label={`Remove ${slot.label} image`}
                            onClick={() => setForm({ ...form, images: { ...form.images, [slot.key]: '' } })}
                          >
                            ×
                          </button>
                        )}
                      </div>
                      <label htmlFor={inputId} className="ohSlotPreview">
                        {val ? <img src={val} alt={slot.label} /> : <span>+ Upload<br />{slot.hint}</span>}
                      </label>
                      <input
                        id={inputId}
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        onChange={(e) =>
                          handleImagePick(e.target.files?.[0], (url) =>
                            setForm((prev) => ({ ...prev, images: { ...prev.images, [slot.key]: url } }))
                          )
                        }
                      />
                      <input
                        className="ohSearch"
                        placeholder="Or paste URL"
                        value={val.startsWith('data:') ? '' : val}
                        onChange={(e) =>
                          setForm((prev) => ({ ...prev, images: { ...prev.images, [slot.key]: e.target.value } }))
                        }
                      />
                    </div>
                  )
                })}
              </div>
            </div>
          </form>
        </section>
      )}

      {/* EDIT PRODUCT MODAL */}
      <dialog ref={editDialogRef} className="ohModal" aria-label="Edit product">
        {editing && (
          <form onSubmit={handleSaveEdit}>
            <div className="ohPanelHead">
              <h2>
                Edit {editing.sku}
              </h2>
              <button type="button" className="ohBtn small" onClick={() => editDialogRef.current?.close()}>
                ×
              </button>
            </div>
            <div className="ohFormFields">
              <label className="full">
                Product name
                <input
                  required
                  value={editing.name}
                  onChange={(e) => setEditing({ ...editing, name: e.target.value })}
                />
              </label>
              <label>
                Category
                <select value={editing.type} onChange={(e) => setEditing({ ...editing, type: e.target.value })}>
                  {CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Colour tone
                <input value={editing.tone} onChange={(e) => setEditing({ ...editing, tone: e.target.value })} />
              </label>
              <label>
                Price (₹)
                <input
                  required
                  type="number"
                  min={1}
                  value={editing.price}
                  onChange={(e) => setEditing({ ...editing, price: e.target.value })}
                />
              </label>
              <label>
                MRP (₹)
                <input
                  required
                  type="number"
                  min={1}
                  value={editing.mrp}
                  onChange={(e) => setEditing({ ...editing, mrp: e.target.value })}
                />
              </label>
              <label className="full">
                Description
                <textarea
                  value={editing.description}
                  onChange={(e) => setEditing({ ...editing, description: e.target.value })}
                />
              </label>
              <label className="full">
                Gallery photos
                <div className="ohGalleryGrid" style={{ marginTop: 6 }}>
                  {GALLERY_SLOTS.map((slot) => {
                    const val = editing.images?.[slot.key] || ''
                    const inputId = `edit-img-${slot.key}`
                    return (
                      <div className="ohSlot" key={slot.key}>
                        <div className="ohSlotHead">
                          <span>{slot.label}</span>
                          {val && (
                            <button
                              type="button"
                              aria-label={`Remove ${slot.label} image`}
                              onClick={() =>
                                setEditing((prev) => ({
                                  ...prev,
                                  images: { ...prev.images, [slot.key]: '' },
                                }))
                              }
                            >
                              ×
                            </button>
                          )}
                        </div>
                        <label htmlFor={inputId} className="ohSlotPreview">
                          {val ? <img src={val} alt={slot.label} /> : <span>+ Upload<br />{slot.hint}</span>}
                        </label>
                        <input
                          id={inputId}
                          type="file"
                          accept="image/png,image/jpeg,image/webp"
                          onChange={(e) =>
                            handleImagePick(e.target.files?.[0], (url) =>
                              setEditing((prev) => ({
                                ...prev,
                                images: { ...prev.images, [slot.key]: url },
                              }))
                            )
                          }
                        />
                        <input
                          className="ohSearch"
                          placeholder="Or paste URL"
                          value={val.startsWith('data:') ? '' : val}
                          onChange={(e) =>
                            setEditing((prev) => ({
                              ...prev,
                              images: { ...prev.images, [slot.key]: e.target.value },
                            }))
                          }
                        />
                      </div>
                    )
                  })}
                </div>
              </label>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, marginTop: 22 }}>
              <a className="ohBtn small" href={link(editing.idx)} target="_blank" rel="noreferrer">
                Preview page ↗
              </a>
              <div style={{ display: 'flex', gap: 10 }}>
                <button type="button" className="ohBtn" onClick={() => editDialogRef.current?.close()}>
                  Cancel
                </button>
                <button type="submit" className="ohBtn primary">
                  Save changes
                </button>
              </div>
            </div>
          </form>
        )}
      </dialog>
    </main>
  )
}
