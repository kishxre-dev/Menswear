import { useEffect, useRef, useState } from 'react'
import { names, tones, flatHTML, prices, money, apiPost, writeCart, readCart } from '../data/catalog'
import './Payment.css'

export function PaymentReturn({ onCartChange }) {
  const [order, setOrder] = useState(null)
  const [message, setMessage] = useState('')
  const [retry, setRetry] = useState(0)
  const updateCart = useRef(onCartChange)
  updateCart.current = onCartChange
  useEffect(() => {
    const params = new URLSearchParams(location.search)
    if (params.get('paymentReturn') !== '1') return
    let active = true
    setMessage('')
    apiPost('payment-return', {
      id: params.get('razorpay_payment_link_reference_id'),
      linkId: params.get('razorpay_payment_link_id'),
      paymentId: params.get('razorpay_payment_id'),
      status: params.get('razorpay_payment_link_status'),
      signature: params.get('razorpay_signature'),
    }).then(result => {
      if (!active) return
      if (!result.paid) {
        setMessage('Payment has not been confirmed yet.')
        return
      }
      history.replaceState(history.state, '', '?page=checkout')
      setOrder(result)
      if (JSON.stringify(readCart()) === JSON.stringify(result.lines)) {
        writeCart([])
        updateCart.current([])
      }
    }).catch(() => {
      if (active) setMessage('Unable to verify payment. Check your order before paying again.')
    })
    return () => { active = false }
  }, [retry])
  if (!order) return <p role="status">{message || 'Checking payment status…'} {message && <button onClick={() => setRetry(value => value + 1)}>Check again</button>}</p>
  return <Receipt order={order} />
}

function Receipt({ order, demo = false }) {
  const heading = useRef(null)
  const [tracking, setTracking] = useState(false)
  useEffect(() => {
    window.scrollTo(0, 0)
    heading.current.focus({ preventScroll: true })
  }, [])
  const customer = order.customer
  const placed = new Date(order.date)
  const delivery = new Date(placed)
  for (let days = 0; days < 5;) {
    delivery.setDate(delivery.getDate() + 1)
    if (delivery.getDay() !== 0 && delivery.getDay() !== 6) days++
  }
  const count = order.lines.length
  return (
    <section className="ohReceipt" aria-labelledby="confirmedTitle">
      <div className="ohTick" aria-hidden="true">
        <svg width="34" height="34" viewBox="0 0 34 34" fill="none">
          <path d="M5 18 L13 26 L29 8" pathLength="1" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </div>
      <h2 id="confirmedTitle" ref={heading} tabIndex={-1}>Order confirmed</h2>
      <p>{demo ? 'Demo checkout complete. No order was placed or payment taken.' : 'Thank you for your order. Your payment was received.'}</p>
      <div className="receiptDate">Order <b>#{order.id.slice(0,8).toUpperCase()}</b> · {placed.toLocaleDateString('en-GB', {day:'numeric',month:'short',year:'numeric'})}</div>
      <div className="receiptDelivery">
        <div className="receiptPin">
          <svg width="31" height="38" viewBox="0 0 32 40" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
            <path d="M16 38S2 23 2 15a14 14 0 1 1 28 0c0 8-14 23-14 23Z"/><circle cx="16" cy="15" r="5"/>
          </svg>
        </div>
        <div className="receiptEta"><small>Delivery</small>Arriving by {delivery.toLocaleDateString('en-GB',{weekday:'short',day:'numeric',month:'short'})}</div>
        <div className="receiptAddress">
          <small>Deliver to</small>
          <b>{customer.name}</b>
          {customer.address}<br/>{customer.city}, {customer.state} — {customer.pin}<br/>
          +91 ••••• •••••
        </div>
        <div className="receiptTruck">
          <small>Estimated delivery</small>
          <svg width="36" height="29" viewBox="0 0 36 29" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
            <path d="M5 22H2V3h20v19H11m11-14h7l5 7v7h-3m-6 0h-3m0-7h12"/><circle cx="8" cy="22" r="3"/><circle cx="28" cy="22" r="3"/>
          </svg>
          <span>Within 3–5 working days</span>
        </div>
      </div>
      <div className="receiptTotal">
        <small>Order total</small><strong>{money(order.total)}</strong>
        <span>{count} {count === 1 ? 'item' : 'items'} · {demo ? 'Demo' : 'Paid'}</span><span>Inclusive of all taxes</span>
      </div>
      {demo ? <button className="receiptTrack" aria-expanded={tracking} onClick={() => setTracking(!tracking)}>Track order →</button>
        : <a className="receiptTrack" href="?page=orders">Track order →</a>}
      {tracking && <p role="status">Demo order · Shipment tracking starts after dispatch.</p>}
      <a className="receiptContinue" href="?page=shop">Continue shopping</a>
      <div className="receiptHelp">Need help? <a href="/#shoppingHelp">Shopping FAQ</a></div>
    </section>
  )
}

