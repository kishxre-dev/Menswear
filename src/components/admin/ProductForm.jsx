import { variantCode } from '../../data/variantCode.mjs'
import { useState } from 'react'
import { Star, Upload, X } from 'lucide-react'

export const CATEGORIES = [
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
  'Inners',
]

export const COLORS = ['Black', 'White', 'Grey', 'Blue', 'Green', 'Red', 'Beige', 'Burgundy', 'Yellow']

export const SLEEVE_OPTIONS = [
  'Half sleeve',
  'Full sleeve',
  'Elbow sleeve',
  'Three-quarter sleeve',
  'Roll-up sleeve',
  'Sleeveless',
]

export const FABRIC_OPTIONS = [
  '100% Cotton',
  'Linen',
  'Cotton Linen',
  'Oxford Cotton',
  'Corduroy',
  'Denim',
  'Heavyweight Fleece',
  'French Terry',
  'Twill',
  'Knitted Cotton',
  'Poly-Cotton Blend',
]

export const COLLAR_OPTIONS = [
  'Camp collar',
  'Spread collar',
  'Button-down collar',
  'Cuban collar',
  'Mandarin / Band collar',
  'Crew neck',
  'Polo collar',
  'Hooded',
  'Zip neck',
  'No collar',
]

export const GALLERY_SLOTS = [
  { key: 'model', label: 'On model' },
  { key: 'model2', label: 'Full length' },
  { key: 'model3', label: 'Model back' },
  { key: 'model4', label: 'Seated pose' },
  { key: 'front', label: 'Front' },
  { key: 'back', label: 'Back' },
  { key: 'detail', label: 'Detail' },
]

export const SIZE_PRESETS = {
  tops: ['S', 'M', 'L', 'XL', 'XXL'],
  waist: ['28', '30', '32', '34', '36'],
  onesize: ['One size'],
}

export const BLANK_IMAGES = Object.fromEntries(GALLERY_SLOTS.map(({ key }) => [key, '']))

export function createBlankProduct() {
  const sizes = [...SIZE_PRESETS.tops]
  return {
    name: '',
    brand: 'OFFHOUR',
    type: 'Shirts',
    subcategory: '',
    sleeve: '',
    fabric: '',
    collar: '',
    tone: '',
    color: 'Black',
    colors: ['Black'],
    cut: 'Relaxed fit',
    price: '',
    mrp: '',
    sizePreset: 'tops',
    sizes,
    sizeStock: Object.fromEntries(sizes.map((s) => [s, 10])),
    status: 'published',
    featured: false,
    description: '',
    images: { ...BLANK_IMAGES },
    extraImages: [],
  }
}

function readImageFile(file) {
  return new Promise((resolve, reject) => {
    const isImage = file.type.startsWith('image/') || /\.(png|jpe?g|webp)$/i.test(file.name || '')
    if (!isImage) {
      reject(Error('Select PNG, JPG, or WebP images only.'))
      return
    }
    if (file.size > 4 * 1024 * 1024) {
      reject(Error(`"${file.name}" exceeds the 4 MB limit.`))
      return
    }
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = () => reject(Error(`Could not read "${file.name}".`))
    reader.readAsDataURL(file)
  })
}

