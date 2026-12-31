const trackingPrefixes = {
  Delhivery: 'https://www.delhivery.com/track/package/',
  'Blue Dart': 'https://www.bluedart.com/tracking?trackFor=0&trackNo=',
  Ekart: 'https://ekartlogistics.com/ekartlogistics-web/shipmenttrack/',
  Xpressbees: 'https://www.xpressbees.com/track?isawb=Yes&trackid=',
  DHL: 'https://www.dhl.com/in-en/home/tracking.html?submit=1&tracking-id=',
  FedEx: 'https://www.fedex.com/fedextrack/?trknbr=',
  UPS: 'https://www.ups.com/track?loc=en_IN&tracknum=',
}

export const couriers = Object.keys(trackingPrefixes)

export function courierLink(courier, trackingId) {
  const normalize = value => value.toLowerCase().replace(/\s+/g, '')
  const carrier = couriers.find(name => normalize(name) === normalize(courier || ''))
  const id = trackingId?.trim()
  if (!carrier || !id || id === '.' || id === '..') return ''
  return trackingPrefixes[carrier] + encodeURIComponent(id)
}
