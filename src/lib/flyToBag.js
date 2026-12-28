import { flatHTML } from '../data/catalog'

export async function flyToBag(items, button) {
  const bag = document.querySelector('.navEnd [aria-label="Bag"]')
  if (!bag?.animate || matchMedia('(prefers-reduced-motion: reduce)').matches) return
  const frame = button.ownerDocument.defaultView.frameElement?.getBoundingClientRect()
  const rect = button.getBoundingClientRect()
  const x = rect.left + rect.width / 2 + (frame?.left || 0)
  const y = rect.top + rect.height / 2 + (frame?.top || 0)
  const destination = bag.getBoundingClientRect()
  const endX = destination.left + destination.width / 2
  const endY = destination.top + destination.height / 2
  if (endY < 0 || endY > innerHeight || !destination.width) return

  document.querySelectorAll('dialog[open]').forEach(dialog => dialog.close())
  const ids = [...new Set(items.map(([id]) => id))]
  await Promise.all(ids.map(async (id, i) => {
    const tile = document.createElement('div')
    tile.innerHTML = flatHTML(id)
    const photo = tile.firstElementChild
    photo.setAttribute('aria-hidden', 'true')
    Object.assign(photo.style, {
      position:'fixed', left:'0', top:'0', width:'68px', height:'68px',
      pointerEvents:'none', zIndex:2147483647, borderRadius:'50%',
      boxShadow:'0 5px 18px #0003', backgroundColor:'#eee', opacity:0,
    })
    document.body.append(photo)
    try {
      const pose = (cx, cy, scale) => 'translate3d(' + (cx-34) + 'px,' + (cy-34) + 'px,0) scale(' + scale + ')'
      const lift = Math.min(100, Math.abs(y-endY) * .25)
      const mid = Math.min(innerWidth-38, (x+endX)/2 + 34)
      await photo.animate([
        {transform:pose(x,y,.4), opacity:0},
        {transform:pose(x,y-40,1), opacity:1, offset:.19},
        {transform:pose(mid,(y+endY)/2-lift,.78), opacity:1, offset:.62},
        {transform:pose(endX,endY,.12), opacity:.35},
      ], {duration:540, delay:i*90, easing:'cubic-bezier(.32,0,.35,1)'}).finished
    } finally {
      photo.remove()
    }
  }))
  await bag.animate([{scale:'1'}, {scale:'1.22'}, {scale:'1'}], {duration:180}).finished
}
