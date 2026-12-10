import PatternAdmin from './patternAdmin'
import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { ArrowRight, CheckCircle2, Package, Trash2 } from 'lucide-react'
import { api, money, productArt } from './shared'
import { openPayment } from './payment'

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
        <h1>{create ? 'Create an account.' : 'Sign in.'}</h1>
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
                  Name
                  <input
                    name="name"
                    autoComplete="name"
                    required
                    maxLength="90"
                  />
                </label>
              )}
              <label>
                Email
                <input
                  name="email"
                  type="email"
                  autoComplete="email"
                  required
                />
              </label>
              <label>
                Password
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
                {create ? 'Create account' : 'Sign in'} <ArrowRight size={17} />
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
export function useResource(path, session, revision = 0) {
  const [result, setResult] = useState({ data: null, error: '', loading: true })
  useEffect(() => {
    let current = true
    setResult({ data: null, error: '', loading: true })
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
  }, [path, session, revision])
  return result
}
export function Account({ session, setSession }) {
  const {
    data: orders,
    error,
    loading,
  } = useResource(session ? '/orders' : null, session)
  const designs = useResource(session ? '/designs' : null, session)
  if (!session) return <SignInPrompt next="/account" />
  return (
    <main className="section interior">
      <div className="row-title">
        <div>
          <h1>Your account.</h1>
          <p>
            {session.user.name} · {session.user.email}
          </p>
        </div>
        <button className="button outline" onClick={() => setSession(null)}>
          Sign out
        </button>
      </div>
      <div className="account-links">
        <Link className="button outline" to="/wishlist">
          Wishlist
        </Link>
        <Link className="button outline" to="/tracking">
          Order tracking
        </Link>
        {session.user.role === 'admin' && (
          <Link className="button lime" to="/admin">
            Admin dashboard
          </Link>
        )}
      </div>
      <section className="directory-group">
        <h2>Orders</h2>
        {loading && <p>Loading orders…</p>}
        {error && <p className="error">{error}</p>}
        {orders?.length === 0 && (
          <p className="empty">You haven’t placed any orders.</p>
        )}
        {orders?.map((o) => (
          <Link className="order-row" key={o.id} to={`/orders/${o.id}`}>
            <Package size={21} />
            <span>
              <strong>{o.id}</strong>
              <small>{new Date(o.created).toLocaleDateString('en-IN')}</small>
            </span>
            <span className="pill">{o.status}</span>
            <strong>{money(o.total)}</strong>
          </Link>
        ))}
      </section>
      <section className="directory-group">
        <h2>Saved designs</h2>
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
      <h2>Order summary</h2>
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
      <h1>Shopping bag.</h1>
      {!cart.length ? (
        <div className="empty">
          <p>Your bag is empty.</p>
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
                    {p && <p>{money(p.price)} per item</p>}
                    {item.players?.length ? (
                      <small>{item.quantity} items</small>
                    ) : (
                      <label>
                        Quantity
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
                Checkout <ArrowRight size={18} />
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
  const payOnline = paymentMode === 'razorpay'
  const navigate = useNavigate()
  if (!session) return <SignInPrompt next="/checkout" />
  if (!cart.length)
    return (
      <main className="section interior">
        <h1>Your bag is empty.</h1>
        <Link className="button lime" to="/shop">
          Shop teamwear
        </Link>
      </main>
    )
  async function submit(e) {
    e.preventDefault()
    if (busy) return
    setBusy(true)
    setError('')
    try {
      const shipping = Object.fromEntries(new FormData(e.currentTarget))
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
        items: cart.map(({ key, ...item }) => item),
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
      setBusy(false)
    }
  }
  return (
    <main className="section interior">
      <h1>Checkout.</h1>
      <div className="commerce-grid">
        <form className="form-card stack" id="checkout" onSubmit={submit}>
          <h2>Delivery details</h2>
          <label>
            Full name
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
            Street address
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
              City
              <input
                name="city"
                autoComplete="address-level2"
                minLength="2"
                maxLength="70"
                required
              />
            </label>
            <label>
              State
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
              PIN code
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
              Mobile number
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
              : 'Demo checkout. You won’t be charged.'}
          </p>
          <button className="button lime" form="checkout" disabled={busy}>
            {busy
              ? 'Processing…'
              : payOnline
                ? 'Pay with Razorpay'
                : 'Place demo order'}{' '}
            <ArrowRight size={17} />
          </button>
        </Summary>
      </div>
    </main>
  )
}
export function Tracking() {
  const navigate = useNavigate()
  return (
    <main className="section interior">
      <div className="form-card">
        <h1>Order tracking.</h1>
        <form
          className="stack"
          onSubmit={(e) => {
            e.preventDefault()
            navigate(
              `/orders/${encodeURIComponent(new FormData(e.currentTarget).get('order').trim())}`,
            )
          }}
        >
          <label>
            Order ID
            <input name="order" required maxLength="60" />
          </label>
          <button className="button lime">
            Track order <ArrowRight size={17} />
          </button>
        </form>
        <p>
          <Link to="/account">Find your orders in your account →</Link>
        </p>
      </div>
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
export function Order({ session, carrierTracking }) {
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
      <h1>{params.get('placed') ? 'Order placed.' : 'Order details.'}</h1>
      {loading && <p>Loading order…</p>}
      {error && <p className="error">{error}</p>}
      {data && (
        <div className="commerce-grid">
          <div className="form-card stack">
            <h2>Order {data.id}</h2>
            <div className="pill">
              <CheckCircle2 size={16} />
              {data.status}
            </div>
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
            <p>{data.payment}</p>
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
                      Download design settings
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
          Email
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
  const [tab, setTab] = useState('Products')
  const [message, setMessage] = useState('')
  const [revision, setRevision] = useState(0)
  const [query, setQuery] = useState('')
  const allowed = session?.user.role === 'admin'
  const { data, error, loading } = useResource(
    allowed ? '/admin' : null,
    session,
    revision,
  )
  if (!session) return <SignInPrompt next="/admin" />
  if (!allowed)
    return (
      <main className="section interior">
        <h1>Administrator access required.</h1>
      </main>
    )
  async function update(e, path) {
    e.preventDefault()
    const form = new FormData(e.currentTarget)
    const body = Object.fromEntries(form)
    if (path.includes('/products/')) {
      body.price = Number(body.price)
      body.available = form.has('available')
    }
    try {
      await api(path, { method: 'PATCH', body }, session)
      setMessage('Changes saved.')
      setRevision((i) => i + 1)
      refresh()
    } catch (err) {
      setMessage(err.message)
    }
  }
  return (
    <main className="section interior">
      <h1>Admin dashboard.</h1>
      <div className="admin-kpis">
        {[
          ['Products', data?.products.length],
          ['Orders', data?.orders.length],
          ['Quote requests', data?.quotes.length],
          [
            'Order value',
            data
              ? money(
                  data.orders
                    .filter((o) => o.status !== 'Cancelled')
                    .reduce((s, o) => s + o.total, 0),
                )
              : null,
          ],
        ].map(([name, value]) => (
          <div key={name}>
            <small>{name}</small>
            <strong>{value ?? '…'}</strong>
          </div>
        ))}
      </div>
      <div className="filter-tabs">
        {['Products', 'Orders', 'Quotes', 'Patterns'].map((x) => (
          <button
            key={x}
            className={x === tab ? 'active' : ''}
            onClick={() => {
              setTab(x)
              setQuery('')
            }}
          >
            {x}
          </button>
        ))}
      </div>
      <p role="status">{message}</p>
      {loading && <p>Loading dashboard…</p>}
      {error && <p className="error">{error}</p>}
      {data && tab==='Patterns'&&<PatternAdmin data={data} session={session} reload={()=>setRevision(v=>v+1)}/>}
      {data && tab === 'Products' && (
        <>
          <input
            type="search"
            placeholder="Search catalogue"
            aria-label="Search catalogue"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <div className="admin-list">
            {data.products
              .filter((p) =>
                `${p.name} ${p.sportName}`
                  .toLowerCase()
                  .includes(query.toLowerCase()),
              )
              .map((p) => (
                <form
                  key={p.id}
                  className="admin-row"
                  onSubmit={(e) => update(e, `/admin/products/${p.id}`)}
                >
                  <div>
                    <strong>{p.name}</strong>
                    <small>{p.sportName}</small>
                  </div>
                  <label>
                    Price (₹)
                    <input
                      type="number"
                      name="price"
                      min="1"
                      max="1000000"
                      required
                      defaultValue={p.price}
                    />
                  </label>
                  <label>Garment model<select name="family" defaultValue={p.family}>{['jersey','polo','sleeveless','long','shorts','skirt','hoodie','kit','cricket-kit','tracksuit','football','vneck','cycling','singlet'].map(x=><option key={x}>{x}</option>)}</select></label>
                  <label>Product palette<select name="palette" defaultValue={{'#171b19':'charcoal','#163e7e':'blue','#a72835':'red','#663ca4':'purple'}[p.colors[0]]}>{['charcoal','blue','red','purple'].map(x=><option key={x}>{x}</option>)}</select></label>
                  <label className="checkbox">
                    <input
                      type="checkbox"
                      name="available"
                      defaultChecked={p.available}
                    />{' '}
                    Available
                  </label>
                  <button className="button outline">Save</button>
                </form>
              ))}
          </div>
        </>
      )}
      {data && tab === 'Orders' && (
        <div className="admin-list">
          {data.orders.length === 0 && <p className="empty">No orders yet.</p>}
          {data.orders.map((o) => (
            <form
              key={o.id}
              className="admin-row"
              onSubmit={(e) => update(e, `/admin/orders/${o.id}`)}
            >
              <div>
                <Link to={`/orders/${o.id}`}>
                  <strong>{o.id}</strong>
                </Link>
                <small>
                  {o.owner} · {money(o.total)}
                </small>
              </div>
              <label>
                Status
                <select
                  name="status"
                  aria-label="Status"
                  defaultValue={o.status}
                >
                  {stages.map((s) => (
                    <option key={s}>{s}</option>
                  ))}
                </select>
              </label>
              <label>
                Tracking
                <input
                  name="tracking"
                  defaultValue={o.tracking}
                  maxLength="100"
                />
              </label>
              <button className="button outline">Save</button>
            </form>
          ))}
        </div>
      )}
      {data && tab === 'Quotes' && (
        <div className="admin-list">
          {data.quotes.length === 0 && (
            <p className="empty">No quote requests yet.</p>
          )}
          {data.quotes.map((q) => (
            <div className="admin-row" key={q.id}>
              <div>
                <strong>{q.team}</strong>
                <small>{q.email}</small>
              </div>
              <div>
                {q.sport} · {q.quantity} items
              </div>
              <p>{q.details}</p>
            </div>
          ))}
        </div>
      )}
    </main>
  )
}
