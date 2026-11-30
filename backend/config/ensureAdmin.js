import bcrypt from 'bcryptjs'
import User from '../models/User.js'

// Creates (or promotes) the first admin from ADMIN_EMAIL / ADMIN_PASSWORD / ADMIN_NAME in .env.
// Safe to run on every start: an existing admin's password is NOT overwritten.
export default async function ensureAdmin() {
  const email = (process.env.ADMIN_EMAIL || '').trim().toLowerCase()
  const password = process.env.ADMIN_PASSWORD || ''
  if (!email || !password) {
    console.log('No ADMIN_EMAIL / ADMIN_PASSWORD in .env: no admin account was created.')
    return
  }
  if (password.length < 8) {
    console.log('ADMIN_PASSWORD must have at least 8 characters (the login form needs 8). Admin not created.')
    return
  }
  const existing = await User.findOne({ email })
  if (existing) {
    if (existing.role !== 'admin') {
      existing.role = 'admin'
      await existing.save()
      console.log(`Existing user ${email} is now an admin.`)
    }
    return
  }
  await User.create({
    name: (process.env.ADMIN_NAME || 'Admin').trim(),
    email,
    passwordHash: await bcrypt.hash(password, 10),
    role: 'admin',
  })
  console.log(`Admin account created: ${email}`)
}