function DemoPayment({ amount, onComplete }) {
  const [stage, setStage] = useState('idle')
  const processing = useRef(null)
  const reset = () => setStage('idle')
  useEffect(() => {
    if (stage !== 'processing') return
    processing.current.showModal()
    const timer = setTimeout(onComplete, 2400)
    return () => clearTimeout(timer)
  }, [stage, onComplete])

  return <>
    <button className="ohBlack" disabled={stage !== 'idle'} onClick={() => setStage('processing')}>Pay {money(amount)}</button>
    <small>Demo checkout · No money will be charged.</small>
    {stage === 'processing' && <dialog ref={processing} className="ohConfirmation" onCancel={reset} aria-label="Demo payment">
      <div className="ohLoader" aria-hidden="true" />
      <h2 role="status">Processing payment…</h2>
      <p>Demo UPI payment · {money(amount)}</p>
      <button className="ohLink" onClick={reset}>Cancel</button>
    </dialog>}

  </>
}

export default function Payment({address, quote, cart, change, navigate, step, unavailable}) {
  const [receipt, setReceipt] = useState(null)
  if (receipt) return <Receipt demo order={receipt} />
  const items = new Map()
  for (const [i,size] of cart) {
    const key = i + ':' + size
    if (!items.has(key)) items.set(key,{i,size,qty:0})
    items.get(key).qty++
  }
  const total = money(quote.total)
  return (<div className="ohPay">
    <div className="ohTop">
      <div role="group" aria-label="Checkout progress" style={{ '--position': step - 1 }}>
        <span className="ohRail" aria-hidden="true" />
        <span className="ohCursor" aria-hidden="true" />
        {['Address', 'Summary', 'Payment'].map((label, index) => {
          const number = index + 1
          const done = number < step
          return (
            <button key={label} type="button" className="ohStep"
              disabled={!done} aria-current={number === step ? 'step' : undefined}
              aria-label={label + (done ? ', completed' : '')}
              onClick={() => navigate(number)}>
              <span className="ohNode" aria-hidden="true">
                {done ? <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
                  <path d="M3 8l3.3 3.4L13 4.8" stroke="currentColor" strokeWidth="1.7"
                    strokeLinecap="round" strokeLinejoin="round" pathLength="1" />
                </svg> : number}
              </span>
              <span>{label}</span>
            </button>
          )
        })}
      </div>
    </div>
    <div className="ohColumns">
      <section key={step}>
        <div className="ohLine"><h2>Deliver to</h2><button className="ohLink" onClick={change}>{address ? "Change" : "Add address"}</button></div>
        {address ? <address><strong>{address.name}</strong><br/>{address.address}<br/>{address.city}, {address.state} {address.pin}<br/>India<br/>+91 {address.phone}</address> : <address>Add your delivery address to continue.</address>}
        {step === 2 && <>
          <h2>Delivery</h2>
          <div className="ohLine ohShipping">Standard delivery <strong>Free</strong></div>
        </>}
        {unavailable.length > 0 ? <p role="alert">Update the quantity in your bag for {unavailable.join(', ')}.</p>
          : step < 3 ? <button className="ohBlack" onClick={() => navigate(step + 1)}>
            {!address ? 'Add delivery address' : step === 1 ? 'Continue to summary' : 'Continue to payment'}
          </button> : <>
        <h2>Payment method</h2>
        <label><input type="radio" checked readOnly /> <span>UPI<small>Pay via your preferred UPI app</small></span><em>UPI</em></label>
        <DemoPayment amount={quote.total} onComplete={() => setReceipt({
          id: 'DEMO-001', date: new Date(), total: quote.total, customer: address, lines: cart,
        })} />
        </>}
      </section>
      <aside>
        <h2>Order summary</h2>
        {[...items].map(([key,{i,size,qty}]) => <div className="ohItem" key={key}>
          <div dangerouslySetInnerHTML={{__html:flatHTML(i)}}/>
          <div>{names[i]}<small>{tones[i]} / {size}<br/>Qty {qty}</small></div>
          <span>{money(prices[i]*qty)}</span>
        </div>)}
        <div className="ohBill">
          <div className="ohLine">Subtotal <span>{money(quote.total+quote.savings)}</span></div>
          <div className="ohLine">Discount <span>− {money(quote.savings)}</span></div>
          <div className="ohLine">Delivery <span>Free</span></div>
        </div>
        <div className="ohLine">Total <strong>{total}</strong></div>
        {quote.savings > 0 && <small>You save {money(quote.savings)} on this order</small>}
      </aside>
    </div>
    <div className="ohBottom"><a href="?page=cart">Edit bag</a></div>
  </div>)
}
