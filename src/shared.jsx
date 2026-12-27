import {t} from './language'
import { Link } from 'react-router-dom'
import { ArrowUpRight, Heart, Shirt } from 'lucide-react'

export const money = (value, fractionDigits = 0) =>
  new Intl.NumberFormat(document.documentElement.lang+'-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: fractionDigits,
  }).format(value)
export function readStore(key, fallback) {
  try {
    return JSON.parse(localStorage.getItem(`kitforge:${key}`)) ?? fallback
  } catch {
    return fallback
  }
}
export function writeStore(key, value) {
  try {
    localStorage.setItem(`kitforge:${key}`, JSON.stringify(value))
  } catch {
    throw new Error(
      'This device is out of storage. Remove an old design or cart item and try again.',
    )
  }
}
export async function api(path, { method = 'GET', body } = {}, session) {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 60000)
  const response = await fetch(`/api${path}`, {
    method,
    signal: controller.signal,
    cache: 'no-store',
    headers: {
      ...(body ? { 'Content-Type': 'application/json' } : {}),
      ...(session ? { Authorization: `Bearer ${session.token}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  }).catch(() => {
    clearTimeout(timer)
    throw new Error(
      'Connection failed or timed out. Check your network and try again.',
    )
  })
  const data = await response.json().catch(() => null).finally(() => clearTimeout(timer))
  if (session && response.status === 401) {
    window.dispatchEvent(new CustomEvent('kitforge-expired', {detail:session.token}))
    throw new Error('Session expired. Please sign in again.')
  }
  if (response.status >= 500) throw new Error(data?.detail && typeof data.detail === 'string' ? data.detail : 'Server error. Please try again.')
  if (!response.ok || data === null) {
    const detail = data?.detail
    throw new Error(
      typeof detail === 'string'
        ? t(detail)
        : Array.isArray(detail)
          ? detail.map((x) => `${x.loc.at(-1)} ${x.msg}`).join('. ')
          : 'The KITFORGE server is unavailable. Try again.',
    )
  }
  return data
}
export function productArt(p,back=false,color=p.colors[0]){
  const base=(import.meta.env.VITE_PRODUCT_IMAGE_BASE || '/art/products').replace(/\/$/,'')
  return base+'/'+p.family+'-'+p.colors[0].slice(1)+(color===p.colors[0]?'':'-'+color.slice(1))+'-'+(back?'back':'front')+'.webp'
}
const athletePhotoIds = new Set(['cricket','football','kabaddi','basketball','volleyball','badminton','tennis','field-hockey'])
export function sportImage(sport) {
  return athletePhotoIds.has(sport.id) ? '/art/athletes/' + sport.id + '.webp' : sport.image
}
export function SportCard({ sport }) {
  return (
    <Link className="sport-card" to={`/sports/${sport.id}`}>
      <div className="sport-picture">
        {sportImage(sport) ? (
          <img
            src={sportImage(sport)}
            alt={`${sport.name} players`}
            loading="lazy"
          />
        ) : sport.thumbnail ? (
          <img
            className="sport-thumbnail"
            src={sport.thumbnail}
            alt=""
            loading="lazy"
          />
        ) : (
          <div>
            <Shirt size={38} />
            <span>{sport.name}</span>
          </div>
        )}
      </div>
      <div className="sport-caption">
        <strong>{sport.name}</strong>
        <span>
          <ArrowUpRight size={19} />
        </span>
      </div>
    </Link>
  )
}
export function ProductCard({ p, wishlist, toggle }) {
  const liked = wishlist.includes(p.id)
  return (
    <article className="product-card">
      <div className="product-image">
        <Link to={`/product/${p.id}`}>
          <img src={productArt(p)} alt={p.name} loading="lazy" />
        </Link>
        <button
          type="button"
          onClick={() => toggle(p.id)}
          aria-label={liked ? 'Remove from wishlist' : 'Add to wishlist'}
          aria-pressed={liked}
        >
          <Heart size={19} fill={liked ? 'currentColor' : 'none'} />
        </button>
      </div>
      <div className="product-copy">
        <small>{p.sportName}</small>
        <Link to={`/product/${p.id}`}>
          <strong>{p.name}</strong>
        </Link>
        <div className="product-price">
          <strong>{money(p.price)}</strong>
          <div className="swatches">
            {p.colors.map((color) => (
              <span key={color} title={color} style={{ background: color }} />
            ))}
          </div>
        </div>
        <Link className="button outline" to={`/studio/${p.id}`}>
          {t('Customize Now')} <ArrowUpRight size={16} />
        </Link>
      </div>
    </article>
  )
}
