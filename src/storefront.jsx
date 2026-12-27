import {t} from './language'
import BrandHero from './BrandHero'
import {Inspiration,campaigns} from './editorial'
import { useState } from 'react'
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
  Shirt,
  SlidersHorizontal,
  Truck,
  UsersRound,
} from 'lucide-react'
import { looks } from './looks'
import { CatalogueSkeleton } from './Loading'
import { money, ProductCard, productArt, SportCard, sportImage } from './shared'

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
  [Search, 'Choose a sport and garment', '/sports'],
  [Palette, 'Customize your design', '/studio'],
  [UsersRound, 'Personalize your team', '/studio'],
  [Box, 'Place a demo order', '/shop'],
  [ListChecks, 'Track order progress', '/tracking'],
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
const campaignSports = new Set(['football', 'volleyball'])
function CampaignPhoto({ name, alt = '', sizes }) {
  return <img src={`/art/forge/${name}-1280.webp`}
    srcSet={`/art/forge/${name}-640.webp 640w, /art/forge/${name}-1280.webp 1280w`}
    {...{ alt, sizes }} loading="lazy" decoding="async" />
}

function SportsDiscovery({ sports, products }) {
  const [selection, setSelection] = useState(null)
  const sport = sports.find(item => item.id === selection) ?? sports[0]
  if (!sport) return null
  const product = products.find(item => item.sport === sport.id)
  return <section className="kf-discovery" aria-labelledby="discover-title">
    <header className="kf-section-head">
      <h2 id="discover-title">{t('Find your sport.')}</h2>
      <Link to="/sports">{t('View all sports')} <ArrowUpRight size={18} /></Link>
    </header>
    <div className="kf-discovery-grid">
      <div className="kf-sport-feature" key={sport.id} data-sport={sport.id}>
        {campaignSports.has(sport.id) ?
          <CampaignPhoto name={sport.id} alt={sport.name} sizes="(max-width: 760px) 92vw, 65vw" /> :
          <img src={sport.id === 'kabaddi' ? '/art/forge/kabaddi.webp' : sportImage(sport)} alt={sport.name} loading="lazy" decoding="async" />}
      </div>
      <div className="kf-sport-caption">
        <h3>{sport.name}</h3>
        <Link className="button lime" to={`/sports/${sport.id}`}>{t('Shop')} {sport.name} <ArrowUpRight size={16} /></Link>
      </div>
      {product && <Link className="kf-sport-product" to={`/product/${product.id}`}>
        <img src={productArt(product)} alt="" loading="lazy" decoding="async" />
        <span>{product.name} <ArrowUpRight size={17} /></span>
      </Link>}
    </div>
    <div className="kf-sport-picker" aria-label={t('Choose a sport')}>
      {sports.map(item => <button type="button" key={item.id} aria-pressed={item.id === sport.id} onClick={() => setSelection(item.id)}>
        {item.name}<ArrowUpRight aria-hidden="true" size={17} />
      </button>)}
    </div>
  </section>
}

function FeaturedKit({ product, wishlist, toggle }) {
  const [back, setBack] = useState(false)
  const [hoverBack, setHoverBack] = useState(false)
  const showBack = hoverBack || back
  return <article className="kf-kit">
    <div className="kf-kit-art">
      <Link to={`/product/${product.id}`} onPointerEnter={e => { if (e.pointerType === 'mouse') setHoverBack(true) }} onPointerLeave={() => setHoverBack(false)}>
        <img key={String(showBack)} src={productArt(product, showBack)} loading="lazy" alt={`${product.name} · ${showBack ? 'back' : 'front'}`} />
      </Link>
      <button type="button" className="kf-kit-flip" aria-pressed={back} onClick={() => setBack(value => !value)}>{back ? t('Front view') : t('Back view')}</button>
      <button type="button" className="kf-kit-heart" aria-label={wishlist.includes(product.id) ? 'Remove from wishlist' : 'Add to wishlist'} aria-pressed={wishlist.includes(product.id)} onClick={() => toggle(product.id)}>
        <Heart size={18} fill={wishlist.includes(product.id) ? 'currentColor' : 'none'} />
      </button>
    </div>
    <div className="kf-kit-info">
      <small>{product.sportName}</small>
      <Link to={`/product/${product.id}`}><strong>{product.name}</strong></Link>
      <div className="product-price"><strong>{money(product.price)}</strong><div className="swatches">
        {product.colors.map(color => <span key={color} title={color} style={{ background: color }} />)}
      </div></div>
      {product.stock != null && <small>{product.stock === 0 ? t('Out of stock') : product.stock <= 10 ? t('Low stock') : t('In stock')}</small>}
      <Link className="button outline" to={`/studio/${product.id}`}>{t('Customize Now')} <ArrowUpRight size={16} /></Link>
    </div>
  </article>
}

