import { useMemo, useState } from 'react'
import { ArrowUpRight, Camera, ChevronLeft, ChevronRight, Edit3, Plus, RotateCcw, Search, Star, Trash2 } from 'lucide-react'
import { flatHTML, money } from '../../data/catalog'
import { CATEGORIES } from './ProductForm'
import InstagramPostModal from './InstagramPostModal'

const PAGE_SIZE = 10

function productThumbHTML(p) {
  if (p.imageUrl) {
    return `<div class="photo flat" style="background:url('${p.imageUrl}') center/cover no-repeat #f6f6f5"></div>`
  }
  return flatHTML(p.idx)
}

export default function ProductManager({
  products,
  onAddClick,
  onEdit,
  onArchive,
  onRestore,
  onDelete,
}) {
  const [search, setSearch] = useState('')
  const [category, setCategory] = useState('All')
  const [statusFilter, setStatusFilter] = useState('All')
  const [featuredOnly, setFeaturedOnly] = useState(false)
  const [sortBy, setSortBy] = useState('newest')
  const [page, setPage] = useState(1)
  const [igProduct, setIgProduct] = useState(null)

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    const list = products.filter((p) => {
      if (category !== 'All' && p.type !== category) return false
      if (statusFilter !== 'All' && p.status !== statusFilter) return false
      if (featuredOnly && !p.featured) return false
      if (!q) return true
      return (
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        (p.brand || '').toLowerCase().includes(q) ||
        (p.subcategory || '').toLowerCase().includes(q) ||
        p.tone.toLowerCase().includes(q)
      )
    })

    list.sort((a, b) => {
      if (sortBy === 'newest') return b.idx - a.idx
      if (sortBy === 'name') return a.name.localeCompare(b.name)
      if (sortBy === 'price-asc') return a.price - b.price
      if (sortBy === 'price-desc') return b.price - a.price
      if (sortBy === 'stock-asc') return a.totalStock - b.totalStock
      return 0
    })
    return list
  }, [products, search, category, statusFilter, featuredOnly, sortBy])

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE))
  const safePage = Math.min(page, totalPages)
  const pageItems = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE)

  return (
    <section className="ohPanel">
      <div className="ohPanelHead">
        <h2>Product Catalogue ({filtered.length})</h2>
        <button type="button" className="ohBtn sm primary" onClick={onAddClick}>
          <Plus size={14} />
          <span>Add product</span>
        </button>
      </div>

      <div className="ohFilters">
        <div className="ohSearchBox">
          <Search size={15} />
          <input
            value={search}
            onChange={(e) => {
              setSearch(e.target.value)
              setPage(1)
            }}
            placeholder="Search name, SKU, brand, or tone"
          />
        </div>
        <select
          className="ohSelect"
          value={category}
          onChange={(e) => {
            setCategory(e.target.value)
            setPage(1)
          }}
        >
          <option value="All">All categories</option>
          {CATEGORIES.map((c) => (
            <option key={c} value={c}>{c}</option>
          ))}
        </select>
        <select
          className="ohSelect"
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value)
            setPage(1)
          }}
        >
          <option value="All">All statuses</option>
          <option value="published">Published</option>
          <option value="draft">Draft</option>
          <option value="archived">Archived</option>
        </select>
        <select className="ohSelect" value={sortBy} onChange={(e) => setSortBy(e.target.value)}>
          <option value="newest">Sort: Newest</option>
          <option value="name">Sort: Name A–Z</option>
          <option value="price-asc">Sort: Price Low–High</option>
          <option value="price-desc">Sort: Price High–Low</option>
          <option value="stock-asc">Sort: Stock Low–High</option>
        </select>
        <button
          type="button"
          className={`ohBtn sm${featuredOnly ? ' primary' : ''}`}
          onClick={() => {
            setFeaturedOnly((v) => !v)
            setPage(1)
          }}
        >
          <Star size={13} />
          <span>Featured</span>
        </button>
      </div>

      {pageItems.length === 0 ? (
        <div className="ohEmpty">No products match your filters.</div>
      ) : (
        <div className="ohTableWrap">
          <table className="ohTable">
            <thead>
              <tr>
                <th>Product</th>
                <th>Category</th>
                <th>Price</th>
                <th>Stock</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {pageItems.map((p) => (
                <tr key={p.sku}>
                  <td>
                    <div className="ohThumbCell">
                      <div className="ohThumb" dangerouslySetInnerHTML={{ __html: productThumbHTML(p) }} />
                      <div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                          <strong>{p.name}</strong>
                          {p.featured && <Star size={13} fill="currentColor" aria-label="Featured" />}
                        </div>
                        <div className="ohSku">
                          {p.sku} · {p.brand || 'OFFHOUR'} · {p.tone}
                        </div>
                      </div>
                    </div>
                  </td>
                  <td>
                    {p.type}
                    {p.subcategory && <div className="ohSku">{p.subcategory}</div>}
                  </td>
                  <td>
                    <strong>{money(p.price)}</strong>
                    {p.mrp > p.price && (
                      <div className="ohSku">
                        <s>{money(p.mrp)}</s> ({p.discount}% off)
                      </div>
                    )}
                  </td>
                  <td>
                    <span className={`ohBadge ${p.totalStock === 0 ? 'red' : p.totalStock <= 10 ? 'amber' : 'green'}`}>
                      {p.totalStock} units
                    </span>
                  </td>
                  <td>
                    <span className={`ohBadge ${p.status === 'published' ? 'green' : p.status === 'draft' ? 'amber' : 'red'}`}>
                      {p.status === 'published' ? 'Published' : p.status === 'draft' ? 'Draft' : 'Archived'}
                    </span>
                  </td>
                  <td>
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                      <button type="button" className="ohBtn sm" onClick={() => onEdit(p)}>
                        <Edit3 size={13} />
                        <span>Edit</span>
                      </button>
                      <button type="button" className="ohBtn sm" onClick={() => setIgProduct(p)} title="Post to Instagram">
                        <Camera size={13} />
                      </button>
                      {p.removed ? (
                        <button type="button" className="ohBtn sm" onClick={() => onRestore(p)}>
                          <RotateCcw size={13} />
                          <span>Restore</span>
                        </button>
                      ) : (
                        <button type="button" className="ohBtn sm danger" onClick={() => (p.isCustom ? onDelete(p) : onArchive(p))}>
                          <Trash2 size={13} />
                          <span>{p.isCustom ? 'Delete' : 'Archive'}</span>
                        </button>
                      )}
                      {p.status === 'published' && !p.removed && (
                        <a
                          className="ohBtn sm"
                          href={`/?product=${encodeURIComponent((p.name || '').toLowerCase().replaceAll(' ', '-'))}`}
                          target="_blank"
                          rel="noreferrer"
                          title="View on storefront"
                        >
                          <ArrowUpRight size={13} />
                        </a>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {totalPages > 1 && (
        <div className="ohPagination">
          <span>
            Showing {(safePage - 1) * PAGE_SIZE + 1}–{Math.min(safePage * PAGE_SIZE, filtered.length)} of {filtered.length}
          </span>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            <button
              type="button"
              className="ohBtn sm"
              disabled={safePage <= 1}
              onClick={() => setPage(safePage - 1)}
            >
              <ChevronLeft size={14} />
              <span>Prev</span>
            </button>
            <span>
              Page {safePage} of {totalPages}
            </span>
            <button
              type="button"
              className="ohBtn sm"
              disabled={safePage >= totalPages}
              onClick={() => setPage(safePage + 1)}
            >
              <span>Next</span>
              <ChevronRight size={14} />
            </button>
          </div>
        </div>
      )}
      {igProduct && <InstagramPostModal product={igProduct} onClose={() => setIgProduct(null)} />}
    </section>
  )
}
