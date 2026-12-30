import { useEffect, useMemo, useState } from 'react'
import { Camera, Check, Copy, Send, X } from 'lucide-react'
import { apiPost, money, productImages } from '../../data/catalog'
import './InstagramPostModal.css'

function collectProductImages(product) {
  const urls = []
  if (Array.isArray(product.gallery) && product.gallery.length) {
    for (const item of product.gallery) {
      if (item?.url && !urls.includes(item.url)) urls.push(item.url)
    }
  }
  const builtIn = productImages[product.idx]
  if (builtIn) {
    for (const url of [...(builtIn.model || []), builtIn.front, builtIn.back]) {
      if (url && !urls.includes(url)) urls.push(url)
    }
  }
  if (product.imageUrl && !urls.includes(product.imageUrl)) {
    urls.unshift(product.imageUrl)
  }
  return urls.slice(0, 10)
}

function buildCaption(product) {
  const slug = String(product.name || '')
    .toLowerCase()
    .trim()
    .replaceAll(' ', '-')
  const tagify = (s) => String(s || '').replace(/[^a-zA-Z0-9]/g, '')
  const sizes = Array.isArray(product.sizes) && product.sizes.length ? product.sizes.join(', ') : 'S–XXL'
  const mrpPart = product.mrp > product.price ? ` (MRP ${money(product.mrp)})` : ''
  const tags = [
    '#OFFHOUR',
    '#MenswearIndia',
    '#StreetwearIndia',
    product.type ? `#${tagify(product.type)}` : '',
    product.tone ? `#${tagify(product.tone)}${tagify(product.type)}` : '',
    '#MinimalMenswear',
    '#IndianFashion',
    '#NewDrop',
  ].filter(Boolean)

  return [
    `${product.name}${product.tone ? ` — ${product.tone}` : ''}.`,
    '',
    product.description || `${product.cut || 'Relaxed fit'} built for everyday wear.`,
    '',
    `• Price: ${money(product.price)}${mrpPart}`,
    `• Sizes: ${sizes}`,
    '• Free delivery across India',
    '',
    `Shop now → link in bio (?product=${slug})`,
    '',
    tags.join(' '),
  ].join('\n')
}

export default function InstagramPostModal({ product, onClose }) {
  const allImages = useMemo(() => collectProductImages(product), [product])
  const [selected, setSelected] = useState(allImages)
  const [caption, setCaption] = useState(() => buildCaption(product))
  const [copied, setCopied] = useState(false)
  const [busy, setBusy] = useState(false)
  const [status, setStatus] = useState(null)
  const [feedback, setFeedback] = useState({ type: '', text: '' })

  useEffect(() => {
    let active = true
    apiPost('admin/instagram/status')
      .then((res) => {
        if (active) setStatus(res)
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [])

  function toggleImage(url) {
    setSelected((prev) => (prev.includes(url) ? prev.filter((u) => u !== url) : [...prev, url]))
  }

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(caption)
      setCopied(true)
      setTimeout(() => setCopied(false), 1800)
    } catch {
      setFeedback({ type: 'err', text: 'Could not copy caption. Select and copy manually.' })
    }
  }

  async function handlePublish() {
    if (!selected.length) {
      setFeedback({ type: 'err', text: 'Select at least 1 image.' })
      return
    }
    setBusy(true)
    setFeedback({ type: '', text: '' })
    try {
      const res = await apiPost('admin/instagram/post', { images: selected, caption })
      setFeedback({
        type: 'ok',
        text: `Published ${res.slides} image${res.slides > 1 ? 's' : ''} as ${res.mode} (Post ID: ${res.postId}).`,
      })
    } catch (err) {
      setFeedback({ type: 'err', text: err.message })
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="igModalBackdrop" role="dialog" aria-modal="true" aria-label="Post to Instagram">
      <div className="igModalCard">
        <div className="igModalHead">
          <div>
            <h3>
              <Camera size={17} /> Post to Instagram
            </h3>
            <small>
              {product.sku} · {product.name} ({selected.length} slide{selected.length === 1 ? '' : 's'} selected)
            </small>
          </div>
          <button type="button" className="ohBtn sm" onClick={onClose} aria-label="Close">
            <X size={15} />
          </button>
        </div>

        {status && (!status.configured || !status.hasPublicUrl) && (
          <div className="igSetupNote">
            {!status.configured
              ? 'To publish directly, add IG_USER_ID and IG_ACCESS_TOKEN in server environment variables.'
              : 'Add PUBLIC_URL=https://... so Instagram Graph API can fetch your product images.'}
          </div>
        )}

        <div className="igSection">
          <div className="igLabelRow">
            <span>Clean images ({selected.length}/{allImages.length})</span>
            <button type="button" className="igTextBtn" onClick={() => setSelected(allImages)}>
              Select all
            </button>
          </div>
          {allImages.length ? (
            <div className="igThumbGrid">
              {allImages.map((url, idx) => {
                const active = selected.includes(url)
                const order = selected.indexOf(url) + 1
                return (
                  <button
                    key={url}
                    type="button"
                    className={`igThumb ${active ? 'isSelected' : ''}`}
                    onClick={() => toggleImage(url)}
                    title={active ? `Slide ${order} (click to remove)` : 'Click to include'}
                  >
                    <img src={url} alt={`${product.name} ${idx + 1}`} />
                    {active && <span className="igSlideNum">{order}</span>}
                  </button>
                )
              })}
            </div>
          ) : (
            <p className="igEmpty">No images uploaded for this product yet.</p>
          )}
        </div>

        <div className="igSection">
          <div className="igLabelRow">
            <label htmlFor="igCaptionBox">Caption (auto-generated template — editable)</label>
            <button type="button" className="igTextBtn" onClick={handleCopy}>
              {copied ? <Check size={13} /> : <Copy size={13} />}
              <span>{copied ? 'Copied' : 'Copy caption'}</span>
            </button>
          </div>
          <textarea
            id="igCaptionBox"
            rows={8}
            maxLength={2200}
            value={caption}
            onChange={(e) => setCaption(e.target.value)}
          />
          <small className="igCharCount">{caption.length} / 2200</small>
        </div>

        {feedback.text && <div className={`igFeedback ${feedback.type}`}>{feedback.text}</div>}

        <div className="igModalFoot">
          <button type="button" className="ohBtn" onClick={onClose}>
            Cancel
          </button>
          <button type="button" className="ohBtn primary" disabled={busy || !selected.length} onClick={handlePublish}>
            <Send size={14} />
            <span>{busy ? 'Publishing…' : selected.length > 1 ? `Publish ${selected.length}-slide carousel` : 'Publish post'}</span>
          </button>
        </div>
      </div>
    </div>
  )
}