function DesignShowcase({ product }) {
  const [selected, setSelected] = useState('atlas')
  const [back, setBack] = useState(false)
  const samples = looks.filter(look => look.hasImage)
  const look = samples.find(item => item.id === selected) ?? samples[0]
  const side = back ? 'back' : 'front'
  return <section className="kf-design-lab" aria-labelledby="design-lab-title">
    <div className="kf-design-copy">
      <h2 id="design-lab-title">{t('Make it your kit.')}</h2>
      <p>{t('Try a starting design. In the Studio, change individual panels, upload logos, and style team names, player names and numbers.')}</p>
    </div>
    <div className="kf-design-preview">
      <div className="kf-design-art" key={look.id + side}>
        <img src={`/art/forge/${look.id}-${side}.webp`} alt={`${look.name}, ${side}`} loading="lazy" decoding="async" />
      </div>
      <div className="kf-view-control" aria-label={t('Garment view')}>
        <button type="button" aria-pressed={!back} onClick={() => setBack(false)}>{t('Front view')}</button>
        <button type="button" aria-pressed={back} onClick={() => setBack(true)}>{t('Back view')}</button>
      </div>
      <span>{look.name} / {look.pattern}</span>
    </div>
    <div className="kf-design-controls">
      <div className="kf-sample-list" aria-label={t('Starting designs')}>
        {samples.map(item => <button type="button" key={item.id} aria-pressed={item.id === look.id} onClick={() => setSelected(item.id)}>
          <i style={{background: item.colors[0]}} aria-hidden="true" /> {item.name}
        </button>)}
      </div>
      <Link className="button lime" to={`/studio/${product.id}?look=${look.id}`}>{t('Open this design in Studio')} <ArrowUpRight size={18} /></Link>
    </div>
  </section>
}

function GarmentDetails({ product }) {
  return <section className="kf-detail-story">
    <div className="kf-detail-copy">
      <h2>{t('In the details.')}</h2>
      <p>{t('Look closer at collars, cuffs, seams and printed panels. Rotate the garment in Studio and check how your design reads from every side.')}</p>
      <Link to={product ? `/studio/${product.id}?look=atlas` : '/studio'} className="button outline">{t('Inspect a kit in 3D')} <ArrowUpRight size={18} /></Link>
    </div>
    <div className="kf-inspection">
      {[['atlas-angled','Atlas'], ['detail-neck','Collar & print'], ['detail-sleeve','Sleeve & seam']].map(([image, title]) =>
        <figure key={image}><img src={`/art/forge/${image}.webp`} alt={t(title)} loading="lazy" decoding="async" /><figcaption>{t(title)}</figcaption></figure>
      )}
    </div>
  </section>
}

