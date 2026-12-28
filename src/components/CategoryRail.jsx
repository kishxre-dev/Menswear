import { flatHTML } from '../data/catalog'
import './CategoryRail.css'

const categories = [
  ['T-shirts', 2], ['Shirts', 5], ['Bottoms', 8, 'Pants'], ['Hoodies', 0],
  ['Cargos', 7], ['Jackets', 4], ['Jeans', 6], ['Sweatshirts', 1],
]

export default function CategoryRail() {
  return (
    <section className="merchRow categoryRail" aria-labelledby="categoryTitle">
      <h2 id="categoryTitle">Shop by category</h2>
      <div className="categoryTrack">
        {categories.map(([label, id, category = label]) => (
          <a key={label} href={'?page=shop&category=' + encodeURIComponent(category)}>
            <div aria-hidden="true" dangerouslySetInnerHTML={{ __html: flatHTML(id).replace(/url\(\/images\/(pieces|set3)\.webp/g, 'url(/products/cards/$1.webp') }} />
            <span>{label}</span>
          </a>
        ))}
      </div>
    </section>
  )
}

