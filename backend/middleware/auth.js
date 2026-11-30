import jwt from 'jsonwebtoken'
import User from '../models/User.js'

function readToken(req) {
  const [type, token] = (req.headers.authorization || '').split(' ')
  return type === 'Bearer' && token ? token : null
}

// Verifies our own JWT (from /api/auth/login). Returns the payload or null.
function verifyOwn(token) {
  try { return jwt.verify(token, process.env.JWT_SECRET) } catch { return null }
}

// Accepts our own JWT OR an OAuth2 access token from Google (checked with Google's userinfo endpoint).
export default async function auth(req, res, next) {
  const token = readToken(req)
  if (!token) return res.status(401).json({ message: 'Missing token. Use: Authorization: Bearer <token>' })

  const payload = verifyOwn(token)
  if (payload) {
    req.user = { id: payload.id, email: payload.email, provider: 'jwt' }
    return next()
  }

  try {
    const r = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', { headers: { Authorization: `Bearer ${token}` } })
    if (r.ok) {
      const info = await r.json()
      req.user = { email: info.email, provider: 'google' }
      return next()
    }
  } catch { /* network error: fall through to 401 */ }

  return res.status(401).json({ message: 'Invalid or expired token' })
}

// Like auth, but never blocks: guests simply have no req.user (used for checkout).
export async function optionalAuth(req, res, next) {
  const token = readToken(req)
  const payload = token && verifyOwn(token)
  if (payload) req.user = { id: payload.id, email: payload.email, provider: 'jwt' }
  next()
}

// Must be used after auth. The role is read from the DATABASE (not from the token),
// so removing someone's admin rights takes effect immediately.
export async function requireAdmin(req, res, next) {
  try {
    if (!req.user?.id) return res.status(403).json({ message: 'Admin access only' })
    const user = await User.findById(req.user.id).select('role')
    if (!user || user.role !== 'admin') return res.status(403).json({ message: 'Admin access only' })
    next()
  } catch {
    res.status(500).json({ message: 'Server error' })
  }
}
