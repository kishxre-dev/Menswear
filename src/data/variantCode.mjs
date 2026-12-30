export function variantCode(baseIndex, colour, used) {
  const initial = colour.trim()[0]?.toUpperCase()
  if (!initial || !/^[A-Z]$/.test(initial)) return ''
  const prefix = 'OH-' + (Number(baseIndex) + 1) + initial
  let code = prefix
  for (let suffix = 2; used.has(code); suffix++) code = prefix + suffix
  return code
}
