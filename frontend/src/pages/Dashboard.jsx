import { useCallback, useEffect, useState } from 'react'
import { Navigate } from 'react-router-dom'
import { useStore, money } from '../context/Store'
import { CATEGORIES } from '../data/products'
import * as api from '../api'

const STATUSES = ['Received', 'Processing', 'Shipped', 'Delivered', 'Cancelled']
const TABS = ['overview', 'products', 'orders', 'users']
const fmtDate = (d) => new Date(d).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })
const Card = ({ title, children, className = '' }) => (
  <div className={`rounded-3xl bg-ivory p-6 ${className}`}>{title && <h2 className="mb-3 text-3xl">{title}</h2>}{children}</div>
)
const Empty = ({ children }) => <p className="text-sm text-mocha">{children}</p>

// Admin only. The real protection is on the server (every /api/admin call checks the role in MongoDB).
export default function Dashboard() {
  const { session, isAdmin, logout, notify } = useStore()
  const [tab, setTab] = useState('overview')
  if (!session) return <Navigate to="/login" replace />
  if (!isAdmin) return (
    <div className="container-x max-w-xl py-24 text-center">
      <h1 className="text-5xl">Admins only</h1>
      <p className="mt-3 text-sm text-mocha">This area is for the store administrator. If you are the admin, sign out and sign in again with the admin account.</p>
      <button className="btn-primary mt-5" onClick={logout}>Sign out</button>
    </div>
  )
  // Turns an API error into a message; an expired token logs the admin out.
  const fail = (e) => { if (e.status === 401) { logout(); notify('Your session expired. Please sign in again.') } else notify(e.message) }
  return (
    <div className="container-x space-y-8 py-10">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div><h1 className="text-5xl">Dashboard</h1><p className="text-sm text-mocha">Signed in as {session.email}</p></div>
        <div className="flex flex-wrap gap-2" role="tablist">
          {TABS.map((t) => <button key={t} role="tab" aria-selected={tab === t} onClick={() => setTab(t)} className={`btn capitalize ${tab === t ? 'bg-cocoa text-ivory' : 'border border-sand'}`}>{t}</button>)}
        </div>
      </div>
      {tab === 'overview' && <Overview fail={fail} />}
      {tab === 'products' && <Products fail={fail} />}
      {tab === 'orders' && <Orders fail={fail} />}
      {tab === 'users' && <Users fail={fail} me={session.email} />}
    </div>
  )
}

function useLoad(fn, fail) {
  const [data, setData] = useState(null); const [loading, setLoading] = useState(true)
  const load = useCallback(async () => { setLoading(true); try { setData(await fn()) } catch (e) { fail(e) } setLoading(false) }, []) // eslint-disable-line
  useEffect(() => { load() }, [load])
  return [data, setData, load, loading]
}

function Overview({ fail }) {
  const [s, , reload, loading] = useLoad(api.getStats, fail)
  if (!s) return <Empty>{loading ? 'Loading…' : 'Could not load the statistics.'} <button className="underline" onClick={reload}>Retry</button></Empty>
  const max = Math.max(1, ...s.last7.map((d) => d.total))
  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[['Revenue', money(s.revenue)], ['Orders', s.orders], ['Products', s.products], ['Customers', s.users]].map(([t, v]) => (
          <div key={t} className="rounded-3xl bg-ivory p-5"><p className="text-sm text-mocha">{t}</p><p className="font-display text-3xl">{v}</p></div>
        ))}
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        <Card title="Sales, last 7 days">
          <div className="flex h-40 items-end gap-2">
            {s.last7.map((d) => (
              <div key={d.date} className="flex flex-1 flex-col items-center gap-1" title={`${d.date}: ${money(d.total)} (${d.orders} orders)`}>
                <div className="w-full rounded-t-lg bg-rose/80" style={{ height: `${Math.max(2, (d.total / max) * 100)}%` }} />
                <span className="text-[10px] text-mocha">{d.date.slice(5)}</span>
              </div>
            ))}
          </div>
        </Card>
        <Card title="Orders by status">
          {STATUSES.map((st) => <p key={st} className="flex justify-between border-t border-sand/60 py-1 text-sm first:border-0"><span>{st}</span><b>{s.byStatus[st] || 0}</b></p>)}
        </Card>
        <Card title="Top products">
          {s.topProducts.length ? s.topProducts.map((p) => <p key={p.name} className="flex justify-between text-sm"><span>{p.name}</span><span>{p.qty} sold · {money(p.revenue)}</span></p>) : <Empty>No sales yet.</Empty>}
        </Card>
        <Card title={`Low stock (${s.lowStockLimit} or fewer)`}>
          {s.lowStock.length ? s.lowStock.map((p) => <p key={p._id} className="flex justify-between text-sm"><span>{p.name}</span><b className={p.stock === 0 ? 'text-red-700' : ''}>{p.stock === 0 ? 'Out of stock' : p.stock}</b></p>) : <Empty>All products are well stocked.</Empty>}
        </Card>
      </div>
      <Card title="Recent orders">
        {s.recent.length ? s.recent.map((o) => <p key={o._id} className="flex justify-between gap-3 text-sm"><span>{o.orderNumber} · {o.info?.name} · {o.status}</span><span>{money(o.total)}</span></p>) : <Empty>No orders yet.</Empty>}
      </Card>
    </div>
  )
}

