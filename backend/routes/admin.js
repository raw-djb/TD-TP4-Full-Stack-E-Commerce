import { Router } from 'express'
import mongoose from 'mongoose'
import User from '../models/User.js'
import Order from '../models/Order.js'
import Product from '../models/Product.js'
import auth, { requireAdmin } from '../middleware/auth.js'

const router = Router()
router.use(auth, requireAdmin)

// Dashboard numbers
router.get('/stats', async (req, res) => {
  try {
    const LOW_STOCK = 5
    const since = new Date(); since.setHours(0, 0, 0, 0); since.setDate(since.getDate() - 6)
    const notCancelled = { status: { $ne: 'Cancelled' } }

    const [users, products, orders, revenueAgg, byStatus, top, daily, lowStock, recent] = await Promise.all([
      User.countDocuments(),
      Product.countDocuments(),
      Order.countDocuments(),
      Order.aggregate([{ $match: notCancelled }, { $group: { _id: null, revenue: { $sum: '$total' } } }]),
      Order.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]),
      Order.aggregate([
        { $match: notCancelled }, { $unwind: '$items' },
        { $group: { _id: '$items.name', qty: { $sum: '$items.qty' }, revenue: { $sum: { $multiply: ['$items.qty', '$items.price'] } } } },
        { $sort: { qty: -1 } }, { $limit: 5 },
      ]),
      Order.aggregate([
        { $match: { ...notCancelled, createdAt: { $gte: since } } },
        { $group: { _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } }, total: { $sum: '$total' }, orders: { $sum: 1 } } },
      ]),
      Product.find({ stock: { $lte: LOW_STOCK } }).sort({ stock: 1 }).select('name stock'),
      Order.find().sort({ createdAt: -1 }).limit(5).select('orderNumber info.name total status createdAt'),
    ])

    // Fill the last 7 days (days without sales show 0)
    const map = Object.fromEntries(daily.map((d) => [d._id, d]))
    const last7 = Array.from({ length: 7 }, (_, i) => {
      const d = new Date(since); d.setDate(since.getDate() + i)
      const key = d.toISOString().slice(0, 10)
      return { date: key, total: map[key]?.total || 0, orders: map[key]?.orders || 0 }
    })

    res.json({
      users, products, orders,
      revenue: revenueAgg[0]?.revenue || 0,
      byStatus: Object.fromEntries(byStatus.map((s) => [s._id, s.count])),
      topProducts: top.map((t) => ({ name: t._id, qty: t.qty, revenue: t.revenue })),
      last7, lowStock, lowStockLimit: LOW_STOCK, recent,
    })
  } catch {
    res.status(500).json({ message: 'Server error' })
  }
})

// Users
router.get('/users', async (req, res) => {
  try {
    res.json(await User.find().select('-passwordHash').sort({ createdAt: -1 }))
  } catch {
    res.status(500).json({ message: 'Server error' })
  }
})

router.patch('/users/:id/role', async (req, res) => {
  try {
    const { role } = req.body || {}
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ message: 'Invalid user id' })
    if (!['user', 'admin'].includes(role)) return res.status(400).json({ message: 'role must be "user" or "admin"' })
    if (req.params.id === req.user.id && role !== 'admin') return res.status(400).json({ message: 'You cannot remove your own admin rights' })
    const user = await User.findByIdAndUpdate(req.params.id, { role }, { new: true }).select('-passwordHash')
    if (!user) return res.status(404).json({ message: 'User not found' })
    res.json(user)
  } catch {
    res.status(500).json({ message: 'Server error' })
  }
})

router.delete('/users/:id', async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ message: 'Invalid user id' })
    if (req.params.id === req.user.id) return res.status(400).json({ message: 'You cannot delete your own account' })
    const user = await User.findByIdAndDelete(req.params.id)
    if (!user) return res.status(404).json({ message: 'User not found' })
    res.json({ message: 'User deleted' })
  } catch {
    res.status(500).json({ message: 'Server error' })
  }
})

export default router
