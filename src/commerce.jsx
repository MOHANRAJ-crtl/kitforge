import {t} from './language'
import {Orders,EventLog,FulfillmentTimeline} from './Tracking'
import { lazy, useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { ArrowRight, CheckCircle2, Package, Trash2 } from 'lucide-react'
import { api, money, productArt,readStore,writeStore } from './shared'
import { openPayment } from './payment'

const AdminDashboard = lazy(() => import('./AdminDashboard'))

export function SignIn({ session, setSession }) {
  const [create, setCreate] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [params] = useSearchParams()
  const next = params.get('next')
  const navigate = useNavigate()
  async function submit(e) {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      const data = await api(create ? '/register' : '/login', {
        method: 'POST',
        body: Object.fromEntries(new FormData(e.currentTarget)),
      })
      setSession(data)
      navigate(
        next?.startsWith('/') && !next.startsWith('//') ? next : '/account',
        { replace: true },
      )
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <main className="section interior">
      <div className="form-card">
        <h1>{t(create ? 'Create an account.' : 'Sign in.')}</h1>
        {session ? (
          <>
            <p>You’re signed in as {session.user.name}.</p>
            <Link className="button lime" to="/account">
              Go to account
            </Link>
          </>
        ) : (
          <>
            <form className="stack" onSubmit={submit}>
              {create && (
                <label>
                  {t('Name')}
                  <input
                    name="name"
                    autoComplete="name"
                    required
                    maxLength="90"
                  />
                </label>
              )}
              <label>
                {t('Email')}
                <input
                  name="email"
                  type="email"
                  autoComplete="email"
                  required
                />
              </label>
              <label>
                {t('Password')}
                <input
                  name="password"
                  type="password"
                  autoComplete={create ? 'new-password' : 'current-password'}
                  minLength="8"
                  maxLength="100"
                  required
                />
              </label>
              <p role="alert" className="error">
                {error}
              </p>
              <button className="button lime" disabled={busy}>
                {t(create ? 'Create account' : 'Sign in')} <ArrowRight size={17} />
              </button>
            </form>
            <button
              className="text-button"
              onClick={() => {
                setCreate(!create)
                setError('')
              }}
            >
              {create
                ? 'Already have an account? Sign in'
                : 'New to KITFORGE? Create an account'}
            </button>
          </>
        )}
      </div>
    </main>
  )
}
function SignInPrompt({ next }) {
  return (
    <main className="section interior">
      <h1>Sign in to continue.</h1>
      <Link
        className="button lime"
        to={`/signin?next=${encodeURIComponent(next)}`}
      >
        Sign in or create an account <ArrowRight size={17} />
      </Link>
    </main>
  )
}
export function useResource(path, session, revision = 0, keepDuringRefresh = false) {
  const previousRequest = useRef(null)
  const [result, setResult] = useState({ data: null, error: '', loading: true })
  useEffect(() => {
    let current = true
    const previous = previousRequest.current
    const sameResource = previous?.path === path && previous?.session === session
    previousRequest.current = { path, session }
    setResult(result => ({ data: keepDuringRefresh && sameResource ? result.data : null, error: '', loading: true }))
    if (path)
      api(path, {}, session)
        .then((data) => {
          if (current) setResult({ data, error: '', loading: false })
        })
        .catch((error) => {
          if (current)
            setResult({ data: null, error: error.message, loading: false })
        })
    return () => {
      current = false
    }
  }, [path, session, revision, keepDuringRefresh])
  return result
}
export function Account({ session, setSession }) {
  const {
    data: orders,
    error,
    loading,
  } = useResource(session ? '/orders' : null, session)
  const [message,notify]=useState('')
  const [read,mark]=useState(()=>readStore('updates:'+session?.user.email,{}))
  const updates=(orders||[]).filter(o=>o.events?.length&&read[o.id]!==o.version)

  const designs = useResource(session ? '/designs' : null, session)
  if (!session) return <SignInPrompt next="/account" />
  return (
    <main className="section interior">
      <div className="row-title">
        <div>
          <h1>{t('Your account.')}</h1>
          <p>
            {session.user.name} · {session.user.email}
          </p>
        </div>
        <button className="button outline" onClick={() => setSession(null)}>
          {t('Sign out')}
        </button>
      </div>
      {updates.length>0&&<section className="form-card stack">
        <h2>{t('Notifications')}</h2>
        {updates.map(o=><Link key={o.id} to={'/orders/'+o.id}>{o.id} &middot; {t(o.status)} &middot; {new Date(o.events.at(-1).at).toLocaleString(document.documentElement.lang+'-IN')}</Link>)}
        <button className="button outline" onClick={()=>{
          const next={...read,...Object.fromEntries(updates.map(o=>[o.id,o.version]))}
          try{writeStore('updates:'+session.user.email,next);mark(next)}catch(e){notify(e.message)}
        }}>{t('Mark as read')}</button>
      </section>}
      <div className="account-links">
        <button className="button outline" onClick={async()=>{try{await api('/preferences',{method:'PUT',body:{address:null}},session);notify('Saved address cleared.')}catch(e){notify(e.message)}}}>{t('Clear saved address')}</button>
        <span role="status">{message}</span>
        <Link className="button outline" to="/wishlist">
          {t('Wishlist')}
        </Link>
        <Link className="button outline" to="/polls">
          {t('Team polls')}
        </Link>
        <Link className="button outline" to="/tracking">
          {t('Order tracking')}
        </Link>
        {session.user.role === 'admin' && (
          <Link className="button lime" to="/admin">
            Admin dashboard
          </Link>
        )}
      </div>
      <section className="directory-group">
        <h2>{t('Orders')}</h2>
      {loading && <p>Loading orders…</p>}
        {error && <p className="error">{error}</p>}
        {orders?.length === 0 && (
          <p className="empty">You haven’t placed any orders.</p>
        )}
        {orders?.length>0&&<Orders orders={orders}/>}
      </section>
      <section className="directory-group">
        <h2>{t('Saved designs')}</h2>
        {designs.loading && <p>Loading designs…</p>}
        {designs.error && <p className="error">{designs.error}</p>}
        {designs.data?.length === 0 && (
          <p className="empty">You haven’t saved any account designs.</p>
        )}
        {designs.data?.map((d) => (
          <Link
            className="order-row"
            key={d.id}
            to={`/studio/${d.product}?design=${d.id}`}
          >
            <strong>{d.title}</strong>
            <ArrowRight size={17} />
          </Link>
        ))}
      </section>
    </main>
  )
}
function totals(items, products) {
  const subtotal = items.reduce(
    (sum, item) =>
      sum +
      (products.find((p) => p.id === item.product)?.price || 0) * item.quantity,
    0,
  )
  const fee = subtotal >= 1999 || subtotal === 0 ? 0 : 99
  return { subtotal, fee, total: subtotal + fee }
}
function Summary({ total, subtotal, fee, children }) {
  return (
    <aside className="summary">
      <h2>{t('Order summary')}</h2>
      <div>
        <span>Subtotal</span>
        <strong>{money(subtotal)}</strong>
      </div>
      <div>
        <span>Shipping</span>
        <strong>{fee ? money(fee) : 'Free'}</strong>
      </div>
      <div className="summary-total">
        <strong>Total</strong>
        <strong>{money(total)}</strong>
      </div>
      {children}
    </aside>
  )
}
export function Cart({ cart, setCart, products }) {
  const [error, setError] = useState('')
  const invalid = cart.some(
    (item) => !products.some((p) => p.id === item.product),
  )
  function update(items) {
    try {
      setCart(items)
    } catch (err) {
      setError(err.message)
    }
  }
  return (
    <main className="section interior">
      <h1>{t('Shopping bag.')}</h1>
      {!cart.length ? (
        <div className="empty">
          <p>{t('Your bag is empty.')}</p>
          <Link className="button lime" to="/shop">
            Explore teamwear <ArrowRight size={17} />
          </Link>
        </div>
      ) : (
        <div className="commerce-grid">
          <div>
            <p role="alert" className="error">
              {error}
            </p>
            {cart.map((item) => {
              const p = products.find((p) => p.id === item.product)
              return (
                <article className="cart-line" key={item.key}>
                  {p && <img src={item.preview || productArt(p, false, item.color)} alt="" />}
                  <div>
                    <strong>
                      {p ? (
                        <Link to={`/product/${p.id}`}>{p.name}</Link>
                      ) : (
                        'Unavailable product'
                      )}
                    </strong>
                    <p>
                      {item.design ? 'Customized · ' : ''}
                      {item.fit} ·{' '}
                      {item.players?.length
                        ? `${item.players.length} player entries`
                        : item.size}
                    </p>
                    {item.design&&<p>{item.design.name} {item.design.number}</p>}

                      {p && <p>{money(p.price)} per item</p>}
                    {item.players?.length ? (
                      <small>{item.quantity} items</small>
                    ) : (
                      <label>
                        {t('Quantity')}
                        <input
                          type="number"
                          min="1"
                          max="200"
                          value={item.quantity}
                          onChange={(e) => {
                            const q = Number(e.target.value)
                            if (Number.isInteger(q) && q >= 1 && q <= 200)
                              update(
                                cart.map((x) =>
                                  x.key === item.key
                                    ? { ...x, quantity: q }
                                    : x,
                                ),
                              )
                          }}
                        />
                      </label>
                    )}
                  </div>
                  <button
                    type="button"
                    className="icon-btn"
                    aria-label="Remove item"
                    onClick={() =>
                      update(cart.filter((x) => x.key !== item.key))
                    }
                  >
                    <Trash2 size={19} />
                  </button>
                </article>
              )
            })}
          </div>
          <Summary {...totals(cart, products)}>
            {invalid ? (
              <p className="error">Remove unavailable items to check out.</p>
            ) : (
              <Link to="/checkout" className="button lime">
                {t('Checkout')} <ArrowRight size={18} />
              </Link>
            )}
          </Summary>
        </div>
      )}
    </main>
  )
}
export function Checkout({ cart, setCart, session, products, paymentMode }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const request = useRef(null)
  const submitting = useRef(false)
  const [remember,setRemember]=useState(false)
  const prefs=useResource(session?'/preferences':null,session)
  const payOnline = paymentMode === 'razorpay'
  const navigate = useNavigate()

  if (!session) return <SignInPrompt next="/checkout" />
  if (!cart.length)
    return (
      <main className="section interior">
        <h1>{t('Your bag is empty.')}</h1>
        <Link className="button lime" to="/shop">
          Shop teamwear
        </Link>
      </main>
    )
  async function submit(e) {
    e.preventDefault()
    if (submitting.current) return
    submitting.current = true
    setBusy(true)
    setError('')
    try {
      const shipping = Object.fromEntries(new FormData(e.currentTarget))
      if(remember)await api('/preferences',{method:'PUT',body:{address:shipping}},session)
      const fingerprint = JSON.stringify([
        session.user.email,
        ...cart.map(({ key, quantity }) => [key, quantity]),
      ])
      if (request.current?.fingerprint !== fingerprint) {
        let saved
        try {
          saved = JSON.parse(
            sessionStorage.getItem('kitforge:checkout-request'),
          )
        } catch {}
        request.current =
          saved?.fingerprint === fingerprint
            ? saved
            : { fingerprint, id: crypto.randomUUID() }
        try {
          sessionStorage.setItem(
            'kitforge:checkout-request',
            JSON.stringify(request.current),
          )
        } catch {}
      }
      const body = {
        shipping,
        items: cart.map(({ key, localOnly, ...item }) => item),
        requestId: request.current.id,
      }
      let orderId
      if (payOnline) {
        const entry = await api(
          '/payment/start',
          { method: 'POST', body },
          session,
        )
        if (entry.completed) orderId = entry.completed
        else {
          const proof = await openPayment(entry, shipping, session.user.email)
          const result = await api(
            `/payment/${entry.id}/verify`,
            { method: 'POST', body: proof },
            session,
          )
          orderId = result.id
        }
      } else {
        const result = await api('/orders', { method: 'POST', body }, session)
        orderId = result.id
      }
      setCart([])
      try {
        sessionStorage.removeItem('kitforge:checkout-request')
      } catch {}
      navigate(`/orders/${orderId}?placed=1`, { replace: true })
    } catch (err) {
      setError(err.message)
    } finally {
      submitting.current = false
      setBusy(false)
    }
  }
  return (
    <main className="section interior">
      <h1>{t('Checkout.')}</h1>
      <div className="commerce-grid">
        <form className="form-card stack" id="checkout" onSubmit={submit}>
          <h2>{t('Delivery details')}</h2>
          {prefs.data?.address&&<button type="button" className="button outline" onClick={e=>{
            const form=e.currentTarget.form
            for(const [k,v] of Object.entries(prefs.data.address))form.elements.namedItem(k).value=v
          }}>{t('Use saved address')}</button>}
          <label><input type="checkbox" checked={remember} onChange={e=>setRemember(e.target.checked)}/> {t('Save this address to my account at checkout')}</label>
          <label>
            {t('Full name')}
            <input
              name="name"
              defaultValue={session.user.name}
              required
              autoComplete="name"
              minLength="2"
              maxLength="90"
            />
          </label>
          <label>
            {t('Street address')}
            <textarea
              name="address"
              required
              autoComplete="street-address"
              minLength="8"
              maxLength="250"
            />
          </label>
          <div className="choice">
            <label>
              {t('City')}
              <input
                name="city"
                autoComplete="address-level2"
                minLength="2"
                maxLength="70"
                required
              />
            </label>
            <label>
              {t('State')}
              <input
                name="state"
                autoComplete="address-level1"
                minLength="2"
                maxLength="70"
                required
              />
            </label>
          </div>
          <div className="choice">
            <label>
              {t('PIN code')}
              <input
                name="pin"
                inputMode="numeric"
                pattern="[1-9][0-9]{5}"
                maxLength="6"
                autoComplete="postal-code"
                required
              />
            </label>
            <label>
              {t('Mobile number')}
              <input
                name="phone"
                inputMode="numeric"
                pattern="[6-9][0-9]{9}"
                maxLength="10"
                autoComplete="tel-national"
                required
              />
            </label>
          </div>
          <p role="alert" className="error">
            {error}
          </p>
        </form>
        <Summary {...totals(cart, products)}>
          <p className="muted">
            {payOnline
              ? 'Pay securely with Razorpay.'
              : t('Demo checkout. No payment or shipment will occur.')}
          </p>
          <button className="button lime" form="checkout" disabled={busy} aria-busy={busy}>
            {busy
              ? 'Processing…'
              : payOnline
                ? 'Pay with Razorpay'
                : t('Place demo order')}{' '}
            <ArrowRight size={17} />
          </button>
        </Summary>
      </div>
    </main>
  )
}
export function Tracking({ session, products }) {
  const navigate = useNavigate()
  const { id } = useParams()
  const [revision, refresh] = useState(0)
  const { data, error, loading } = useResource(
    session && id ? `/orders/${encodeURIComponent(id)}` : null, session, revision,
  )
  const order = data?.id === id ? data : null
  if (id && !session) return <SignInPrompt next={`/tracking/${encodeURIComponent(id)}`} />
  return (
    <main className="section interior tracking-page">
      <h1>{t('Order tracking.')}</h1>
      <form className="form-card tracking-lookup" onSubmit={e => {
        e.preventDefault()
        const key = new FormData(e.currentTarget).get('order').trim().toLowerCase()
        if (key === id) refresh(n => n + 1)
        else navigate(`/tracking/${encodeURIComponent(key)}`)
      }}>
        <label>{t('Order ID')}
          <input key={id} name="order" defaultValue={id || ''} required
            pattern="[a-fA-F0-9]{24}" title={t('Enter the 24-character order ID')} spellCheck={false} />
        </label>
        <button className="button lime">{t('Track order')} <ArrowRight size={17} /></button>
        <Link to="/account">{t('Find orders in your account')}</Link>
      </form>
      {id && loading && <p role="status">{t('Loading order…')}</p>}
      {id && error && <p role="alert" className="error">{error}</p>}
      {order && <div className="commerce-grid">
        <div className="form-card stack">
          <FulfillmentTimeline order={order} />
          <div className="tracking-actions">
            <button className="button outline" onClick={() => refresh(n => n + 1)}>{t('Refresh tracking')}</button>
            <Link className="button outline" to={`/orders/${order.id}`}>{t('View order details')}</Link>
            {order.supportEmail ? <a className="button outline" href={`mailto:${order.supportEmail}?subject=${encodeURIComponent('KITFORGE order ' + order.id)}`}>{t('Support')}</a> :
              <Link className="button outline" to="/info/contact">{t('Support')}</Link>}
          </div>
        </div>
        <aside className="form-card stack">
          <h2>{t('Order summary')}</h2>
          <small className="tracking-id">{order.id}</small>
          {order.items.map((item, index) => {
            const product = products.find(p => p.id === item.product)
            const thumbnail = item.preview || (product && productArt(product))
            return <div className="tracking-item" key={index}>
              {thumbnail && <img src={thumbnail} alt="" loading="lazy" />}
              <span><strong>{item.name}</strong><br />{item.quantity} × {money(item.unitPrice)}</span>
            </div>
          })}
          <strong>{t('Total')} {money(order.total)}</strong>
          <h2>{t('Delivery information')}</h2>
          {order.shipping && <address>{order.shipping.name}<br />{order.shipping.address}<br />{order.shipping.city}, {order.shipping.state} {order.shipping.pin}</address>}
          {order.courier && <p>{order.courier}</p>}
          {order.tracking && <p>{t('Tracking reference')} {order.tracking}</p>}
          {order.eta && <p>{t('Estimated delivery')} {order.eta}</p>}
          {!order.tracking && <p>{t('Shipment information is pending.')}</p>}
          {order.payment !== 'Demo order' && order.trackingUrl?.startsWith('https://') &&
            <a href={order.trackingUrl} target="_blank" rel="noreferrer">{t('Track with courier')}</a>}
        </aside>
      </div>}
    </main>
  )
}
function downloadSpecification(orderId, item, index) {
  const file = new Blob([JSON.stringify(item, null, 2)], {
    type: 'application/json',
  })
  const url = URL.createObjectURL(file)
  Object.assign(document.createElement('a'), {
    href: url,
    download: `kitforge-${orderId}-item-${index + 1}.json`,
  }).click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
export function Order({ session, carrierTracking, add }) {
  const navigate=useNavigate()
  const [problem,setProblem]=useState('')
  const { id } = useParams()
  const [params] = useSearchParams()
  const { data, error, loading } = useResource(
    session ? `/orders/${id}` : null,
    session,
  )
  const carrier = useResource(
    data?.tracking && carrierTracking ? `/orders/${id}/carrier` : null,
    session,
  )
  if (!session) return <SignInPrompt next={`/orders/${id}`} />
  return (
    <main className="section interior">
      <h1>{t(params.get('placed') ? 'Order placed.' : 'Order details.')}</h1>
      {data?.payment === 'Demo order' && params.get('placed') === '1' && <p className="kf-order-confirmed" role="status"><CheckCircle2 size={22} />{t('Demo order confirmed')}</p>}
      {loading && <p>Loading order…</p>}
      {error && <p className="error">{error}</p>}
      {data && (
        <div className="commerce-grid">
          <div className="form-card stack">
            <h2>Order {data.id}</h2>
            <div className="pill">
              <CheckCircle2 size={16} />
              {t(data.status)}
            </div>
            <Link className="button outline" to={`/tracking/${data.id}`}>{t("Track order")}</Link>
            <EventLog order={data}/>
            <Link className="button outline" to="/info/contact">{t('Support')}</Link>
            {data.supportEmail&&<a className="button outline" href={`mailto:${data.supportEmail}?subject=${encodeURIComponent('KITFORGE order '+data.id)}`}>
              {t('Contact support')}
            </a>}
            {data.tracking && (
              <p>
                Tracking reference {data.tracking}
                {carrier.data && (
                  <>
                    <br />
                    {carrier.data.carrierStatus}
                  </>
                )}
              </p>
            )}
            <button className="button outline" onClick={()=>{
              try{add(data.items.map(({unitPrice,name,...line})=>line));navigate('/cart')}
              catch(e){setProblem(e.message)}
            }}>{t('Reorder at current prices')}</button>
            {problem&&<p role="alert">{problem}</p>}
            <div className="order-items">
              {data.items.map((item, i) => (
                <details key={i}>
                  <summary>
                    {item.quantity} × {item.name}
                    {item.design ? ' · customized' : ''}
                  </summary>
                  {item.preview&&<img className="order-preview" src={item.preview} alt="Ordered kit design"/>}
                  <p>
                    {item.fit} ·{' '}
                    {item.players.length
                      ? 'Individual player sizes'
                      : item.size}{' '}
                    · {item.color}
                  </p>
                  {item.players.length > 0 && (
                    <ul>
                      {item.players.map((player, index) => (
                        <li key={index}>
                          {player.name || 'Unnamed player'}{' '}
                          {player.number && `#${player.number}`} · {player.size}{' '}
                          · Qty {player.quantity}
                        </li>
                      ))}
                    </ul>
                  )}
                  {item.design && (
                    <button
                      className="button outline"
                      onClick={() => downloadSpecification(data.id, item, i)}
                    >
                      {t('Download design settings')}
                    </button>
                  )}
                </details>
              ))}
            </div>
            <p>
              {data.shipping.name}
              <br />
              {data.shipping.address}
              <br />
              {data.shipping.city}, {data.shipping.state} {data.shipping.pin}
            </p>
            <Link to="/account">Back to your account →</Link>
          </div>
          <Summary
            subtotal={data.subtotal}
            fee={data.shippingFee}
            total={data.total}
          />
        </div>
      )}
    </main>
  )
}
export function Bulk({ sports, session }) {
  const [state, setState] = useState({ error: '', id: '', busy: false })
  async function submit(e) {
    e.preventDefault()
    const form = e.currentTarget
    const body = Object.fromEntries(new FormData(form))
    setState({ error: '', id: '', busy: true })
    try {
      const data = await api('/quotes', {
        method: 'POST',
        body: { ...body, quantity: Number(body.quantity) },
      })
      setState({ id: data.id, error: '', busy: false })
      form.reset()
    } catch (err) {
      setState({ error: err.message, id: '', busy: false })
    }
  }
  return (
    <main className="section interior split">
      <div>
        <h1>Team & bulk orders.</h1>
        <p className="section-intro">
          Tell us what your club, school, academy or organization needs.
        </p>
      </div>
      <form className="form-card stack" onSubmit={submit}>
        <h2>Request a quote</h2>
        <label>
          Team or organization
          <input name="team" required minLength="2" maxLength="100" />
        </label>
        <label>
          {t('Email')}
          <input
            name="email"
            type="email"
            defaultValue={session?.user.email}
            required
            maxLength="254"
          />
        </label>
        <label>
          Sport
          <select name="sport" aria-label="Sport" required>
            <option value="">Choose a sport</option>
            {sports.map((s) => (
              <option key={s.id}>{s.name}</option>
            ))}
          </select>
        </label>
        <label>
          Estimated quantity
          <input name="quantity" type="number" min="1" max="10000" required />
        </label>
        <label>
          Details
          <textarea
            name="details"
            maxLength="2000"
            placeholder="Garment types, sizes and preferred delivery date"
          />
        </label>
        <button className="button lime" disabled={state.busy}>
          Request a Quote <ArrowRight size={17} />
        </button>
        <p role="status" className={state.error ? 'error' : ''}>
          {state.error ||
            (state.id ? `Quote request received. Reference ${state.id}` : '')}
        </p>
      </form>
    </main>
  )
}
const stages = ['Placed', 'In production', 'Shipped', 'Delivered', 'Cancelled']
export function Admin({ session, refresh }) {
  const [revision, setRevision] = useState(0)
  const allowed = session?.user.role === 'admin'
  const { data, error, loading } = useResource(
    allowed ? '/admin' : null,
    session,
    revision,
    true,
  )
  if (!session) return <SignInPrompt next="/admin" />
  if (!allowed)
    return (
      <main className="section interior">
        <h1>Administrator access required.</h1>
      </main>
    )
  return (
    <AdminDashboard
      data={data}
      error={error}
      loading={loading}
      session={session}
      reload={() => setRevision((i) => i + 1)}
      refresh={refresh}
    />
  )
}