const emptyForm = { name: '', description: '', category: CATEGORIES[0], price: '', stock: '' }
function Products({ fail }) {
  const { products, refreshProducts, notify } = useStore()
  const [f, setF] = useState(emptyForm); const [err, setErr] = useState(''); const [edit, setEdit] = useState(null)

  const add = async (e) => {
    e.preventDefault()
    if (f.name.trim().length < 3 || f.description.trim().length < 3 || !(+f.price > 0) || f.stock === '' || +f.stock < 0) return setErr('Fill name, description, a price above 0 and a stock quantity.')
    try { await api.createProduct({ name: f.name.trim(), description: f.description.trim(), category: f.category, price: +f.price, stock: Math.floor(+f.stock), imageUrl: '' }); await refreshProducts(); setF(emptyForm); setErr(''); notify('Product added.') } catch (x) { setErr(x.message); fail(x) }
  }
  const save = async () => {
    try { await api.updateProduct(edit.id, { name: edit.name.trim(), price: +edit.price, stock: Math.floor(+edit.stock), category: edit.category, description: edit.description }); await refreshProducts(); setEdit(null); notify('Product updated.') } catch (x) { fail(x) }
  }
  const remove = async (p) => {
    if (!window.confirm(`Delete "${p.name}"? This cannot be undone.`)) return
    try { await api.deleteProduct(p.id); await refreshProducts(); notify('Product deleted.') } catch (x) { fail(x) }
  }
  return (
    <div className="grid gap-8 lg:grid-cols-[360px_1fr]">
      <form onSubmit={add} noValidate className="h-fit space-y-3 rounded-3xl bg-ivory p-6"><h2 className="text-3xl">Add product</h2>
        <input className="input" placeholder="Name" aria-label="Name" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
        <textarea className="input" rows="3" placeholder="Description" aria-label="Description" value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} />
        <select className="input" aria-label="Category" value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })}>{CATEGORIES.map((c) => <option key={c}>{c}</option>)}</select>
        <div className="grid grid-cols-2 gap-2">
          <input className="input" type="number" min="0" placeholder="Price" aria-label="Price" value={f.price} onChange={(e) => setF({ ...f, price: e.target.value })} />
          <input className="input" type="number" min="0" placeholder="Stock" aria-label="Stock" value={f.stock} onChange={(e) => setF({ ...f, stock: e.target.value })} />
        </div>
        {err && <p className="err" role="alert">{err}</p>}
        <button className="btn-primary w-full">Add product</button>
      </form>
      <div className="overflow-x-auto rounded-3xl bg-ivory p-4">
        <table className="w-full text-left text-sm">
          <thead><tr><th className="p-2">Product</th><th>Category</th><th>Price</th><th>Stock</th><th /></tr></thead>
          <tbody>{products.map((p) => edit?.id === p.id ? (
            <tr key={p.id} className="border-t border-sand/60 align-top">
              <td className="p-2"><input className="input py-1" aria-label="Name" value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} /></td>
              <td><select className="input py-1" aria-label="Category" value={edit.category} onChange={(e) => setEdit({ ...edit, category: e.target.value })}>{[...new Set([edit.category, ...CATEGORIES])].map((c) => <option key={c}>{c}</option>)}</select></td>
              <td><input className="input w-24 py-1" type="number" min="0" aria-label="Price" value={edit.price} onChange={(e) => setEdit({ ...edit, price: e.target.value })} /></td>
              <td><input className="input w-20 py-1" type="number" min="0" aria-label="Stock" value={edit.stock} onChange={(e) => setEdit({ ...edit, stock: e.target.value })} /></td>
              <td className="space-x-2 whitespace-nowrap p-2"><button className="underline" onClick={save}>Save</button><button className="underline" onClick={() => setEdit(null)}>Cancel</button></td>
            </tr>
          ) : (
            <tr key={p.id} className="border-t border-sand/60">
              <td className="p-2">{p.name}</td><td>{p.category}</td><td>{money(p.price)}</td>
              <td className={p.stock === 0 ? 'font-medium text-red-700' : ''}>{p.stock === 0 ? 'Out of stock' : p.stock}</td>
              <td className="space-x-3 whitespace-nowrap p-2"><button className="underline" onClick={() => setEdit({ id: p.id, name: p.name, category: p.category, price: p.price, stock: p.stock, description: p.description })}>Edit</button><button className="text-red-700 underline" onClick={() => remove(p)}>Delete</button></td>
            </tr>
          ))}</tbody>
        </table>
      </div>
    </div>
  )
}

