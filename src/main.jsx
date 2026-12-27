import {t, Language} from './language'
import '@fontsource/barlow-condensed/700.css'
import { Component, lazy, Suspense, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import {
  BrowserRouter,
  Link,
  NavLink,
  Route,
  Routes,
  useLocation,
  useNavigate,
  useNavigationType,
  useParams,
  useSearchParams,
} from 'react-router-dom'
import {
  ChevronDown,
  Heart,
  Menu,
  Search,
  ShoppingBag,
  UserRound,
  X,
} from 'lucide-react'
import '@fontsource-variable/inter'
import './style.css'
import { CatalogueSkeleton, RouteLoading } from './Loading'
import './experience.css'
import seed from './seed.json'
import { api, ProductCard, readStore, writeStore } from './shared'
import { Home, Product, Shop, Sports } from './storefront'
import {
  Account,
  Admin,
  Bulk,
  Cart,
  Checkout,
  Order,
  SignIn,
  Tracking,
} from './commerce'

class PageBoundary extends Component {
  state={failed:false}
  static getDerivedStateFromError(){return {failed:true}}
  render(){
    if(!this.state.failed)return this.props.children
    return <main className="section interior" role="alert"><h2>Page unavailable</h2>
      <p>Check your connection and reload to get the latest version.</p>
      <button className="button lime" onClick={()=>location.reload()}>Reload</button></main>
  }
}
const Studio = lazy(() => import('./studio'))
const Render = lazy(() => import('./render'))
const PollList = lazy(() => import('./TeamPoll').then(m => ({ default: m.PollList })))
const PollView = lazy(() => import('./TeamPoll').then(m => ({ default: m.PollView })))
function Brand() {
  return (
    <Link className="brand" to="/" aria-label="KITFORGE home">
      <img src="/art/kf.svg" alt="" />
      <span>KITFORGE</span>
    </Link>
  )
}
function Nav({ sports, count }) {
  const [menu, setMenu] = useState('')
  const [query, setQuery] = useState('')
  const location = useLocation()
  const navigate = useNavigate()
  useEffect(() => {
    setMenu('')
  }, [location.key])
  useEffect(() => {
    const dismiss = (e) => {
      if (e.key === 'Escape') setMenu('')
    }
    document.addEventListener('keydown', dismiss)
    return () => document.removeEventListener('keydown', dismiss)
  }, [])
  const toggle = (name) => setMenu((current) => (current === name ? '' : name))
  const groups = [...new Set(sports.map((x) => x.group))]
  return (
    <header className="header">
      <div className="header-inner">
        <Brand />
        <nav
          className={`main-nav ${menu === 'mobile' ? 'mobile-open' : ''}`}
          aria-label="Main navigation"
        >
          <NavLink className="design-link" to="/studio">
            {t('Design Your Kit')}
          </NavLink>
          <button
            onClick={() => toggle('teamwear')}
            aria-expanded={menu === 'teamwear'}
          >
            {t('Teamwear')} <ChevronDown size={14} />
          </button>
          <button
            onClick={() => toggle('sports')}
            aria-expanded={menu === 'sports'}
          >
            {t('Sports')} <ChevronDown size={14} />
          </button>
          <NavLink to="/shop">{t('Shop')}</NavLink>
          <NavLink to="/bulk">{t('Bulk Orders')}</NavLink>
        </nav>
        <div className="nav-actions"><Language/>
          <button
            aria-label={t('Search')}
            onClick={() => toggle('search')}
            aria-expanded={menu === 'search'}
          >
            <Search />
          </button>
          <Link to="/account" aria-label={t('Account')}>
            <UserRound />
          </Link>
          <Link
            to="/cart"
            className="nav-bag"
            aria-label={`Shopping bag, ${count} items`}
          >
            <ShoppingBag />
            <span>{count}</span>
          </Link>
          <button
            className="mobile-menu"
            aria-label={t('Menu')}
            onClick={() => toggle('mobile')}
            aria-expanded={menu === 'mobile'}
          >
            {menu === 'mobile' ? <X /> : <Menu />}
          </button>
        </div>
      </div>
      {menu === 'search' && (
        <form
          className="nav-panel nav-search"
          onSubmit={(e) => {
            e.preventDefault()
            setMenu('')
            navigate(`/shop?q=${encodeURIComponent(query.trim())}`)
          }}
        >
          <label className="search-field">
            <Search size={20} />
            <input
              autoFocus
              type="search"
              placeholder="Search sports, products and teamwear"
              aria-label="Search catalogue"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </label>
          <button className="button lime">{t('Search')}</button>
        </form>
      )}
      {menu === 'teamwear' && (
        <div className="nav-panel nav-links">
          <Link to="/shop">All teamwear</Link>
          <Link to="/shop?kind=Polo+jersey">Polo jerseys</Link>
          <Link to="/shop?kind=Match+shorts">Match shorts</Link>
          <Link to="/bulk">Team & bulk orders</Link>
        </div>
      )}
      {menu === 'sports' && (
        <div className="nav-panel">
          <div className="mega">
            {groups.map((group) => (
              <div key={group}>
                <strong>{group}</strong>
                {sports
                  .filter((x) => x.group === group)
                  .map((s) => (
                    <Link key={s.id} to={`/sports/${s.id}`}>
                      {s.name}
                    </Link>
                  ))}
              </div>
            ))}
          </div>
          <Link className="button lime" to="/sports">
            View All Sports
          </Link>
        </div>
      )}
    </header>
  )
}
const pages = {
  about: [
    'About KITFORGE',
    'KITFORGE brings sportswear and team personalization together in a single catalogue and 3D designer.',
  ],
  shipping: [
    'Shipping policy',
    'Demo shipping uses a ₹99 charge for subtotals under ₹1,999. India is the supported destination in this installation. Delivery timelines and carrier terms can be set before launch.',
  ],
  returns: [
    'Return policy',
    'The merchant’s returns and custom-product policies will appear here when available.',
  ],
  privacy: [
    'Privacy policy',
    'The local installation stores account, design and order data to support the storefront. The merchant’s privacy notice will appear here when available.',
  ],
  terms: [
    'Terms and conditions',
    'This installation supports demonstration products and orders. Merchant terms will appear here when available.',
  ],
  contact: [
    'Contact',
    'For team orders or a quote, use the Bulk Orders form. Store contact details will appear here when available.',
  ],
  social: [
    'Social media',
    'KITFORGE social profiles will appear here when official profile URLs are available.',
  ],
}
function Footer() {
  return (
    <footer className="footer">
      <div className="footer-grid">
        <div>
          <Brand />
          <p>Custom performance sportswear for athletes and teams.</p>
        </div>
        <div>
          <strong>{t('Shop')}</strong>
          <Link to="/sports">Shop by sport</Link>
          <Link to="/shop">{t('Teamwear')}</Link>
          <Link to="/studio">3D Designer</Link>
          <Link to="/bulk">{t('Bulk Orders')}</Link>
          <Link to="/polls">{t('Team Poll')}</Link>
          <Link to="/account">{t('Saved designs')}</Link>
        </div>
        <div>
          <strong>{t('Support')}</strong>
          <Link to="/tracking">{t('Order tracking')}</Link>
          <Link to="/info/contact">{t('Contact')}</Link>
          <Link to="/info/shipping">{t('Shipping policy')}</Link>
          <Link to="/info/returns">{t('Return policy')}</Link>
        </div>
        <div>
          <strong>KITFORGE</strong>
          <Link to="/info/about">{t('About us')}</Link>
          <Link to="/info/privacy">{t('Privacy policy')}</Link>
          <Link to="/info/terms">{t('Terms and conditions')}</Link>
          <Link to="/info/social">{t('Social media')}</Link>
        </div>
      </div>
      <div className="footer-end">
        <span>Designed by you. Built for the game.</span>
        <span>© {new Date().getFullYear()} KitForge</span>
      </div>
    </footer>
  )
}
function Info() {
  const { page } = useParams()
  const item = pages[page]
  return item ? (
    <main className="section interior narrow">
      <h1>{t(item[0])}</h1>
      <p>{t(item[1])}</p>
      {page === 'contact' && (
        <Link className="button lime" to="/bulk">
          Request a Quote
        </Link>
      )}
    </main>
  ) : (
    <Missing />
  )
}
function Missing() {
  return (
    <main className="section interior">
      <h1>Page not found.</h1>
      <Link className="button lime" to="/shop">
        Browse the shop
      </Link>
    </main>
  )
}
function SportRoute(props) {
  const { id } = useParams()
  const sport = props.sports.find((x) => x.id === id)
  return sport ? <Shop key={id} {...props} sport={sport} /> : <Missing />
}
function ProductRoute(props) {
  const { id } = useParams()
  const p = props.products.find((x) => x.id === id)
  return p ? <Product key={id} {...props} p={p} /> : <Missing />
}
function StudioRoute(props) {
  const { id } = useParams()
  const [params] = useSearchParams()
  const product = props.products.find((x) => x.id === id)
  return product ? (
    <Studio
      key={id}
      {...props}
      {...{ product }}
      chosenColor={params.get('color')}
      designId={params.get('design')}
    />
  ) : (
    <Missing />
  )
}
function SessionGate() {
  const [cached] = useState(() => readStore('session', null))
  const [initial, ready] = useState(cached ? undefined : null)
  const [error, fail] = useState('')
  useLayoutEffect(() => {
    document.getElementById('forge-boot')?.remove()
    const sync = event => {
      if (event.type === 'storage' && event.key !== 'kitforge:session' && event.key !== null) return
      if (event.type === 'pageshow' && !event.persisted) return
      window.location.reload()
    }
    const expire = event => {
      if (readStore('session', null)?.token !== event.detail) return
      window.dispatchEvent(new Event('kitforge-save-draft'))
      localStorage.removeItem('kitforge:session')
      const next = location.pathname === '/signin' ? '/account' : location.pathname + location.search
      location.replace('/signin?expired=1&next=' + encodeURIComponent(next))
    }
    window.addEventListener('kitforge-expired', expire)
    window.addEventListener('storage', sync)
    window.addEventListener('pageshow', sync)
    if (cached) api('/session', {}, cached).then(user => {
      if (readStore('session', null)?.token === cached.token) ready({token: cached.token, user})
    }).catch(e => fail(e.message))
    return () => {
      window.removeEventListener('kitforge-expired', expire)
      window.removeEventListener('storage', sync)
      window.removeEventListener('pageshow', sync)
    }
  }, [cached])
  if (initial === undefined) return <main className="section interior">
    {error ? <><p role="alert">{error}</p><button className="button lime" onClick={()=>location.reload()}>Retry</button></> : <p role="status">Checking session...</p>}
  </main>
  return <App initial={initial} />
}

// All tabs checking out the same bag must submit the same idempotency key.
function revisedBag(items) {
  if (!items.length) return []
  return [{...items[0], checkoutId:crypto.randomUUID()}, ...items.slice(1)]
}

function bagKeys(session) {
  const owner = session?.user.email || 'guest'
  return ['cart:' + owner, 'wishlist:' + owner]
}

function App({ initial }) {
  const [,setLocale]=useState(document.documentElement.lang)
  useEffect(()=>{
    const update=()=>setLocale(document.documentElement.lang)
    window.addEventListener('kitforge-language',update)
    return ()=>window.removeEventListener('kitforge-language',update)
  },[])
  const [catalogue, setCatalogue] = useState(seed)
  const [session, setSessionState] = useState(initial)
  const [cartKey, wishlistKey] = bagKeys(session)
  const [cart, setCartState] = useState(() => readStore(cartKey, []).filter(item => item.product !== 'cricket-3'))
  const [wishlist, setWishlist] = useState(() => readStore(wishlistKey, []))
  useEffect(() => {
    const syncBag = event => {
      if (event.key === 'kitforge:' + cartKey) setCartState(readStore(cartKey, []))
      if (event.key === 'kitforge:' + wishlistKey) setWishlist(readStore(wishlistKey, []))
    }
    window.addEventListener('storage', syncBag)
    return () => window.removeEventListener('storage', syncBag)
  }, [cartKey, wishlistKey])
  const [alert, setAlert] = useState('')
  const loc = useLocation()
  useEffect(()=>{
    if(!session)return
    const sync=()=>api('/preferences',{method:'PUT',body:{language:document.documentElement.lang}},session).catch(e=>setAlert(e.message))
    window.addEventListener('kitforge-language',sync)
    return ()=>window.removeEventListener('kitforge-language',sync)
  },[session])
  const rendering = import.meta.env.DEV && loc.pathname === '/__render'
  const navigation = useNavigationType()
  const scrollPositions = useRef(new Map())
  useLayoutEffect(() => {
    document.getElementById('forge-boot')?.remove()
    document.getElementById('forge-start-error')?.remove()
    const previous = history.scrollRestoration
    history.scrollRestoration = 'manual'
    return () => { history.scrollRestoration = previous }
  }, [])
  useLayoutEffect(() => {
    window.scrollTo(0, navigation === 'POP' ? scrollPositions.current.get(loc.key) ?? 0 : 0)
    const savePosition = () => scrollPositions.current.set(loc.key, window.scrollY)
    window.addEventListener('scroll', savePosition, { passive: true })
    return () => window.removeEventListener('scroll', savePosition)
  }, [loc.key, navigation])
  const [ready,setReady]=useState(false)
  const [catalogueError, setCatalogueError] = useState('')
  const demoFallback = import.meta.env.DEV || new URLSearchParams(loc.search).get('demo') === '1'
  function refresh() {
    setCatalogueError('')
    api('/catalogue')
      .then((data) => {
        setCatalogue(data)
        setReady(true)
        setCatalogueError('')
      })
      .catch((err) => {
        if (!demoFallback) {
          setCatalogueError(err.message || 'Could not load catalogue from server.')
        }
      })
  }
  useEffect(() => {
    if (!rendering) refresh()
  }, [rendering])
  function setSession(value) {
    const [bag, wishes] = bagKeys(value)
    let items = readStore(bag, [])
    let likes = readStore(wishes, [])
    if (value && !session) {
      const incoming = cart.filter(item => !items.some(saved => saved.key === item.key))
      if (incoming.length) items = revisedBag([...items, ...incoming])
      likes = [...new Set([...likes, ...wishlist])]
      writeStore(bag, items)
      writeStore(wishes, likes)
    }
    if (value) writeStore('session', value)
    else localStorage.removeItem('kitforge:session')
    if (value && !session) {
      localStorage.removeItem('kitforge:' + cartKey)
      localStorage.removeItem('kitforge:' + wishlistKey)
    }
    setCartState(items)
    setWishlist(likes)
    setSessionState(value)
    if(value)api('/preferences',{},value).then(p=>{
      if(p.language&&readStore('session',null)?.token===value.token){
        document.documentElement.lang=p.language
        try{localStorage.setItem('kitforge:language',p.language)}catch{}
        window.dispatchEvent(new Event('kitforge-language'))
      }
    }).catch(()=>{})
  }
  function setCart(value, completed) {
    if (completed) {
      const latest = readStore(cartKey, [])[0]
      if ((latest?.checkoutId || latest?.key) !== completed) return
    }
    value = revisedBag(value)
    writeStore(cartKey, value)
    setCartState(value)
  }
  function add(item) {
    const batch=Array.isArray(item)?item:[item]
    if (cart.length+batch.length > 40)
      throw new Error('Your bag can hold up to 40 entries.')
    setCart([...cart, ...batch.map(entry=>({...entry,key:crypto.randomUUID()}))])
  }
  function toggle(id) {
    const value = wishlist.includes(id)
      ? wishlist.filter((x) => x !== id)
      : [...wishlist, id]
    try {
      writeStore(wishlistKey, value)
      setWishlist(value)
    } catch (err) {
      setAlert(err.message)
    }
  }
  const needsCatalogue = /^\/(shop|sports|studio|product|cart|checkout|wishlist)(\/|$)/.test(loc.pathname)
  const pendingCatalogue = needsCatalogue && !demoFallback && !ready
  const transition = navigation === 'PUSH' && loc.pathname !== '/' && !/^\/(studio|checkout|admin)(\/|$)/.test(loc.pathname)
  const props = { ...catalogue, wishlist, toggle }
  return (
    <>
      {!rendering && !loc.pathname.startsWith("/studio/") && (
        <>
          <a className="skip" href="#content">
            Skip to content
          </a>
          <Nav
            sports={catalogue.sports}
            count={cart.reduce((sum, item) => sum + item.quantity, 0)}
          />
          {catalogueError && (
            <div role="alert" className="site-alert">
              <span>{catalogueError}</span>
              <button type="button" className="button lime" onClick={refresh}>{t('Retry')}</button>
            </div>
          )}
          {alert && (
            <div role="alert" className="site-alert">
              {alert}
              <button onClick={() => setAlert('')} aria-label="Dismiss">
                <X size={18} />
              </button>
            </div>
          )}
        </>
      )}
      <div id="content" key={JSON.stringify([loc.pathname,cartKey])} className={transition ? "kf-route-enter" : undefined}>
        <PageBoundary>{pendingCatalogue ?
          (catalogueError ? <main className="section interior"><h1>{t('Page unavailable')}</h1><button className="button lime" onClick={refresh}>{t('Retry')}</button></main> :
            loc.pathname.startsWith('/studio/') ? <RouteLoading studio /> : <CatalogueSkeleton />) :
          <Suspense fallback={<RouteLoading studio={loc.pathname.startsWith('/studio/')} />}>
          <Routes>
            <Route path="/" element={<Home {...props} catalogueReady={ready || demoFallback} />} />
            <Route path="/sports" element={<Sports {...props} />} />
            <Route path="/sports/:id" element={<SportRoute {...props} />} />
            <Route path="/shop" element={<Shop {...props} />} />
            <Route
              path="/product/:id"
              element={<ProductRoute {...props} add={add} />}
            />
            <Route path="/studio" element={<Shop {...props} designOnly />} />
            <Route
              path="/studio/:id"
              element={<StudioRoute {...props} {...{ session, add }} />}
            />
            <Route
              path="/cart"
              element={<Cart {...props} {...{ cart, setCart }} />}
            />
            <Route
              path="/checkout"
              element={<Checkout {...props} {...{ cart, setCart, session }} />}
            />
            <Route path="/tracking/:id?" element={<Tracking session={session} products={catalogue.products} />} />
            <Route
              path="/orders/:id"
              element={
                <Order
                  {...{ session,add }}
                  carrierTracking={catalogue.carrierTracking}
                />
              }
            />
            <Route
              path="/signin"
              element={<SignIn {...{ session, setSession }} />}
            />
            <Route
              path="/account"
              element={<Account {...{ session, setSession }} />}
            />
            <Route
              path="/bulk"
              element={<Bulk {...props} {...{ session }} />}
            />
            <Route path="/polls" element={<PollList session={session} />} />
            <Route path="/poll/:id" element={<PollView session={session} />} />
            <Route
              path="/admin"
              element={<Admin {...{ session, refresh }} />}
            />
            <Route path="/info/:page" element={<Info />} />
            <Route
              path="/wishlist"
              element={
                <main className="section interior">
                  <h1>
                    <Heart /> Your wishlist.
                  </h1>
                  {catalogue.products.some((x) => wishlist.includes(x.id)) ? (
                    <div className="product-grid">
                      {catalogue.products
                        .filter((x) => wishlist.includes(x.id))
                        .map((p) => (
                          <ProductCard
                            key={p.id}
                            {...{ p, wishlist, toggle }}
                          />
                        ))}
                    </div>
                  ) : (
                    <p className="empty">
                      Save products you like to find them here later.
                    </p>
                  )}
                </main>
              }
            />
            {import.meta.env.DEV && (
              <Route path="/__render" element={<Render />} />
            )}
            <Route path="*" element={<Missing />} />
          </Routes>
        </Suspense>}</PageBoundary>
      </div>
      {!rendering && !/^\/studio\//.test(loc.pathname) && <Footer />}
    </>
  )
}
createRoot(document.getElementById('root')).render(
  <BrowserRouter>
    <SessionGate />
  </BrowserRouter>,
)
