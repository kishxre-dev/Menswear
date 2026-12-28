const { randomBytes, scrypt, timingSafeEqual } = require('node:crypto')
const derive = require('node:util').promisify(scrypt)

module.exports = (db, catalog, audit = () => {}) => {
  const membersCol = db.collection('members')
  const loginsCol = db.collection('logins')
  const favCol = db.collection('favourites')
  const ordersCol = db.collection('orders')
  const attempts = new Map()

  async function identify(req) {
    const sid = (req.headers.cookie || '').match(/(?:^|; *)oh_session=([a-f0-9]{64})(?:;|$)/)?.[1] || ''
    if (!sid) return { sid: '', uid: undefined }
    const row = await loginsCol.findOne({ sid, expires: { $gt: Date.now() } })
    return { sid, uid: row?.uid }
  }

  async function saved(uid) {
    if (!uid) return []
    const rows = await favCol.find({ uid }).toArray()
    return rows.map((x) => x.item)
  }

  async function phone(uid) {
    if (!uid) return ''
    const row = await membersCol.findOne({ uid }, { projection: { phone: 1 } })
    return row?.phone || ''
  }

  async function email(uid) {
    if (!uid) return ''
    const row = await membersCol.findOne({ uid }, { projection: { email: 1 } })
    return row?.email || ''
  }

  async function profile(uid) {
    if (!uid) {
      return { name: '', email: '', phone: '', addresses: [], activeAddress: 0, wallet: { method: 'COD', upi: '' } }
    }
    const row = await membersCol.findOne({ uid }, { projection: { _id: 0, salt: 0, digest: 0 } })
    return {
      name: row?.name || '',
      email: row?.email || '',
      phone: row?.phone || '',
      addresses: Array.isArray(row?.addresses) ? row.addresses : [],
      activeAddress: Number.isInteger(row?.activeAddress) ? row.activeAddress : 0,
      wallet: row?.wallet && typeof row.wallet === 'object' ? { method: row.wallet.method || 'COD', upi: row.wallet.upi || '' } : { method: 'COD', upi: '' },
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
      if (sid) await loginsCol.deleteOne({ sid })
      cookie('', 0)
      if (uid) audit(uid, 'member.logout', 'session')
      return {}
    }

    if (path === '/api/favourite') {
      if (!uid) throw authError('Please sign in again.', 401)
      if (!Number.isInteger(d.item) || !catalog.names[d.item]) throw authError('Unknown product', 400)
      if (d.save) {
        await favCol.updateOne({ uid, item: d.item }, { $setOnInsert: { uid, item: d.item } }, { upsert: true })
      } else {
        await favCol.deleteOne({ uid, item: d.item })
      }
      return saved(uid)
    }

    if (path === '/api/profile') {
      if (!uid) throw authError('Please sign in again.', 401)
      const update = {}
      if (typeof d.name === 'string') update.name = d.name.trim().slice(0, 80)
      if (typeof d.email === 'string') {
        const em = d.email.trim().slice(0, 120)
        if (em && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(em)) throw authError('Enter a valid email address.', 400)
        update.email = em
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
          if (!entry.name || !/^[6-9]\d{9}$/.test(entry.phone) || !entry.address || !entry.city || !entry.state || !/^[1-9]\d{5}$/.test(entry.pin)) {
            throw authError('Check delivery address details.', 400)
          }
          cleanAddrs.push(entry)
        }
        update.addresses = cleanAddrs
      }
      if (Number.isInteger(d.activeAddress) && d.activeAddress >= 0) {
        update.activeAddress = d.activeAddress
      }
      if (d.wallet && typeof d.wallet === 'object') {
        const method = ['COD', 'Online', 'UPI'].includes(d.wallet.method) ? d.wallet.method : 'COD'
        const upi = String(d.wallet.upi || '').trim().slice(0, 80)
        update.wallet = { method, upi }
      }
      if (Object.keys(update).length) {
        await membersCol.updateOne({ uid }, { $set: update })
        audit(uid, 'member.profile_update', Object.keys(update).join(','))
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
      const user = await membersCol.findOne({ uid })
      if (!user) throw authError('Please sign in again.', 401)
      const curDigest = await derive(currentPassword, user.salt, 64, { N: 32768, r: 8, p: 3, maxmem: 67108864 })
      if (!timingSafeEqual(toBuffer(user.digest), curDigest)) {
        audit(uid, 'member.password_change', 'account', 'denied')
        throw authError('Current password is incorrect.', 401)
      }
      const nextSalt = randomBytes(16).toString('hex')
      const nextDigest = await derive(newPassword, nextSalt, 64, { N: 32768, r: 8, p: 3, maxmem: 67108864 })
      await membersCol.updateOne({ uid }, { $set: { salt: nextSalt, digest: nextDigest } })
      audit(uid, 'member.password_change', 'account')
      return { ok: true }
    }

    const { phone: userPhone, password } = d
    if (
      typeof userPhone !== 'string' ||
      !/^([6-9]\d{9})$/.test(userPhone) ||
      typeof password !== 'string' ||
      password.length < 8 ||
      password.length > 128
    ) {
      throw authError('Enter a valid mobile number and a password of 8–128 characters.', 400)
    }

    const now = Date.now()
    for (const [key, val] of attempts) if (val.until < now) attempts.delete(key)
    const rate = attempts.get(userPhone) || { n: 0, until: now + 300000 }
    attempts.set(userPhone, rate)
    if (++rate.n > 8) throw authError('Try again in five minutes.', 429)

    const user = await membersCol.findOne({ phone: userPhone })
    const salt = user?.salt || randomBytes(16).toString('hex')
    const digest = await derive(password, salt, 64, { N: 32768, r: 8, p: 3, maxmem: 67108864 })
    let account = user?.uid

    if (path === '/api/register') {
      account = randomBytes(20).toString('hex')
      try {
        await membersCol.insertOne({ uid: account, phone: userPhone, salt, digest })
      } catch (err) {
        if (err?.code === 11000) throw authError('Number already registered. Log in instead.', 409)
        throw err
      }
      audit(account, 'member.register', userPhone)
    } else if (!user || !timingSafeEqual(toBuffer(user.digest), digest)) {
      audit(userPhone, 'member.login', 'session', 'denied')
      throw authError('Check your mobile number and password.', 401)
    } else {
      audit(account, 'member.login', 'session')
    }

    if (Array.isArray(d.wishlist)) {
      const items = [...new Set(d.wishlist)].filter((item) => Number.isInteger(item) && catalog.names[item])
      if (items.length) {
        await favCol.bulkWrite(
          items.map((item) => ({
            updateOne: {
              filter: { uid: account, item },
              update: { $setOnInsert: { uid: account, item } },
              upsert: true,
            },
          }))
        )
      }
    }

    attempts.delete(userPhone)
    const fresh = randomBytes(32).toString('hex')
    await loginsCol.deleteMany({ $or: [{ sid }, { expires: { $lte: now } }] })
    await loginsCol.insertOne({ sid: fresh, uid: account, expires: now + 604800000 })
    if (d.claim === true && typeof d.token === 'string' && /^[-0-9a-f]{36}$/.test(d.token)) {
      await ordersCol.updateMany({ token: d.token }, { $set: { token: account } })
    }
    cookie(fresh, 604800)
    return { ok: true }
  }

  return { identify, handle, saved, phone, email, profile }
}
