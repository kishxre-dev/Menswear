export default function policyPages(topics) {
  const cancellations = topics.find(topic => topic.id === 'cancellations')
  const returns = topics.find(topic => topic.id === 'returns')

  return [...topics, {
    id: 'cancellation-returns',
    title: 'Cancellation & returns',
    summary: 'Cancellation applies before dispatch. Returns and exchanges are assessed after delivery under the conditions below.',
    updated: returns.updated,
    sections: [
      ['Order cancellations', cancellations.summary],
      ...cancellations.sections,
      ['Returns & exchanges', returns.summary],
      ...returns.sections
    ],
    tables: returns.tables
  }]
}
