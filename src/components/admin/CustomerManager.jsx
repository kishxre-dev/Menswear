import { useRef, useState } from 'react'
import { Eye, Search, X } from 'lucide-react'
import { money } from '../../data/catalog'
import { STATUS_BADGE } from './OrderManager'

export default function CustomerManager({ customers = [], orders = [] }) {
  const [search, setSearch] = useState('')
  const [selected, setSelected] = useState(null)
  const modalRef = useRef(null)

  const filtered = customers.filter((c) => {
    const q = search.trim().toLowerCase()
    if (!q) return true
    return (
      (c.name || '').toLowerCase().includes(q) ||
      (c.email || '').toLowerCase().includes(q) ||
      (c.phone || '').includes(q)
    )
  })

  const openCustomer = (c) => {
    setSelected(c)
    modalRef.current?.showModal()
  }

  const customerOrders = selected ? orders.filter((o) => o.customer?.phone === selected.phone) : []

  return (
    <section className="ohPanel">
      <div className="ohPanelHead">
        <h2>Customers ({filtered.length})</h2>
      </div>

      <div className="ohFilters">
        <div className="ohSearchBox">
          <Search size={15} />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by customer name, email, or phone"
          />
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="ohEmpty">No registered customers yet.</div>
      ) : (
        <div className="ohTableWrap">
          <table className="ohTable">
            <thead>
              <tr>
                <th>Customer</th>
                <th>Contact</th>
                <th>Orders</th>
                <th>Total Spent</th>
                <th>Registered</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((c) => (
                <tr key={c.uid}>
                  <td>
                    <strong>{c.name || 'Member'}</strong>
                    <div className="ohSku">{c.email || 'No email provided'}</div>
                  </td>
                  <td>{c.phone}</td>
                  <td>{c.totalOrders}</td>
                  <td><strong>{money(c.totalSpent)}</strong></td>
                  <td className="ohSku">{c.createdAt ? new Date(c.createdAt).toLocaleDateString('en-IN') : '—'}</td>
                  <td>
                    <button type="button" className="ohBtn sm" onClick={() => openCustomer(c)}>
                      <Eye size={13} />
                      <span>View profile</span>
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <dialog ref={modalRef} className="ohModal" onClose={() => setSelected(null)}>
        {selected && (
          <div>
            <div className="ohModalHead">
              <h2>{selected.name || 'Member'}</h2>
              <button type="button" className="ohBtn sm" onClick={() => modalRef.current?.close()}>
                <X size={15} />
              </button>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14, marginBottom: 18 }}>
              <div style={{ background: 'var(--paper)', padding: 14, borderRadius: 8 }}>
                <div className="ohSku">Contact Details</div>
                <div style={{ marginTop: 6 }}>Phone: <strong>{selected.phone}</strong></div>
                <div>Email: {selected.email || 'Not provided'}</div>
                <div>Joined: {selected.createdAt ? new Date(selected.createdAt).toLocaleDateString('en-IN') : '—'}</div>
              </div>
              <div style={{ background: 'var(--paper)', padding: 14, borderRadius: 8 }}>
                <div className="ohSku">Purchase Summary</div>
                <div style={{ marginTop: 6 }}>Total orders: <strong>{selected.totalOrders}</strong></div>
                <div>Total purchase amount: <strong>{money(selected.totalSpent)}</strong></div>
              </div>
            </div>

            <h3 style={{ fontSize: 14, margin: '0 0 10px' }}>Order History</h3>
            {customerOrders.length === 0 ? (
              <div className="ohEmpty">No orders placed by this customer yet.</div>
            ) : (
              <div className="ohTableWrap">
                <table className="ohTable">
                  <thead>
                    <tr>
                      <th>Order ID</th>
                      <th>Date</th>
                      <th>Items</th>
                      <th>Total</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {customerOrders.map((o) => (
                      <tr key={o.id}>
                        <td><strong>#{o.id.slice(0, 8).toUpperCase()}</strong></td>
                        <td className="ohSku">{new Date(o.date).toLocaleDateString('en-IN')}</td>
                        <td>{o.lines?.map((l) => `${l.name} (${l.size})`).join(', ')}</td>
                        <td><strong>{money(o.total)}</strong></td>
                        <td><span className={`ohBadge ${STATUS_BADGE[o.status] || ''}`}>{o.status}</span></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </dialog>
    </section>
  )
}
