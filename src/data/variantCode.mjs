const COLOUR_CODES = {
  black: 'BK',
  coal: 'BK',
  white: 'W',
  ivory: 'IV',
  bone: 'BN',
  grey: 'GY',
  gray: 'GY',
  'heather grey': 'GY',
  'washed grey': 'GY',
  charcoal: 'CH',
  'washed charcoal': 'CH',
  blue: 'B',
  'light blue': 'LB',
  'sky blue': 'SB',
  'slate blue': 'SB',
  'blue stripe': 'B',
  indigo: 'IN',
  navy: 'N',
  green: 'G',
  forest: 'FG',
  olive: 'O',
  'olive green': 'O',
  sage: 'SG',
  red: 'R',
  'red check': 'R',
  terracotta: 'TC',
  beige: 'BG',
  sand: 'SD',
  burgundy: 'BU',
  maroon: 'M',
  wine: 'WN',
  yellow: 'Y',
  mustard: 'MS',
  pink: 'PK',
  purple: 'PR',
  orange: 'OR',
  brown: 'BR',
}

export function colourCode(colour) {
  const clean = String(colour || '').trim().toLowerCase()
  if (!clean) return ''
  if (COLOUR_CODES[clean]) return COLOUR_CODES[clean]
  const first = clean.split(/\s+/)[0]
  if (COLOUR_CODES[first]) return COLOUR_CODES[first]
  const initial = clean[0]?.toUpperCase()
  return initial && /^[A-Z]$/.test(initial) ? initial : ''
}

export function skuWithColour(index, colour) {
  const num = String(Number(index) + 1).padStart(3, '0')
  return 'OH-' + num + colourCode(colour)
}

export function variantCode(baseIndex, colour, used = new Set()) {
  const code = colourCode(colour)
  if (!code) return ''
  const prefix = 'OH-' + String(Number(baseIndex) + 1).padStart(3, '0') + code
  let candidate = prefix
  for (let suffix = 2; used.has(candidate); suffix++) candidate = prefix + suffix
  return candidate
}
