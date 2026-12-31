// Both storefront entry points use the same asynchronous prompts.
(() => {
  let pending
  function show({ title, message, action = 'OK', dismiss, danger = false }) {
    if (pending) return Promise.resolve(false)
    const dialog = document.createElement('dialog')
    dialog.className = 'storePrompt'
    dialog.setAttribute('role', 'alertdialog')
    dialog.setAttribute('aria-labelledby', 'storePromptTitle')
    dialog.setAttribute('aria-describedby', 'storePromptText')
    dialog.innerHTML = '<div class="promptHead"><h2 id="storePromptTitle"></h2>' +
      '<button type="button" aria-label="Close" data-close>×</button></div>' +
      '<p id="storePromptText"></p><div class="promptActions"></div>'
    dialog.querySelector('h2').textContent = title
    dialog.querySelector('p').textContent = message
    function addButton(label, value) {
      const button = document.createElement('button')
      button.type = 'button'
      button.textContent = label
      button.className = value === 'yes' ? (danger ? 'danger' : 'primary') : ''
      button.onclick = () => dialog.close(value)
      dialog.querySelector('.promptActions').append(button)
      return button
    }
    const back = dismiss && addButton(dismiss, 'no')
    const accept = addButton(action, 'yes')
    const target = document.activeElement
    dialog.querySelector('[data-close]').onclick = () => dialog.close('no')
    dialog.onclick = event => {
      if (event.target !== dialog) return
      const rect = dialog.getBoundingClientRect()
      if (event.clientX < rect.left || event.clientX > rect.right ||
          event.clientY < rect.top || event.clientY > rect.bottom) dialog.close('no')
    }
    pending = new Promise(resolve => {
      dialog.onclose = () => {
        dialog.remove()
        pending = null
        if (target?.isConnected) target.focus({ preventScroll: true })
        resolve(dialog.returnValue === 'yes')
      }
      document.body.append(dialog)
      dialog.showModal()
      ;(back || accept).focus()
    })
    return pending
  }

  window.storeDialog = {
    alert: (title, message) => show({ title, message }),
    confirm: options => show({ dismiss: 'Go back', action: 'Confirm', ...options }),
    wishlistError: error => show({
      title: 'Couldn’t update wishlist',
      message: error?.message || 'Please try again in a moment.',
    }),
  }
})()
