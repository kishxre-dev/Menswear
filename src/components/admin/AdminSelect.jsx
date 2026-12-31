import { Children, useId, useLayoutEffect, useRef, useState } from 'react'
import { Check, ChevronDown } from 'lucide-react'
import './AdminSelect.css'

export default function AdminSelect({ children, value, onChange, required, className = '', style, ...props }) {
  const id = useId()
  const trigger = useRef(null)
  const menu = useRef(null)
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)
  const [invalid, setInvalid] = useState(false)
  const typed = useRef({ text: '', time: 0 })
  const options = Children.toArray(children).filter(child => child.type === "option").map(({ props }) => ({
    value: String(props.value), label: Children.toArray(props.children).join('')
  }))
  const index = options.findIndex(item => item.value === String(value))

  useLayoutEffect(() => {
    if (!open) return
    const panel = menu.current
    function position() {
      const box = trigger.current.getBoundingClientRect()
      const below = innerHeight - box.bottom - 12
      const above = box.top - 12
      const up = below < Math.min(panel.scrollHeight, 280) && above > below
      const width = Math.min(innerWidth - 16, Math.max(box.width, 190))
      Object.assign(panel.style, {
        width: width + 'px', left: Math.max(8, Math.min(box.left, innerWidth - width - 8)) + 'px',
        top: up ? 'auto' : box.bottom + 5 + 'px',
        bottom: up ? innerHeight - box.top + 5 + 'px' : 'auto',
        maxHeight: Math.min(280, Math.max(0, up ? above : below)) + 'px'
      })
    }
    panel.showPopover()
    position()
    window.addEventListener('resize', position)
    window.addEventListener('scroll', position, true)
    return () => {
      panel.hidePopover()
      window.removeEventListener('resize', position)
      window.removeEventListener('scroll', position, true)
    }
  }, [open])

  useLayoutEffect(() => {
    if (open) menu.current.children[active]?.scrollIntoView({ block: 'nearest' })
  }, [active, open])

  function choose(item) {
    setOpen(false)
    setInvalid(required && !item.value)
    trigger.current.focus({ preventScroll: true })
    onChange({ target: { value: item.value } })
  }

  function keyDown(event) {
    const key = event.key
    if (key === 'Tab') return setOpen(false)
    if (key === 'Escape' && open) {
      event.preventDefault()
      event.stopPropagation()
      return setOpen(false)
    }
    if (key === 'Enter' || key === ' ') {
      if (!open) return
      event.preventDefault()
      if (options[active]) choose(options[active])
      return
    }
    let next = open ? active : Math.max(0, index)
    if (key === 'ArrowDown') next = Math.min(options.length - 1, next + 1)
    else if (key === 'ArrowUp') next = Math.max(0, next - 1)
    else if (key === 'Home') next = 0
    else if (key === 'End') next = options.length - 1
    else if (key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey) {
      const time = Date.now()
      const text = (time - typed.current.time < 650 ? typed.current.text : '') + key.toLowerCase()
      typed.current = { text, time }
      next = options.findIndex(item => item.label.toLowerCase().startsWith(text))
      if (next < 0) return
    } else return
    event.preventDefault()
    setActive(next)
    setOpen(true)
  }

  if (typeof HTMLElement === 'undefined' || !HTMLElement.prototype.showPopover) {
    return <select {...props} className={className} style={style} required={required} value={value} onChange={onChange}>{children}</select>
  }

  return <span className="adminSelect" style={style}>
    <button {...props} type="button" className={'adminTrigger ' + className} ref={trigger}
      role="combobox" aria-expanded={open} aria-controls={id} aria-required={required}
      aria-invalid={!!invalid} aria-activedescendant={open ? id + active : undefined}
      disabled={!options.length} onKeyDown={keyDown}
      onClick={() => { setActive(Math.max(index, 0)); setOpen(!open) }}>
      <span>{options[index]?.label ?? options[0]?.label ?? 'No options'}</span>
      <ChevronDown size={16} aria-hidden="true" />
    </button>
    {required && <select hidden required value={value} onChange={onChange} onInvalid={event => {
      event.preventDefault()
      setInvalid(true)
      trigger.current.focus()
    }}>{children}</select>}
    {invalid && <small role="alert">Please select an option.</small>}
    <span ref={menu} popover="auto" id={id} role="listbox" className="adminOptions"
      onToggle={event => { if (event.newState === 'closed') setOpen(false) }}>
      {options.map((item, i) => <span key={item.value} id={id + i} role="option"
        aria-selected={i === index} data-active={active === i}
        onMouseDown={event => event.preventDefault()}
        onClick={event => { event.preventDefault(); choose(item) }}>
        {item.label}{i === index && <Check size={15} aria-hidden="true" />}
      </span>)}
    </span>
  </span>
}
