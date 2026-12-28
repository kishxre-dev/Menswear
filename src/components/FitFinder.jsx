import { useRef, useState } from 'react'
import { names, prices, cuts, types, link, money, moodItems, removedProducts } from '../data/catalog'
import './FitFinder.css'

const questions = [
  ['How do you like your clothes to fit?', ['Regular', 'Relaxed', 'Oversized', 'Any fit']],
  ['What’s your style?', ['Casual', 'Streetwear', 'Formal', 'Activewear']],
  ['What’s your budget per piece?', ['Up to ₹1,500', 'Up to ₹2,000', 'Up to ₹2,500', 'Any budget']],
]
const fits = [/classic|tailored|athletic|tapered/i, /relaxed|wide leg|drop shoulder/i, /oversized|baggy|boxy/i]
const limits = [1500, 2000, 2500, Infinity]

function recommend([fit, style, budget]) {
  const category = questions[1][1][style]
  const candidates = []
  names.forEach((name, id) => {
    if (!name || removedProducts.has(id) || name.trim().toLowerCase() === 'demo' ||
        types[id] === 'Accessories' || !(prices[id] <= limits[budget])) return
    const styleMatch = moodItems[category].includes(id)
    const fitMatch = fits[fit]?.test(cuts[id]) ?? true
    if (styleMatch || (fitMatch && fits[fit])) {
      candidates.push({ id, score: Number(styleMatch) * 2 + Number(fitMatch) })
    }
  })
  const sorted = candidates.sort((a, b) => b.score - a.score)
  return sorted.filter(item => item.score === sorted[0].score).slice(0, 4)
}

export default function FitFinder() {
  const [answers, setAnswers] = useState([])
  const heading = useRef(null)
  const step = answers.length
  const question = questions[step]
  const results = question ? [] : recommend(answers)
  function update(next) {
    setAnswers(next)
    requestAnimationFrame(() => heading.current?.focus({ preventScroll: true }))
  }

  return <section id="find-your-fit" className="fitFinder" aria-labelledby="finderTitle">
    <div>
      <h2 id="finderTitle">Find your fit</h2>
      <p>{step ? answers.map((choice, i) => questions[i][1][choice]).join(' · ') : 'Three questions. A shortlist picked for you.'}</p>
    </div>
    <div className="ffQuiz">
      <div className="ffStep">
        <span>{question ? '0' + (step + 1) + ' / 03' : 'Your edit'}</span>
        {step > 0 && <button onClick={() => update(answers.slice(0, -1))}>Back</button>}
      </div>
      <h3 ref={heading} tabIndex={-1}>{question ? question[0] : results.length ? results[0].score === 3 ? 'Your matches' : 'Closest picks within budget' : 'No matches within budget'}</h3>
      {question ? <div className="ffOptions" key={step}>
        {question[1].map((label, index) => <button key={label} onClick={() => update([...answers, index])}>{label}</button>)}
      </div> : <>
        {results.map(({ id }) => <div className="ffResult" key={id}>
          <a href={link(id)}><span>{names[id]}<small>{cuts[id]}</small></span>{money(prices[id])}</a>
          <button aria-label={'Quick view ' + names[id]} onClick={() => window.pick(id)}>+</button>
        </div>)}
        <button className="ffReset" onClick={() => update([])}>Start over</button>
      </>}
    </div>
  </section>
}
