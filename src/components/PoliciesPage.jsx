import { useEffect } from 'react'
import policyPages from '../data/policyPages.mjs'
import topics from '../data/policies.json'
import { ShoppingHelp } from './Footer'
import './PoliciesPage.css'

const pages = policyPages(topics)
const index = '/?page=policies'
const groups = {
  help: ['refunds', 'shipping', 'cancellation-returns', 'faq'],
  consumer: ['cancellation-returns', 'terms', 'security', 'privacy']
}
const faq = { id: 'faq', title: 'FAQ', summary: 'Shopping, sizing, outfits and order tracking.' }
const link = (topic, group) => index + '&policy=' + topic.id + (group ? '&section=' + group : '')

function PolicyTable({ rows }) {
  const [columns, ...entries] = rows
  return (
    <table className="policyTable">
      <thead>
        <tr>{columns.map(column => <th key={column} scope="col">{column}</th>)}</tr>
      </thead>
      <tbody>
        {entries.map(([label, description]) => (
          <tr key={label}>
            <th scope="row">{label}</th>
            <td>{description}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

export default function PoliciesPage() {
  const params = new URLSearchParams(location.search)
  const id = params.get('policy')
  const section = params.get('section')
  const group = section === 'help' || section === 'consumer' ? section :
    id && groups.help.includes(id) && id !== 'cancellation-returns' ? 'help' :
    id && groups.consumer.includes(id) ? 'consumer' : null
  const label = group === 'help' ? 'Help' : group === 'consumer' ? 'Consumer Policy' : 'All policies'
  const parent = group ? index + '&section=' + group : index
  const topic = id === 'faq' ? faq : pages.find(page => page.id === id)
  const entries = group ? groups[group].map(key => key === 'faq' ? faq : pages.find(page => page.id === key)) : topics
  const topicIdx = entries.indexOf(topic)
  const prevTopic = topicIdx > 0 ? entries[topicIdx - 1] : null
  const nextTopic = topicIdx >= 0 ? entries[topicIdx + 1] : null
  const title = topic?.title || label

  useEffect(() => {
    const previous = pages.find((t) => '#' + t.id === location.hash)
    if (!id && previous) location.replace(link(previous))
    document.title = title + ' | OFFHOUR'
  }, [id, title])

  return (
    <main className={topic ? "consumerPage policyDocument" : "consumerPage"}>
      <nav aria-label="Breadcrumb">
        <a href="/">Home</a>
        <span>/</span>
        {topic ? (
          <>
            <a href={parent}>{label}</a>
            <span>/</span>
            <strong>{topic.title}</strong>
          </>
        ) : (
          <strong>{label}</strong>
        )}
      </nav>

      {topic && <a className="policyBack" href={parent}>← Back to {label}</a>}
      <div className="policyHero">
        <h1>{title}</h1>
        {topic ? (
          <>
            <p className="policySummary">{topic.summary}</p>

          </>
        ) : (
          <p className="policySummary">
            {group === 'help' ? 'Find payment, delivery and order support.' : 'Review the terms and policies that apply to your purchase.'}
          </p>
        )}
      </div>

      <div className={topic ? "policyLayout" : "policyLayout policyIndex"}>


        <article>
          {topic === faq ? <ShoppingHelp /> : topic ? (
            <>
              {topic.sections.map(([heading, ...paragraphs]) => (
                <section key={heading}>
                  <h2>{heading}</h2>
                  {paragraphs.map(paragraph => <p key={paragraph}>{paragraph}</p>)}
                  {topic.tables?.[heading] && <PolicyTable rows={topic.tables[heading]} />}
                </section>
              ))}

              <small className="policyMeta">Last updated {topic.updated}</small>
              {topicIdx >= 0 && <div className="policyPager">
                <div>
                  {prevTopic && (
                    <a href={link(prevTopic, group)}>
                      <small>Previous</small>
                      <span>{prevTopic.title}</span>
                    </a>
                  )}
                </div>
                <div className="pagerRight">
                  {nextTopic && (
                    <a href={link(nextTopic, group)}>
                      <small>Next</small>
                      <span>{nextTopic.title}</span>
                    </a>
                  )}
                </div>
              </div>}
            </>
          ) : (
            <div className="policyGrid">
              {entries.map((t) => (
                <a key={t.id} className="policyCard" href={link(t, group)}>
                  <h2>{t.title}</h2>
                  <p>{t.summary}</p>
                  <span>{t === faq ? "View FAQ" : "Read policy"}</span>
                </a>
              ))}
            </div>
          )}

        </article>
      </div>
    </main>
  )
}