function Orders({ fail }) {
  const { notify, refreshProducts } = useStore()
  const [orders, setOrders, reload, loading] = useLoad(api.getAllOrders, fail)
  const [filter, setFilter] = useState('All'); const [open, setOpen] = useState(null)
  const change = async (o, status) => {
    try {
      const u = await api.setOrderStatus(o._id, status)
      setOrders((l) => l.map((x) => (x._id === u._id ? u : x)))
      if (status === 'Cancelled' || o.status === 'Cancelled') refreshProducts() // stock changed
      notify('Order updated.')
    } catch (x) { fail(x) }
  }
  if (!orders) return <Empty>{loading ? 'Loading…' : 'Could not load orders.'} <button className="underline" onClick={reload}>Retry</button></Empty>
  const shown = filter === 'All' ? orders : orders.filter((o) => o.status === filter)
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2 text-sm">
        {['All', ...STATUSES].map((s) => <button key={s} onClick={() => setFilter(s)} className={`btn py-2 ${filter === s ? 'bg-cocoa text-ivory' : 'border border-sand'}`}>{s}</button>)}
        <button className="btn-ghost ml-auto py-2" onClick={reload}>Refresh</button>
      </div>
      {shown.length ? shown.map((o) => (
        <div key={o._id} className="rounded-3xl bg-ivory p-5 text-sm">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <button className="text-left" onClick={() => setOpen(open === o._id ? null : o._id)} aria-expanded={open === o._id}>
              <p className="font-medium">{o.orderNumber} · {o.info?.name}</p>
              <p className="text-mocha">{fmtDate(o.createdAt)} · {o.user ? 'Account' : 'Guest'} · {o.items.length} item(s)</p>
            </button>
            <div className="flex items-center gap-3"><b className="font-display text-2xl">{money(o.total)}</b>
              <select className="input w-40 py-2" aria-label={`Status of ${o.orderNumber}`} value={o.status} onChange={(e) => change(o, e.target.value)}>{STATUSES.map((s) => <option key={s}>{s}</option>)}</select>
            </div>
          </div>
          {open === o._id && (
            <div className="mt-4 grid gap-4 border-t border-sand/60 pt-4 md:grid-cols-2">
              <ul className="space-y-1">{o.items.map((i, k) => <li key={k} className="flex justify-between"><span>{i.qty} × {i.name} ({i.size}, {i.color})</span><span>{money(i.qty * i.price)}</span></li>)}
                <li className="flex justify-between border-t border-sand/60 pt-1 text-mocha"><span>Subtotal</span><span>{money(o.subtotal)}</span></li>
                {o.discount > 0 && <li className="flex justify-between text-mocha"><span>Discount {o.code}</span><span>-{money(o.discount)}</span></li>}
                <li className="flex justify-between text-mocha"><span>Delivery ({o.info?.delivery})</span><span>{money(o.delivery)}</span></li></ul>
              <div className="space-y-1"><p><b>Customer:</b> {o.info?.name}</p><p><b>Email:</b> {o.info?.email}</p><p><b>Phone:</b> {o.info?.phone}</p>
                <p><b>Address:</b> {o.info?.address}, {o.info?.postal} {o.info?.city}</p><p><b>Payment:</b> {o.info?.payment === 'bank' ? 'Bank transfer' : 'Cash on delivery'}</p></div>
            </div>
          )}
        </div>
      )) : <Empty>No orders{filter !== 'All' ? ` with status "${filter}"` : ' yet'}.</Empty>}
    </div>
  )
}

function Users({ fail, me }) {
  const { notify } = useStore()
  const [users, setUsers, reload, loading] = useLoad(api.getUsers, fail)
  const role = async (u, r) => { try { const n = await api.setUserRole(u._id, r); setUsers((l) => l.map((x) => (x._id === n._id ? n : x))); notify('Role updated.') } catch (x) { fail(x) } }
  const remove = async (u) => {
    if (!window.confirm(`Delete the account ${u.email}?`)) return
    try { await api.deleteUser(u._id); setUsers((l) => l.filter((x) => x._id !== u._id)); notify('User deleted.') } catch (x) { fail(x) }
  }
  if (!users) return <Empty>{loading ? 'Loading…' : 'Could not load users.'} <button className="underline" onClick={reload}>Retry</button></Empty>
  return (
    <div className="overflow-x-auto rounded-3xl bg-ivory p-4">
      <table className="w-full text-left text-sm">
        <thead><tr><th className="p-2">Name</th><th>Email</th><th>Joined</th><th>Role</th><th /></tr></thead>
        <tbody>{users.map((u) => {
          const self = u.email === me
          return (
            <tr key={u._id} className="border-t border-sand/60">
              <td className="p-2">{u.name}</td><td>{u.email}</td><td>{new Date(u.createdAt).toLocaleDateString()}</td>
              <td><select className="input w-28 py-1" aria-label={`Role of ${u.email}`} value={u.role} disabled={self} onChange={(e) => role(u, e.target.value)}><option value="user">user</option><option value="admin">admin</option></select></td>
              <td className="p-2">{!self && <button className="text-red-700 underline" onClick={() => remove(u)}>Delete</button>}</td>
            </tr>
          )
        })}</tbody>
      </table>
    </div>
  )
}
