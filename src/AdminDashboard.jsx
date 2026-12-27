import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  BarChart3, Boxes, Check, Layers, LayoutGrid, Package, Palette,
  Menu, Settings, Shield, Shirt, Sparkles, Trash2, Users, Vote, X,
} from 'lucide-react'
import PatternAdmin from './patternAdmin'
import AdminOverview, { OrderTable, pendingReview } from './AdminOverview'
import { api, money, productArt } from './shared'
import { looks } from './looks'
import {EventLog} from './Tracking'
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

function Catalogue({ products, inventory, query, setQuery, save, working, initialFilter }) {
  const [filter, setFilter] = useState(initialFilter)
  const [sport, setSport] = useState('')
  const [family, setFamily] = useState('')
  const [limit, setLimit] = useState(12)
  const states = inventory ? ['Untracked', 'Out of stock', 'Low stock', 'In stock'] : ['Published', 'Unpublished']
  const status = p => inventory ? stockStatus(p.stock) : p.available ? 'Published' : 'Unpublished'
  const matches = products.filter(p =>
    (!filter || status(p) === filter) && (!sport || p.sportName === sport) && (!family || p.family === family) && `${p.name} ${p.sportName} ${p.id}`.toLowerCase().includes(query.trim().toLowerCase()))
  const format = values => ({
    name: values.get('name').trim(),
    description: values.get('description').trim(),
    price: Number(values.get('price')),
  })
  function selectField(label, value, select, options) {
    return <select aria-label={label} value={value} onChange={e => {select(e.target.value); setLimit(12)}}>
      <option value="">All {label.toLowerCase()}s</option>
      {options.map(option => <option key={option}>{option}</option>)}
    </select>
  }
  return <div className="kfa-card">
    <div className="kfa-filters">
      <input type="search" placeholder="Search products" aria-label="Search products" value={query} onChange={e => {setQuery(e.target.value); setLimit(12)}} />
      <select aria-label={inventory ? 'Stock status' : 'Publish status'} value={filter} onChange={e => {setFilter(e.target.value); setLimit(12)}}>
        <option value="">All statuses</option>
        {states.map(state => <option key={state}>{state}</option>)}
      </select>
      {selectField('Sport', sport, setSport, [...new Set(products.map(p => p.sportName))].sort())}
      {!inventory && selectField('Garment', family, setFamily, [...new Set(products.map(p => p.family))].sort())}
    </div>
    {inventory ? <p className="kfa-empty">Leave quantity blank when stock is untracked. Zero is out of stock, and 1–10 units is low stock. Publication is managed in Products.</p> :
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
          <button className="button lime" disabled={working}>Create draft</button>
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
        <button className="button lime" disabled={working}>Save stock</button>
      </form> :
      <details key={p.id} className="kfa-catalogue-editor">
        <summary><img src={productArt(p)} alt="" loading="lazy" /><span><strong>{p.name}</strong><small>{p.sportName} · {p.family} · {money(p.price)}</small></span><span className="kfa-pill">{status(p)}</span></summary>
        <form className="stack" onSubmit={e => {
          e.preventDefault()
          const form = e.currentTarget
          const f = new FormData(form)
          const sizes = f.getAll('sizes'), fits = f.getAll('fits')
          if (!sizes.length || !fits.length) {
            const group = form.elements.namedItem(!sizes.length ? 'sizes' : 'fits')
            group[0].setCustomValidity('Choose at least one option.')
            group[0].reportValidity()
            return
          }
          save(`/admin/products/${p.id}`, {...format(f), available: f.has('available'), sizes, fits})
        }}>
          <label>Product name<input name="name" required minLength={2} maxLength={100} defaultValue={p.name} /></label>
          <label>Description<textarea name="description" maxLength={600} defaultValue={p.description} /></label>
          <label>Base price (₹)<input name="price" type="number" min="1" max="1000000" required defaultValue={p.price} /></label>
          <div className="kfa-option-groups">
            {[['sizes', 'Available sizes', ['YXS','YS','YM','YL','XS','S','M','L','XL','XXL','3XL']], ['fits', 'Available fits', ['Unisex','Men','Women','Junior']]].map(([name,label,options]) =>
              <fieldset key={name} onChange={e => e.currentTarget.querySelector('input').setCustomValidity('')}>
                <legend>{label}</legend>
                {options.map(option => <label key={option}><input type="checkbox" name={name} value={option} defaultChecked={p[name].includes(option)} /> {option}</label>)}
              </fieldset>)}
          </div>
          <p className="kfa-empty">Model <code>/models/{p.family}.glb</code> · <a className="kfa-link" href={productArt(p)}>Product image</a></p>
          <label className="checkbox"><input type="checkbox" name="available" defaultChecked={p.available} /> Published</label>
          <button className="button lime" disabled={working}>Save product</button>
        </form>
      </details>)}
    {!matches.length && <p className="kfa-empty">No matching products.</p>}
    {limit < matches.length && <button className="button outline" onClick={() => setLimit(limit + 12)}>Show more ({matches.length - limit})</button>}
    </div>
  </div>
}

