import AdminSelect from './AdminSelect'
import { skuWithColour, variantCode } from '../../data/variantCode.mjs'
import { useState } from 'react'
import { Plus, Star } from 'lucide-react'
import {
  ATTRIBUTE_DEFINITIONS,
  BOTTOM_CATEGORIES,
  CATEGORIES,
  CATEGORY_SUBCATEGORIES,
  getCategoryAttributes,
} from '../../data/categoryConfig'

import './ProductMedia.css'

const guideProducts = {
  Shirts: 'blue-oxford-shirt',
  'T-shirts': 'washed-grey-graphic-tee',
  Hoodies: 'sage-linen-hoodie',
  Sweatshirts: 'sage-linen-hoodie',
  Jackets: 'olive-utility-jacket',
  Jeans: 'navy-pleated-trousers',
  'Cotton Pants': 'navy-pleated-trousers',
  Chinos: 'navy-pleated-trousers',
  Trousers: 'navy-pleated-trousers',
  Cargos: 'black-cargo-joggers-olive',
  Joggers: 'black-cargo-joggers',
  Shorts: 'black-cargo-joggers',
  Vests: 'core-ribbed-vest',
  Underwear: 'core-boxer-briefs',
}

function guideProduct(type, subcategory) {
  if (type === 'Inners') return /vest/i.test(subcategory) ? guideProducts.Vests : guideProducts.Underwear
  if (subcategory === 'Polo T-shirts') return 'mustard-knit-polo'
  if (subcategory === 'Overshirts') return 'indigo-denim-overshirt'
  return guideProducts[type]
}

const shotExamples = {
  model: 'model-1',
  model2: 'model-2',
  model3: 'model-3',
  model4: 'model-4',
  front: 'front',
  back: 'back',
  detail: 'model-4',
}

const imageTypes = 'image/png,image/jpeg,image/webp'

export { CATEGORIES }
export const COLORS = ['Black', 'White', 'Grey', 'Blue', 'Green', 'Red', 'Beige', 'Burgundy', 'Yellow']

export const GALLERY_SLOTS = [
  { key: 'model', label: 'On model' },
  { key: 'model2', label: 'Full length' },
  { key: 'model3', label: 'Model back' },
  { key: 'front', label: 'Front' },
  { key: 'back', label: 'Back' },
  { key: 'detail', label: 'Detail' },
]

export const SIZE_PRESETS = {
  tops: ['S', 'M', 'L', 'XL', 'XXL'],
  waist: ['28', '30', '32', '34', '36'],
  onesize: ['One size'],
}

export const BLANK_IMAGES = {
  ...Object.fromEntries(GALLERY_SLOTS.map(({ key }) => [key, ''])),
  model4: '',
}

