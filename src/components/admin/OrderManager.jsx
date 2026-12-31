import AdminSelect from './AdminSelect'
import { couriers, courierLink } from '../../data/couriers.mjs'
import { useRef, useState } from 'react'
import { Search, X, RefreshCw, SlidersHorizontal } from 'lucide-react'
import './OrderBoard.css'
import AdminThumb from './AdminThumb'
import { money } from '../../data/catalog'

function packingItems(lines) {
  const items = new Map()
  for (const line of lines) {
    const key = JSON.stringify([line.i, line.sku, line.color, line.size, line.amount])
    if (!items.has(key)) items.set(key, { ...line, key, quantity: 0 })
    items.get(key).quantity += 1
  }
  return [...items.values()]
}

function PackingPhoto({ item }) {
  return <AdminThumb className="boardPhoto" index={item.i} color={item.color} />
}

function OrderProducts({ lines }) {
  if (lines.length < 2) return lines.length ? <PackingItem item={{ ...lines[0], quantity: 1 }} /> : null

  return (
    <div className="packingSummary">
      <span className="packingStack" aria-hidden="true">
        {lines.slice(0, 3).map((item, index) => <PackingPhoto key={index} item={item} />)}
        {lines.length > 3 && <b>+{lines.length - 3}</b>}
      </span>
      <strong>{lines.length} items</strong>
    </div>
  )
}

function PackingItem({ item }) {
  return (
    <div className="packingItem">
      <PackingPhoto item={item} />
      <div>
        <strong>{item.name}</strong>
        <small>{[item.sku, item.color].filter(Boolean).join(' · ')}</small>
        <small>Size {item.size} · <b>Qty {item.quantity}</b></small>
      </div>
    </div>
  )
}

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
  Processing: ['Packed', 'Shipped', 'Delivered', 'Cancelled'],
  Packed: ['Shipped', 'Delivered', 'Cancelled'],
  Shipped: ['Delivered'],
}

const PAGE_SIZE = 12

