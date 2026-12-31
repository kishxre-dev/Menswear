import { customMetaMap, flatHTML, frontImageUrl } from '../../data/catalog'

export default function AdminThumb({ index, color, imageUrl, className }) {
  const gallery = customMetaMap.get(index)?.colorGalleries?.[color]
  const url = gallery?.find(photo => photo.slot === 'front')?.url || gallery?.[0]?.url || imageUrl || frontImageUrl(index)
  if (url) return <img className={className} src={url} alt="" loading="lazy" />
  return <span className={className} aria-hidden="true" dangerouslySetInnerHTML={{ __html: flatHTML(index) }} />
}
