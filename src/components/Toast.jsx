import { useEffect, useRef, useState } from 'react'
import { Package, AlertCircle, X } from 'lucide-react'
import './Toast.css'

export default function Toast({ title, text, type = 'success', onDismiss, duration = 4500 }) {
  const [hovered, setHovered] = useState(false)
  const [focused, setFocused] = useState(false)
  const error = type === 'error'
  const Icon = error ? AlertCircle : Package

  const progress = useRef(null)
  useEffect(() => {
    if (error || hovered || focused || !duration) return
    const timer = setTimeout(onDismiss, duration)
    const line = progress.current
    const animation = line?.animate([{ transform: 'scaleX(1)' }, { transform: 'scaleX(0)' }], { duration, fill: 'forwards' })
    return () => { clearTimeout(timer); animation?.cancel() }
  }, [duration, error, hovered, focused, onDismiss, text])

  return (
    <div className="ohNotice" data-type={type}
      onMouseEnter={() => setHovered(true)} onMouseLeave={() => setHovered(false)}
      onFocus={() => setFocused(true)} onBlur={() => setFocused(false)}>
      <span className="ohNoticeIcon" aria-hidden="true"><Icon size={34} strokeWidth={1.6} /></span>
      <div role={error ? 'alert' : 'status'} aria-atomic="true">
        <span className="noticeLabel">{title || (error ? 'Action failed' : 'Success')}</span>
        <div>{text}</div>
      </div>
      <button type="button" onClick={onDismiss} aria-label="Dismiss message"><X size={17} /></button>
      {!error && duration > 0 && <span ref={progress} className="noticeProgress" aria-hidden="true" />}
    </div>
  )
}