export default function ProductForm({ products, initial, submitLabel, saving, onSubmit, onCancel, onError }) {
  const [form, setForm] = useState(() => ({
    ...createBlankProduct(),
    ...initial,
    colors: initial?.colors?.length ? initial.colors : initial?.color ? [initial.color] : ['Black'],
    sizes: initial?.sizes?.length ? initial.sizes : [...SIZE_PRESETS.tops],
    sizeStock: initial?.sizeStock || Object.fromEntries((initial?.sizes || SIZE_PRESETS.tops).map((s) => [s, 10])),
    images: { ...BLANK_IMAGES, ...(initial?.images || {}) },
    extraImages: initial?.extraImages || [],
  }))

  const isVariant = products && form.baseIndex != null && form.baseIndex !== ''
  const preview = isVariant
    ? variantCode(form.baseIndex, form.color, new Set(products.map(p => p.sku)))
    : ''

  const priceNum = Number(form.price) || 0
  const mrpNum = Number(form.mrp) || priceNum
  const discountPct = mrpNum > priceNum && priceNum > 0 ? Math.round(((mrpNum - priceNum) / mrpNum) * 100) : 0

  const handleDiscountChange = (rawPct) => {
    const pct = Math.max(0, Math.min(95, Number(rawPct) || 0))
    const baseMrp = Number(form.mrp) || Number(form.price) || 0
    if (!baseMrp) return
    const nextPrice = Math.max(1, Math.round(baseMrp * (1 - pct / 100)))
    setForm((prev) => ({ ...prev, mrp: String(baseMrp), price: String(nextPrice) }))
  }

  const toggleColor = (c) => {
    if (isVariant) {
      setForm(prev => ({ ...prev, colors: [c], color: c }))
      return
    }
    setForm((prev) => {
      const exists = prev.colors.includes(c)
      const next = exists ? prev.colors.filter((x) => x !== c) : [...prev.colors, c]
      const finalColors = next.length ? next : [c]
      return { ...prev, colors: finalColors, color: finalColors[0] }
    })
  }

  const handlePresetChange = (preset) => {
    const nextSizes = [...(SIZE_PRESETS[preset] || SIZE_PRESETS.tops)]
    setForm((prev) => {
      const nextStock = {}
      nextSizes.forEach((s) => {
        nextStock[s] = prev.sizeStock?.[s] ?? 10
      })
      return { ...prev, sizePreset: preset, sizes: nextSizes, sizeStock: nextStock }
    })
  }

  const [imageError, setImageError] = useState('')

  const handleMultiUpload = async (e) => {
    const files = e.target.files
    if (!files?.length) return
    setImageError('')
    try {
      const encoded = await Promise.all([...files].map(readImageFile))
      setForm((prev) => {
        const nextImages = { ...prev.images }
        const extras = [...(prev.extraImages || [])]
        for (const dataUrl of encoded) {
          const emptySlot = GALLERY_SLOTS.find((s) => !nextImages[s.key])
          if (emptySlot) nextImages[emptySlot.key] = dataUrl
          else extras.push(dataUrl)
        }
        return { ...prev, images: nextImages, extraImages: extras }
      })
    } catch (err) {
      setImageError(err.message)
      onError?.(err.message)
    } finally {
      e.target.value = ''
    }
  }

  const handleSlotUpload = async (slotKey, e) => {
    const file = e.target.files?.[0]
    if (!file) return
    setImageError('')
    try {
      const dataUrl = await readImageFile(file)
      setForm((prev) => ({ ...prev, images: { ...prev.images, [slotKey]: dataUrl } }))
    } catch (err) {
      setImageError(err.message)
      onError?.(err.message)
    } finally {
      e.target.value = ''
    }
  }

  const handleSubmit = (e) => {
    e.preventDefault()
    onSubmit({
      ...form,
      price: Math.round(Number(form.price)),
      mrp: Math.round(Number(form.mrp || form.price)),
      sizeStock: form.sizeStock,
    })
  }

  return (
    <form className="ohFormGrid" onSubmit={handleSubmit}>
      {products && (
        <label className="ohFormField full">
          Colour variant of
          <select value={form.baseIndex ?? ''} onChange={event => {
            const value = event.target.value
            const base = products.find(p => String(p.idx) === value)
            setForm(prev => base ? {
              ...prev, baseIndex: base.idx, type: base.type, brand: base.brand,
              cut: base.cut, price: base.price, mrp: base.mrp, sizes: base.sizes,
              colors: [prev.color],
            } : { ...prev, baseIndex: '' })
          }}>
            <option value="">New standalone product</option>
            {products.filter(p => !p.removed && p.baseIndex == null).map(p => (
              <option key={p.idx} value={p.idx}>{p.sku} — {p.name}</option>
            ))}
          </select>
        </label>
      )}
      <label className="ohFormField">
        Product Name
        <input
          required
          value={form.name}
          onChange={(e) => setForm({ ...form, name: e.target.value })}
          placeholder="e.g. Linen Camp Shirt"
        />
      </label>

      <label className="ohFormField">
        Brand
        <input
          required
          value={form.brand}
          onChange={(e) => setForm({ ...form, brand: e.target.value })}
          placeholder="OFFHOUR"
        />
      </label>

      <label className="ohFormField">
        Category
        <select disabled={isVariant} value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })}>
          {CATEGORIES.map((c) => (
            <option key={c} value={c}>{c}</option>
          ))}
        </select>
      </label>

      <label className="ohFormField">
        Subcategory
        <input
          value={form.subcategory}
          onChange={(e) => setForm({ ...form, subcategory: e.target.value })}
          placeholder="e.g. Overshirts, Graphic Tees, Slim"
        />
      </label>

      <label className="ohFormField">
        Sleeve
        <select value={form.sleeve || ''} onChange={(e) => setForm({ ...form, sleeve: e.target.value })}>
          <option value="">Select sleeve (optional)</option>
          {SLEEVE_OPTIONS.map((s) => (
            <option key={s} value={s}>{s}</option>
          ))}
        </select>
      </label>

      <label className="ohFormField">
        Fabric
        <input
          type="text"
          list="oh-fabric-options"
          value={form.fabric || ''}
          onChange={(e) => setForm({ ...form, fabric: e.target.value })}
          placeholder="Select or type fabric (e.g. 100% Cotton)"
        />
        <datalist id="oh-fabric-options">
          {FABRIC_OPTIONS.map((f) => (
            <option key={f} value={f} />
          ))}
        </datalist>
      </label>

      <label className="ohFormField">
        Collar
        <input
          type="text"
          list="oh-collar-options"
          value={form.collar || ''}
          onChange={(e) => setForm({ ...form, collar: e.target.value })}
          placeholder="Select or type collar (e.g. Camp collar)"
        />
        <datalist id="oh-collar-options">
          {COLLAR_OPTIONS.map((c) => (
            <option key={c} value={c} />
          ))}
        </datalist>
      </label>

      <label className="ohFormField">
        Selling Price (INR)
        <input
          type="number"
          min="1"
          required
          value={form.price}
          onChange={(e) => setForm({ ...form, price: e.target.value })}
        />
      </label>

      <div className="ohFormField">
        <span>Original Price / MRP &amp; Discount</span>
        <div style={{ display: 'flex', gap: 8 }}>
          <input
            type="number"
            min="1"
            value={form.mrp}
            onChange={(e) => setForm({ ...form, mrp: e.target.value })}
            placeholder="MRP (INR)"
            aria-label="Original price"
          />
          <input
            type="number"
            min="0"
            max="95"
            value={discountPct}
            onChange={(e) => handleDiscountChange(e.target.value)}
            style={{ width: 92 }}
            aria-label="Discount percentage"
            title="Discount %"
          />
          <span style={{ alignSelf: 'center', fontSize: 12, color: 'var(--ink-soft)', whiteSpace: 'nowrap' }}>% off</span>
        </div>
      </div>

      <label className="ohFormField">
        Colour Tone
        <input
          required
          value={form.tone}
          onChange={(e) => setForm({ ...form, tone: e.target.value })}
          placeholder="e.g. Olive green"
        />
      </label>

      <label className="ohFormField">
        Fit / Cut
        <input
          value={form.cut}
          onChange={(e) => setForm({ ...form, cut: e.target.value })}
          placeholder="e.g. Relaxed fit"
        />
      </label>

      <div className="ohFormField full">
        <span>{isVariant ? 'Variant colour' : 'Available Colours'} (primary: {form.color})</span>
        {isVariant && <strong aria-live="polite">Product code: {preview}</strong>}
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 4 }}>
          {COLORS.map((c) => {
            const active = form.colors.includes(c)
            return (
              <button
                key={c}
                type="button"
                className={`ohBtn sm${active ? ' primary' : ''}`}
                onClick={() => toggleColor(c)}
              >
                {c}
              </button>
            )
          })}
        </div>
      </div>

      <div className="ohFormField full">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
          <span>Sizes &amp; Size-wise Stock</span>
          {!initial?.idx && (
            <select
              className="ohSelect"
              value={form.sizePreset}
              onChange={(e) => handlePresetChange(e.target.value)}
              style={{ width: 'auto' }}
            >
              <option value="tops">Tops (S–XXL)</option>
              <option value="waist">Waist (28–36)</option>
              <option value="onesize">One size</option>
            </select>
          )}
        </div>
        <div className="ohStockGrid">
          {form.sizes.map((sz) => (
            <div key={sz} className="ohStockCell">
              <strong>Size {sz}</strong>
              <input
                type="number"
                min="0"
                value={form.sizeStock?.[sz] ?? 10}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    sizeStock: { ...prev.sizeStock, [sz]: Math.max(0, Number(e.target.value)) },
                  }))
                }
              />
            </div>
          ))}
        </div>
      </div>

      <label className="ohFormField">
        Publication Status
        <select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>
          <option value="published">Published (Visible on Storefront)</option>
          <option value="draft">Draft (Hidden from Storefront)</option>
          <option value="archived">Archived</option>
        </select>
      </label>

      <div className="ohFormField" style={{ justifyContent: 'flex-end' }}>
        <span>Storefront Highlight</span>
        <button
          type="button"
          className={`ohBtn sm${form.featured ? ' primary' : ''}`}
          onClick={() => setForm((prev) => ({ ...prev, featured: !prev.featured }))}
          style={{ width: 'fit-content', marginTop: 4 }}
        >
          <Star size={14} />
          <span>{form.featured ? 'Featured Product' : 'Mark as Featured'}</span>
        </button>
      </div>

      <label className="ohFormField full">
        Description
        <textarea
          required
          value={form.description}
          onChange={(e) => setForm({ ...form, description: e.target.value })}
          placeholder="Fabric weight, fit details, and styling notes"
        />
      </label>

      <div className="ohFormField full">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
          <span>Product Images (PNG, JPG, WebP · max 4 MB each)</span>
          <label className="ohBtn sm" style={{ cursor: 'pointer' }}>
            <Upload size={14} />
            <span>Upload multiple images</span>
            <input
              type="file"
              multiple
              accept="image/png,image/jpeg,image/webp"
              style={{ display: 'none' }}
              onChange={handleMultiUpload}
            />
          </label>
        </div>

        {imageError && (
          <div className="ohToast error" role="alert" style={{ marginTop: 8, marginBottom: 4 }}>
            <span>{imageError}</span>
          </div>
        )}

        <div className="ohUploadGrid" style={{ marginTop: 8 }}>
          {GALLERY_SLOTS.map(({ key, label }) => (
            <div key={key} className="ohUploadSlot">
              <div className="ohUploadPreview">
                {form.images[key] ? (
                  <>
                    <img src={form.images[key]} alt={label} />
                    <button
                      type="button"
                      aria-label={`Remove ${label}`}
                      onClick={() => setForm((prev) => ({ ...prev, images: { ...prev.images, [key]: '' } }))}
                      style={{
                        position: 'absolute',
                        top: 4,
                        right: 4,
                        width: 22,
                        height: 22,
                        borderRadius: '50%',
                        background: 'rgba(17,17,17,0.8)',
                        color: '#fff',
                        display: 'grid',
                        placeItems: 'center',
                        zIndex: 2,
                      }}
                    >
                      <X size={12} />
                    </button>
                  </>
                ) : (
                  <span>{label}</span>
                )}
              </div>
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={(e) => handleSlotUpload(key, e)}
              />
            </div>
          ))}
        </div>
      </div>

      <div className="full" style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 6 }}>
        <button type="button" className="ohBtn" onClick={onCancel}>
          Cancel
        </button>
        <button type="submit" className="ohBtn primary" disabled={saving}>
          {saving ? 'Saving…' : submitLabel}
        </button>
      </div>
    </form>
  )
}
