import AdminSelect from './AdminSelect'
import { useRef, useState } from 'react'
import { Edit3, Eye, EyeOff, Plus, RotateCcw, Trash2, Upload, X } from 'lucide-react'
import { outfitImage } from '../../data/catalog'

function outfitThumbStyle(outfit, listIdx) {
  if (outfit.imageUrl) {
    return {
      backgroundImage: `url('${outfit.imageUrl}')`,
      backgroundPosition: 'center top',
      backgroundSize: 'cover',
      backgroundRepeat: 'no-repeat',
    }
  }
  const fallback = outfitImage(listIdx)
  return {
    backgroundImage: `url('${fallback.file}')`,
    backgroundPosition: `${fallback.position}% top`,
    backgroundSize: '300% auto',
    backgroundRepeat: 'no-repeat',
  }
}

function readImage(file) {
  return new Promise((resolve, reject) => {
    const ok = file.type.startsWith('image/') || /\.(png|jpe?g|webp)$/i.test(file.name || '')
    if (!ok) return reject(Error('Select PNG, JPG, or WebP images only.'))
    if (file.size > 4 * 1024 * 1024) return reject(Error('Image must be under 4 MB.'))
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = () => reject(Error('Could not read image.'))
    reader.readAsDataURL(file)
  })
}

