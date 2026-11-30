import mongoose from 'mongoose'

export const ORDER_STATUSES = ['Received', 'Processing', 'Shipped', 'Delivered', 'Cancelled']

const itemSchema = new mongoose.Schema(
  {
    product: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', required: true },
    name: { type: String, required: true },
    size: { type: String, default: '' },
    color: { type: String, default: '' },
    qty: { type: Number, required: true, min: 1 },
    price: { type: Number, required: true, min: 0 }, // unit price at the time of the order
  },
  { _id: false }
)

const orderSchema = new mongoose.Schema(
  {
    orderNumber: { type: String, required: true, unique: true },
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null }, // null = guest order
    email: { type: String, required: true, lowercase: true, trim: true },
    items: { type: [itemSchema], validate: (v) => v.length > 0 },
    subtotal: { type: Number, required: true },
    discount: { type: Number, default: 0 },
    delivery: { type: Number, default: 0 },
    total: { type: Number, required: true },
    code: { type: String, default: '' },
    info: {
      name: String, email: String, phone: String, address: String, city: String, postal: String,
      delivery: { type: String, enum: ['standard', 'express'], default: 'standard' },
      payment: { type: String, default: 'cod' },
    },
    status: { type: String, enum: ORDER_STATUSES, default: 'Received' },
  },
  { timestamps: true }
)

export default mongoose.model('Order', orderSchema)