export default function OrderManager({ orders, onUpdateStatus, synced, onRefresh }) {
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('All')
  const [payment, setPayment] = useState('All')
  const [showFilters, setShowFilters] = useState(false)
  const [page, setPage] = useState(0)
  const toolbar = useRef(null)
  function goToPage(value) {
    setPage(value)
    toolbar.current.scrollIntoView({ block: 'start' })
  }
  const [selectedId, setSelectedId] = useState(null)
  const selectedOrder = orders.find(order => order.id === selectedId)
  const detailRef = useRef(null)
  const shipping = useRef(null)
  const [courier, setCourier] = useState('')
  const [trackingId, setTrackingId] = useState('')
  const [query, setQuery] = useState('')
  const picker = useRef(null)
  const preview = courierLink(courier, trackingId)
  const [shippingId, setShippingId] = useState('')
  const [shippingError, setShippingError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  function changeStatus(order, next) {
    if (next !== 'Shipped') return onUpdateStatus(order.id, next)
    setShippingId(order.id)
    setCourier('')
    setTrackingId('')
    setQuery('')
    picker.current.open = false
    setShippingError('')
    shipping.current.querySelector('form').reset()
    shipping.current.showModal()
  }

  async function submitShipment(event) {
    event.preventDefault()
    if (submitting) return
    const fields = Object.fromEntries(new FormData(event.currentTarget))
    if (!courier) {
      setShippingError('Choose a courier.')
      return
    }
    if (courier !== 'Other') fields.courier = courier
    setShippingError('')
    setSubmitting(true)
    try {
      await onUpdateStatus(shippingId, 'Shipped', fields)
      shipping.current.close()
    } catch (error) {
      setShippingError(error.message)
    } finally {
      setSubmitting(false)
    }
  }

  const matches = orders.filter((o) => {
    if (payment !== 'All' && o.payment !== payment) return false
    const q = search.trim().toLowerCase()
    if (!q) return true
    return (
      o.id.toLowerCase().includes(q) ||
      (o.customer?.name || '').toLowerCase().includes(q) ||
      (o.customer?.phone || '').includes(q) ||
      (o.customer?.city || '').toLowerCase().includes(q)
    )
  })

  const filtered = statusFilter === 'All' ? matches : matches.filter(order => order.status === statusFilter)

  function selectStatus(value) {
    setStatusFilter(value)
    setPage(0)
  }

  const openDetail = (o) => {
    setSelectedId(o.id)
    detailRef.current?.showModal()
  }

  const pages = Math.ceil(filtered.length / PAGE_SIZE)
  const current = Math.min(page, Math.max(0, pages - 1))
  const start = current * PAGE_SIZE
  return (
    <section className="orderBoard">
      <div className="boardToolbar" ref={toolbar}>
        <label className="boardSearch"><Search size={18} /><input aria-label="Search orders" placeholder="Search order ID or city" value={search} onChange={e => { setPage(0); setSearch(e.target.value) }} /></label>
        <AdminSelect aria-label="Order status" value={statusFilter} onChange={e => selectStatus(e.target.value)}>
          {ORDER_STATUSES.map(status => <option key={status} value={status}>{status === 'All' ? 'All statuses' : status}</option>)}
        </AdminSelect>
        <button aria-label="Payment filters" aria-expanded={showFilters} onClick={() => setShowFilters(!showFilters)}><SlidersHorizontal size={18} /></button>
      </div>
      {showFilters && <div className="boardFilters">{['All', ...new Set(orders.map(o => o.payment))].map(value =>
        <button key={value} aria-pressed={payment === value} onClick={() => { setPage(0); setPayment(value) }}>{value === 'All' ? 'All payments' : value}</button>
      )}</div>}
      <div className="boardSync">
        Showing {pages > 1 && (start + 1) + "–" + Math.min(start + PAGE_SIZE, filtered.length) + " of "}{filtered.length} {filtered.length === 1 ? 'order' : 'orders'}
        {payment !== 'All' && <button onClick={() => { setPage(0); setPayment('All') }}>{payment} ×</button>}
        <span>Last synced {synced?.toLocaleTimeString('en-IN')}</span>
        <button aria-label="Refresh orders" onClick={onRefresh}><RefreshCw size={15} /></button>
      </div>
      <div id="order-list" className="orderList" role="table" aria-label="Orders">
        <div role="row" className="orderHead">
          {['Order', 'Customer', 'Products', 'Total', 'Status', 'Actions'].map(label => <span role="columnheader" key={label}>{label}</span>)}
        </div>
        {filtered.slice(start, start + PAGE_SIZE).map(order => {
          const next = NEXT_STATUS[order.status]?.[0]
          return <div role="row" className="orderRow" key={order.id} data-stage={order.status}>
            <div role="cell"><strong>#{order.id.slice(0,8).toUpperCase()}</strong>
              <small>{new Date(order.date).toLocaleString('en-IN', {day:'numeric',month:'short',hour:'numeric',minute:'2-digit'})}</small>
            </div>
            <div role="cell"><strong>{order.customer?.name}</strong><small>{order.customer?.city}</small></div>
            <div role="cell" className="orderPreview">
              <OrderProducts lines={order.lines} />
            </div>
            <div role="cell"><strong>{money(order.total)}</strong><small>{order.payment}</small></div>
            <div role="cell"><span key={order.status} className={'ohBadge ' + STATUS_BADGE[order.status]}>{order.status}</span>
              {order.shipment && <small>{order.shipment.courier} · {order.shipment.trackingId}</small>}
            </div>
            <div role="cell" className="orderActions">
              {next && <button className="ohBtn primary sm" onClick={() => changeStatus(order,next)}>
                {next === 'Shipped' ? 'Mark as shipped' : 'Mark ' + next.toLowerCase()}
              </button>}
              <button className="ohBtn sm" onClick={() => openDetail(order)}>Details</button>
            </div>
          </div>
        })}
      </div>
      {!filtered.length && <p className="ordersEmpty">No matching orders</p>}
      {pages > 1 && <nav className="orderPager" aria-label="Order pages">
        <button className="ohBtn sm" disabled={!current} onClick={() => goToPage(current - 1)}>Previous</button>
        <span aria-live="polite">Page {current + 1} of {pages}</span>
        <button className="ohBtn sm" disabled={current + 1 >= pages} onClick={() => goToPage(current + 1)}>Next</button>
      </nav>}
      <dialog ref={shipping} className="ohModal shipmentForm" aria-labelledby="shipTitle"
        onCancel={event => { if (submitting) event.preventDefault() }}>
        <form onSubmit={submitShipment}>
          <div className="ohModalHead"><h2 id="shipTitle">Ship order #{shippingId.slice(0, 8).toUpperCase()}</h2></div>
          <div className="ohFormField">Courier
            <details ref={picker} className="courierPicker"
              onBlur={event => {
                if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) picker.current.open = false
              }}
              onKeyDown={event => {
                if (event.key === 'Escape' && picker.current.open) {
                  event.preventDefault()
                  picker.current.open = false
                  picker.current.querySelector('summary').focus()
                }
              }}>
              <summary>{courier || 'Select courier'}</summary>
              <div>
                <input type="search" aria-label="Search couriers" placeholder="Search couriers"
                  value={query} onChange={event => setQuery(event.target.value)}
                  onKeyDown={event => { if (event.key === 'Enter') event.preventDefault() }} />
                {[...couriers.filter(name => name.toLowerCase().replaceAll(' ', '').includes(query.toLowerCase().replaceAll(' ', ''))), 'Other'].map(name => (
                  <button key={name} type="button" aria-pressed={name === courier}
                    onClick={() => {
                      setCourier(name)
                      setQuery('')
                      setShippingError('')
                      picker.current.open = false
                      shipping.current.querySelector('input[name="trackingId"]').focus()
                    }}>{name}</button>
                ))}
              </div>
            </details>
          </div>
          {courier === 'Other' && <label className="ohFormField">Courier name
            <input name="courier" required maxLength={80} />
          </label>}
          <label className="ohFormField">Tracking ID / AWB
            <input name="trackingId" required maxLength={100} autoComplete="off" value={trackingId}
              onChange={event => setTrackingId(event.target.value)} />
          </label>
          {preview && <a href={preview} target="_blank" rel="noopener noreferrer">Preview {courier} tracking ↗</a>}
          {courier === 'Other' && <label className="ohFormField">Courier tracking link (optional)
            <input name="trackingUrl" type="url" maxLength={1000} placeholder="https://" />
          </label>}
          {shippingError && <p role="alert">{shippingError}</p>}
          <div className="shipmentActions">
            <button className="ohBtn" type="button" disabled={submitting} onClick={() => shipping.current.close()}>Cancel</button>
            <button className="ohBtn primary" disabled={submitting}>{submitting ? 'Saving…' : 'Mark as shipped'}</button>
          </div>
        </form>
      </dialog>
      <dialog ref={detailRef} aria-labelledby="orderHeading" className="ohModal orderDialog" onClose={() => setSelectedId(null)}>
        {selectedOrder && (
          <div>
            <div className="ohModalHead">
              <h2 id="orderHeading">Order #{selectedOrder.id.slice(0, 8).toUpperCase()}</h2>
              <button type="button" aria-label="Close order details" className="ohBtn sm" onClick={() => detailRef.current?.close()}>
                <X size={15} />
              </button>
            </div>

            <div className="orderInfo">
              <div>
                <div className="ohSku">Customer &amp; Delivery</div>
                <strong style={{ display: 'block', marginTop: 6 }}>{selectedOrder.customer?.name}</strong>
                <div>{selectedOrder.customer?.phone}</div>
                <div style={{ marginTop: 4, color: 'var(--ink-soft)' }}>
                  {selectedOrder.customer?.address}, {selectedOrder.customer?.city}, {selectedOrder.customer?.state} — {selectedOrder.customer?.pin}
                </div>
              </div>
              <div>
                <div className="ohSku">Payment &amp; Status</div>
                <div style={{ marginTop: 6 }}>
                  Status: <span className={`ohBadge ${STATUS_BADGE[selectedOrder.status] || ''}`}>{selectedOrder.status}</span>
                </div>
                {selectedOrder.shipment && <p>{selectedOrder.shipment.courier} · {selectedOrder.shipment.trackingId}</p>}
                <div style={{ marginTop: 6 }}>Payment: <strong>{selectedOrder.payment}</strong></div>
                <div style={{ marginTop: 6 }}>Placed: {new Date(selectedOrder.date).toLocaleString('en-IN')}</div>
              </div>
            </div>

            <table className="ohTable orderLines">
              <thead>
                <tr>
                  <th>Products ({selectedOrder.lines.length})</th>
                  <th>Amount</th>
                </tr>
              </thead>
              <tbody>
                {packingItems(selectedOrder.lines).map(item => (
                  <tr key={item.key}>
                    <td><PackingItem item={item} /></td>
                    <td>{money(item.amount * item.quantity)}</td>
                  </tr>
                ))}
                <tr>
                  <td><strong>Total</strong></td>
                  <td><strong>{money(selectedOrder.total)}</strong></td>
                </tr>
              </tbody>
            </table>
            <div className="boardDetailActions">
              {(NEXT_STATUS[selectedOrder.status] || []).map((next, index) =>
                <button className={'ohBtn ' + (next === 'Cancelled' ? 'danger' : index === 0 ? 'primary' : '')} type="button" key={next} onClick={async () => {
                  if (next === 'Shipped') {
                    detailRef.current.close()
                    changeStatus(selectedOrder, next)
                  } else if (await changeStatus(selectedOrder, next)) {
                    detailRef.current?.close()
                  }
                }}>{next === 'Cancelled' ? 'Cancel order' : 'Mark as ' + next.toLowerCase()}</button>
              )}
            </div>
          </div>
        )}
      </dialog>
    </section>
  )
}