export default function OutfitManager({ outfits = [], products = [], onSave, onAdd, onDelete, onError }) {
  const modalRef = useRef(null)
  const [editing, setEditing] = useState(null)
  const [saving, setSaving] = useState(false)

  const activeProducts = products.filter((p) => !p.removed)
  const productName = (idx) => products.find((p) => p.idx === idx)?.name || `Item #${idx}`

  const openAdd = () => {
    const firstTop = activeProducts[0]?.idx ?? 0
    const firstBottom = activeProducts.find((p) => p.idx >= 6)?.idx ?? activeProducts[1]?.idx ?? 6
    setEditing({
      isNew: true,
      title: '',
      topIdx: firstTop,
      bottomIdx: firstBottom,
      imageData: '',
      imageUrl: '',
      published: true,
      resetImage: false,
    })
    modalRef.current?.showModal()
  }

  const openEdit = (o) => {
    setEditing({
      isNew: false,
      idx: o.idx,
      title: o.title,
      topIdx: o.items?.[0] ?? 0,
      bottomIdx: o.items?.[1] ?? 6,
      imageData: '',
      imageUrl: o.imageUrl || '',
      published: o.published !== false,
      resetImage: false,
    })
    modalRef.current?.showModal()
  }

  const handleFile = async (e) => {
    const file = e.target.files?.[0]
    if (!file) return
    try {
      const dataUrl = await readImage(file)
      setEditing((prev) => ({ ...prev, imageData: dataUrl, resetImage: false }))
    } catch (err) {
      onError?.(err.message)
    } finally {
      e.target.value = ''
    }
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (!editing) return
    setSaving(true)
    try {
      const payload = {
        idx: editing.idx,
        title: editing.title,
        items: [Number(editing.topIdx), Number(editing.bottomIdx)],
        published: editing.published,
        ...(editing.imageData ? { imageData: editing.imageData } : {}),
        ...(editing.resetImage ? { resetImage: true } : {}),
      }
      if (editing.isNew) await onAdd(payload)
      else await onSave(payload)
      modalRef.current?.close()
      setEditing(null)
    } catch (err) {
      onError?.(err.message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <section className="ohPanel">
      <div className="ohPanelHead">
        <h2>Runway Outfits &amp; Model Slides ({outfits.length})</h2>
        <button type="button" className="ohBtn sm primary" onClick={openAdd}>
          <Plus size={14} />
          <span>Add outfit</span>
        </button>
      </div>

      <div className="ohTableWrap">
        <table className="ohTable">
          <thead>
            <tr>
              <th>Model Slide</th>
              <th>Look Title</th>
              <th>Paired Pieces</th>
              <th>Status</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {outfits.map((o, listIdx) => (
              <tr key={o.idx}>
                <td>
                  <div className="ohThumb" style={outfitThumbStyle(o, listIdx)} />
                </td>
                <td>
                  <strong>{o.title}</strong>
                  <div className="ohSku">Look {String(listIdx + 1).padStart(2, '0')} · {o.imageUrl ? 'Custom slide' : 'Default slide'}</div>
                </td>
                <td>
                  <div>{productName(o.items?.[0])}</div>
                  <div className="ohSku">+ {productName(o.items?.[1])}</div>
                </td>
                <td>
                  <span className={`ohBadge ${o.published ? 'green' : 'amber'}`}>
                    {o.published ? 'Published' : 'Hidden'}
                  </span>
                </td>
                <td>
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                    <button type="button" className="ohBtn sm" onClick={() => openEdit(o)}>
                      <Edit3 size={13} />
                      <span>Edit</span>
                    </button>
                    <button
                      type="button"
                      className="ohBtn sm"
                      onClick={() => onSave({ idx: o.idx, published: !o.published })}
                      title={o.published ? 'Hide from Outfits' : 'Publish to Outfits'}
                    >
                      {o.published ? <EyeOff size={13} /> : <Eye size={13} />}
                    </button>
                    {o.isCustom && (
                      <button type="button" className="ohBtn sm danger" onClick={() => onDelete(o)}>
                        <Trash2 size={13} />
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <dialog ref={modalRef} className="ohModal" onClose={() => setEditing(null)}>
        {editing && (
          <form onSubmit={handleSubmit}>
            <div className="ohModalHead">
              <h2>{editing.isNew ? 'Add Outfit Look' : `Edit "${editing.title}"`}</h2>
              <button type="button" className="ohBtn sm" onClick={() => modalRef.current?.close()}>
                <X size={15} />
              </button>
            </div>

            <div className="ohFormGrid">
              <label className="ohFormField full">
                Look Title
                <input
                  required
                  value={editing.title}
                  onChange={(e) => setEditing({ ...editing, title: e.target.value })}
                  placeholder="e.g. Night Shift"
                />
              </label>

              <label className="ohFormField">
                Top Piece
                <AdminSelect value={editing.topIdx} onChange={(e) => setEditing({ ...editing, topIdx: Number(e.target.value) })}>
                  {activeProducts.map((p) => (
                    <option key={p.idx} value={p.idx}>{p.name} ({p.sku})</option>
                  ))}
                </AdminSelect>
              </label>

              <label className="ohFormField">
                Bottom Piece
                <AdminSelect value={editing.bottomIdx} onChange={(e) => setEditing({ ...editing, bottomIdx: Number(e.target.value) })}>
                  {activeProducts.map((p) => (
                    <option key={p.idx} value={p.idx}>{p.name} ({p.sku})</option>
                  ))}
                </AdminSelect>
              </label>

              <div className="ohFormField full">
                <span>Model Slide Image (PNG, JPG, WebP · max 4 MB)</span>
                <div style={{ display: 'flex', gap: 14, alignItems: 'center', marginTop: 6, flexWrap: 'wrap' }}>
                  <div className="ohUploadPreview" style={{ width: 96, flexShrink: 0 }}>
                    {editing.imageData || (editing.imageUrl && !editing.resetImage) ? (
                      <img src={editing.imageData || editing.imageUrl} alt="Model slide preview" />
                    ) : (
                      <span>Default slide</span>
                    )}
                  </div>
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    <label className="ohBtn sm" style={{ cursor: 'pointer' }}>
                      <Upload size={14} />
                      <span>Upload model photo</span>
                      <input type="file" accept="image/png,image/jpeg,image/webp" style={{ display: 'none' }} onChange={handleFile} />
                    </label>
                    {!editing.isNew && (editing.imageData || editing.imageUrl) && (
                      <button
                        type="button"
                        className="ohBtn sm"
                        onClick={() => setEditing((prev) => ({ ...prev, imageData: '', imageUrl: '', resetImage: true }))}
                      >
                        <RotateCcw size={13} />
                        <span>Reset to default</span>
                      </button>
                    )}
                  </div>
                </div>
              </div>

              <label className="ohFormField">
                Visibility
                <AdminSelect
                  value={editing.published ? 'published' : 'hidden'}
                  onChange={(e) => setEditing({ ...editing, published: e.target.value === 'published' })}
                >
                  <option value="published">Published on Outfits</option>
                  <option value="hidden">Hidden</option>
                </AdminSelect>
              </label>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 18 }}>
              <button type="button" className="ohBtn" onClick={() => modalRef.current?.close()}>Cancel</button>
              <button type="submit" className="ohBtn primary" disabled={saving}>
                {saving ? 'Saving…' : editing.isNew ? 'Add Outfit' : 'Save Changes'}
              </button>
            </div>
          </form>
        )}
      </dialog>
    </section>
  )
}
