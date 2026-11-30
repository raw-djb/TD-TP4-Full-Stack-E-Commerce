import { createContext, useContext, useEffect, useMemo, useState, useCallback } from 'react'
import { baseProducts, CATEGORIES } from '../data/products'
import * as api from '../api'

const Ctx = createContext(null)
export const useStore = () => useContext(Ctx)

// Cart, wishlist, orders and reviews stay in this browser (the backend has no endpoints for them).
const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d } catch { return d } }
const useLocal = (k, d) => {
  const [v, setV] = useState(() => load(k, d))
  useEffect(() => { try { localStorage.setItem(k, JSON.stringify(v)) } catch { /* storage full or blocked */ } }, [k, v])
  return [v, setV]
}

export const CODES = { WELCOME10: { pct: 10, min: 0 }, SLEEP20: { pct: 20, min: 100 } }
export const DELIVERY = { standard: { label: 'Standard (3–6 days)', fee: 6 }, express: { label: 'Express (1–2 days)', fee: 14 } }
export const FREE_OVER = 80
export const money = (n) => `$${n.toFixed(2)}`

// The backend stores name, description, price, category, imageUrl and stock.
// Extra display details (colours, sizes, material...) come from src/data/products.js
// when the product name matches, otherwise from these defaults.
const META = Object.fromEntries(baseProducts.map((b) => [b.name, b]))
const LEGACY_CATEGORY = { Satin: 'Satin Pajamas', Winter: 'Winter Pajamas', Cotton: 'Cotton Pajamas', Summer: 'Summer Pajamas' }
const DEFAULTS = {
  material: 'Cotton', season: 'All year', style: 'Classic', sleeve: 'Long sleeves', bottom: 'Long trousers', pattern: 'Plain',
  kind: 'set', colors: ['Beige', 'Black', 'Pink'], sizes: ['XS', 'S', 'M', 'L', 'XL', 'XXL'],
  care: 'Machine wash cold. Line dry.', rating: 4.5, reviews: 0, popularity: 50, bestSeller: false,
}
const fromApi = (p) => {
  const m = META[p.name]
  const category = CATEGORIES.includes(p.category) ? p.category : m?.category || LEGACY_CATEGORY[p.category] || p.category
  return {
    ...DEFAULTS, ...(m || {}),
    id: p._id, name: p.name, description: p.description, price: p.price, stock: p.stock, category,
    imageUrl: p.imageUrl, discount: 0, originalPrice: null,
    isNew: m ? m.isNew : true, created: Date.parse(p.createdAt) || 0,
  }
}

