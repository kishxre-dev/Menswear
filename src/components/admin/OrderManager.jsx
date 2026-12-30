import { useRef, useState } from 'react'
import { Eye, Search, X } from 'lucide-react'
import { money } from '../../data/catalog'

const ORDER_STATUSES = ['All', 'Pending', 'Confirmed', 'Processing', 'Packed', 'Shipped', 'Delivered', 'Cancelled', 'Awaiting payment']

export const STATUS_BADGE = {
  Pending: 'amber',
  Confirmed: 'blue',
  Processing: 'blue',
  Packed: 'amber',
  Shipped: 'blue',
  Delivered: 'green',
  Cancelled: 'red',
  'Awaiting payment': 'amber',
}

const NEXT_STATUS = {
  Pending: ['Confirmed', 'Processing', 'Shipped', 'Cancelled'],
  Confirmed: ['Processing', 'Packed', 'Shipped', 'Cancelled'],
  Processing: ['Shipped', 'Delivered', 'Cancelled'],
  Packed: ['Shipped', 'Delivered', 'Cancelled'],
  Shipped: ['Delivered'],
}

export default function OrderManager({ orders, onUpdateStatus }) {
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('All')
  const [selectedOrder, setSelectedOrder] = useState(null)
  const detailRef = useRef(null)

  const filtered = orders.filter((o) => {
    if (statusFilter !== 'All' && o.status !== statusFilter) return false
    const q = search.trim().toLowerCase()
    if (!q) return true
    return (
      o.id.toLowerCase().includes(q) ||
      (o.customer?.name || '').toLowerCase().includes(q) ||
      (o.customer?.phone || '').includes(q) ||
      (o.customer?.city || '').toLowerCase().includes(q)
    )
  })

  const openDetail = (o) => {
    setSelectedOrder(o)
    detailRef.current?.showModal()
  }

  return (
    <section className="ohPanel">
      <div className="ohPanelHead">
        <h2>Order Management ({filtered.length})</h2>
      </div>

      <div className="ohFilters">
        <div className="ohSearchBox">
          <Search size={15} />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search order ID, customer name, phone, or city"
          />
        </div>
        <select className="ohSelect" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
          {ORDER_STATUSES.map((s) => (
            <option key={s} value={s}>{s}</option>
          ))}
        </select>
      </div>

      {filtered.length === 0 ? (
        <div className="ohEmpty">No matching orders found.</div>
      ) : (
        <div className="ohTableWrap">
          <table className="ohTable">
            <thead>
              <tr>
                <th>Order ID</th>
                <th>Customer</th>
                <th>Products</th>
                <th>Total</th>
                <th>Payment</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((o) => (
                <tr key={o.id}>
                  <td>
                    <strong>#{o.id.slice(0, 8).toUpperCase()}</strong>
                    <div className="ohSku">{new Date(o.date).toLocaleDateString('en-IN')}</div>
                  </td>
                  <td>
                    {o.customer?.name}
                    <div className="ohSku">{o.customer?.phone} · {o.customer?.city}</div>
                  </td>
                  <td>
                    {o.lines?.length || 0} item(s)
                    <div className="ohSku">{o.lines?.map((l) => `${l.name} (${l.size})`).join(', ')}</div>
                  </td>
                  <td><strong>{money(o.total)}</strong></td>
                  <td>{o.payment}</td>
                  <td>
                    <span className={`ohBadge ${STATUS_BADGE[o.status] || ''}`}>{o.status}</span>
                  </td>
                  <td>
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                      <button type="button" className="ohBtn sm" onClick={() => openDetail(o)}>
                        <Eye size={13} />
                        <span>Details</span>
                      </button>
                      {(NEXT_STATUS[o.status] || []).map((next) => (
                        <button
                          key={next}
                          type="button"
                          className={`ohBtn sm${next === 'Cancelled' ? ' danger' : ''}`}
                          onClick={() => onUpdateStatus(o.id, next)}
                        >
                          {next}
                        </button>
                      ))}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <dialog ref={detailRef} className="ohModal" onClose={() => setSelectedOrder(null)}>
        {selectedOrder && (
          <div>
            <div className="ohModalHead">
              <h2>Order #{selectedOrder.id.slice(0, 8).toUpperCase()}</h2>
              <button type="button" className="ohBtn sm" onClick={() => detailRef.current?.close()}>
                <X size={15} />
              </button>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16, marginBottom: 18 }}>
              <div style={{ background: 'var(--paper)', padding: 14, borderRadius: 8 }}>
                <div className="ohSku">Customer &amp; Delivery</div>
                <strong style={{ display: 'block', marginTop: 6 }}>{selectedOrder.customer?.name}</strong>
                <div>{selectedOrder.customer?.phone}</div>
                <div style={{ marginTop: 4, color: 'var(--ink-soft)' }}>
                  {selectedOrder.customer?.address}, {selectedOrder.customer?.city}, {selectedOrder.customer?.state} — {selectedOrder.customer?.pin}
                </div>
              </div>
              <div style={{ background: 'var(--paper)', padding: 14, borderRadius: 8 }}>
                <div className="ohSku">Payment &amp; Status</div>
                <div style={{ marginTop: 6 }}>
                  Status: <span className={`ohBadge ${STATUS_BADGE[selectedOrder.status] || ''}`}>{selectedOrder.status}</span>
                </div>
                <div style={{ marginTop: 6 }}>Payment: <strong>{selectedOrder.payment}</strong></div>
                <div style={{ marginTop: 6 }}>Placed: {new Date(selectedOrder.date).toLocaleString('en-IN')}</div>
              </div>
            </div>

            <table className="ohTable">
              <thead>
                <tr>
                  <th>Product</th>
                  <th>SKU</th>
                  <th>Size</th>
                  <th>Amount</th>
                </tr>
              </thead>
              <tbody>
                {selectedOrder.lines?.map((l, idx) => (
                  <tr key={idx}>
                    <td><strong>{l.name}</strong></td>
                    <td className="ohSku">{l.sku}</td>
                    <td>{l.size}</td>
                    <td>{money(l.amount)}</td>
                  </tr>
                ))}
                <tr>
                  <td colSpan={3} style={{ textAlign: 'right' }}><strong>Total</strong></td>
                  <td><strong>{money(selectedOrder.total)}</strong></td>
                </tr>
              </tbody>
            </table>
          </div>
        )}
      </dialog>
    </section>
  )
}
