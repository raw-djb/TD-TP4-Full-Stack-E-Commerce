// All calls to the Lumiere backend live here.
const API = import.meta.env.VITE_API_URL || 'http://localhost:3000/api'

export const getToken = () => localStorage.getItem('lm_token')
export const clearToken = () => localStorage.removeItem('lm_token')

async function request(path, options = {}) {
  const token = getToken()
  let res
  try {
    res = await fetch(`${API}${path}`, {
      ...options,
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
    })
  } catch {
    throw Object.assign(new Error('Cannot reach the server. Is the backend running?'), { status: 0 })
  }
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw Object.assign(new Error(data.message || 'Request failed'), { status: res.status })
  return data
}

// Reads the (unsigned) payload of the JWT to get email / name. Not a security check.
export function decodeToken(token) {
  try {
    const b = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')
    return JSON.parse(decodeURIComponent(escape(atob(b))))
  } catch { return {} }
}

export const getProducts = () => request('/products')
export const createProduct = (p) => request('/products', { method: 'POST', body: JSON.stringify(p) })
export const updateProduct = (id, p) => request(`/products/${id}`, { method: 'PUT', body: JSON.stringify(p) })
export const deleteProduct = (id) => request(`/products/${id}`, { method: 'DELETE' })

export const registerUser = (u) => request('/auth/register', { method: 'POST', body: JSON.stringify(u) })
export async function loginUser(email, password) {
  const { token } = await request('/auth/login', { method: 'POST', body: JSON.stringify({ email, password }) })
  localStorage.setItem('lm_token', token)
  return token
}

// ---- Orders and admin dashboard ----
export const createOrder = (o) => request('/orders', { method: 'POST', body: JSON.stringify(o) })
export const getAllOrders = () => request('/orders')
export const setOrderStatus = (id, status) => request(`/orders/${id}/status`, { method: 'PATCH', body: JSON.stringify({ status }) })
export const getStats = () => request('/admin/stats')
export const getUsers = () => request('/admin/users')
export const setUserRole = (id, role) => request(`/admin/users/${id}/role`, { method: 'PATCH', body: JSON.stringify({ role }) })
export const deleteUser = (id) => request(`/admin/users/${id}`, { method: 'DELETE' })