export function StoreProvider({ children }) {
  const [cart, setCart] = useLocal('lm_cart', [])
  const [wishlist, setWishlist] = useLocal('lm_wish', [])
  const [session, setSession] = useLocal('lm_session', null)
  const [orders, setOrders] = useLocal('lm_orders', [])
  const [reviews, setReviews] = useLocal('lm_reviews', {})
  const [apiProducts, setApiProducts] = useState([])
  const [status, setStatus] = useState('loading') // loading | ready | error
  const [loadError, setLoadError] = useState('')
  const [code, setCode] = useLocal('lm_code', '')
  const [toast, setToast] = useState('')

  const notify = useCallback((m) => { setToast(m); setTimeout(() => setToast(''), 2400) }, [])
  const loadProducts = useCallback(async () => {
    setStatus('loading')
    try { setApiProducts(await api.getProducts()); setStatus('ready') }
    catch (e) { setLoadError(e.message); setStatus('error') }
  }, [])
  useEffect(() => { loadProducts() }, [loadProducts])
  const products = useMemo(() => apiProducts.map(fromApi), [apiProducts])

  const addToCart = (product, size, color, qty = 1) => {
    if (!size || !color) return notify('Please choose a size and colour first.'), false
    if (product.stock < 1) return notify('Sorry, this item is out of stock.'), false
    const key = `${product.id}-${size}-${color}`
    setCart((c) => {
      const found = c.find((i) => i.key === key)
      if (found) return c.map((i) => (i.key === key ? { ...i, qty: Math.min(i.qty + qty, product.stock) } : i))
      return [...c, { key, id: product.id, size, color, qty }]
    })
    notify('Added to your cart.')
    return true
  }
  const updateQty = (key, qty) => setCart((c) => c.map((i) => (i.key === key ? { ...i, qty: Math.max(1, qty) } : i)))
  const changeVariant = (key, size, color) =>
    setCart((c) => {
      const it = c.find((i) => i.key === key); if (!it) return c
      const nk = `${it.id}-${size}-${color}`
      const rest = c.filter((i) => i.key !== key)
      const dup = rest.find((i) => i.key === nk)
      return dup ? rest.map((i) => (i.key === nk ? { ...i, qty: i.qty + it.qty } : i)) : [...c.map((i) => (i.key === key ? { ...i, key: nk, size, color } : i))]
    })
  const removeFromCart = (key) => setCart((c) => c.filter((i) => i.key !== key))
  const toggleWish = (id) => {
    setWishlist((w) => (w.includes(id) ? w.filter((x) => x !== id) : [...w, id]))
    notify(wishlist.includes(id) ? 'Removed from wishlist.' : 'Saved to your wishlist.')
  }

  const lines = cart.map((i) => ({ ...i, product: products.find((p) => p.id === i.id) })).filter((l) => l.product)
  const count = lines.reduce((n, l) => n + l.qty, 0)
  const subtotal = lines.reduce((n, l) => n + l.product.price * l.qty, 0)
  const promo = CODES[code]
  const discountAmt = promo && subtotal >= promo.min ? +(subtotal * promo.pct / 100).toFixed(2) : 0
  const totalsFor = (method = 'standard') => {
    const after = subtotal - discountAmt
    const delivery = !lines.length ? 0 : method === 'standard' && after >= FREE_OVER ? 0 : DELIVERY[method].fee
    return { subtotal, discount: discountAmt, delivery, total: after + delivery }
  }
  const applyCode = (raw) => {
    const c = raw.trim().toUpperCase()
    if (!CODES[c]) return notify('That code is not valid.'), false
    if (subtotal < CODES[c].min) return notify(`${c} needs a subtotal of at least ${money(CODES[c].min)}.`), false
    setCode(c); notify(`${c} applied.`); return true
  }

  const logout = () => { api.clearToken(); setSession(null) }
  const login = async ({ email, password }, nameHint) => {
    try {
      const token = await api.loginUser(email, password)
      const pl = api.decodeToken(token)
      const mail = (pl.email || email).toLowerCase()
      setSession({ name: nameHint || pl.name || mail.split('@')[0], email: mail, role: pl.role || 'user' })
      return null
    } catch (e) { return e.message }
  }
  const register = async ({ name, email, password }) => {
    try { await api.registerUser({ name, email, password }) } catch (e) { return e.message }
    return login({ email, password }, name)
  }

  // Product management (needs a logged-in user: the API checks the JWT)
  const guard = (e) => { if (e.status === 401) { logout(); return 'Your session expired. Please sign in again.' } return e.message }
  const addProduct = async (data) => {
    try { const created = await api.createProduct(data); setApiProducts((l) => [...l, created]); return null } catch (e) { return guard(e) }
  }
  const updateStock = async (id, stock) => {
    try { const u = await api.updateProduct(id, { stock }); setApiProducts((l) => l.map((x) => (x._id === id ? u : x))); return null } catch (e) { return guard(e) }
  }

  const refreshProducts = async () => { try { setApiProducts(await api.getProducts()) } catch { /* keep the old list */ } }
  const placeOrder = (info) => {
    const t = totalsFor(info.delivery)
    const order = { id: 'LM' + Date.now().toString().slice(-8), date: new Date().toISOString(), email: session?.email || info.email, items: lines.map((l) => ({ id: l.id, name: l.product.name, size: l.size, color: l.color, qty: l.qty, price: l.product.price })), ...t, info, status: 'Received' }
    setOrders((o) => [order, ...o]); setCart([]); setCode('')
    // Save the order in the database (stock is updated there), then refresh the product list.
    api.createOrder({ orderNumber: order.id, code: code, info, items: lines.map((l) => ({ id: l.id, size: l.size, color: l.color, qty: l.qty })) })
      .then(() => api.getProducts().then(setApiProducts))
      .catch((e) => notify(e.message))
    return order
  }
  const addReview = (id, r) => setReviews((all) => ({ ...all, [id]: [{ ...r, date: new Date().toISOString() }, ...(all[id] || [])] }))

  const value = { products, cart: lines, count, subtotal, code, totalsFor, applyCode, addToCart, updateQty, changeVariant, removeFromCart, wishlist, toggleWish, session, isAdmin: session?.role === 'admin', register, login, logout, orders, placeOrder, reviews, addReview, addProduct, updateStock, refreshProducts, notify, toast }
  if (status === 'loading') return <div className="grid min-h-screen place-items-center text-lg">Loading Lumiere…</div>
  if (status === 'error') return (
    <div className="grid min-h-screen place-items-center p-6 text-center">
      <div><p className="text-xl">{loadError}</p><p className="mt-2 text-sm">Start the backend (npm run dev in the backend folder) and try again.</p>
        <button className="btn-primary mt-4" onClick={loadProducts}>Try again</button></div>
    </div>
  )
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}
