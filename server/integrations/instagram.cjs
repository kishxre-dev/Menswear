const GRAPH_BASE = 'https://graph.facebook.com/v21.0'

function getConfig() {
  const userId = (process.env.IG_USER_ID || '').trim()
  const token = (process.env.IG_ACCESS_TOKEN || '').trim()
  const publicUrl = (process.env.PUBLIC_URL || '').trim().replace(/\/+$/, '')
  return {
    userId,
    token,
    publicUrl,
    configured: Boolean(userId && token),
    hasPublicUrl: /^https:\/\//i.test(publicUrl),
  }
}

function toPublicImageUrl(url, publicUrl) {
  const raw = String(url || '').trim()
  if (/^https:\/\//i.test(raw)) return raw
  if (raw.startsWith('/') && /^https:\/\//i.test(publicUrl)) return publicUrl + raw
  throw Error(
    'Instagram requires public HTTPS image URLs. Set PUBLIC_URL=https://... in .env or use HTTPS image URLs.'
  )
}

async function graphPost(path, params) {
  const res = await fetch(`${GRAPH_BASE}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams(params),
    signal: AbortSignal.timeout(20000),
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok || data.error) {
    throw Error(data.error?.message || `Instagram API error (${res.status})`)
  }
  return data
}

async function handleInstagramAdmin(apiPath, data, audit = () => {}) {
  const cfg = getConfig()

  if (apiPath === '/api/admin/instagram/status') {
    return {
      configured: cfg.configured,
      hasPublicUrl: cfg.hasPublicUrl,
    }
  }

  if (apiPath === '/api/admin/instagram/post') {
    if (!cfg.configured) {
      const err = Error('Set IG_USER_ID and IG_ACCESS_TOKEN in server environment variables to publish.')
      err.status = 503
      throw err
    }
    const rawImages = Array.isArray(data.images) ? data.images.filter((u) => typeof u === 'string' && u.trim()) : []
    if (!rawImages.length || rawImages.length > 10) {
      throw Error('Select between 1 and 10 images to post.')
    }
    const caption = String(data.caption || '').trim().slice(0, 2200)
    const imageUrls = rawImages.map((u) => toPublicImageUrl(u, cfg.publicUrl))

    let creationId
    if (imageUrls.length === 1) {
      const single = await graphPost(`/${cfg.userId}/media`, {
        image_url: imageUrls[0],
        caption,
        access_token: cfg.token,
      })
      creationId = single.id
    } else {
      const childIds = []
      for (const imageUrl of imageUrls) {
        const child = await graphPost(`/${cfg.userId}/media`, {
          image_url: imageUrl,
          is_carousel_item: 'true',
          access_token: cfg.token,
        })
        childIds.push(child.id)
      }
      const parent = await graphPost(`/${cfg.userId}/media`, {
        media_type: 'CAROUSEL',
        children: childIds.join(','),
        caption,
        access_token: cfg.token,
      })
      creationId = parent.id
    }

    const published = await graphPost(`/${cfg.userId}/media_publish`, {
      creation_id: creationId,
      access_token: cfg.token,
    })

    audit('admin', 'instagram.post', String(published.id || creationId))
    return {
      ok: true,
      postId: published.id,
      mode: imageUrls.length > 1 ? 'carousel' : 'single',
      slides: imageUrls.length,
    }
  }

  return null
}

module.exports = { handleInstagramAdmin }
