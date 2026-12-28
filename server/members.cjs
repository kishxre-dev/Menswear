const {randomBytes,scrypt,timingSafeEqual}=require('node:crypto')
const derive=require('node:util').promisify(scrypt)
module.exports=(db,catalog,audit,limitPasswordChange)=>{
 db.exec(`CREATE TABLE IF NOT EXISTS members(uid TEXT PRIMARY KEY,phone TEXT UNIQUE,salt TEXT,digest BLOB);
 CREATE TABLE IF NOT EXISTS logins(sid TEXT PRIMARY KEY,uid TEXT,expires INTEGER);
 CREATE TABLE IF NOT EXISTS favourites(uid TEXT,item INTEGER,PRIMARY KEY(uid,item));`)
 if(!db.prepare('PRAGMA table_info(members)').all().some(column=>column.name==='email')){
   db.exec('ALTER TABLE members ADD COLUMN email TEXT')
 }
 db.exec('CREATE UNIQUE INDEX IF NOT EXISTS members_email ON members(email)')
 const email=uid=>uid?db.prepare('SELECT email FROM members WHERE uid=?').get(uid)?.email||'':''
 const attempts=new Map()
 function identify(req){
 const sid=(req.headers.cookie||'').match(/(?:^|; *)oh_session=([a-f0-9]{64})(?:;|$)/)?.[1]||''
 const uid=db.prepare('SELECT uid FROM logins WHERE sid=? AND expires>?').get(sid,Date.now())?.uid
 return {sid,uid}
 }
 const saved=uid=>uid?db.prepare('SELECT item FROM favourites WHERE uid=?').all(uid).map(x=>x.item):[]
 const phone=uid=>uid?db.prepare('SELECT phone FROM members WHERE uid=?').get(uid)?.phone||'':''
 const authError=(message,status=400)=>{const e=Error(message);e.status=status;return e}
 async function handle(path,d,req,res){
 const {uid,sid}=identify(req)
 const cookie=(value,ttl)=>res.setHeader('Set-Cookie','oh_session='+value+'; HttpOnly; Path=/; SameSite=Lax; Max-Age='+ttl+(process.env.PUBLIC_URL?'; Secure':''))
 if(path==='/api/logout'){
 db.prepare('DELETE FROM logins WHERE sid=?').run(sid)
 cookie('',0);return {}
 }
 if(path==='/api/favourite'){
 if(!uid)throw authError('Please sign in again.',401)
 if(!Number.isInteger(d.item)||!catalog.names[d.item])throw authError('Unknown product',400)
 db.prepare(d.save?'INSERT OR IGNORE INTO favourites VALUES(?,?)':'DELETE FROM favourites WHERE uid=? AND item=?').run(uid,d.item)
 return saved(uid)
 }
 if(path==='/api/change-password'){
 if(!uid)throw authError('Please sign in again.',401)
 limitPasswordChange(uid)
 const {currentPassword,newPassword}=d
 if(typeof currentPassword!=='string'||typeof newPassword!=='string'||newPassword.length<8||newPassword.length>128)throw authError('New password must be 8–128 characters.',400)
 const user=db.prepare('SELECT * FROM members WHERE uid=?').get(uid)
 if(!user)throw authError('Please sign in again.',401)
 const curDigest=await derive(currentPassword,user.salt,64,{N:32768,r:8,p:3,maxmem:67108864})
 if(!timingSafeEqual(user.digest,curDigest))throw authError('Current password is incorrect.',401)
 const nextSalt=randomBytes(16).toString('hex')
 const nextDigest=await derive(newPassword,nextSalt,64,{N:32768,r:8,p:3,maxmem:67108864})
 db.prepare('UPDATE members SET salt=?, digest=? WHERE uid=?').run(nextSalt,nextDigest,uid)
 audit(uid,'member.password.change',uid)
 return {ok:true}
 }
 const {password}=d
 const identifier=typeof d.email==='string'?d.email.trim().toLowerCase():''
 const valid=identifier.length<=254&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(identifier)
 if(!valid||typeof password!=='string'||password.length<8||password.length>128)
   throw authError('Enter a valid email address and a password of 8–128 characters.',400)
 const now=Date.now()
 for(const [key,val] of attempts)if(val.until<now)attempts.delete(key)
 const rate=attempts.get(identifier)||{n:0,until:now+300000}
 attempts.set(identifier,rate)
 if(++rate.n>8)throw authError('Try again in five minutes.',429)
 const user=db.prepare('SELECT * FROM members WHERE email=?').get(identifier)
 const salt=user?.salt||randomBytes(16).toString('hex')
 const digest=await derive(password,salt,64,{N:32768,r:8,p:3,maxmem:67108864})
 let account=user?.uid
 if(path==='/api/register'){
 account=randomBytes(20).toString('hex')
 if(!db.prepare('INSERT OR IGNORE INTO members(uid,email,salt,digest) VALUES(?,?,?,?)').run(account,identifier,salt,digest).changes)throw authError('Email already registered. Log in instead.',409)
 audit(account,'member.register',account)
 }else if(!user||!timingSafeEqual(user.digest,digest))throw authError('Check your login details and password.',401)
 if(Array.isArray(d.wishlist)){
   const add=db.prepare('INSERT OR IGNORE INTO favourites(uid,item) VALUES(?,?)')
   for(const item of new Set(d.wishlist)){
     if(Number.isInteger(item)&&catalog.names[item])add.run(account,item)
   }
 }
 attempts.delete(identifier)
 const fresh=randomBytes(32).toString('hex')
 db.prepare('DELETE FROM logins WHERE sid=? OR expires<=?').run(sid,now)
 db.prepare('INSERT INTO logins VALUES(?,?,?)').run(fresh,account,now+604800000)
 if(d.claim===true&&typeof d.token==='string'&&/^[-0-9a-f]{36}$/.test(d.token))db.prepare('UPDATE orders SET token=? WHERE token=?').run(account,d.token)
 cookie(fresh,604800)
 return {ok:true}
 }
 return {identify,handle,saved,phone,email}
}