export function createBlankProduct() {
  const sizes = [...SIZE_PRESETS.tops]
  return {
    name: '',
    brand: 'OFFHOUR',
    type: 'Shirts',
    subcategory: '',
    tone: '',
    color: 'Black',
    colors: ['Black'],
    cut: 'Regular Fit',
    price: '',
    mrp: '',
    sizePreset: 'tops',
    sizes,
    sizeStock: Object.fromEntries(sizes.map((s) => [s, 10])),
    status: 'published',
    featured: false,
    description: '',
    detailDescription: '',
    manufacturerInfo: {
      genericName: '',
      countryOfOrigin: 'India, Tamilnadu',
      manufacturer: 'OFFHOUR APPAREL STUDIO, CHENNAI, INDIA',
      packer: 'OFFHOUR APPAREL STUDIO, CHENNAI, INDIA',
    },
    fitCare: '',
    attributes: {},
    images: { ...BLANK_IMAGES },
    colorGalleries: { Black: { ...BLANK_IMAGES } },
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
  const [form, setForm] = useState(() => {
    const base = createBlankProduct()
    const mergedAttrs = { ...(initial?.attributes || {}) }
    if (!mergedAttrs.fit && initial?.cut && getCategoryAttributes(initial?.type || base.type).includes('fit')) {
      mergedAttrs.fit = initial.cut
    }
    const savedColors = initial?.colors?.length ? initial.colors : initial?.color ? [initial.color] : ['Black']
    const initColors = savedColors.includes(initial?.color)
      ? [initial.color, ...savedColors.filter(c => c !== initial.color)]
      : savedColors
    const initColorGalleries = {}
    if (initial?.colorGalleries && Object.keys(initial.colorGalleries).length > 0) {
      for (const [col, list] of Object.entries(initial.colorGalleries)) {
        const slots = { ...BLANK_IMAGES }
        if (Array.isArray(list)) {
          for (const g of list) {
            if (g.slot && (g.slot in slots || g.slot === 'model4')) slots[g.slot] = g.url
          }
        }
        initColorGalleries[col] = slots
      }
    } else {
      initColorGalleries[initColors[0]] = { ...BLANK_IMAGES, ...(initial?.images || {}) }
    }
    return {
      ...base,
      ...initial,
      colors: initColors,
      color: initColors[0],
      sizes: initial?.sizes?.length ? initial.sizes : [...SIZE_PRESETS.tops],
      sizeStock: initial?.sizeStock || Object.fromEntries((initial?.sizes || SIZE_PRESETS.tops).map((s) => [s, 10])),
      attributes: mergedAttrs,
      detailDescription: initial?.detailDescription || '',
      manufacturerInfo: {
        genericName: initial?.manufacturerInfo?.genericName || '',
        countryOfOrigin: 'India, Tamilnadu',
        manufacturer: initial?.manufacturerInfo?.manufacturer || 'OFFHOUR APPAREL STUDIO, CHENNAI, INDIA',
        packer: initial?.manufacturerInfo?.packer || 'OFFHOUR APPAREL STUDIO, CHENNAI, INDIA',
      },
      fitCare: initial?.fitCare || '',
      images: { ...BLANK_IMAGES, ...(initial?.images || {}) },
      colorGalleries: initColorGalleries,
      extraImages: initial?.extraImages || [],
    }
  })

  const [newColorText, setNewColorText] = useState('')
  const [imageError, setImageError] = useState('')
  const isEditing = Number.isInteger(initial?.idx)

  const isVariant = products && form.baseIndex != null && form.baseIndex !== ''
  const usedSkus = new Set((products || []).map(p => p.sku))
  const nextAutoIdx = products?.length ? Math.max(0, ...products.map(p => Number(p.idx) || 0)) + 1 : 0
  const skuBaseIdx = isEditing
    ? (initial?.baseIndex != null ? Number(initial.baseIndex) : Number(initial.idx))
    : isVariant
      ? Number(form.baseIndex)
      : nextAutoIdx
  const preview = isEditing
    ? (initial?.sku || '')
    : isVariant
      ? variantCode(form.baseIndex, form.color, usedSkus)
      : skuWithColour(nextAutoIdx, form.color)

  const colorSkuMap = {}
  const localUsed = new Set(usedSkus)
  if (preview) localUsed.add(preview)
  for (const sku of Object.values(initial?.colorSkus || {})) localUsed.add(sku)
  form.colors.forEach((col, idx) => {
    if (isEditing && Object.hasOwn(initial.colorSkus || {}, col)) {
      colorSkuMap[col] = initial.colorSkus[col]
    } else if (idx === 0 && preview && !Object.values(initial?.colorSkus || {}).includes(preview)) {
      colorSkuMap[col] = preview
    } else {
      const code = variantCode(skuBaseIdx, col, localUsed)
      colorSkuMap[col] = code
      if (code) localUsed.add(code)
    }
  })

  const priceNum = Number(form.price) || 0
  const mrpNum = Number(form.mrp) || priceNum
  const discountPct = mrpNum > priceNum && priceNum > 0 ? Math.round(((mrpNum - priceNum) / mrpNum) * 100) : 0

  const guide = guideProduct(form.type, form.subcategory)
  const lowerBody = BOTTOM_CATEGORIES.has(form.type) || guide === guideProducts.Underwear
  const sample = products?.find(product =>
    !product.removed && product.type === form.type && product.idx !== initial?.idx &&
    product.gallery?.length >= 5 && (!product.subcategory || product.subcategory === form.subcategory)
  )
  const categoryOptions = CATEGORIES.includes(form.type) ? CATEGORIES : [form.type, ...CATEGORIES]
  const subcategories = CATEGORY_SUBCATEGORIES[form.type] || []
  const dynamicAttrKeys = getCategoryAttributes(form.type)

  const handleCategoryChange = (nextCategory) => {
    setForm((prev) => {
      const next = {
        ...prev,
        type: nextCategory,
        subcategory: '',
        attributes: {},
      }
      if (!isEditing) {
        const preset = BOTTOM_CATEGORIES.has(nextCategory) ? 'waist' : 'tops'
        const nextSizes = [...SIZE_PRESETS[preset]]
        const nextStock = {}
        nextSizes.forEach((s) => {
          nextStock[s] = 10
        })
        next.sizePreset = preset
        next.sizes = nextSizes
        next.sizeStock = nextStock
      }
      return next
    })
  }

  const setAttr = (key, val) => {
    setForm((prev) => ({
      ...prev,
      attributes: {
        ...prev.attributes,
        [key]: val,
      },
      ...(key === 'fit' ? { cut: val } : {}),
    }))
  }

  const handleDiscountChange = (rawPct) => {
    const pct = Math.max(0, Math.min(95, Number(rawPct) || 0))
    const baseMrp = Number(form.mrp) || Number(form.price) || 0
    if (!baseMrp) return
    const nextPrice = Math.max(1, Math.round(baseMrp * (1 - pct / 100)))
    setForm((prev) => ({ ...prev, mrp: String(baseMrp), price: String(nextPrice) }))
  }

  const availableColorChips = [...new Set([...COLORS, ...form.colors])]

  const selectPrimary = (color) => {
    setForm(prev => ({
      ...prev,
      color,
      colors: [color, ...prev.colors.filter(c => c !== color)],
      images: prev.colorGalleries[color] || { ...BLANK_IMAGES },
    }))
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
      const nextGalleries = { ...prev.colorGalleries }
      for (const col of finalColors) {
        if (!nextGalleries[col]) nextGalleries[col] = { ...BLANK_IMAGES }
      }
      return { ...prev, colors: finalColors, color: finalColors[0], colorGalleries: nextGalleries }
    })
  }

  const handleAddCustomColor = () => {
    const clean = newColorText.trim()
    if (!clean) return
    const formatted = clean.charAt(0).toUpperCase() + clean.slice(1)
    setForm((prev) => {
      const exists = prev.colors.some((x) => x.toLowerCase() === formatted.toLowerCase())
      const nextColors = isVariant ? [formatted] : exists ? prev.colors : [...prev.colors, formatted]
      const nextGalleries = { ...prev.colorGalleries }
      if (!nextGalleries[formatted]) nextGalleries[formatted] = { ...BLANK_IMAGES }
      return { ...prev, colors: nextColors, color: nextColors[0], colorGalleries: nextGalleries }
    })
    setNewColorText('')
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

  const handleColorMultiUpload = async (colorName, files, displaySlots) => {
    if (!files?.length) return
    setImageError('')
    try {
      const encoded = await Promise.all([...files].map(readImageFile))
      setForm((prev) => {
        const currentSlots = { ...(prev.colorGalleries?.[colorName] || BLANK_IMAGES) }
        for (const dataUrl of encoded) {
          const emptySlot = displaySlots.find((s) => !currentSlots[s.key])
          if (emptySlot) currentSlots[emptySlot.key] = dataUrl
        }
        return {
          ...prev,
          colorGalleries: { ...prev.colorGalleries, [colorName]: currentSlots },
          ...(colorName === prev.color ? { images: currentSlots } : {}),
        }
      })
    } catch (err) {
      setImageError(err.message)
      onError?.(err.message)
    }
  }

  const handleColorSlotUpload = async (colorName, slotKey, e) => {
    const file = e.target.files?.[0]
    if (!file) return
    setImageError('')
    try {
      const dataUrl = await readImageFile(file)
      setForm((prev) => {
        const currentSlots = { ...(prev.colorGalleries?.[colorName] || BLANK_IMAGES), [slotKey]: dataUrl }
        return {
          ...prev,
          colorGalleries: { ...prev.colorGalleries, [colorName]: currentSlots },
          ...(colorName === prev.color ? { images: currentSlots } : {}),
        }
      })
    } catch (err) {
      setImageError(err.message)
      onError?.(err.message)
    } finally {
      e.target.value = ''
    }
  }

  const removeColorSlot = (colorName, slotKey) => {
    setForm((prev) => {
      const currentSlots = { ...(prev.colorGalleries?.[colorName] || BLANK_IMAGES), [slotKey]: '' }
      return {
        ...prev,
        colorGalleries: { ...prev.colorGalleries, [colorName]: currentSlots },
        ...(colorName === prev.color ? { images: currentSlots } : {}),
      }
    })
  }

  const handleSubmit = (e) => {
    e.preventDefault()
    const cleanAttributes = {}
    for (const key of dynamicAttrKeys) {
      const val = form.attributes?.[key]
      if (val !== undefined && val !== null && String(val).trim()) {
        cleanAttributes[key] = String(val).trim()
      }
    }
    cleanAttributes.colour = form.color
    const cleanColorGalleries = {}
    for (const col of form.colors) {
      if (form.colorGalleries?.[col]) cleanColorGalleries[col] = form.colorGalleries[col]
    }
    const primaryImages = cleanColorGalleries[form.color] || form.images
    onSubmit({
      ...form,
      tone: form.color,
      colorSkus: colorSkuMap,
      images: primaryImages,
      colorGalleries: cleanColorGalleries,
      cut: cleanAttributes.fit || form.cut || 'Regular Fit',
      attributes: cleanAttributes,
      price: Math.round(Number(form.price)),
      mrp: Math.round(Number(form.mrp || form.price)),
      manufacturerInfo: {
        ...form.manufacturerInfo,
        countryOfOrigin: 'India, Tamilnadu',
      },
      sizeStock: form.sizeStock,
    })
  }

  return (
    <form className="ohFormGrid" onSubmit={handleSubmit}>
      <div className="ohFormSection full">
        <h3>General Information</h3>
      </div>

      <label className="ohFormField">
        Product Name
        <input
          required
          value={form.name}
          onChange={(e) => setForm({ ...form, name: e.target.value })}
          placeholder="e.g. Oxford Dress Shirt"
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
        <AdminSelect value={form.type} onChange={(e) => handleCategoryChange(e.target.value)}>
          {categoryOptions.map((c) => (
            <option key={c} value={c}>{c}</option>
          ))}
        </AdminSelect>
      </label>

      <label className="ohFormField">
        Subcategory
        {subcategories.length > 0 ? (
          <AdminSelect value={form.subcategory || ''} onChange={(e) => setForm({ ...form, subcategory: e.target.value })} required>
            <option value="">Select subcategory</option>
            {subcategories.map((sub) => (
              <option key={sub} value={sub}>{sub}</option>
            ))}
          </AdminSelect>
        ) : (
          <input
            value={form.subcategory || ''}
            onChange={(e) => setForm({ ...form, subcategory: e.target.value })}
            placeholder="Subcategory"
          />
        )}
      </label>

      <label className="ohFormField">
        Product Code (Auto SKU)
        <input
          readOnly
          value={preview || 'Auto-generated on save'}
          style={{ background: '#f5f5f3', fontWeight: 600, letterSpacing: '0.04em' }}
        />
        {form.colors.length > 1 && (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 6 }}>
            {form.colors.map((c) => (
              <span
                key={c}
                style={{
                  fontSize: 11,
                  padding: '2px 8px',
                  
                  background: '#f0f0ee',
                  border: '1px solid var(--rule)',
                  fontWeight: 600,
                }}
              >
                {c}: {colorSkuMap[c] || '—'}
              </span>
            ))}
          </div>
        )}
      </label>

      <label className="ohFormField">
        Publication Status
        <AdminSelect value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>
          <option value="published">Published (Visible on Storefront)</option>
          <option value="draft">Draft (Hidden from Storefront)</option>
          <option value="archived">Archived</option>
        </AdminSelect>
      </label>

      <div className="ohFormField full">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
          <span>Colour Filter Swatches (primary: {form.color})</span>
          <button
            type="button"
            className={`ohBtn sm${form.featured ? ' primary' : ''}`}
            onClick={() => setForm((prev) => ({ ...prev, featured: !prev.featured }))}
          >
            <Star size={14} />
            <span>{form.featured ? 'Featured Product' : 'Mark as Featured'}</span>
          </button>
        </div>
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 6, alignItems: 'center' }}>
          {availableColorChips.map((c) => {
            const active = form.colors.includes(c)
            return (
              <button
                key={c}
                type="button"
                className={`ohBtn sm${active ? ' primary' : ''}`}
                aria-pressed={active}
                onClick={() => toggleColor(c)}
              >
                {c}
              </button>
            )
          })}
          <div style={{ display: 'inline-flex', gap: 6, alignItems: 'center' }}>
            <input
              type="text"
              value={newColorText}
              onChange={(e) => setNewColorText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault()
                  handleAddCustomColor()
                }
              }}
              placeholder="New colour"
              style={{ width: 120, padding: '6px 10px', fontSize: 12 }}
            />
            <button type="button" className="ohBtn sm" onClick={handleAddCustomColor}>
              <Plus size={13} />
              <span>Add</span>
            </button>
          </div>
        </div>
        {form.colors.length > 1 && (
          <label className="ohFormField" style={{ marginTop: 10, maxWidth: 320 }}>
            Primary colour
            <AdminSelect value={form.color} onChange={event => selectPrimary(event.target.value)}>
              {availableColorChips.filter(c => form.colors.includes(c)).map(c => (
                <option key={c} value={c}>{c}</option>
              ))}
            </AdminSelect>
          </label>
        )}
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

      <div className="ohFormSection full">
        <h3>Product Specifications ({form.type})</h3>
      </div>

      {dynamicAttrKeys.map((attrKey) => {
        const def = ATTRIBUTE_DEFINITIONS[attrKey]
        if (!def) return null
        const val = form.attributes?.[attrKey] || ''
        if (def.type === 'select') {
          const hasCustomVal = val && !def.options.includes(val)
          return (
            <label key={`${form.type}-${attrKey}`} className="ohFormField">
              {def.label}
              <AdminSelect value={val} onChange={(e) => setAttr(attrKey, e.target.value)}>
                <option value="">Select {def.label.toLowerCase()}</option>
                {hasCustomVal && <option value={val}>{val}</option>}
                {def.options.map((opt) => (
                  <option key={opt} value={opt}>{opt}</option>
                ))}
              </AdminSelect>
            </label>
          )
        }
        return (
          <label key={`${form.type}-${attrKey}`} className="ohFormField">
            {def.label}
            <input
              type="text"
              value={val}
              onChange={(e) => setAttr(attrKey, e.target.value)}
              placeholder={def.placeholder || `Enter ${def.label.toLowerCase()}`}
            />
          </label>
        )
      })}

      <div className="ohFormSection full">
        <h3>Manufacturer Info &amp; Fit Care</h3>
      </div>

      <label className="ohFormField full">
        Extended Product Description (shown in Description tab)
        <textarea
          value={form.detailDescription || ''}
          onChange={(e) => setForm({ ...form, detailDescription: e.target.value })}
          placeholder="Optional extra description about silhouette, weave, and styling"
        />
      </label>

      <label className="ohFormField full">
        Name and address of the Manufacturer
        <input
          type="text"
          value={form.manufacturerInfo?.manufacturer || ''}
          onChange={(e) =>
            setForm((prev) => ({
              ...prev,
              manufacturerInfo: { ...prev.manufacturerInfo, manufacturer: e.target.value },
            }))
          }
          placeholder="OFFHOUR APPAREL STUDIO, CHENNAI, INDIA"
        />
      </label>

      <label className="ohFormField full">
        Name and address of the Packer
        <input
          type="text"
          value={form.manufacturerInfo?.packer || ''}
          onChange={(e) =>
            setForm((prev) => ({
              ...prev,
              manufacturerInfo: { ...prev.manufacturerInfo, packer: e.target.value },
            }))
          }
          placeholder="OFFHOUR APPAREL STUDIO, CHENNAI, INDIA"
        />
      </label>

      <label className="ohFormField full">
        Fit &amp; Care Instructions
        <textarea
          value={form.fitCare || ''}
          onChange={(e) => setForm({ ...form, fitCare: e.target.value })}
          placeholder="Sizing advice and wash/care instructions (shown in Fit & care section)"
        />
      </label>

      <div className="ohFormSection full">
        <h3>Pricing</h3>
      </div>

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

      <div className="ohFormSection full">
        <h3>Inventory &amp; Sizes</h3>
      </div>

      <div className="ohFormField full">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
          <span>Sizes &amp; Size-wise Stock</span>
          {!isEditing && (
            <AdminSelect
              className="ohSelect"
              aria-label="Size preset" value={form.sizePreset}
              onChange={(e) => handlePresetChange(e.target.value)}
              style={{ width: 'auto' }}
            >
              <option value="tops">Tops / Innerwear (S–XXL)</option>
              <option value="waist">Bottomwear Waist (28–36)</option>
              <option value="onesize">One size</option>
            </AdminSelect>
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

      <div className="ohFormSection full">
        <h3>Product Images ({form.colors.length} {form.colors.length === 1 ? 'Colour' : 'Colours'} × 6 Slots)</h3>
      </div>

      {imageError && (
        <div className="ohToast error full" role="alert" style={{ marginBottom: 4 }}>
          <span>{imageError}</span>
        </div>
      )}

      {form.colors.map((colorName, colorIdx) => {
        const slots = form.colorGalleries?.[colorName] || BLANK_IMAGES
        const displaySlots = slots.model4
          ? [
              ...GALLERY_SLOTS.slice(0, 3),
              { key: 'model4', label: 'Model 4' },
              ...GALLERY_SLOTS.slice(3),
            ].filter(({ key }) => key !== 'detail' || slots.detail)
          : GALLERY_SLOTS
        const filled = displaySlots.filter(({ key }) => slots[key]).length
        const remaining = displaySlots.length - filled
        function upload(files) {
          if (files.length > remaining) {
            setImageError('Only ' + remaining + ' empty slots for ' + colorName + '.')
            return
          }
          handleColorMultiUpload(colorName, files, displaySlots)
        }
        return (
          <section key={colorName} className="full productMedia" aria-label={colorName + ' images'}>
            <div className="mediaHeader">
              <div>
                <strong>{colorName}{colorIdx === 0 && ' · Primary'}</strong>
                <small>{colorSkuMap[colorName]}</small>
              </div>
              <span aria-live="polite">{filled} / {displaySlots.length} images</span>
            </div>
            <div className="mediaWorkspace">
              <label className="mediaDrop"
                onDragOver={event => event.preventDefault()}
                onDrop={event => {
                  event.preventDefault()
                  upload(event.dataTransfer.files)
                }}>
                <span>{remaining ? 'Drop images here' : 'All slots filled'}
                  <small>{remaining ? 'JPG, PNG or WebP · Up to 4 MB each' : 'Select a photo below to replace it'}</small>
                </span>
                {remaining > 0 && <>
                  <b>Browse files</b>
                  <input type="file" multiple accept={imageTypes} aria-label={'Upload multiple ' + colorName + ' images'}
                    onChange={event => {
                      upload([...event.target.files])
                      event.target.value = ''
                    }} />
                </>}
              </label>
              <div className="mediaShots">
                {displaySlots.map(({ key, label }) => {
                  const sampleUrl = sample?.gallery.find(photo => photo.slot === key)?.url
                  const exampleUrl = sampleUrl || (guide && '/products/' + guide + '-' + shotExamples[key] + '.webp')
                  return (
                    <div key={key} className="mediaShot">
                      <label>
                        <span className="shotFrame">
                          {slots[key] ? <img src={slots[key]} alt={colorName + ' ' + label} /> : (
                            <span className={'shotGuide guide-' + key + (lowerBody ? ' lowerBody' : '')} aria-hidden="true"
                              style={{ backgroundImage: exampleUrl ? 'url(' + JSON.stringify(exampleUrl) + ')' : 'none' }}>
                              <span>{exampleUrl ? 'Example' : label}</span>
                            </span>
                          )}
                        </span>
                        <span className="shotName">{label}</span>
                        <span className="shotAction">{slots[key] ? 'Replace' : 'Upload'}</span>
                        <input type="file" accept={imageTypes}
                          aria-label={(slots[key] ? 'Replace ' : 'Upload ') + colorName + ' ' + label}
                          onChange={event => handleColorSlotUpload(colorName, key, event)} />
                      </label>
                      {slots[key] && (
                        <button type="button" aria-label={'Remove ' + colorName + ' ' + label}
                          onClick={() => removeColorSlot(colorName, key)}>
                          Remove
                        </button>
                      )}
                    </div>
                  )
                })}
              </div>
            </div>
          </section>
        )
      })}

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
