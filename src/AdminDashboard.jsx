import { useState } from 'react'
import { Link } from 'react-router-dom'
import {
  BarChart3, Boxes, Check, Layers, LayoutGrid, Package, Palette,
  Settings, Shield, Shirt, Sparkles, Trash2, Users, Vote, X,
} from 'lucide-react'
import PatternAdmin from './patternAdmin'
import { api, money, productArt } from './shared'
import { looks } from './looks'
import './admin.css'

const NAVIGATION = [
  ['Dashboard', [['Overview', BarChart3]]],
  ['Commerce', [['Orders', Package], ['Customers', Users], ['Team quotes', Shield]]],
  ['Catalogue', [['Products', Shirt], ['Sports', Layers], ['Inventory', Boxes]]],
  ['Design management', [['Saved designs', Palette], ['Patterns', LayoutGrid], ['Templates', Sparkles], ['Photo requests', Shield], ['Polls', Vote]]],
  ['Configuration', [['Settings', Settings]]],
]

function stockStatus(stock) {
  if (stock == null) return 'Untracked'
  if (stock === 0) return 'Out of stock'
  return stock <= 10 ? 'Low stock' : 'In stock'
}

function Catalogue({ products, inventory, query, setQuery, save }) {
  const [filter, setFilter] = useState('')
  const [limit, setLimit] = useState(12)
  const states = inventory ? ['Untracked', 'Out of stock', 'Low stock', 'In stock'] : ['Published', 'Unpublished']
  const status = p => inventory ? stockStatus(p.stock) : p.available ? 'Published' : 'Unpublished'
  const matches = products.filter(p =>
    (!filter || status(p) === filter) && `${p.name} ${p.sportName} ${p.id}`.toLowerCase().includes(query.trim().toLowerCase()))
  const format = values => ({
    name: values.get('name').trim(),
    description: values.get('description').trim(),
    price: Number(values.get('price')),
  })
  return <div className="kfa-card">
    <div className="kfa-filters">
      <input type="search" placeholder="Search products" aria-label="Search products" value={query} onChange={e => {setQuery(e.target.value); setLimit(12)}} />
      <select aria-label={inventory ? 'Stock status' : 'Publish status'} value={filter} onChange={e => {setFilter(e.target.value); setLimit(12)}}>
        <option value="">All statuses</option>
        {states.map(state => <option key={state}>{state}</option>)}
      </select>
    </div>
    {inventory ? <p className="kfa-empty">Leave quantity blank for untracked stock. Low stock is 10 units or fewer. Counts are adjusted manually.</p> :
      <details className="kfa-catalogue-editor"><summary>Add product</summary>
        <form className="stack" onSubmit={async e => {
          e.preventDefault()
          const form = e.currentTarget
          const f = new FormData(form)
          if (await save('/admin/products', {...format(f), sourceProduct: f.get('sourceProduct')}, undefined, 'POST')) form.reset()
        }}>
          <label>Base product<select name="sourceProduct" required>
            {products.map(p => <option key={p.id} value={p.id}>{p.name} · {p.sportName} · {p.id}</option>)}
          </select></label>
          <p className="kfa-empty">The new draft inherits the base product’s sport, fit options and approved assets.</p>
          <label>Product name<input name="name" required minLength={2} maxLength={100} /></label>
          <label>Description<textarea name="description" maxLength={600} /></label>
          <label>Base price (₹)<input type="number" name="price" min="1" max="1000000" required /></label>
          <button className="button lime">Create draft</button>
        </form>
      </details>}
    <div className="kfa-list">{matches.slice(0, limit).map(p => inventory ?
      <form className="kfa-row" key={p.id} onSubmit={e => {
        e.preventDefault()
        const stock = new FormData(e.currentTarget).get('stock')
        save(`/admin/inventory/${p.id}`, {stock: stock === '' ? null : Number(stock)})
      }}>
        <div><strong>{p.name}</strong><small>{p.sportName} · {p.id}</small></div>
        <span className="kfa-pill">{status(p)}</span>
        <label>Quantity<input name="stock" type="number" min="0" max="100000" defaultValue={p.stock ?? ''} placeholder="Untracked" /></label>
        <button className="button lime">Save stock</button>
      </form> :
      <details key={p.id} className="kfa-catalogue-editor">
        <summary><img src={productArt(p)} alt="" loading="lazy" /><span><strong>{p.name}</strong><small>{p.sportName} · {p.family} · {money(p.price)}</small></span><span className="kfa-pill">{status(p)}</span></summary>
        <form className="stack" onSubmit={e => {
          e.preventDefault()
          const f = new FormData(e.currentTarget)
          save(`/admin/products/${p.id}`, {...format(f), available: f.has('available')})
        }}>
          <label>Product name<input name="name" required minLength={2} maxLength={100} defaultValue={p.name} /></label>
          <label>Description<textarea name="description" maxLength={600} defaultValue={p.description} /></label>
          <label>Base price (₹)<input name="price" type="number" min="1" max="1000000" required defaultValue={p.price} /></label>
          <p className="kfa-empty">Sizes {p.sizes.join(', ')} · Fits {p.fits.join(', ')}</p>
          <p className="kfa-empty">Model <code>/models/{p.family}.glb</code> · <a className="kfa-link" href={productArt(p)}>Product image</a></p>
          <label className="checkbox"><input type="checkbox" name="available" defaultChecked={p.available} /> Published</label>
          <button className="button lime">Save product</button>
        </form>
      </details>)}
    {!matches.length && <p className="kfa-empty">No matching products.</p>}
    {limit < matches.length && <button className="button outline" onClick={() => setLimit(limit + 12)}>Show more ({matches.length - limit})</button>}
    </div>
  </div>
}

