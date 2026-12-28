import React from 'react'
import { createRoot } from 'react-dom/client'
import './styles/base.css'
import { applyDynamicCatalog } from './data/catalog'
import App from './App'
import './styles/typography.css'
import './styles/storefront.css'



async function boot() {
  let member = window.member
  const tasks = [
    window.storeCatalog ? Promise.resolve(applyDynamicCatalog(window.storeCatalog)) : fetch('/api/catalog')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => applyDynamicCatalog(data))
      .catch(() => {}),
  ]
  if (!member) {
    tasks.push(
      fetch('/api/me')
        .then((r) => r.json())
        .then((data) => {
          member = data
        })
        .catch(() => {
          member = { logged: false, saved: [] }
        })
    )
  }
  await Promise.all(tasks)
  window.member = member

  const root = createRoot(document.getElementById('root'))
  root.render(
    <React.StrictMode>
      <App member={member} />
    </React.StrictMode>
  )
}

boot()
