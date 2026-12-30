import { groups, types, names, prices, cuts, moodItems, sets, removedProducts, sku, getSizes } from './catalog'

export function recommendations(id, stock) {
  const section = i => groups.Bottomwear.includes(types[i]) ? 'bottom' :
    types[i] === 'Accessories' ? 'accessory' : 'top'
  const mood = Object.values(moodItems).find(ids => ids.includes(id)) || []
  const look = sets.find(ids => ids.includes(id)) || []
  const available = stock && new Set(stock.filter(row => row.qty > 0).map(row => row.sku + ':' + row.size))
  const candidates = names.map((_, i) => i).filter(i =>
    i !== id && names[i] && !removedProducts.has(i) && names[i].trim().toLowerCase() !== 'demo' &&
    (!available || getSizes(i).some(size => available.has(sku(i) + ':' + size))))
  const rank = score => (a, b) => score(b) - score(a) ||
    Math.abs(prices[id] - prices[a]) - Math.abs(prices[id] - prices[b])
  const pairs = candidates.filter(i => section(i) !== section(id))
    .sort(rank(i => 10 * look.includes(i) + 4 * mood.includes(i) + Number(section(i) !== 'accessory')))
    .slice(0, 6)
  const alternatives = candidates.filter(i => !pairs.includes(i))
    .sort(rank(i => 12 * (types[i] === types[id]) + 6 * (section(i) === section(id)) +
      3 * mood.includes(i) + Number(cuts[i] === cuts[id])))
    .slice(0, 12)
  return { pairs, alternatives }
}