function StudioFeatures({ product }) {
  const studio = `/studio/${product.id}`
  const features = [
    [Search, 'Photo-to-Jersey', 'Use a reference photo to extract a palette and suggest a pattern on your device.', `${studio}?tool=photo`],
    [Palette, 'Design suggestions', 'Explore starting palettes and patterns from the Studio library.', `${studio}?tool=suggestions`],
    [UsersRound, 'Team Poll', 'Collect votes on saved kit designs before your team orders.', '/polls'],
    [ListChecks, 'Saved designs', 'Open your account to find saved kits and pick up where you left off.', '/account'],
  ]
  return <section className="kf-studio-features">
    <h2>{t('Tools for the whole team.')}</h2>
    {features.map(([Icon, title, description, href]) => <Link key={title} to={href}>
      <Icon size={22} aria-hidden="true" /><strong>{t(title)}</strong><span>{t(description)}</span><ArrowUpRight size={19} aria-hidden="true" />
    </Link>)}
  </section>
}

export function Home({ sports, products, catalogueReady, wishlist, toggle }) {
  const collection = order.map(id => sports.find(sport => sport.id === id)).filter(Boolean)
  const featured = ['cricket-1', 'football-2', 'basketball-1', 'badminton-1']
    .map(id => products.find(product => product.id === id)).filter(Boolean)
  const sample = products.find(product => product.id === 'football-2' && product.family === 'jersey')
  return <main className="motion-home kf-editorial-home">
    <BrandHero />
    {!catalogueReady ? <CatalogueSkeleton embedded /> : <>
      <SportsDiscovery sports={collection} products={products} />
      <section className="kf-featured" aria-labelledby="featured-title">
        <header className="kf-section-head"><h2 id="featured-title">{t('Featured kits.')}</h2><Link to="/shop">{t('Shop teamwear')} <ArrowUpRight size={18} /></Link></header>
        <div className="kf-editorial-products">{featured.map(product => <FeaturedKit key={product.id} {...{product,wishlist,toggle}} />)}</div>
      </section>
      {sample && <DesignShowcase product={sample} />}
      <GarmentDetails product={sample} />
      <section className="kf-journey">
        <h2>{t('How customization works.')}</h2>
        <ol>{steps.map(([Icon, title, href], index) => <li key={title}><Link to={href}>
          <span>0{index+1}</span><Icon size={23} aria-hidden="true" /><strong>{t(title)}</strong><ArrowUpRight size={15} aria-hidden="true" />
        </Link></li>)}</ol>
      </section>
      {sample && <StudioFeatures product={sample} />}
      <section className="section faq">
        <div><CircleHelp /><h2>{t('Frequently asked questions.')}</h2></div>
        <div>{faq.map(([q,a]) => <details key={q}><summary>{t(q)}</summary><p>{t(a)}</p></details>)}
          <Link to="/bulk">{t('Request a team quote')} <ArrowUpRight size={16} /></Link>
        </div>
      </section>
      <section className="kf-closing">
        <CampaignPhoto name="team" alt="" sizes="100vw" />
        <div><h2>{t('Take the field in your own design.')}</h2><Link className="button lime" to="/studio">{t('Start designing')} <ArrowUpRight size={18} /></Link></div>
      </section>
    </>}
  </main>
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
      <h1>{t('Find your sport.')}</h1>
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
        <h1>{heading}</h1>{sport&&<><h2>{campaigns[sport.id]?.[0]||'Team collection.'}</h2><img src={sportImage(sport)||sport.thumbnail} alt=""/></>}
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
                {t('Fit')}
                <select value={fit} onChange={(e) => setFit(e.target.value)}>
                  {p.fits.map((x) => (
                    <option key={x}>{x}</option>
                  ))}
                </select>
              </label>
              <label>
                {t('Size')}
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
                {t('Quantity')}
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
              <summary>{t('Size guide')}</summary>
              <p>
                Demo{' '}
                {['shorts', 'trousers', 'skirt'].includes(p.family) ? 'waist' : 'chest'}{' '}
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
                      {n - (['shorts', 'trousers', 'skirt'].includes(p.family) ? 16 : 0)}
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
                to={`/studio/${p.id}?${new URLSearchParams({color,fit,size,quantity})}`}
              >
                {t('Customize Now')} <ArrowUpRight size={18} />
              </Link>
              <button className="button outline">{t('Add to Cart')}</button>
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
        <h2>{t('Related products')}</h2>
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
