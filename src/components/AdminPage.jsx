import { useEffect, useRef, useState } from 'react'
import {
  AlertTriangle,
  ArrowUpRight,
  Box,
  Eye,
  EyeOff,
  IndianRupee,
  Layers,
  LayoutDashboard,
  LogOut,
  Menu,
  Package,
  Plus,
  ShoppingBag,
  TrendingUp,
  Users,
  X,
} from 'lucide-react'
import { money, refreshCatalog } from '../data/catalog'
import ProductForm, { BLANK_IMAGES, createBlankProduct } from './admin/ProductForm'
import ProductManager from './admin/ProductManager'
import InventoryManager from './admin/InventoryManager'
import OrderManager, { STATUS_BADGE } from './admin/OrderManager'
import CustomerManager from './admin/CustomerManager'
import OutfitManager from './admin/OutfitManager'
import GarmentRackBar from './admin/GarmentRackBar'
import '../styles/admin.css'

export default function AdminPage() {
  const [authenticated, setAuthenticated] = useState(false)
  const [checkingAuth, setCheckingAuth] = useState(true)
  const [authError, setAuthError] = useState('')
  const [showKey, setShowKey] = useState(false)
  const [data, setData] = useState(null)
  const [tab, setTab] = useState('overview')
  const [mobileNavOpen, setMobileNavOpen] = useState(false)
  const [toast, setToast] = useState(null)
  const [loading, setLoading] = useState(false)

  // Add / Edit Product
  const [savingProduct, setSavingProduct] = useState(false)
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
      if ((res.status === 401 || res.status === 403) && action !== 'login') {
        setAuthenticated(false)
        setData(null)
        throw Error(result.error || 'Session expired. Please sign in again.')
      }
      if (!res.ok) throw Error(result.error || 'Request failed')
      if (action !== 'login' && action !== 'logout') {
        if (action.startsWith('product/') || action.startsWith('outfit/')) {
          await refreshCatalog()
        }
        setData(result)
      }
      return result
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    document.title = 'OFFHOUR Admin'
    fetch('/api/admin/me')
      .then((r) => r.json())
      .then((me) => {
        if (me.authenticated) {
          setAuthenticated(true)
          return callAdmin('list')
        }
      })
      .catch(() => { })
      .finally(() => setCheckingAuth(false))
  }, [])

  const handleLogin = async (e) => {
    e.preventDefault()
    const pw = e.currentTarget.elements.adminKey.value.trim()
    setAuthError('')
    setToast(null)
    try {
      await callAdmin('login', { password: pw })
      setAuthenticated(true)
      await callAdmin('list')
      flash('Signed in to OFFHOUR Admin.')
    } catch (err) {
      setAuthError(err.message)
    }
  }

  const handleLogout = async () => {
    try {
      await callAdmin('logout')
    } catch { }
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

  const handleStockSave = async (payload) => {
    try {
      await callAdmin('stock', payload)
      flash(`Updated ${payload.sku} / ${payload.size} stock to ${payload.qty}.`)
    } catch (err) {
      flash(err.message, 'error')
    }
  }

  const handleAddProduct = async (payload) => {
    setSavingProduct(true)
    try {
      const res = await callAdmin('product/add', payload)
      const added = res.products[res.products.length - 1]
      flash(`Added "${added.name}" (${added.sku}) to PostgreSQL & Storefront.`)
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

  const handleSaveEdit = async (payload) => {
    if (!editing) return
    setSavingProduct(true)
    try {
      const hasAnyColorGallery = Object.values(payload.colorGalleries || {}).some((slots) =>
        Object.values(slots || {}).some(Boolean)
      )
      const hasAnyImage = Object.values(payload.images || {}).some(Boolean) || (payload.extraImages?.length > 0)
      await callAdmin('product/update', {
        idx: editing.idx,
        name: payload.name,
        brand: payload.brand,
        type: payload.type,
        subcategory: payload.subcategory,
        attributes: payload.attributes,
        price: Number(payload.price),
        mrp: Number(payload.mrp),
        tone: payload.tone,
        cut: payload.cut,
        color: payload.color,
        colors: payload.colors,
        sizes: payload.sizes,
        sizeStock: payload.sizeStock,
        status: payload.status,
        featured: payload.featured,
        description: payload.description,
        detailDescription: payload.detailDescription,
        manufacturerInfo: payload.manufacturerInfo,
        fitCare: payload.fitCare,
        colorGalleries: hasAnyColorGallery ? payload.colorGalleries : undefined,
        images: hasAnyImage ? payload.images : undefined,
        extraImages: payload.extraImages,
      })
      editDialogRef.current?.close()
      setEditing(null)
      flash(`Saved changes to "${payload.name}".`)
    } catch (err) {
      flash(err.message, 'error')
    } finally {
      setSavingProduct(false)
    }
  }

  const handleDeleteProduct = async (p) => {
    if (!confirm(`Permanently delete "${p.name}" (${p.sku})? This removes its stock and cannot be undone.`)) return
    try {
      await callAdmin('product/delete', { idx: p.idx })
      flash(`Deleted "${p.name}".`)
    } catch (err) {
      flash(err.message, 'error')
    }
  }

  const handleAddOutfit = async (payload) => {
    await callAdmin('outfit/add', payload)
    flash(`Added outfit "${payload.title}".`)
  }

  const handleSaveOutfit = async (payload) => {
    await callAdmin('outfit/update', payload)
    flash('Updated outfit look.')
  }

  const handleDeleteOutfit = async (o) => {
    if (!confirm(`Delete outfit "${o.title}"?`)) return
    await callAdmin('outfit/delete', { idx: o.idx })
    flash(`Deleted outfit "${o.title}".`)
  }

  const handleRemoveProduct = async (p) => {
    if (!confirm(`Archive "${p.name}" (${p.sku}) from the storefront?`)) return
    try {
      await callAdmin('product/remove', { idx: p.idx })
      flash(`Archived "${p.name}".`)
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
      <div className="ohAdminRoot">
        <div className="ohAuthWrap">
          <div className="ohEmpty">Verifying admin session…</div>
        </div>
      </div>
    )
  }

  if (!authenticated || !data) {
    return (
      <div className="ohAdminRoot">
        <div className="ohAuthWrap">
          <form className="ohAuthCard" onSubmit={handleLogin}>
            <span className="ohAuthEyebrow">OFFHOUR / STORE OPERATIONS</span>
            <h1>Admin Sign In</h1>
            <p>
              Enter your private admin key from <code>data/admin-key.txt</code> or <code>OFFHOUR_ADMIN</code>.
            </p>
            {authError && (
              <div className="ohToast error" role="alert">
                <span>{authError}</span>
              </div>
            )}
            <label className="ohFieldLabel">
              Admin Key
              <div className="ohKeyWrap">
                <input
                  name="adminKey"
                  type={showKey ? 'text' : 'password'}
                  required
                  autoComplete="current-password"
                  placeholder="Enter admin key"
                />
                <button type="button" onClick={() => setShowKey((v) => !v)} aria-label={showKey ? 'Hide key' : 'Show key'}>
                  {showKey ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </label>
            <button className="ohBtn primary" style={{ width: '100%', padding: '12px 16px' }} disabled={loading}>
              {loading ? 'Verifying…' : 'Sign in to Admin'}
            </button>
            <div style={{ marginTop: 18, textAlign: 'center' }}>
              <a href="/" style={{ fontSize: 12, color: '#626262', textDecoration: 'underline' }}>
                Return to storefront
              </a>
            </div>
          </form>
        </div>
      </div>
    )
  }

  const { orders, stock, variantStock = [], products, outfits = [], customers = [], bestSellers = [], salesOverview = [], stats } = data
  const lowStockRows = stock.filter((s) => s.qty <= 3)
  const maxDailyRev = Math.max(1, ...salesOverview.map((d) => d.revenue))

  const navItems = [
    { id: 'overview', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'products', label: 'Products', icon: Package, count: stats.activeProducts },
    { id: 'outfits', label: 'Outfits', icon: Layers, count: outfits.filter((o) => o.published).length },
    { id: 'inventory', label: 'Inventory', icon: Box, count: stats.lowStockCount + (stats.outOfStockCount || 0) || undefined, alert: (stats.lowStockCount + (stats.outOfStockCount || 0)) > 0 },
    { id: 'orders', label: 'Orders', icon: ShoppingBag, count: stats.totalOrders },
    { id: 'customers', label: 'Customers', icon: Users, count: stats.totalCustomers },
    { id: 'add', label: 'Add Product', icon: Plus },
  ]

  const currentNav = navItems.find((n) => n.id === tab)

  return (
    <div className="ohAdminRoot">
      <div className="ohAdminShell">
        <aside className={`ohSidebar${mobileNavOpen ? ' open' : ''}`} aria-label="Admin navigation">
          <div className="ohBrandBlock">
            <span className="ohBrandWord">OFFHOUR</span>
            <span className="ohBrandTag">Admin</span>
          </div>

          <nav className="ohSideNav">
            {navItems.map((item) => {
              const Icon = item.icon
              return (
                <button
                  key={item.id}
                  type="button"
                  className="ohNavBtn"
                  aria-current={tab === item.id ? 'page' : undefined}
                  onClick={() => {
                    setTab(item.id)
                    setMobileNavOpen(false)
                  }}
                >
                  <span className="ohNavBtnLeft">
                    <Icon size={16} strokeWidth={1.75} />
                    <span>{item.label}</span>
                  </span>
                  {item.count !== undefined && (
                    <span className={`ohNavCount${item.alert ? ' alert' : ''}`}>{item.count}</span>
                  )}
                </button>
              )
            })}
          </nav>

          <div className="ohSideFoot">
            <a className="ohNavBtn" href="/">
              <span className="ohNavBtnLeft">
                <ArrowUpRight size={16} strokeWidth={1.75} />
                <span>Storefront</span>
              </span>
            </a>
            <button type="button" className="ohNavBtn" onClick={handleLogout}>
              <span className="ohNavBtnLeft">
                <LogOut size={16} strokeWidth={1.75} />
                <span>Sign out</span>
              </span>
            </button>
          </div>
        </aside>

        <div className="ohWorkspace">
          <header className="ohTopBar">
            <div className="ohTopTitle">
              <button
                type="button"
                className="ohMobileMenuBtn"
                aria-label="Toggle navigation"
                onClick={() => setMobileNavOpen((v) => !v)}
              >
                {mobileNavOpen ? <X size={18} /> : <Menu size={18} />}
              </button>
              <h1>{currentNav?.label || 'Dashboard'}</h1>
            </div>
            {tab === 'overview' && <GarmentRackBar products={products} />}
            <div className="ohTopActions">
              {tab !== 'add' && tab !== 'products' && (
                <button type="button" className="ohBtn sm primary" onClick={() => setTab('add')}>
                  <Plus size={14} />
                  <span>Add product</span>
                </button>
              )}
            </div>
          </header>

          <main className="ohContent">
            {toast && (
              <div className={`ohToast ${toast.type}`} role="status">
                <span>{toast.text}</span>
                <button type="button" onClick={() => setToast(null)} aria-label="Dismiss message">
                  <X size={15} />
                </button>
              </div>
            )}

            {tab === 'overview' && (
              <>
                <div className="ohStatsGrid">
                  <div className="ohStatCard">
                    <div className="ohStatHead">
                      <span>Total Revenue</span>
                      <IndianRupee size={15} />
                    </div>
                    <strong>{money(stats.revenue)}</strong>
                    <small>{stats.deliveredOrders} delivered orders</small>
                  </div>
                  <div className="ohStatCard">
                    <div className="ohStatHead">
                      <span>Total Orders</span>
                      <ShoppingBag size={15} />
                    </div>
                    <strong>{stats.totalOrders}</strong>
                    <small>{stats.pendingOrders} pending action</small>
                  </div>
                  <div className="ohStatCard">
                    <div className="ohStatHead">
                      <span>Total Customers</span>
                      <Users size={15} />
                    </div>
                    <strong>{stats.totalCustomers}</strong>
                    <small>Registered accounts</small>
                  </div>
                  <div className="ohStatCard">
                    <div className="ohStatHead">
                      <span>Total Products</span>
                      <Package size={15} />
                    </div>
                    <strong>{stats.activeProducts}</strong>
                    <small>{stats.totalProducts} total ({stats.removedProducts} hidden)</small>
                  </div>
                  <div className={`ohStatCard${stats.lowStockCount + (stats.outOfStockCount || 0) > 0 ? ' warn' : ''}`}>
                    <div className="ohStatHead">
                      <span>Low / Out of Stock</span>
                      <AlertTriangle size={15} />
                    </div>
                    <strong>{stats.lowStockCount + (stats.outOfStockCount || 0)}</strong>
                    <small>{stats.lowStockCount} low · {stats.outOfStockCount || 0} out of stock</small>
                  </div>
                </div>

                <div className="ohTwoCol">
                  <section className="ohPanel">
                    <div className="ohPanelHead">
                      <h2>Sales Overview (Last 14 Days)</h2>
                      <TrendingUp size={16} color="var(--ink-soft)" />
                    </div>
                    {salesOverview.length === 0 ? (
                      <div className="ohEmpty">No completed sales recorded in the last 14 days.</div>
                    ) : (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                        {salesOverview.map((d) => (
                          <div key={d.day} style={{ display: 'grid', gridTemplateColumns: '92px 1fr 90px', alignItems: 'center', gap: 12, fontSize: 12 }}>
                            <span className="ohSku">{d.day}</span>
                            <div style={{ background: 'var(--paper)', height: 8, borderRadius: 999, overflow: 'hidden' }}>
                              <div
                                style={{
                                  width: `${Math.max(4, Math.round((d.revenue / maxDailyRev) * 100))}%`,
                                  height: '100%',
                                  background: 'var(--ink)',
                                }}
                              />
                            </div>
                            <strong style={{ textAlign: 'right' }}>{money(d.revenue)}</strong>
                          </div>
                        ))}
                      </div>
                    )}
                  </section>

                  <section className="ohPanel">
                    <div className="ohPanelHead">
                      <h2>Best-Selling Products</h2>
                      <button type="button" className="ohBtn sm" onClick={() => setTab('products')}>
                        Catalogue
                      </button>
                    </div>
                    {bestSellers.length === 0 ? (
                      <div className="ohEmpty">No product sales recorded yet.</div>
                    ) : (
                      <div className="ohTableWrap">
                        <table className="ohTable">
                          <thead>
                            <tr>
                              <th>Product</th>
                              <th>Sold</th>
                              <th>Revenue</th>
                            </tr>
                          </thead>
                          <tbody>
                            {bestSellers.map((b) => (
                              <tr key={b.sku}>
                                <td>
                                  <strong>{b.name}</strong>
                                  <div className="ohSku">{b.sku}</div>
                                </td>
                                <td>{b.units_sold}</td>
                                <td><strong>{money(b.revenue)}</strong></td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </section>
                </div>

                <div className="ohTwoCol">
                  <section className="ohPanel">
                    <div className="ohPanelHead">
                      <h2>Recent Orders</h2>
                      <button type="button" className="ohBtn sm" onClick={() => setTab('orders')}>
                        View all
                      </button>
                    </div>
                    {orders.length === 0 ? (
                      <div className="ohEmpty">No orders placed yet.</div>
                    ) : (
                      <div className="ohTableWrap">
                        <table className="ohTable">
                          <thead>
                            <tr>
                              <th>Order</th>
                              <th>Customer</th>
                              <th>Total</th>
                              <th>Status</th>
                            </tr>
                          </thead>
                          <tbody>
                            {orders.slice(0, 6).map((o) => (
                              <tr key={o.id}>
                                <td>
                                  <strong>#{o.id.slice(0, 8).toUpperCase()}</strong>
                                  <div className="ohSku">{new Date(o.date).toLocaleDateString('en-IN')}</div>
                                </td>
                                <td>
                                  {o.customer?.name}
                                  <div className="ohSku">{o.customer?.city}</div>
                                </td>
                                <td>{money(o.total)}</td>
                                <td>
                                  <span className={`ohBadge ${STATUS_BADGE[o.status] || ''}`}>{o.status}</span>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </section>

                  <section className="ohPanel">
                    <div className="ohPanelHead">
                      <h2>Low Stock Alerts</h2>
                      <button type="button" className="ohBtn sm" onClick={() => setTab('inventory')}>
                        Manage stock
                      </button>
                    </div>
                    {lowStockRows.length === 0 ? (
                      <div className="ohEmpty">All size variants have healthy stock.</div>
                    ) : (
                      <div className="ohTableWrap">
                        <table className="ohTable">
                          <thead>
                            <tr>
                              <th>SKU</th>
                              <th>Size</th>
                              <th>Qty</th>
                            </tr>
                          </thead>
                          <tbody>
                            {lowStockRows.slice(0, 8).map((row) => (
                              <tr key={row.sku + '-' + row.size}>
                                <td className="ohSku">{row.sku}</td>
                                <td>{row.size}</td>
                                <td>
                                  <span className={`ohBadge ${row.qty === 0 ? 'red' : 'amber'}`}>{row.qty}</span>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </section>
                </div>
              </>
            )}

            {tab === 'products' && (
              <ProductManager
                products={products}
                onAddClick={() => setTab('add')}
                onEdit={openEditModal}
                onArchive={handleRemoveProduct}
                onRestore={handleRestoreProduct}
                onDelete={handleDeleteProduct}
              />
            )}

            {tab === 'outfits' && (
              <OutfitManager
                outfits={outfits}
                products={products}
                onAdd={handleAddOutfit}
                onSave={handleSaveOutfit}
                onDelete={handleDeleteOutfit}
                onError={(msg) => flash(msg, 'error')}
              />
            )}

            {tab === 'inventory' && (
              <InventoryManager
                products={products}
                stock={stock}
                variantStock={variantStock}
                onSaveStock={handleStockSave}
              />
            )}

            {tab === 'orders' && (
              <OrderManager
                orders={orders}
                onUpdateStatus={handleOrderStatus}
              />
            )}

            {tab === 'customers' && (
              <CustomerManager
                customers={customers}
                orders={orders}
              />
            )}

            {tab === 'add' && (
              <section className="ohPanel">
                <div className="ohPanelHead">
                  <h2>Add New Product</h2>
                </div>
                <ProductForm
                  key="new-product-form"
                  products={products}
                  initial={createBlankProduct()}
                  submitLabel="Publish Product"
                  saving={savingProduct}
                  onSubmit={handleAddProduct}
                  onCancel={() => setTab('products')}
                  onError={(msg) => flash(msg, 'error')}
                />
              </section>
            )}
          </main>
        </div>
      </div>

      <dialog ref={editDialogRef} className="ohModal" onClose={() => setEditing(null)}>
        {editing && (
          <div>
            <div className="ohModalHead">
              <h2>Edit {editing.name} ({editing.sku})</h2>
              <button type="button" className="ohBtn sm" onClick={() => editDialogRef.current?.close()}>
                <X size={15} />
              </button>
            </div>
            <ProductForm
              key={editing.sku}
              initial={editing}
              submitLabel="Save Changes"
              saving={savingProduct}
              onSubmit={handleSaveEdit}
              onCancel={() => editDialogRef.current?.close()}
              onError={(msg) => flash(msg, 'error')}
            />
          </div>
        )}
      </dialog>
    </div>
  )
}

function StockCell({ row, onSave }) {
  const [qty, setQty] = useState(row.qty)
  useEffect(() => {
    setQty(row.qty)
  }, [row.qty])

  return (
    <div className={`ohStockCell${row.qty <= 3 ? ' low' : ''}`}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <strong>Size {row.size}</strong>
        <span className={`ohBadge ${row.qty === 0 ? 'red' : row.qty <= 3 ? 'amber' : 'green'}`}>{row.qty}</span>
      </div>
      <div className="ohStockStepper">
        <input type="number" min="0" value={qty} onChange={(e) => setQty(Math.max(0, Number(e.target.value)))} />
        <button type="button" className="ohBtn sm" disabled={qty === row.qty} onClick={() => onSave(qty)}>
          <Check size={13} />
        </button>
      </div>
    </div>
  )
}
