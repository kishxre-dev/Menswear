import './MemberAuth.css'
import { guestItems, guestKey } from '../data/wishlist'
import { useLayoutEffect, useRef, useState } from 'react'
import { sessionAction } from '../data/catalog'

export default function MemberAuth({ checkout = false }) {
  const [register, setRegister] = useState(false)
  const [identity, setIdentity] = useState('')
  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const [confirm, setConfirm] = useState('')
  const [security, setSecurity] = useState(false)
  const details = register && !security
  const [password, setPassword] = useState('')
  const [showPass, setShowPass] = useState(false)
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  const [pendingMode, setPendingMode] = useState(null)
  const form = useRef(null)
  const previousHeight = useRef(0)

  useLayoutEffect(() => {
    if (!register) return
    const input = form.current.querySelector('input')
    input.focus({preventScroll:true})
    const bounds = input.getBoundingClientRect()
    if (bounds.top < 64 || bounds.bottom > window.innerHeight) {
      input.scrollIntoView({block:'center'})
    }
  }, [register, security])

  // Keep the tabs anchored as the number of fields changes.
  useLayoutEffect(() => {
    const node = form.current
    const from = previousHeight.current
    const to = node.offsetHeight
    previousHeight.current = to
    if (!from || from === to || !node.animate || matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const transition = node.nextElementSibling.animate(
      [{transform: 'translateY(' + (from - to) + 'px)', opacity: 0}, {transform: 'translateY(0)', opacity: 1}],
      {duration: 340, easing: 'cubic-bezier(.22,.75,.2,1)'})
    return () => transition.cancel()
  }, [register, security, error])

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (submitting || pendingMode !== null) return
    if (details) {
      if (!name.trim()) return setError('Enter your full name.')
      setError('')
      setSecurity(true)
      return
    }
    if (register && password !== confirm) return setError('Passwords do not match.')
    setSubmitting(true)
    setError('')
    try {
      const wishlist = guestItems()
      const guestToken = localStorage.ohGuest
      await sessionAction(register ? 'register' : 'login', {
        wishlist,
        ...(register ? { name: name.trim(), phone, email: identity.trim() }
          : /^\d+$/.test(identity.trim()) ? { phone: identity.trim() } : { email: identity.trim() }),
        password,
        claim: Boolean(guestToken),
        token: guestToken,
      })
      if (wishlist.length) localStorage.removeItem(guestKey)
      localStorage.memberChange = crypto.randomUUID()
      if (guestToken) {
        localStorage.ohGuest = crypto.randomUUID()
        delete sessionStorage.ohPlaced
      }
      location.reload()
    } catch (err) {
      setError(err.message)
      setSubmitting(false)
    }
  }

  function switchMode(next) {
    setPendingMode(next === register ? null : next)
  }

  // Start the tab underline immediately, then swap content after the exit.
  useLayoutEffect(() => {
    if (pendingMode === null) return
    const next = pendingMode
    const node = form.current
    if (node.animate && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      const outgoing = [node, node.parentElement.querySelector('.accountTitle')].map(el =>
        el.animate([{opacity: 0, translate: next ? '-12px 0' : '12px 0'}],
          {duration: 125, easing: 'ease-in', fill: 'forwards'}))
      outgoing[0].onfinish = () => commitMode(next)
      return () => outgoing.forEach(animation => {
        animation.onfinish = null
        animation.cancel()
      })
    }
    commitMode(next)
  }, [pendingMode])

  function commitMode(next) {
    setPendingMode(null)
    setRegister(next)
    setSecurity(false)
    setConfirm('')
    if (next && /^\d+$/.test(identity.trim())) {
      setPhone(identity.trim())
      setIdentity('')
    }
    setShowPass(false)
    setPassword('')
    setError('')
  }

  return (
    <main className="ohAccount">
      <div className="accountPanel" data-mode={register ? 'register' : 'login'}>
        {checkout && <p className="checkoutPrompt">Log in or register to continue to checkout.</p>}
        <h1 className="accountTitle" key={String(register)}>{register ? 'Create account' : 'Welcome back'}</h1>
        <div className="accountModes" role="group" aria-label="Account access" data-register={pendingMode ?? register}>
          {['Login', 'Register'].map((label, index) => (
            <button key={label} type="button" disabled={submitting} aria-pressed={register === Boolean(index)}
              onClick={() => switchMode(Boolean(index))}>{label}</button>
          ))}
        </div>
        <form key={register ? "register" : "login"} ref={form} onSubmit={handleSubmit} onChange={() => error && setError('')} aria-label={register ? 'Register' : 'Login'}>
          {sessionStorage.ohPlaced && <p>Sign in to view your order details.</p>}
          {register && (
            <div className="joinProgress" data-final={security} role="progressbar"
              aria-label="Registration" aria-valuemin={0} aria-valuemax={2}
              aria-valuenow={security ? 2 : 1}
              aria-valuetext={security ? 'Step 2 of 2, Password' : 'Step 1 of 2, Your details'}>
              <div className="joinRoll" aria-hidden="true">
                <span>Your details</span>
                <span>Password</span>
              </div>
              <div className="joinCount" aria-hidden="true">
                <div className="joinRoll"><span>01</span><span>02</span></div>
                <span>/</span>02
              </div>
              <div className="joinTrack" />
            </div>
          )}
          <div key={details ? 'details' : register ? 'security' : 'login'}
            className="joinFields" data-final={security}>
          {details && <>
            <label htmlFor="accountName">Full name</label>
            <div className="accountInput">
              <input id="accountName" required autoComplete="name" name="name" maxLength={80}
                placeholder="Enter your full name" value={name} onChange={e => setName(e.target.value)} />
            </div>
            <label htmlFor="accountPhone">Mobile number</label>
            <div className="accountInput">
              <span>+91</span>
              <input id="accountPhone" required type="tel" inputMode="numeric" autoComplete="tel-national"
                name="phone" pattern="[6-9][0-9]{9}" title="Enter a 10-digit Indian mobile number"
                placeholder="10-digit mobile number" value={phone}
                onChange={e => setPhone(e.target.value.replace(/[^0-9]/g, '').replace(/^91(?=.{10}$)/, ''))} />
            </div>
          </>}
          {!security && <>
            <label htmlFor="accountIdentity">{register ? 'Email address' : 'Email or mobile number'}</label>
            <div className="accountInput">
              <input id="accountIdentity" required autoComplete={register ? 'email' : 'username'}
                type={register ? 'email' : 'text'} name="email" maxLength={120}
                pattern={register ? '.+@.+[.].+' : undefined}
                placeholder={register ? 'Enter your email address' : 'Enter email or mobile number'}
                value={identity} onChange={e => setIdentity(e.target.value)} />
            </div>
          </>}
          {!details && <>
          <label htmlFor="accountPass">{register ? 'Create password' : 'Password'}</label>
          <div className="accountInput">
            <input id="accountPass" required name="password" type={showPass ? 'text' : 'password'}
              minLength={8} maxLength={128} autoComplete={register ? 'new-password' : 'current-password'}
              placeholder={register ? 'At least 8 characters' : 'Enter your password'}
              value={password} onChange={e => setPassword(e.target.value)} />
            <button type="button" className="accountReveal" aria-label={showPass ? 'Hide password' : 'Show password'}
              onClick={() => setShowPass(value => !value)}>

              <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
                <path d="M2 12Q12 -3 22 12Q12 27 2 12Z"/><circle cx="12" cy="12" r="3"/>
                {showPass && <path d="M3 3l18 18"/>}
              </svg>
            </button>
          </div>
          {security && <>
            <label htmlFor="accountConfirm">Confirm password</label>
            <div className="accountInput">
              <input id="accountConfirm" required name="confirmPassword" autoComplete="new-password"
                type={showPass ? 'text' : 'password'} maxLength={128} placeholder="Re-enter your password"
                value={confirm} onChange={e => setConfirm(e.target.value)} />
            </div>
          </>}
          </>}
          </div>
          {!register && <details>
            <summary>Forgot password?</summary>
            <p>Check your browser’s saved passwords for OFFHOUR. Online password reset is currently unavailable.</p>
          </details>}
          {security && <div className="passChecks" aria-live="polite">
            <span data-ok={password.length >= 8}>8+ characters</span>
            <span data-ok={Boolean(confirm && confirm === password)}>Passwords match</span>
          </div>}
          {error && <p role="alert">{error}</p>}
          <div className="joinActions">
          {security && <button type="button" disabled={submitting} onClick={() => {
            setSecurity(false)
            setShowPass(false)
            setError('')
          }}>Back</button>}
          <button type="submit" className="accountAction" disabled={submitting}>
            {submitting ? 'Please wait…' : details ? 'Continue' : register ? 'Create account' : 'Log in'}
          </button>
          </div>
        </form>

        <a className="accountGuest" href={checkout ? '?page=cart' : '?page=shop'}>{checkout ? 'Back to bag' : 'Continue as guest'}</a>
      </div>
    </main>
  )
}