import {EventLog} from './Tracking'

export default function AdminDashboard({ data, error, loading, session, reload, refresh }) {
  const [tab, setTab] = useState('Overview')
  const [query, setQuery] = useState('')
  const [message, setMessage] = useState('')
  const [selectedOrder,setInspectOrder]=useState(null)
  const inspectOrder=data?.orders.find(o=>o.id===selectedOrder?.id)
  const [orderTerm,setOrderTerm]=useState('')
  const [statusFilter,setFilter]=useState('')

  async function patch(path, body, confirmText, method = 'PATCH') {
    if (confirmText && !confirm(confirmText)) return
    try {
      await api(path, { method, body }, session)
      setMessage('Saved.')
      reload()
      refresh()
      return true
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
        {NAVIGATION.map(([group, items]) => <div className="kfa-nav-group" key={group}><span>{group}</span>{items.map(([name, Icon]) => (
          <button
            key={name}
            type="button"
            className={tab === name ? 'active' : ''}
            aria-current={tab === name ? 'page' : undefined}
            onClick={() => { setTab(name); setQuery(''); setInspectOrder(null); setMessage('') }}
          >
            <Icon size={17} /> {name}
          </button>
        ))}</div>)}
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
                ['Pending design reviews', activeOrders.filter(o => ['Placed', 'Design review', 'Design revision required'].includes(o.status)).length],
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
              <div className="kfa-filters">{['Orders', 'Products', 'Inventory'].map(name =>
                <button key={name} className="button outline" onClick={() => setTab(name)}>{name}</button>)}</div>
              {data.orders.length === 0 ? (
                <p className="kfa-empty">No orders recorded yet.</p>
              ) : (
                <div className="kfa-table-wrap">
                  <table className="kfa-table">
                    <thead><tr><th>Order ID</th><th>Customer</th><th>Status</th><th>Payment</th><th>Total</th></tr></thead>
                    <tbody>
                      {[...data.orders].sort((a,b) => b.created.localeCompare(a.created)).slice(0, 8).map(o => (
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

        {data && (tab === 'Products' || tab === 'Inventory') &&
          <Catalogue key={tab} products={data.products} inventory={tab === 'Inventory'} {...{query, setQuery}} save={patch} />}

        {data && tab === 'Sports' && (
          <div className="kfa-card kfa-grid">
            {data.sports?.map(s => (
              <div className="kfa-mini" key={s.id}><strong>{s.name}</strong><small>{s.group}</small></div>
            ))}
          </div>
        )}

        {data && tab === 'Customers' && (
          <div className="kfa-card kfa-table-wrap">
            {!data.customers?.length ? <p className="kfa-empty">No registered users yet.</p> : (
              <table className="kfa-table">
                <thead><tr><th>Name</th><th>Email</th><th>Role</th></tr></thead>
                <tbody>{data.customers.map(c => <tr key={c.email}><td>{c.name}</td><td>{c.email}</td><td><span className="kfa-pill">{c.role}</span></td></tr>)}</tbody>
              </table>
            )}
          </div>
        )}

        {data && tab === 'Saved designs' && (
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
          <div className="kfa-card kfa-table-wrap">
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
