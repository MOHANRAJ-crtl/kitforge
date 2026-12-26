import { useState } from 'react'
import { Link } from 'react-router-dom'
import {
  BarChart3, Boxes, Check, Layers, LayoutGrid, Package, Palette,
  Settings, Shield, Shirt, Sparkles, Trash2, Users, Vote, X,
} from 'lucide-react'
import PatternAdmin from './patternAdmin'
import { api, money } from './shared'
import { looks } from './looks'
import './admin.css'

const TABS = [
  ['Overview', BarChart3],
  ['Orders', Package],
  ['Products', Shirt],
  ['Sports', Layers],
  ['Inventory', Boxes],
  ['Customers', Users],
  ['Designs', Palette],
  ['Team quotes', Shield],
  ['Patterns', LayoutGrid],
  ['Templates', Sparkles],
  ['Photo requests', Shield],
  ['Polls', Vote],
  ['Settings', Settings],
]

import {EventLog} from './Tracking'

export default function AdminDashboard({ data, error, loading, session, reload, refresh }) {
  const [tab, setTab] = useState('Overview')
  const [query, setQuery] = useState('')
  const [message, setMessage] = useState('')
  const [selectedOrder,setInspectOrder]=useState(null)
  const inspectOrder=data?.orders.find(o=>o.id===selectedOrder?.id)
  const [orderTerm,setOrderTerm]=useState('')
  const [statusFilter,setFilter]=useState('')

  async function patch(path, body, confirmText) {
    if (confirmText && !confirm(confirmText)) return
    try {
      await api(path, { method: 'PATCH', body }, session)
      setMessage('Saved.')
      reload()
      refresh()
    } catch (err) {
      setMessage(err.message)
    }
  }

  async function removePattern(name) {
    if (!confirm(`Remove custom pattern "${name}"?`)) return
    try {
      await api(`/admin/patterns/${encodeURIComponent(name)}`, { method: 'DELETE' }, session)
      setMessage('Pattern removed.')
      reload()
    } catch (err) {
      setMessage(err.message)
    }
  }

  const activeOrders = data ? data.orders.filter(o => o.status !== 'Cancelled') : []
  const orderValue = activeOrders.reduce((s, o) => s + (o.total || 0), 0)

  return (
    <div className="kfa-shell">
      <aside className="kfa-nav" aria-label="Admin navigation">
        <div className="kfa-brand">
          <img src="/art/kf.svg" alt="" />
          <span>KITFORGE Admin</span>
        </div>
        {TABS.map(([name, Icon]) => (
          <button
            key={name}
            type="button"
            className={tab === name ? 'active' : ''}
            aria-current={tab === name ? 'page' : undefined}
            onClick={() => { setTab(name); setQuery(''); setInspectOrder(null) }}
          >
            <Icon size={17} /> {name}
          </button>
        ))}
      </aside>

      <section className="kfa-main">
        <header className="kfa-head">
          <h1>{tab}</h1>
          <span className="kfa-role">Signed in as {session.user.name}</span>
        </header>

        {message && <p role="status" className="kfa-status"><Check size={15} /> {message}</p>}
        {loading && <p className="kfa-empty">Loading live backend data…</p>}
        {error && <p role="alert" className="error">{error}</p>}

        {data && tab === 'Overview' && (
          <>
            <div className="kfa-kpis">
              {[
                ['Products', data.products.length],
                ['Orders', data.orders.length],
                ['Recorded order value', money(orderValue)],
                ['Customers', data.customers?.length ?? 0],
                ['Saved designs', data.designs?.length ?? 0],
                ['Team polls', data.polls?.length ?? 0],
                ['Quote requests', data.quotes.length],
                ['Photo-to-Jersey logs', data.photoRequests?.length ?? 0],
              ].map(([label, val]) => (
                <div className="kfa-kpi" key={label}>
                  <small>{label}</small>
                  <strong>{val}</strong>
                </div>
              ))}
            </div>
            <div className="kfa-card">
              <h2>Recent orders</h2>
              {data.orders.length === 0 ? (
                <p className="kfa-empty">No orders recorded yet.</p>
              ) : (
                <div className="kfa-table-wrap">
                  <table className="kfa-table">
                    <thead><tr><th>Order ID</th><th>Customer</th><th>Status</th><th>Payment</th><th>Total</th></tr></thead>
                    <tbody>
                      {data.orders.slice(0, 8).map(o => (
                        <tr key={o.id}>
                          <td><button type="button" className="kfa-link" onClick={() => { setTab('Orders'); setInspectOrder(o) }}>{o.id}</button></td>
                          <td>{o.owner}</td>
                          <td><span className="kfa-pill">{o.status}</span></td>
                          <td>{o.payment}</td>
                          <td>{money(o.total)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </>
        )}

        {data && tab === 'Orders' && (
          <div className="kfa-orders-layout">
            <div className="kfa-card">
              {data.orders.length === 0 ? (
                <p className="kfa-empty">No orders yet.</p>
              ) : (
                <div className="kfa-list">
                  <div className="order-search"><input aria-label="Find orders" placeholder="Order or customer" onChange={e=>setOrderTerm(e.target.value)} value={orderTerm}/>
                  <select aria-label="Filter orders" onChange={e=>setFilter(e.target.value)} value={statusFilter}><option value="">All orders</option>{[...new Set(data.orders.map(o=>o.status))].map(s=><option key={s}>{s}</option>)}</select></div>
                  {data.orders.filter(o=>(!statusFilter||o.status===statusFilter)&&(o.id+' '+o.owner).toLowerCase().includes(orderTerm.toLowerCase())).map(o => (
                    <div className="kfa-row" key={o.id}>
                      <div>
                        <button type="button" className="kfa-link" onClick={() => setInspectOrder(o)}><strong>{o.id}</strong></button>
                        <small>{o.owner} · {money(o.total)} · {o.items.length} line(s)</small>
                      </div>
                      {o.next?.length>0?<form key={o.version||0} onSubmit={e=>{
                        e.preventDefault()
                        const fields=Object.fromEntries(new FormData(e.currentTarget))
                        patch('/admin/orders/'+o.id,{...fields,version:o.version||0},'Record '+fields.status+' for '+o.id+'?')
                      }}>
                        <select name="status" aria-label="Order status">{o.next.map(s=><option key={s}>{s}</option>)}</select>
                        <input name="note" aria-label="Customer update" placeholder="Customer-visible note" maxLength={500}/>
                        {o.payment==='Demo order'&&<small>Simulated fulfillment</small>}
                        {(o.next.includes('Shipped')||o.shipmentStatus)&&<>
                        <input name="courier" aria-label="Courier" placeholder="Courier" defaultValue={o.courier} maxLength={80}/>
                        <input name="tracking" aria-label="Tracking number" defaultValue={o.tracking} placeholder="Tracking ID" maxLength={100}/>
                        {o.payment!=='Demo order'&&<input name="trackingUrl" aria-label="Courier HTTPS link" type="url" placeholder="Courier HTTPS link" defaultValue={o.trackingUrl}/>}
                        <input name="eta" aria-label="Estimated delivery" type="date" defaultValue={o.eta}/></>}
                        <button className="button lime">Update</button>
                      </form>:<span>{o.status}</span>}
                    </div>
                  ))}
                </div>
              )}
            </div>

            {inspectOrder && (
              <div className="kfa-drawer" role="region" aria-label="Order inspection">
                <div className="kfa-drawer-head">
                  <h3>Order {inspectOrder.id}</h3>
                  <button type="button" onClick={() => setInspectOrder(null)} aria-label="Close inspector"><X size={18} /></button>
                </div>
                <p><strong>{inspectOrder.owner}</strong> &middot; {inspectOrder.payment} &middot; {inspectOrder.status}</p>
                <p>{inspectOrder.shipping.name}, {inspectOrder.shipping.address}, {inspectOrder.shipping.city}, {inspectOrder.shipping.state} {inspectOrder.shipping.pin}</p>
                <EventLog order={inspectOrder}/>
                {inspectOrder.paymentId&&<button className="button outline" onClick={()=>
                  patch('/admin/orders/'+inspectOrder.id+'/refund-status', {})
                }>Check refund status with Razorpay</button>}
                {inspectOrder.items.map((item, idx) => (
                  <div className="kfa-item" key={idx}>
                    {item.preview && <img src={item.preview} alt="Design preview" />}
                    <div>
                      <strong>{item.quantity} × {item.name}</strong>
                      <small>{item.fit} · {item.size} · {item.color} · {money(item.unitPrice)} ea</small>
                      {item.design && (
                        <>
                          <div className="kfa-swatches">
                            {[item.design.primary, item.design.secondary, item.design.accent, item.design.collar].map((c, i) => (
                              <span key={i} title={c} style={{ background: c }} />
                            ))}
                            <small>v{item.design.schemaVersion || 1} · {item.design.front} / {item.design.back}</small>
                          </div>
                          {item.design.logos?.length > 0 && <small>{item.design.logos.length} artwork layer(s) attached</small>}
                          {(item.design.name || item.design.number) && <small>Print: {item.design.name} #{item.design.number}</small>}
                        </>
                      )}
                      {item.players?.length > 0 && (
                        <ul className="kfa-roster">
                          {item.players.map((p, i) => <li key={i}>{p.name || 'Unnamed'} #{p.number} · {p.size} × {p.quantity}</li>)}
                        </ul>
                      )}
                    </div>
                  </div>
                ))}
                <Link className="button outline" to={`/orders/${inspectOrder.id}`}>Open full order page</Link>
              </div>
            )}
          </div>
        )}

        {data && (tab === 'Products' || tab === 'Inventory') && (
          <div className="kfa-card">
            <input type="search" placeholder="Search products" aria-label="Search products" value={query} onChange={e => setQuery(e.target.value)} />
            <div className="kfa-list">
              {data.products
                .filter(p => `${p.name} ${p.sportName}`.toLowerCase().includes(query.toLowerCase()))
                .map(p => (
                  <form
                    key={p.id}
                    className="kfa-row"
                    onSubmit={e => {
                      e.preventDefault()
                      const f = new FormData(e.currentTarget)
                      const body = { price: Number(f.get('price')), available: f.has('available') }
                      const fam = f.get('family')
                      if (fam) body.family = fam
                      const stock = f.get('stock')
                      if (stock !== null && stock !== '') body.stock = Number(stock)
                      patch(`/admin/products/${p.id}`, body)
                    }}
                  >
                    <div>
                      <strong>{p.name}</strong>
                      <small>{p.sportName} · {p.family}</small>
                    </div>
                    <label>Price (₹)<input type="number" name="price" min="1" defaultValue={p.price} required /></label>
                    <label>Stock<input type="number" name="stock" min="0" defaultValue={p.stock ?? ''} placeholder="Unset" /></label>
                    <label className="checkbox"><input type="checkbox" name="available" defaultChecked={p.available} /> Available</label>
                    <button className="button outline" type="submit">Save</button>
                  </form>
                ))}
            </div>
          </div>
        )}

        {data && tab === 'Sports' && (
          <div className="kfa-card kfa-grid">
            {data.sports?.map(s => (
              <div className="kfa-mini" key={s.id}><strong>{s.name}</strong><small>{s.group}</small></div>
            ))}
          </div>
        )}

        {data && tab === 'Customers' && (
          <div className="kfa-card">
            {!data.customers?.length ? <p className="kfa-empty">No registered users yet.</p> : (
              <table className="kfa-table">
                <thead><tr><th>Name</th><th>Email</th><th>Role</th></tr></thead>
                <tbody>{data.customers.map(c => <tr key={c.email}><td>{c.name}</td><td>{c.email}</td><td><span className="kfa-pill">{c.role}</span></td></tr>)}</tbody>
              </table>
            )}
          </div>
        )}

        {data && tab === 'Designs' && (
          <div className="kfa-card kfa-grid">
            {!data.designs?.length ? <p className="kfa-empty">No saved customer designs yet.</p> : data.designs.map(d => (
              <div className="kfa-mini" key={d.id}>
                <strong>{d.title}</strong>
                <small>{d.owner} · {d.product}</small>
                <div className="kfa-swatches">
                  {[d.config?.primary, d.config?.secondary, d.config?.accent].filter(Boolean).map((c, i) => <span key={i} style={{ background: c }} />)}
                  <small>v{d.config?.schemaVersion || 1} · {d.config?.front}</small>
                </div>
              </div>
            ))}
          </div>
        )}

        {data && tab === 'Team quotes' && (
          <div className="kfa-card">
            {data.quotes.length === 0 ? <p className="kfa-empty">No quote requests yet.</p> : data.quotes.map(q => (
              <div className="kfa-row" key={q.id}>
                <div><strong>{q.team}</strong><small>{q.email}</small></div>
                <span>{q.sport} · {q.quantity} items</span>
                <p>{q.details}</p>
              </div>
            ))}
          </div>
        )}

        {data && tab === 'Patterns' && (
          <div className="kfa-card">
            <PatternAdmin data={data} session={session} reload={reload} />
            {data.patterns?.length > 0 && (
              <div className="kfa-list" style={{ marginTop: 18 }}>
                {data.patterns.map(p => (
                  <div className="kfa-row" key={p.name}>
                    <div><strong>{p.name}</strong><small>{p.category} · {p.family || 'All garments'}</small></div>
                    <button type="button" className="icon-btn" aria-label={`Delete ${p.name}`} onClick={() => removePattern(p.name)}><Trash2 size={17} /></button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {data && tab === 'Templates' && (
          <div className="kfa-card kfa-grid">
            {looks.map(l => (
              <div className="kfa-mini" key={l.id}>
                <strong>{l.name}</strong>
                <small>{l.pattern}{l.backPattern ? ` / ${l.backPattern}` : ''}</small>
                <div className="kfa-swatches">{l.colors.map((c, i) => <span key={i} style={{ background: c }} />)}</div>
              </div>
            ))}
          </div>
        )}

        {data && tab === 'Photo requests' && (
          <div className="kfa-card">
            <p className="kfa-empty" style={{ marginBottom: 12 }}>Only non-PII reconstruction metrics are logged. Customer photographs are processed locally and never stored on the server.</p>
            {!data.photoRequests?.length ? <p className="kfa-empty">No Photo-to-Jersey analyses logged yet.</p> : (
              <table className="kfa-table">
                <thead><tr><th>Product</th><th>Pattern</th><th>Confidence</th><th>Back photo</th><th>Palette</th></tr></thead>
                <tbody>
                  {data.photoRequests.map(r => (
                    <tr key={r.id}>
                      <td>{r.product}</td>
                      <td>{r.detectedPattern}</td>
                      <td>{Math.round(r.confidence * 100)}%</td>
                      <td>{r.hasBackPhoto ? 'Yes' : 'No'}</td>
                      <td><div className="kfa-swatches">{r.palette?.map((c, i) => <span key={i} style={{ background: c }} />)}</div></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        )}

        {data && tab === 'Polls' && (
          <div className="kfa-card">
            {!data.polls?.length ? <p className="kfa-empty">No team polls created yet.</p> : data.polls.map(p => (
              <div className="kfa-row" key={p.id}>
                <div><Link className="kfa-link" to={`/poll/${p.id}`}><strong>{p.title}</strong></Link><small>{p.ownerName} · {p.totalVotes} votes · {p.closed ? 'Closed' : 'Open'}</small></div>
                <span>{p.options.length} designs</span>
              </div>
            ))}
          </div>
        )}

        {data && tab === 'Settings' && (
          <form
            className="kfa-card stack"
            onSubmit={e => {
              e.preventDefault()
              const f = new FormData(e.currentTarget)
              patch('/admin/settings', Object.fromEntries(f))
            }}
          >
            <label>Store name<input name="storeName" defaultValue={data.settings?.storeName || 'KITFORGE'} required /></label>
            <label>Support email<input name="supportEmail" type="email" defaultValue={data.settings?.supportEmail || ''} placeholder="Not configured" /></label>
            <label>Store announcement<input name="announcement" defaultValue={data.settings?.announcement || ''} maxLength={160} placeholder="Optional announcement" /></label>
            <p className="kfa-empty">Payment mode: <strong>{data.settings?.paymentMode || 'demo'}</strong> (configured via server environment variables only).</p>
            <button className="button lime" type="submit">Save settings</button>
          </form>
        )}
      </section>
    </div>
  )
}
