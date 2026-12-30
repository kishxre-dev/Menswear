import { flatHTML, link, names, removedProducts } from '../data/catalog'
import './CustomerReviews.css'

const samples = [
  { id: 37, name: 'Arjun', rating: 5, text: 'The burgundy looks even better in daylight. The hood sits well and the pocket fits my phone comfortably.' },
  { id: 27, name: 'Karthik R.', rating: 5, text: 'I wore this open over a white tee on a weekend trip. Loved the texture and the way the collar sits.' },
  { id: 32, name: 'Aditya', rating: 4, text: 'Roomy enough to wear over a sweatshirt. The sleeves run a little long on me, but they look good rolled up.' },
  { id: 36, name: 'Vishal M.', rating: 5, text: 'The sage colour goes really well with my cream trousers. I especially like the relaxed fit around the shoulders.' },
]

export default function CustomerReviews() {
  const reviews = samples.filter(({ id }) => names[id] && !removedProducts.has(id))
  if (!reviews.length) return null
  const average = reviews.reduce((sum, item) => sum + item.rating, 0) / reviews.length

  return (
    <section className="customerReviews" aria-labelledby="reviewsHeading">
      <h2 id="reviewsHeading">What customers say</h2>
      <p className="reviewSummary"><strong>★ {average.toFixed(2)}</strong> · {reviews.length} sample reviews</p>
      <div className="reviewTrack">
        {reviews.map(({ id, name, rating, text }) => (
          <article key={id}>
            <div className="reviewAuthor">
              <div aria-hidden="true" dangerouslySetInnerHTML={{ __html: flatHTML(id) }} />
              <div>
                <div className="reviewStars" role="img" aria-label={rating + ' out of 5 stars'}>
                  {'★'.repeat(rating)}{'☆'.repeat(5 - rating)}
                </div>
                {name}
              </div>
            </div>
            <blockquote>{text}</blockquote>
            <a href={link(id)}><span>{names[id]}</span> <span aria-hidden="true">→</span></a>
          </article>
        ))}
      </div>
    </section>
  )
}
