import { useEffect, useState } from 'react'
import { Check, Minus, Plus, Search } from 'lucide-react'

function StockCell({ label, row, onSave }) {
  const [qty, setQty] = useState(row.qty)
  useEffect(() => {
    setQty(row.qty)
  }, [row.qty])

  return (
    <div className={`ohStockCell${row.qty === 0 ? ' low' : row.qty <= 3 ? ' low' : ''}`}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <strong>{label}</strong>
        <span className={`ohBadge ${row.qty === 0 ? 'red' : row.qty <= 3 ? 'amber' : 'green'}`}>
          {row.qty === 0 ? 'Out' : row.qty}
        </span>
      </div>
      <div className="ohStockStepper">
        <button
          type="button"
          className="ohBtn sm"
          onClick={() => setQty((v) => Math.max(0, v - 1))}
          aria-label="Decrease quantity"
        >
          <Minus size={12} />
        </button>
        <input
          type="number"
          min="0"
          value={qty}
          onChange={(e) => setQty(Math.max(0, Number(e.target.value)))}
        />
        <button
          type="button"
          className="ohBtn sm"
          onClick={() => setQty((v) => v + 1)}
          aria-label="Increase quantity"
        >
          <Plus size={12} />
        </button>
        <button
          type="button"
          className="ohBtn sm primary"
          disabled={qty === row.qty}
          onClick={() => onSave(qty)}
          title="Save stock"
        >
          <Check size={12} />
        </button>
      </div>
    </div>
  )
}

export default function InventoryManager({ products, stock, variantStock = [], onSaveStock }) {
  const [search, setSearch] = useState('')
  const [filter, setFilter] = useState('all')
  const [openSku, setOpenSku] = useState('')

  const filtered = products.filter((p) => {
    const q = search.trim().toLowerCase()
    const matchesQ = !q || p.name.toLowerCase().includes(q) || p.sku.toLowerCase().includes(q)
    if (!matchesQ) return false
    const rows = stock.filter((s) => s.sku === p.sku)
    if (filter === 'low') return rows.some((x) => x.qty > 0 && x.qty <= 3)
    if (filter === 'out') return rows.some((x) => x.qty === 0)
    return true
  })

  return (
    <section className="ohPanel">
      <div className="ohPanelHead">
        <h2>Inventory Management ({filtered.length} products)</h2>
      </div>

      <div className="ohFilters">
        <div className="ohSearchBox">
          <Search size={15} />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by product name or SKU"
          />
        </div>
        <button
          type="button"
          className={`ohBtn sm${filter === 'all' ? ' primary' : ''}`}
          onClick={() => setFilter('all')}
        >
          All
        </button>
        <button
          type="button"
          className={`ohBtn sm${filter === 'low' ? ' primary' : ''}`}
          onClick={() => setFilter('low')}
        >
          Low stock (1–3)
        </button>
        <button
          type="button"
          className={`ohBtn sm${filter === 'out' ? ' primary' : ''}`}
          onClick={() => setFilter('out')}
        >
          Out of stock (0)
        </button>
      </div>

      {filtered.length === 0 ? (
        <div className="ohEmpty">No products match this stock filter.</div>
      ) : (
        filtered.map((p) => {
          const rows = stock.filter((s) => s.sku === p.sku)
          const vRows = variantStock.filter((v) => v.sku === p.sku)
          const lowCount = rows.filter((x) => x.qty > 0 && x.qty <= 3).length
          const outCount = rows.filter((x) => x.qty === 0).length
          const isOpen = openSku === p.sku

          return (
            <div key={p.sku} style={{ borderBottom: '1px solid var(--rule)', padding: '14px 0' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
                <div>
                  <strong>{p.name}</strong> <span className="ohSku">({p.sku})</span>
                  <div style={{ display: 'flex', gap: 6, marginTop: 4, flexWrap: 'wrap' }}>
                    <span className={`ohBadge ${p.totalStock === 0 ? 'red' : 'green'}`}>
                      {p.totalStock} total units
                    </span>
                    {lowCount > 0 && <span className="ohBadge amber">{lowCount} low</span>}
                    {outCount > 0 && <span className="ohBadge red">{outCount} out of stock</span>}
                  </div>
                </div>
                <button type="button" className="ohBtn sm" onClick={() => setOpenSku(isOpen ? '' : p.sku)}>
                  {isOpen ? 'Close' : 'Adjust stock'}
                </button>
              </div>

              {isOpen && (
                <>
                  <div className="ohStockGrid">
                    {rows.map((r) => (
                      <StockCell
                        key={r.size}
                        label={`Size ${r.size}`}
                        row={r}
                        onSave={(newQty) => {
                          setOpenSku(p.sku)
                          onSaveStock({ sku: r.sku, size: r.size, old: r.qty, qty: newQty })
                        }}
                      />
                    ))}
                  </div>
                  {vRows.length > 0 && (
                    <div style={{ marginTop: 14 }}>
                      <div className="ohSku" style={{ marginBottom: 6 }}>Colour &amp; Size Variants</div>
                      <div className="ohStockGrid">
                        {vRows.map((vr) => (
                          <StockCell
                            key={`${vr.color}-${vr.size}`}
                            label={`${vr.color || p.color || 'Default'} · ${vr.size}`}
                            row={vr}
                            onSave={(newQty) => {
                              setOpenSku(p.sku)
                              onSaveStock({ sku: vr.sku, color: vr.color, size: vr.size, old: vr.qty, qty: newQty })
                            }}
                          />
                        ))}
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>
          )
        })
      )}
    </section>
  )
}