export default function AdminDashboard({ data, error, loading, session, reload, refresh }) {
  const [tab, setTab] = useState('Overview')
  const [query, setQuery] = useState('')
  const [message, setMessage] = useState(null)
  const [selectedOrder, setInspectOrder] = useState(null)
  const inspectOrder = data?.orders.find(o => o.id === selectedOrder)
  const [orderTerm, setOrderTerm] = useState('')
  const [statusFilter, setFilter] = useState('')
  const [orderDate, setOrderDate] = useState('')
  const [initialStock, setInitialStock] = useState('')
  const [navOpen, setNavOpen] = useState(null)
  const [dirty, setDirty] = useState(false)
  const [working, setWorking] = useState(false)
  const mutation = useRef(false)
  const inspector = useRef(null)
  useEffect(() => {
    if (!dirty) return
    const warn = event => {event.preventDefault(); event.returnValue = ''}
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty])
  useEffect(() => { if (selectedOrder) inspector.current?.focus() }, [selectedOrder])

  function navigate(section, filter = '') {
    if (dirty && !confirm('Discard unsaved settings?')) return
    setDirty(false)
    setTab(section)
    setQuery('')
    setInspectOrder(null)
    setMessage(null)
    setFilter(section === 'Orders' ? filter : '')
    setOrderDate('')
    setOrderTerm('')
    setInitialStock(section === 'Inventory' ? filter : '')
    if (window.matchMedia('(max-width: 820px)').matches) setNavOpen(false)
  }

  function openOrder(order) {
    navigate('Orders')
    setInspectOrder(order.id)
  }

  async function patch(path, body, confirmText, method = 'PATCH') {
    if (mutation.current || (confirmText && !confirm(confirmText))) return
    mutation.current = true
    setWorking(true)
    setMessage(null)
    try {
      await api(path, { method, body }, session)
      setMessage({ text: method === 'DELETE' ? 'Pattern removed.' : 'Saved.' })
      reload()
      if (/^\/admin\/(products|inventory|settings)/.test(path)) refresh()
      return true
    } catch (err) {
      setMessage({ text: err.message, error: true })
    } finally {
      mutation.current = false
      setWorking(false)
    }
  }

  function removePattern(name) {
    return patch(`/admin/patterns/${encodeURIComponent(name)}`, undefined, `Remove custom pattern "${name}"?`, 'DELETE')
  }

  const recent = (data?.orders ?? []).filter(order =>
    (statusFilter === 'review' ? pendingReview(order) : !statusFilter || order.status === statusFilter) &&
    (!orderDate || order.created.slice(0,10) >= orderDate) &&
    (order.id + ' ' + order.owner).toLowerCase().includes(orderTerm.trim().toLowerCase()),
  ).sort((a,b) => b.created.localeCompare(a.created))
  const customerOrders = (data?.orders ?? []).reduce((map, order) => {
    map.set(order.owner, (map.get(order.owner) || 0) + 1)
    return map
  }, new Map())

  return (
    <div className="kfa-shell" data-nav={navOpen === null ? 'default' : navOpen ? 'open' : 'closed'}>
      <div className="kfa-workspace-bar">
        <button className="kfa-menu" type="button" aria-controls="kfa-navigation" aria-expanded={navOpen ?? undefined} aria-label="Toggle admin navigation" onClick={() =>
          setNavOpen(open => !(open ?? !window.matchMedia('(max-width: 820px)').matches))}><Menu size={20} /></button>
        <strong>KITFORGE <span>Management</span></strong>
        <span className="kfa-demo">College demo</span>
      </div>
      <aside id="kfa-navigation" className="kfa-nav" aria-label="Admin navigation">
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
            onClick={() => navigate(name)}
            aria-label={name} title={name}
          >
            <Icon size={17} /> <span>{name}</span>
          </button>
        ))}</div>)}
      </aside>

      <section className="kfa-main" aria-busy={loading || working}>
        <header className="kfa-head">
          <h1>{tab}</h1>
          <span className="kfa-role">Signed in as {session.user.name}</span>
        </header>

        {message && <p role={message.error ? 'alert' : 'status'} className={message.error ? 'kfa-status error' : 'kfa-status'}>{!message.error && <Check size={15} />} {message.text}</p>}
        {working && <p className="kfa-empty" role="status">Saving changes…</p>}
        {loading && !data && <div className="kfa-card kfa-skeleton" role="status"><p>Loading management data…</p>{Array.from({length: 5}, (_, index) => <span key={index} />)}</div>}
        {error && <div role="alert" className="kfa-card"><p className="error">{error}</p><button className="button outline" onClick={reload}>Retry</button></div>}
        {data && tab === 'Overview' && <AdminOverview data={data} onOpen={openOrder} onNavigate={navigate} />}
        {data && tab === 'Orders' && (
          <div className="kfa-orders-layout">
            <section className="kfa-card">
              <div className="kfa-filters">
                <input type="search" aria-label="Find orders" placeholder="Order or customer" onChange={e => setOrderTerm(e.target.value)} value={orderTerm} />
                <select aria-label="Filter orders" onChange={e => setFilter(e.target.value)} value={statusFilter}>
                  <option value="">All statuses</option><option value="review">Needs design review</option>
                  {[...new Set(data.orders.map(order => order.status))].map(status => <option key={status}>{status}</option>)}
                </select>
                <label className="kfa-date">Placed on or after<input type="date" value={orderDate} onChange={e => setOrderDate(e.target.value)} /></label>
              </div>
              {recent.length ? <OrderTable orders={recent} onOpen={order => setInspectOrder(order.id)} /> : <p className="kfa-empty">No matching orders.</p>}
            </section>
            {inspectOrder && (
              <section className="kfa-drawer" role="region" aria-label="Order inspection" tabIndex={-1} ref={inspector}>
                <div className="kfa-drawer-head">
                  <h3>Order {inspectOrder.id}</h3>
                  <button type="button" onClick={() => setInspectOrder(null)} aria-label="Close inspector"><X size={18} /></button>
                </div>
                <p><strong>{inspectOrder.owner}</strong> &middot; {inspectOrder.payment} &middot; {inspectOrder.status}</p>
                <p>{inspectOrder.shipping.name}, {inspectOrder.shipping.address}, {inspectOrder.shipping.city}, {inspectOrder.shipping.state} {inspectOrder.shipping.pin}</p>
                {inspectOrder.next?.length > 0 && <form className="stack kfa-order-update" key={inspectOrder.id + ':' + (inspectOrder.version || 0)} onSubmit={e=>{
                  e.preventDefault()
                  const fields = Object.fromEntries(new FormData(e.currentTarget))
                  patch('/admin/orders/'+inspectOrder.id,{...fields,version:inspectOrder.version||0},'Record '+fields.status+' for '+inspectOrder.id+'?')
                }}>
                  <h4>Record fulfillment update</h4>
                  <label>Next status<select name="status" aria-label="Order status">{inspectOrder.next.map(status => <option key={status}>{status}</option>)}</select></label>
                  <label>Customer-visible note<textarea name="note" maxLength={500} /></label>
                  {(inspectOrder.next.includes('Shipped') || inspectOrder.shipmentStatus) && <>
                    <label>Courier<input name="courier" defaultValue={inspectOrder.courier} maxLength={80} /></label>
                    <label>Tracking ID<input name="tracking" defaultValue={inspectOrder.tracking} maxLength={100} /></label>
                    {inspectOrder.payment !== 'Demo order' && <label>Courier HTTPS link<input name="trackingUrl" type="url" defaultValue={inspectOrder.trackingUrl} /></label>}
                    <label>Estimated delivery<input name="eta" type="date" defaultValue={inspectOrder.eta} /></label>
                  </>}
                  <button className="button lime" disabled={working}>Record update</button>
                </form>}
                <EventLog order={inspectOrder}/>
                {inspectOrder.paymentId&&<button className="button outline" onClick={()=>
                  patch('/admin/orders/'+inspectOrder.id+'/refund-status', {})
                }>Check refund status with Razorpay</button>}
                {inspectOrder.items.map((item, idx) => {
                  const product = data.products.find(p => p.id === item.product)
                  const image = item.preview || (product && productArt(product))
                  return <div className="kfa-item" key={idx}>
                    {image && <img src={image} alt={item.preview ? 'Design preview' : ''} loading="lazy" />}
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
                })}
                <Link className="button outline" to={`/orders/${inspectOrder.id}`}>Open full order page</Link>
              </section>
            )}
          </div>
        )}

        {data && (tab === 'Products' || tab === 'Inventory') &&
          <Catalogue key={tab} products={data.products} inventory={tab === 'Inventory'} initialFilter={initialStock} {...{query, setQuery, working}} save={patch} />}

        {data && tab === 'Sports' && (
          <div className="kfa-card kfa-grid">
            {data.sports?.map(s => (
              <div className="kfa-mini" key={s.id}><strong>{s.name}</strong><small>{s.group}</small></div>
            ))}
          </div>
        )}

        {data && tab === 'Customers' && (
          <div className="kfa-card kfa-table-wrap">
            <input type="search" aria-label="Search customers" placeholder="Name or email" value={query} onChange={e => setQuery(e.target.value)} />
            {!data.customers?.length ? <p className="kfa-empty">No registered users yet.</p> : (
              <table className="kfa-table">
                <thead><tr><th>Name</th><th>Email</th><th>Role</th><th>Orders</th></tr></thead>
                <tbody>{data.customers.filter(c => (c.name + " " + c.email).toLowerCase().includes(query.trim().toLowerCase())).map(c => <tr key={c.email}><td>{c.name}</td><td>{c.email}</td><td><span className="kfa-pill">{c.role}</span></td><td><button className="kfa-link" disabled={!customerOrders.get(c.email)} onClick={() => {navigate("Orders"); setOrderTerm(c.email)}}>{customerOrders.get(c.email) ?? 0}</button></td></tr>)}</tbody>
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
            <h2>Published patterns</h2>
            <input type="search" aria-label="Search patterns" placeholder="Pattern, collection or garment" value={query} onChange={e => setQuery(e.target.value)} />
            {data.patterns?.length > 0 && (
              <div className="kfa-list" style={{ marginTop: 18 }}>
                {data.patterns.filter(p => (p.name + " " + p.category + " " + p.family).toLowerCase().includes(query.trim().toLowerCase())).map(p => (
                  <div className="kfa-row" key={p.name}>
                    <div className="kfa-pattern-thumb"><img src={p.thumbnail || p.tile} alt="" loading="lazy" /><div><strong>{p.name}</strong><small>{p.category} · {p.family || 'All garments'}</small></div></div>
                    <button type="button" className="icon-btn" aria-label={`Delete ${p.name}`} onClick={() => removePattern(p.name)}><Trash2 size={17} /></button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {data && tab === 'Templates' && (
          <div className="kfa-card"><input type="search" aria-label="Search templates" placeholder="Name or pattern" value={query} onChange={e => setQuery(e.target.value)} /><div className="kfa-grid kfa-template-grid">
            {looks.filter(l => (l.name + " " + l.pattern).toLowerCase().includes(query.trim().toLowerCase())).map(l => (
              <div className="kfa-mini" key={l.id}>
                {l.hasImage && <img src={`/art/looks/jersey-${l.id}.webp?fit=2`} alt="" loading="lazy" />}<strong>{l.name}</strong>
                <small>{l.pattern}{l.backPattern ? ` / ${l.backPattern}` : ''}</small>
                <div className="kfa-swatches">{l.colors.map((c, i) => <span key={i} style={{ background: c }} />)}</div>
              </div>
            ))}
          </div></div>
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
            onChange={() => setDirty(true)}
            onSubmit={async e => {
              e.preventDefault()
              const f = new FormData(e.currentTarget)
              if (await patch('/admin/settings', Object.fromEntries(f))) setDirty(false)
            }}
          >
            <h2>Store identity</h2>
            <label>Store name<input name="storeName" minLength={2} maxLength={60} defaultValue={data.settings?.storeName || 'KITFORGE'} required /></label>
            <label>Support email<input name="supportEmail" type="email" defaultValue={data.settings?.supportEmail || ''} placeholder="Not configured" /></label>
            <h2>Storefront messaging</h2>
            <label>Store announcement<input name="announcement" defaultValue={data.settings?.announcement || ''} maxLength={160} placeholder="Optional announcement" /></label>
            <p className="kfa-empty">Payment mode: <strong>{data.settings?.paymentMode || 'demo'}</strong> (configured via server environment variables only).</p>
            <button className="button lime" type="submit" disabled={working}>Save settings</button>
          </form>
        )}
      </section>
    </div>
  )
}
