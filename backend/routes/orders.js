import { Router } from 'express'
import mongoose from 'mongoose'
import Order, { ORDER_STATUSES } from '../models/Order.js'
import Product from '../models/Product.js'
import auth, { optionalAuth, requireAdmin } from '../middleware/auth.js'

const router = Router()

// Same rules as the frontend (src/context/Store.jsx). Prices are ALWAYS recomputed here.
const CODES = { WELCOME10: { pct: 10, min: 0 }, SLEEP20: { pct: 20, min: 100 } }
const DELIVERY = { standard: 6, express: 14 }
const FREE_OVER = 80
const round2 = (n) => Math.round(n * 100) / 100

// Create an order (guests and logged-in users)
router.post('/', optionalAuth, async (req, res) => {
  const reserved = [] // [{ id, qty }] stock already taken, restored if something fails
  try {
    const { items, info = {}, code = '', orderNumber } = req.body || {}
    if (!Array.isArray(items) || !items.length) return res.status(400).json({ message: 'The order has no items' })
    if (!info.name || !info.email || !info.phone || !info.address || !info.city || !info.postal) {
      return res.status(400).json({ message: 'name, email, phone, address, city and postal are required' })
    }
    const method = info.delivery === 'express' ? 'express' : 'standard'

    // Merge duplicate lines per product and validate ids
    const lines = []
    for (const it of items) {
      const qty = Math.floor(Number(it.id && it.qty))
      if (!mongoose.isValidObjectId(it.id) || !(qty >= 1) || qty > 50) return res.status(400).json({ message: 'Invalid item in the order' })
      lines.push({ id: String(it.id), qty, size: String(it.size || ''), color: String(it.color || '') })
    }
    const products = await Product.find({ _id: { $in: [...new Set(lines.map((l) => l.id))] } })
    const byId = Object.fromEntries(products.map((p) => [String(p._id), p]))
    for (const l of lines) if (!byId[l.id]) return res.status(400).json({ message: 'A product in your cart no longer exists' })

    // Take stock atomically (never goes below 0, even with two customers at once)
    for (const l of lines) {
      const ok = await Product.findOneAndUpdate({ _id: l.id, stock: { $gte: l.qty } }, { $inc: { stock: -l.qty } })
      if (!ok) {
        for (const r of reserved) await Product.updateOne({ _id: r.id }, { $inc: { stock: r.qty } })
        return res.status(409).json({ message: `Not enough stock for "${byId[l.id].name}"` })
      }
      reserved.push({ id: l.id, qty: l.qty })
    }

    const subtotal = round2(lines.reduce((n, l) => n + byId[l.id].price * l.qty, 0))
    const promo = CODES[String(code).trim().toUpperCase()]
    const discount = promo && subtotal >= promo.min ? round2((subtotal * promo.pct) / 100) : 0
    const after = subtotal - discount
    const delivery = method === 'standard' && after >= FREE_OVER ? 0 : DELIVERY[method]
    const total = round2(after + delivery)

    const number = /^LM\d{6,12}$/.test(String(orderNumber || '')) ? orderNumber : 'LM' + Date.now().toString().slice(-8)
    const order = await Order.create({
      orderNumber: number,
      user: req.user?.id || null,
      email: String(info.email).toLowerCase(),
      items: lines.map((l) => ({ product: l.id, name: byId[l.id].name, size: l.size, color: l.color, qty: l.qty, price: byId[l.id].price })),
      subtotal, discount, delivery, total,
      code: discount ? String(code).trim().toUpperCase() : '',
      info: {
        name: String(info.name), email: String(info.email), phone: String(info.phone), address: String(info.address),
        city: String(info.city), postal: String(info.postal), delivery: method,
        payment: ['cod', 'bank'].includes(info.payment) ? info.payment : 'cod',
      },
    })
    res.status(201).json(order)
  } catch (err) {
    for (const r of reserved) await Product.updateOne({ _id: r.id }, { $inc: { stock: r.qty } }).catch(() => {})
    if (err.code === 11000) return res.status(409).json({ message: 'Duplicate order number' })
    res.status(err.name === 'ValidationError' ? 400 : 500).json({ message: err.name === 'ValidationError' ? err.message : 'Server error' })
  }
})

// Orders of the logged-in customer
router.get('/mine', auth, async (req, res) => {
  try {
    const query = req.user.id ? { user: req.user.id } : { email: String(req.user.email).toLowerCase() }
    res.json(await Order.find(query).sort({ createdAt: -1 }))
  } catch {
    res.status(500).json({ message: 'Server error' })
  }
})

// ---- Admin ----
router.get('/', auth, requireAdmin, async (req, res) => {
  try {
    const filter = ORDER_STATUSES.includes(req.query.status) ? { status: req.query.status } : {}
    res.json(await Order.find(filter).sort({ createdAt: -1 }).limit(500))
  } catch {
    res.status(500).json({ message: 'Server error' })
  }
})

router.patch('/:id/status', auth, requireAdmin, async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ message: 'Invalid order id' })
    const { status } = req.body || {}
    if (!ORDER_STATUSES.includes(status)) return res.status(400).json({ message: `status must be one of: ${ORDER_STATUSES.join(', ')}` })

    const order = await Order.findById(req.params.id)
    if (!order) return res.status(404).json({ message: 'Order not found' })
    if (order.status === status) return res.json(order)

    // Cancelling puts the items back in stock; un-cancelling takes them again.
    if (status === 'Cancelled') {
      for (const i of order.items) await Product.updateOne({ _id: i.product }, { $inc: { stock: i.qty } })
    } else if (order.status === 'Cancelled') {
      for (const i of order.items) {
        const ok = await Product.findOneAndUpdate({ _id: i.product, stock: { $gte: i.qty } }, { $inc: { stock: -i.qty } })
        if (!ok) return res.status(409).json({ message: `Not enough stock to re-open this order ("${i.name}")` })
      }
    }
    order.status = status
    await order.save()
    res.json(order)
  } catch {
    res.status(500).json({ message: 'Server error' })
  }
})

export default router
