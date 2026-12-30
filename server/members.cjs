const { randomBytes, scrypt, timingSafeEqual } = require('node:crypto')
const derive = require('node:util').promisify(scrypt)

module.exports = (pool, catalog, audit = () => {}) => {
  const attempts = new Map()

  async function identify(req) {
    const sid = (req.headers.cookie || '').match(/(?:^|; *)oh_session=([a-f0-9]{64})(?:;|$)/)?.[1] || ''
    if (!sid) return { sid: '', uid: undefined }
    const { rows } = await pool.query('SELECT uid FROM logins WHERE sid = $1 AND expires > $2', [sid, Date.now()])
    return { sid, uid: rows[0]?.uid }
  }

  async function saved(uid) {
    if (!uid) return []
    const { rows } = await pool.query('SELECT item FROM favourites WHERE uid = $1 ORDER BY item ASC', [uid])
    return rows.map((x) => x.item)
  }

  async function phone(uid) {
    if (!uid) return ''
    const { rows } = await pool.query('SELECT phone FROM members WHERE uid = $1', [uid])
    return rows[0]?.phone || ''
  }

  async function email(uid) {
    if (!uid) return ''
    const { rows } = await pool.query('SELECT email FROM members WHERE uid = $1', [uid])
    return rows[0]?.email || ''
  }

  async function profile(uid) {
    if (!uid) {
      return { name: '', email: '', phone: '', addresses: [], activeAddress: 0, wallet: { method: 'COD', upi: '' } }
    }
    const { rows } = await pool.query(
      'SELECT name, email, phone, addresses, active_address, wallet FROM members WHERE uid = $1',
      [uid]
    )
    const row = rows[0]
    return {
      name: row?.name || '',
      email: row?.email || '',
      phone: row?.phone || '',
      addresses: Array.isArray(row?.addresses) ? row.addresses : [],
      activeAddress: Number.isInteger(row?.active_address) ? row.active_address : 0,
      wallet:
        row?.wallet && typeof row.wallet === 'object'
          ? { method: row.wallet.method || 'COD', upi: row.wallet.upi || '' }
          : { method: 'COD', upi: '' },
    }
  }

  const authError = (message, status = 400) => {
    const e = Error(message)
    e.status = status
    return e
  }

  const toBuffer = (val) => (Buffer.isBuffer(val) ? val : Buffer.from(val.buffer || val))

  async function handle(path, d, req, res) {
    const { uid, sid } = await identify(req)
    const cookie = (value, ttl) =>
      res.setHeader(
        'Set-Cookie',
        'oh_session=' +
          value +
          '; HttpOnly; Path=/; SameSite=Lax; Max-Age=' +
          ttl +
          (process.env.PUBLIC_URL ? '; Secure' : '')
      )

    if (path === '/api/logout') {
      if (sid) await pool.query('DELETE FROM logins WHERE sid = $1', [sid])
      cookie('', 0)
      if (uid) audit(uid, 'member.logout', 'session')
      return {}
    }

    if (path === '/api/favourite') {
      if (!uid) throw authError('Please sign in again.', 401)
      if (!Number.isInteger(d.item) || !catalog.names[d.item]) throw authError('Unknown product', 400)
      if (d.save) {
        await pool.query(
          'INSERT INTO favourites (uid, item) VALUES ($1, $2) ON CONFLICT (uid, item) DO NOTHING',
          [uid, d.item]
        )
      } else {
        await pool.query('DELETE FROM favourites WHERE uid = $1 AND item = $2', [uid, d.item])
      }
      return saved(uid)
    }

    if (path === '/api/profile') {
      if (!uid) throw authError('Please sign in again.', 401)
      const sets = []
      const values = []
      const changed = []
      let idx = 1

      if (typeof d.name === 'string') {
        sets.push(`name = $${idx++}`)
        values.push(d.name.trim().slice(0, 80))
        changed.push('name')
      }
      if (typeof d.email === 'string') {
        const em = d.email.trim().slice(0, 120)
        if (em && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(em)) throw authError('Enter a valid email address.', 400)
        sets.push(`email = $${idx++}`)
        values.push(em)
        changed.push('email')
      }
      if (Array.isArray(d.addresses)) {
        const cleanAddrs = []
        for (const a of d.addresses.slice(0, 10)) {
          if (!a || typeof a !== 'object') continue
          const entry = {
            name: String(a.name || '').trim().slice(0, 120),
            phone: String(a.phone || '').trim().slice(0, 15),
            address: String(a.address || '').trim().slice(0, 300),
            city: String(a.city || '').trim().slice(0, 80),
            state: String(a.state || '').trim().slice(0, 80),
            pin: String(a.pin || '').trim().slice(0, 10),
          }
          if (
            !entry.name ||
            !/^[6-9]\d{9}$/.test(entry.phone) ||
            !entry.address ||
            !entry.city ||
            !entry.state ||
            !/^[1-9]\d{5}$/.test(entry.pin)
          ) {
            throw authError('Check delivery address details.', 400)
          }
          cleanAddrs.push(entry)
        }
        sets.push(`addresses = $${idx++}::jsonb`)
        values.push(JSON.stringify(cleanAddrs))
        changed.push('addresses')
      }
      if (Number.isInteger(d.activeAddress) && d.activeAddress >= 0) {
        sets.push(`active_address = $${idx++}`)
        values.push(d.activeAddress)
        changed.push('activeAddress')
      }
      if (d.wallet && typeof d.wallet === 'object') {
        const method = ['COD', 'Online', 'UPI'].includes(d.wallet.method) ? d.wallet.method : 'COD'
        const upi = String(d.wallet.upi || '').trim().slice(0, 80)
        sets.push(`wallet = $${idx++}::jsonb`)
        values.push(JSON.stringify({ method, upi }))
        changed.push('wallet')
      }
      if (sets.length) {
        values.push(uid)
        await pool.query(`UPDATE members SET ${sets.join(', ')} WHERE uid = $${idx}`, values)
        audit(uid, 'member.profile_update', changed.join(','))
      }
      return profile(uid)
    }

    if (path === '/api/change-password') {
      if (!uid) throw authError('Please sign in again.', 401)
      const { currentPassword, newPassword } = d
      if (
        typeof currentPassword !== 'string' ||
        typeof newPassword !== 'string' ||
        newPassword.length < 8 ||
        newPassword.length > 128
      ) {
        throw authError('New password must be 8–128 characters.', 400)
      }
      const { rows } = await pool.query('SELECT salt, digest FROM members WHERE uid = $1', [uid])
      const user = rows[0]
      if (!user) throw authError('Please sign in again.', 401)
      const curDigest = await derive(currentPassword, user.salt, 64, { N: 32768, r: 8, p: 3, maxmem: 67108864 })
      if (!timingSafeEqual(toBuffer(user.digest), curDigest)) {
        audit(uid, 'member.password_change', 'account', 'denied')
        throw authError('Current password is incorrect.', 401)
      }
      const nextSalt = randomBytes(16).toString('hex')
      const nextDigest = await derive(newPassword, nextSalt, 64, { N: 32768, r: 8, p: 3, maxmem: 67108864 })
      await pool.query('UPDATE members SET salt = $1, digest = $2 WHERE uid = $3', [nextSalt, nextDigest, uid])
      audit(uid, 'member.password_change', 'account')
      return { ok: true }
    }

    const registering = path === '/api/register'
    const { password } = d
    const name = typeof d.name === 'string' ? d.name.trim() : ''
    const email = typeof d.email === 'string' ? d.email.trim().toLowerCase() : ''
    const phone = typeof d.phone === 'string' ? d.phone.trim() : ''
    if (registering && (!name || name.length > 80)) throw authError('Enter your full name.')
    if ((registering || !phone) && (email.length > 120 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))) {
      throw authError('Enter a valid email address.')
    }
    if ((registering || phone) && !/^[6-9]\d{9}$/.test(phone)) throw authError('Enter a valid mobile number.')
    if (typeof password !== 'string' || password.length < 8 || password.length > 128) {
      throw authError('Use a password of 8–128 characters.')
    }
    const identity = phone || email
    const now = Date.now()
    for (const [key, val] of attempts) if (val.until < now) attempts.delete(key)
    const rate = attempts.get(identity) || { n: 0, until: now + 300000 }
    attempts.set(identity, rate)
    if (++rate.n > 8) throw authError('Try again in five minutes.', 429)

    const { rows: userRows } = await pool.query(
      registering ? 'SELECT uid FROM members WHERE phone = $1 OR lower(email) = $2 LIMIT 1'
        : phone ? 'SELECT uid, salt, digest FROM members WHERE phone = $1'
        : 'SELECT uid, salt, digest FROM members WHERE lower(email) = $1 LIMIT 2',
      registering ? [phone, email] : [identity]
    )
    if (registering && userRows.length) throw authError('Email or mobile already registered. Log in instead.', 409)
    // Legacy profiles may share an email. Only their unique phone can identify them.
    const user = userRows.length === 1 ? userRows[0] : null
    const salt = user?.salt || randomBytes(16).toString('hex')
    const digest = await derive(password, salt, 64, { N: 32768, r: 8, p: 3, maxmem: 67108864 })
    let account = user?.uid

    if (path === '/api/register') {
      account = randomBytes(20).toString('hex')
      try {
        await pool.query('INSERT INTO members (uid, phone, name, email, salt, digest) VALUES ($1, $2, $3, $4, $5, $6)', [
          account,
          phone,
          name,
          email,
          salt,
          digest,
        ])
      } catch (err) {
        if (err?.code === '23505') throw authError('Number already registered. Log in instead.', 409)
        throw err
      }
      audit(account, 'member.register', identity)
    } else if (!user || !timingSafeEqual(toBuffer(user.digest), digest)) {
      audit(identity, 'member.login', 'session', 'denied')
      throw authError('Check your login details or try your mobile number.', 401)
    } else {
      audit(account, 'member.login', 'session')
    }

    if (Array.isArray(d.wishlist)) {
      const items = [...new Set(d.wishlist)].filter((item) => Number.isInteger(item) && catalog.names[item])
      if (items.length) {
        await pool.query(
          'INSERT INTO favourites (uid, item) SELECT $1, UNNEST($2::int[]) ON CONFLICT (uid, item) DO NOTHING',
          [account, items]
        )
      }
    }

    attempts.delete(identity)
    const fresh = randomBytes(32).toString('hex')
    await pool.query('DELETE FROM logins WHERE sid = $1 OR expires <= $2', [sid || '', now])
    await pool.query('INSERT INTO logins (sid, uid, expires) VALUES ($1, $2, $3)', [fresh, account, now + 604800000])
    if (d.claim === true && typeof d.token === 'string' && /^[-0-9a-f]{36}$/.test(d.token)) {
      await pool.query('UPDATE orders SET token = $1 WHERE token = $2', [account, d.token])
    }
    cookie(fresh, 604800)
    return { ok: true }
  }

  return { identify, handle, saved, phone, email, profile }
}
