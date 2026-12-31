import { useId, useLayoutEffect, useRef, useState } from 'react'
import { X } from 'lucide-react'

export default function ConfirmDialog({ ref }) {
  const id = useId()
  const dialog = useRef(null)
  const pending = useRef(null)
  const [prompt, setPrompt] = useState(null)

  useLayoutEffect(() => {
    ref.current = options => new Promise(resolve => {
      if (pending.current) return resolve(false)
      pending.current = resolve
      setPrompt(options)
    })
    return () => {
      ref.current = null
      pending.current?.(false)
      pending.current = null
    }
  }, [ref])

  useLayoutEffect(() => {
    if (prompt) {
      dialog.current.showModal()
      dialog.current.querySelector('[data-dismiss]').focus()
    }
  }, [prompt])

  function finish(confirmed) {
    dialog.current.close()
    pending.current?.(confirmed)
    pending.current = null
    setPrompt(null)
  }

  return (
    <dialog ref={dialog} className="ohModal ohConfirm" role="alertdialog"
      aria-labelledby={id} aria-describedby={id + '-text'}
      onCancel={event => { event.preventDefault(); finish(false) }}
      onClick={event => {
        if (event.target !== dialog.current) return
        const box = dialog.current.getBoundingClientRect()
        if (event.clientX < box.left || event.clientX > box.right ||
            event.clientY < box.top || event.clientY > box.bottom) finish(false)
      }}>
      {prompt && <>
        <div className="ohModalHead">
          <h2 id={id}>{prompt.title}</h2>
          <button type="button" aria-label="Close confirmation" onClick={() => finish(false)}><X size={18} /></button>
        </div>
        <p id={id + '-text'}>{prompt.message}</p>
        <div className="ohConfirmActions">
          <button type="button" className="ohBtn" data-dismiss onClick={() => finish(false)}>{prompt.dismiss || 'Go back'}</button>
          <button type="button" className={prompt.danger ? 'ohBtn destructive' : 'ohBtn primary'}
            onClick={() => finish(true)}>{prompt.action}</button>
        </div>
      </>}
    </dialog>
  )
}
