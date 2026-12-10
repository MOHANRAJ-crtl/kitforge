import {Inspiration,campaigns} from './editorial'
import { useState, useEffect } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import {
  ArrowRight,
  ArrowUpRight,
  Box,
  Check,
  ChevronRight,
  CircleHelp,
  Heart,
  ListChecks,
  Palette,
  Search,
  ShieldCheck,
  Shirt,
  SlidersHorizontal,
  Truck,
  UsersRound,
} from 'lucide-react'
import { motion, useReducedMotion } from 'motion/react'
import { money, ProductCard, productArt, SportCard } from './shared'

const benefits = [
  [Truck, 'Pan-India Delivery', 'Made for teams across India'],
  [ShieldCheck, 'Performance Fabrics', 'Designed for your game'],
  [UsersRound, 'Team & Bulk Orders', 'Outfit your entire team'],
  [Palette, 'Full Customization', 'Make every detail yours'],
]
const order = [
  'cricket',
  'football',
  'kabaddi',
  'basketball',
  'volleyball',
  'badminton',
  'tennis',
  'field-hockey',
]
const steps = [
  [Search, 'Choose your sport'],
  [Shirt, 'Select your design'],
  [Palette, 'Customize your kit in 3D'],
  [ListChecks, 'Add player details and sizes'],
  [Box, 'Place your order'],
]
const faq = [
  [
    'What can I customize?',
    'Change garment colours and patterns, upload team and sponsor logos, and add your own lettering and numbers.',
  ],
  [
    'How do team orders work?',
    'Build a kit in the studio and add your roster with individual names, numbers, sizes and quantities. You can also request a quote.',
  ],
  [
    'How do I choose a size?',
    'Check the size guide on the product page. You can select a different size for each player in the studio.',
  ],
  [
    'What logo files can I use?',
    'Upload up to five PNG, JPEG or WebP images. Each image can be up to 500 KB.',
  ],
  [
    'Where can I track delivery?',
    'Open Order tracking from your account. Dispatch and tracking information appear once the order is updated.',
  ],
  [
    'How do I pay?',
    'This installation accepts demo orders without a payment charge.',
  ],
  [
    'Where are my saved designs?',
    'Open Saved in the studio for the original product. Designs saved when signed in can be loaded from another device.',
  ],
]
const campaignFrames = ['cricket', 'football', 'basketball', 'badminton']
function Campaign() {
  const reduced = useReducedMotion()
  const [active, setActive] = useState(0)
  const [playing, setPlaying] = useState(true)
  useEffect(() => {
    if (!playing || reduced) return
    const timer = setInterval(() => setActive(i => (i + 1) % campaignFrames.length), 4500)
    return () => clearInterval(timer)
  }, [playing, reduced])
  return <section className="motion-campaign" aria-label="KITFORGE sports campaign">
    {campaignFrames.map((sport, i) => <img key={sport} src={`/art/${sport}.webp`} alt="" className={active === i ? 'campaign-frame active' : 'campaign-frame'} loading="lazy" />)}
    <div className="campaign-copy"><p className="eyebrow">Made for the game</p><h2>Different sports.<br/>One team spirit.</h2><Link className="button lime" to="/sports">Explore all sports <ArrowRight size={18}/></Link></div>
    <div className="campaign-controls">{campaignFrames.map((sport,i) => <button key={sport} aria-label={`Show ${sport}`} aria-pressed={active===i} onClick={()=>setActive(i)} className={active===i?'active':''}/>)}<button className="campaign-pause" onClick={()=>setPlaying(v=>!v)}>{playing?'Pause':'Play'}</button></div>
  </section>
}
function Reveal({children, delay=0}) {
  const reduced = useReducedMotion()
  return <motion.div className="motion-reveal" initial={reduced?false:{opacity:0,y:24}} whileInView={{opacity:1,y:0}} viewport={{once:true,amount:0.12}} transition={{duration:0.55,delay:reduced?0:delay}}>{children}</motion.div>
}
export function Home({ sports, products, ...card }) {
  const reduced = useReducedMotion()
  const collection = order
    .map((id) => sports.find((s) => s.id === id))
    .filter(Boolean)
  const trending = ['cricket-1', 'football-2', 'basketball-1', 'badminton-1']
    .map((id) => products.find((p) => p.id === id))
    .filter(Boolean)
  return (
    <main className="motion-home">
      <section className="hero">
        <div className="hero-beam" />
        <motion.div
          className="hero-copy"
          initial={reduced ? false : { opacity: 0, y: 28 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.8 }}
        >
          <p className="eyebrow">
            <span className="lime-dot" /> Custom performance sportswear
          </p>
          <h1>
            Made for your team.
            <br />
            <em>Built for the game.</em>
          </h1>
          <p className="hero-description">
            Your team deserves its own identity. Create custom jerseys and
            teamwear, designed by you and built for the game.
          </p>
          <div className="actions">
            <Link className="button lime" to="/studio">
              Design Your Kit <ArrowUpRight size={19} />
            </Link>
            <Link className="button outline" to="/shop">
              Explore Teamwear <ArrowRight size={19} />
            </Link>
          </div>
          <p className="hero-tagline">
            Your team. Your colours. Your identity.
          </p>
        </motion.div>
      </section>
      <section className="benefits" aria-label="Teamwear benefits">
        {benefits.map(([Icon, title, description]) => (
          <div key={title}>
            <Icon size={29} strokeWidth={1.8} />
            <span>
              <strong>{title}</strong>
              <small>{description}</small>
            </span>
          </div>
        ))}
      </section>
      <Inspiration product={products.find(x=>x.id==="football-2")}/>
      <section className="section sports-section">
        <p className="eyebrow">Built for every game</p>
        <h2>Find your sport.</h2>
        <p className="section-intro">Your sport. Your team. Your identity.</p>
        <div className="sport-grid">
          {collection.map((s) => (
            <Reveal key={s.id} delay={(collection.indexOf(s)%4)*0.07}><SportCard sport={s} /></Reveal>
          ))}
        </div>
        <div className="section-action">
          <Link className="button outline" to="/sports">
            View All Sports <ArrowRight size={18} />
          </Link>
        </div>
      </section>
      <section className="section white">
        <h2>Trending jersey designs.</h2>
        <p className="section-intro">Choose a design. Make it yours.</p>
        <div className="product-grid">
          {trending.map((p) => (
            <Reveal key={p.id} delay={(trending.indexOf(p)%4)*0.07}><ProductCard {...{ p, ...card }} /></Reveal>
          ))}
        </div>
      </section>
      <Campaign />
      <section className="section">
        <h2>How customization works.</h2>
        <div className="step-grid">
          {steps.map(([Icon, title]) => (
            <motion.div key={title} initial={reduced?false:{opacity:0,y:20}} whileInView={{opacity:1,y:0}} viewport={{once:true}} transition={{duration:0.5}}><Icon size={28}/><strong>{title}</strong></motion.div>
          ))}
        </div>
      </section>
      <section className="promo">
        <div>
          <h2>
            Your Game.
            <br />
            Your Design.
          </h2>
          <Link to="/studio" className="button lime">
            Launch 3D Designer <ArrowUpRight size={18} />
          </Link>
        </div>
        <video controls playsInline loop preload="none" poster="/art/looks/polo-atlas.webp" aria-label="Atlas polo turntable"><source src="/media/atlas-turntable.mp4" type="video/mp4"/></video>
      </section>
      <section className="section split white">
        <div>
          <h2>Team and bulk orders.</h2>
          <p className="section-intro">
            Kits for schools, academies, clubs, companies and tournament teams.
          </p>
          <Link className="button lime" to="/bulk">
            Request a Quote <ArrowRight size={18} />
          </Link>
        </div>
        <div>
          <h2>Why KITFORGE?</h2>
          <ul className="tick-list">
            {[
              'Customize colours, patterns and logos in 3D',
              'Choose from 48 sports and activity categories',
              'Order with individual player sizes and details',
            ].map((x) => (
              <li key={x}>
                <Check size={18} />
                {x}
              </li>
            ))}
          </ul>
        </div>
      </section>
      <section className="section faq">
        <div>
          <CircleHelp />
          <h2>Frequently asked questions.</h2>
        </div>
        <div>
          {faq.map(([q, a]) => (
            <details key={q}>
              <summary>{q}</summary>
              <p>{a}</p>
            </details>
          ))}
        </div>
      </section>
    </main>
  )
}
export function Breadcrumb({ items }) {
  return (
    <nav className="breadcrumb" aria-label="Breadcrumb">
      <Link to="/">Home</Link>
      {items.map(([label, to]) => (
        <span key={label}>
          <ChevronRight size={14} />
          {to ? <Link to={to}>{label}</Link> : label}
        </span>
      ))}
    </nav>
  )
}
export function Sports({ sports }) {
  const [query, setQuery] = useState('')
  const filtered = sports.filter((s) =>
    s.name.toLowerCase().includes(query.trim().toLowerCase()),
  )
  const groups = [...new Set(filtered.map((s) => s.group))]
  return (
    <main className="section interior">
      <Breadcrumb items={[['Sports']]} />
      <h1>Find your sport.</h1>
      <p className="section-intro">
        Browse teamwear across 48 sports and activities.
      </p>
      <label className="search-field">
        <Search size={19} />
        <input
          type="search"
          placeholder="Search sports"
          aria-label="Search sports"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </label>
      {!query.trim() && (
        <section className="directory-group">
          <h2>Featured sports</h2>
          <div className="sport-grid">
            {order
              .map((id) => sports.find((s) => s.id === id))
              .filter(Boolean)
              .map((s) => (
                <SportCard key={s.id} sport={s} />
              ))}
          </div>
        </section>
      )}
      {groups.map((group) => (
        <section className="directory-group" key={group}>
          <h2>{group}</h2>
          <div className="sport-grid">
            {filtered
              .filter((s) => s.group === group)
              .map((s) => (
                <SportCard key={s.id} sport={s} />
              ))}
          </div>
        </section>
      ))}
      {!filtered.length && <p className="empty">No sports match “{query}”.</p>}
    </main>
  )
}
const colorNames = {
  '#171b19': 'Charcoal',
  '#c6ff00': 'Lime',
  '#a2ada8': 'Grey',
  '#163e7e': 'Blue',
  '#75d1f0': 'Sky',
  '#a72835': 'Red',
  '#ffe1cf': 'Peach',
  '#663ca4': 'Purple',
  '#f0aaed': 'Pink',
  '#ffffff': 'White',
}
export function Shop({
  sport,
  sports,
  products,
  wishlist,
  toggle,
  designOnly = false,
}) {
  const [params, setParams] = useSearchParams()
  const [filters, setFilters] = useState(false)
  const q = params.get('q') || ''
  const kind = params.get('kind') || ''
  const page = Math.max(1, Number(params.get('page')) || 1)
  function change(key, value) {
    const next = new URLSearchParams(params)
    if (value) next.set(key, value)
    else next.delete(key)
    if (key !== 'page') next.delete('page')
    setParams(next, { replace: true })
  }
  const base = sport ? products.filter((p) => p.sport === sport.id) : products
  const types = [...new Set(base.map((p) => p.kind))].sort()
  const facets = [
    ['sport', 'Sport', sports.map((s) => [s.id, s.name])],
    ['kind', 'Product type', types.map((t) => [t, t])],
    [
      'price',
      'Price',
      [
        ['under-900', 'Under ₹900'],
        ['900-plus', '₹900 and up'],
      ],
    ],
    ['color', 'Colour', Object.entries(colorNames)],
    [
      'size',
      'Size',
      [...new Set(base.flatMap((p) => p.sizes))].map((v) => [v, v]),
    ],
    [
      'fit',
      'Fit',
      [...new Set(base.flatMap((p) => p.fits))].map((v) => [v, v]),
    ],
  ]
  const list = base.filter(
    (p) =>
      `${p.name} ${p.sportName} ${p.kind}`
        .toLowerCase()
        .includes(q.trim().toLowerCase()) &&
      (!kind || p.kind === kind) &&
      (sport || !params.get('sport') || p.sport === params.get('sport')) &&
      (!params.get('price') ||
        (params.get('price') === 'under-900'
          ? p.price < 900
          : p.price >= 900)) &&
      (!params.get('color') || p.colors.includes(params.get('color'))) &&
      (!params.get('size') || p.sizes.includes(params.get('size'))) &&
      (!params.get('fit') || p.fits.includes(params.get('fit'))),
  )
  if (params.get('sort') === 'newest') list.reverse()
  if (params.get('sort') === 'low') list.sort((a, b) => a.price - b.price)
  if (params.get('sort') === 'high') list.sort((a, b) => b.price - a.price)
  const pageCount = Math.max(1, Math.ceil(list.length / 12))
  const activePage = Math.min(page, pageCount)
  const heading = sport
    ? sport.name
    : designOnly
      ? 'Design your kit.'
      : q
        ? 'Search results'
        : 'Shop teamwear.'
  return (
    <main className="section interior">
      <Breadcrumb
        items={sport ? [['Sports', '/sports'], [sport.name]] : [[heading]]}
      />
      <header
        className={sport ? 'sport-editorial' : ''}
        style={sport?{background:campaigns[sport.id]?.[2]||'#c8d2c6'}:undefined}
      >
        <h1>{heading}</h1>{sport&&<><h2>{campaigns[sport.id]?.[0]||'Team collection.'}</h2><img src={sport.image||sport.thumbnail} alt=""/></>}
        <p>
          {designOnly
            ? 'Choose a product to open the 3D studio.'
            : sport
              ? (campaigns[sport.id]?.[1]||`Custom ${sport.name.toLowerCase()} apparel for your team.`)
              : 'Find performance apparel for your sport.'}
        </p>
      </header>
      {sport&&<Inspiration product={base[0]}/>}
      {sport && (
        <div className="filter-tabs">
          <button
            className={!kind ? 'active' : ''}
            onClick={() => change('kind', '')}
          >
            All products
          </button>
          {types.map((t) => (
            <button
              className={kind === t ? 'active' : ''}
              key={t}
              onClick={() => change('kind', t)}
            >
              {t}
            </button>
          ))}
        </div>
      )}
      <div className="catalogue-layout">
        <aside
          className={`filters ${filters ? 'open' : ''}`}
          aria-label="Product filters"
        >
          {facets
            .filter(([key]) => key !== 'sport' || !sport)
            .map(([key, label, options]) => (
              <label key={key}>
                {label}
                <select
                  value={params.get(key) || ''}
                  onChange={(e) => change(key, e.target.value)}
                >
                  <option value="">All</option>
                  {options.map(([value, text]) => (
                    <option key={value} value={value}>
                      {text}
                    </option>
                  ))}
                </select>
              </label>
            ))}
          <button
            className="button outline"
            onClick={() => setParams(q ? { q } : {})}
          >
            Clear filters
          </button>
          <button
            className="button lime mobile-filter"
            onClick={() => setFilters(false)}
          >
            Show {list.length} products
          </button>
        </aside>
        <div>
          <div className="shop-controls">
            <label className="search-field">
              <Search size={18} />
              <input
                type="search"
                aria-label="Search products"
                placeholder="Search products"
                value={q}
                onChange={(e) => change('q', e.target.value)}
              />
            </label>
            <button
              className="button outline mobile-filter"
              onClick={() => setFilters(!filters)}
              aria-expanded={filters}
            >
              <SlidersHorizontal size={18} /> Filters
            </button>
            <select
              aria-label="Sort products"
              value={params.get('sort') || ''}
              onChange={(e) => change('sort', e.target.value)}
            >
              <option value="">Featured</option>
              <option value="newest">Newest</option>
              <option value="low">Price low to high</option>
              <option value="high">Price high to low</option>
            </select>
          </div>
          <p className="result-count">
            {list.length} {list.length === 1 ? 'product' : 'products'}
          </p>
          {list.length ? (
            <div className="product-grid">
              {list.slice((activePage - 1) * 12, activePage * 12).map((p) => (
                <ProductCard key={p.id} {...{ p, wishlist, toggle }} />
              ))}
            </div>
          ) : (
            <p className="empty">No products match your filters.</p>
          )}
          {pageCount > 1 && (
            <nav className="pagination" aria-label="Pagination">
              <button
                className="button outline"
                disabled={activePage === 1}
                onClick={() => change('page', activePage - 1)}
              >
                Previous
              </button>
              <span>
                {activePage} of {pageCount}
              </span>
              <button
                className="button outline"
                disabled={activePage === pageCount}
                onClick={() => change('page', activePage + 1)}
              >
                Next
              </button>
            </nav>
          )}
        </div>
      </div>
    </main>
  )
}
export function Product({ p, products, wishlist, toggle, add }) {
  const [size, setSize] = useState('')
  const [fit, setFit] = useState(p.fits[0])
  const [color, setColor] = useState(p.colors[0])
  const [quantity, setQuantity] = useState(1)
  const [back, setBack] = useState(false)
  const [zoom, setZoom] = useState(false)
  const [message, setMessage] = useState('')
  const navigate = useNavigate()
  const liked = wishlist.includes(p.id)
  function submit(e) {
    e.preventDefault()
    try {
      add({ product: p.id, size, fit, color, quantity: Number(quantity) })
      navigate('/cart')
    } catch (err) {
      setMessage(err.message)
    }
  }
  return (
    <main className="section interior">
      <Breadcrumb
        items={[
          ['Sports', '/sports'],
          [p.sportName, `/sports/${p.sport}`],
          [p.name],
        ]}
      />
      <div className="product-detail">
        <div>
          <button
            className={`gallery ${zoom ? 'zoomed' : ''}`}
            aria-label={zoom ? 'Zoom out' : 'Zoom in'}
            onClick={() => setZoom(!zoom)}
          >
            <img
              src={productArt(p, back, color)}
              alt={`${p.name}, ${back ? 'back' : 'front'} view`}
            />
          </button>
          <div className="filter-tabs">
            {[false, true].map((v) => (
              <button
                key={String(v)}
                className={back === v ? 'active' : ''}
                onClick={() => {
                  setBack(v)
                  setZoom(false)
                }}
              >
                {v ? 'Back' : 'Front'}
              </button>
            ))}
          </div>
        </div>
        <div>
          <p className="eyebrow">{p.sportName}</p>
          <h1>{p.name}</h1>
          <p className="detail-price">{money(p.price)}</p>
          <p>{p.description}</p>
          <p className="muted">{p.fabric}</p>
          <form className="stack" onSubmit={submit}>
            <div className="choice">
              <label>
                Fit
                <select value={fit} onChange={(e) => setFit(e.target.value)}>
                  {p.fits.map((x) => (
                    <option key={x}>{x}</option>
                  ))}
                </select>
              </label>
              <label>
                Size
                <select
                  value={size}
                  required
                  onChange={(e) => setSize(e.target.value)}
                >
                  <option value="">Choose size</option>
                  {p.sizes.map((x) => (
                    <option key={x}>{x}</option>
                  ))}
                </select>
              </label>
              <label>
                Quantity
                <input
                  type="number"
                  value={quantity}
                  required
                  min="1"
                  max="200"
                  onChange={(e) => setQuantity(e.target.value)}
                />
              </label>
            </div>
            <details>
              <summary>Size guide</summary>
              <p>
                Demo{' '}
                {['shorts', 'trousers'].includes(p.family) ? 'waist' : 'chest'}{' '}
                measurements in centimetres.
              </p>
              <div className="size-guide">
                {[
                  ['YXS', 60],
                  ['YS', 66],
                  ['YM', 72],
                  ['YL', 78],
                  ['XS', 86],
                  ['S', 92],
                  ['M', 98],
                  ['L', 104],
                  ['XL', 110],
                  ['XXL', 116],
                  ['3XL', 122],
                ].map(([s, n]) => (
                  <span key={s}>
                    {s}
                    <strong>
                      {n - (['shorts', 'trousers'].includes(p.family) ? 16 : 0)}
                    </strong>
                  </span>
                ))}
              </div>
            </details>
            <fieldset className="color-select">
              <legend>Colour · {colorNames[color] || color}</legend>
              {p.colors.map((c) => (
                <button
                  key={c}
                  type="button"
                  aria-label={colorNames[c] || c}
                  aria-pressed={c === color}
                  style={{ background: c }}
                  onClick={() => setColor(c)}
                />
              ))}
            </fieldset>
            <div className="actions">
              <Link
                className="button lime"
                to={`/studio/${p.id}?color=${encodeURIComponent(color)}`}
              >
                Customize Now <ArrowUpRight size={18} />
              </Link>
              <button className="button outline">Add to Cart</button>
              <button
                type="button"
                className="button outline icon-btn"
                aria-label={liked ? 'Remove from wishlist' : 'Add to wishlist'}
                aria-pressed={liked}
                onClick={() => toggle(p.id)}
              >
                <Heart fill={liked ? 'currentColor' : 'none'} size={20} />
              </button>
            </div>
            <p role="status" className="error">
              {message}
            </p>
          </form>
          <div className="delivery">
            <Truck size={20} /> Pan-India delivery. Any shipping charge is
            calculated at checkout.
          </div>
        </div>
      </div>
      <section className="directory-group">
        <h2>Related products</h2>
        <div className="product-grid">
          {products
            .filter((x) => x.sport === p.sport && x.id !== p.id)
            .slice(0, 4)
            .map((p) => (
              <ProductCard key={p.id} {...{ p, wishlist, toggle }} />
            ))}
        </div>
      </section>
    </main>
  )
}
