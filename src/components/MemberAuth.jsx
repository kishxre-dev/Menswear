import './MemberAuth.css'
import { guestItems, guestKey } from '../data/wishlist'
import { useState } from 'react'
import { sessionAction } from '../data/catalog'

export default function MemberAuth({ checkout = false }) {
  const [register, setRegister] = useState(false)
  const [identity, setIdentity] = useState('')
  const [password, setPassword] = useState('')
  const [showPass, setShowPass] = useState(false)
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  const handleSubmit = async (e) => {
    e.preventDefault()
    setSubmitting(true)
    setError('')
    try {
      const wishlist = guestItems()
      const guestToken = localStorage.ohGuest
      await sessionAction(register ? 'register' : 'login', {
        wishlist,
        email: identity.trim(),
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
    if (next === register) return
    setRegister(next)
    setShowPass(false)
    setPassword('')
    setError('')
  }

  return (
    <main className="ohAccount">
      <div className="accountPanel">
        {checkout && <p className="checkoutPrompt">Log in or register to continue to checkout.</p>}
        <div className="accountModes" role="group" aria-label="Account access" data-register={register}>
          {['Login', 'Register'].map((label, index) => (
            <button key={label} type="button" disabled={submitting} aria-pressed={register === Boolean(index)}
              onClick={() => switchMode(Boolean(index))}>{label}</button>
          ))}
        </div>
        <form onSubmit={handleSubmit} aria-label={register ? 'Register' : 'Login'}>
          {sessionStorage.ohPlaced && <p>Sign in to view your order details.</p>}
          <label htmlFor="accountIdentity">Email address</label>
          <div className="accountInput">
            <input id="accountIdentity" required autoComplete="username"
              type="email" name="email" maxLength={254} placeholder="Enter your email address"
              value={identity} onChange={e => setIdentity(e.target.value)} />
          </div>
          <label htmlFor="accountPass">{register ? 'Create password' : 'Password'}</label>
          <div className="accountInput">
            <input id="accountPass" required name="password" type={showPass ? 'text' : 'password'}
              minLength={8} maxLength={128} autoComplete={register ? 'new-password' : 'current-password'}
              placeholder={register ? 'At least 8 characters' : 'Enter your password'}
              value={password} onChange={e => setPassword(e.target.value)} />
            <button type="button" className="accountReveal" aria-label={showPass ? 'Hide password' : 'Show password'}
              onClick={() => setShowPass(value => !value)}>
              {showPass ? 'Hide' : 'Show'}
              <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
                <path d="M2 12Q12 -3 22 12Q12 27 2 12Z"/><circle cx="12" cy="12" r="3"/>
                {showPass && <path d="M3 3l18 18"/>}
              </svg>
            </button>
          </div>
          {!register && <details>
            <summary>Forgot password?</summary>
            <p>Check your browser’s saved passwords for OFFHOUR. Online password reset is currently unavailable.</p>
          </details>}
          {error && <p role="alert">{error}</p>}
          <button className="accountAction" disabled={submitting}>
            {submitting ? 'Please wait…' : register ? 'Create account' : 'Log in'}
          </button>
        </form>
        <div className="accountOr">or</div>
        <a className="accountGuest" href={checkout ? '?page=cart' : '?page=shop'}>{checkout ? 'Back to bag' : 'Continue as guest'} <span aria-hidden="true">→</span></a>
      </div>
    </main>
  )
}
