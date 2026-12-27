import {t} from './language'
import { useState, useEffect, useRef } from 'react'
import { Copy, Link2, RotateCcw, Check, Pipette, Heart, Search, ImagePlus, Sparkles, ArrowRight } from 'lucide-react'
import { styleOf, opposite, label, parts, change, applyStyle, linkPair } from './panelState'
import { categories } from './designLibrary'
import { swatch } from './garment'
import { api, readStore, writeStore } from './shared'
import { cameraForPanel } from './garmentPlacement'
import { artworkDefaults, encodeArtwork } from './photoArtwork'
import { renderPreparedCanvas, sanitizeImageFile } from './photoToJersey'

const palette = 'ffffff d3d3d3 a9a9a9 606060 171b19 e8dfce ffec6a ffc600 ff8936 ff5700 d62624 680d1e ffbad6 f251a7 a354d7 7252e3 336bee 004cff a6f4fa 14d3e2 00afa8 006747 c6ff00 29a11d'.split(' ').map(c => '#' + c)
const names = 'White Silver Ash Graphite Black Sand Lemon Gold Tangerine Orange Red Burgundy Blush Pink Orchid Violet Blue Royal Ice Cyan Turquoise Emerald Volt Grass'.split(' ')
const more = '101d39 123161 0058a1 008ce5 7db5ec cce8fd 11362d 145736 009741 65cc54 9bf6b1 edffcf 3c1932 942758 f5225e ff0055 ff602a ffdbb3 2a1650 512ab9 863cff d96aff ff00cc f5ff00'.split(' ').map(c => '#' + c)

export function Tile({ side, d, z }) {
  const ref = useRef()
  useEffect(() => {
    if (ref.current) swatch(ref.current, side, d, z)
  }, [side, d, z])
  return <canvas ref={ref} width="220" height="156" />
}

function Hex({ value, set }) {
  const [hex, type] = useState(value)
  useEffect(() => type(value), [value])
  return (
    <div className="kfhex">
      <input aria-label="Custom colour" type="color" value={value} onChange={e => set(e.target.value)} />
      <input
        aria-label="HEX"
        value={hex.toUpperCase()}
        onBlur={() => type(value)}
        onChange={e => {
          const v = e.target.value.replace(/^#?/, '#')
          type(v)
          if (/^#[\da-f]{6}$/i.test(v)) set(v.toLowerCase())
        }}
      />
      <Pipette size={18} />
    </div>
  )
}

function PhotoLayer({ layer, update, remove, setMessage }) {
  const input = useRef(null)
  const mounted = useRef(true)
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    mounted.current = true
    return () => { mounted.current = false }
  }, [])
  async function replace(event) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    setBusy(true)
    try {
      const { dataUrl } = await sanitizeImageFile(file)
      const canvas = await renderPreparedCanvas(dataUrl, { crop: { x: 0, y: 0, w: 1, h: 1 }, size: 640 })
      if (mounted.current) update({ src: encodeArtwork(canvas) })
    } catch (error) {
      if (mounted.current) setMessage(error.message)
    } finally {
      if (mounted.current) setBusy(false)
    }
  }
  return <fieldset className="kf-photo-layer" disabled={busy}>
    <legend>{t('Photo artwork')}</legend>
    <small>{t('Panel colour shows where the image is transparent.')}</small>
    {[
      ['scale', 'Artwork scale', .25, 3, .01],
      ['offsetX', 'Artwork horizontal position', -.5, .5, .01],
      ['offsetY', 'Artwork vertical position', -.5, .5, .01],
      ['angle', 'Artwork rotation', -180, 180, 1],
    ].map(([key, name, min, max, step]) => <label key={key}>{t(name)}
      <input type="range" {...{ min, max, step }} value={layer[key]} onChange={e => update({ [key]: +e.target.value })}/>
    </label>)}
    <div className="kf-photo-actions">
      <button type="button" aria-pressed={layer.flipX} onClick={() => update({ flipX: !layer.flipX })}>{t('Flip artwork horizontally')}</button>
      <button type="button" aria-pressed={layer.flipY} onClick={() => update({ flipY: !layer.flipY })}>{t('Flip artwork vertically')}</button>
      <button type="button" onClick={() => update(artworkDefaults)}>{t('Reset artwork alignment')}</button>
      <input ref={input} hidden type="file" accept="image/png,image/jpeg,image/webp" onChange={replace}/>
      <button type="button" disabled={busy} onClick={() => input.current.click()}>{t('Replace with prepared artwork')}</button>
      <button type="button" disabled={busy} onClick={remove}>{t('Remove photo artwork')}</button>
    </div>
  </fieldset>
}

export function Paint({ d, set, side, select, areas, setView, tab, product, setMessage, onOpenPhoto, onOpenSuggest }) {
  const [mode, toggle] = useState('Solid')
  const [part, pick] = useState('Complete styling')
  const [group, filter] = useState('All')
  const [search, setSearch] = useState('')
  const [uploads, load] = useState([])
  const [recent, remember] = useState(() => readStore('recent', []))
  const [favs, setFavs] = useState(() => readStore('pattern-favs', []))
  const [recentPat, setRecentPat] = useState(() => readStore('pattern-recent', []))
  const [art, include] = useState(false)

  const peer = opposite(side)
  const pair = peer && areas.includes(peer)
  const linked = d.links?.[side]
  const z = styleOf(d, side)
  const update = v => set(change(d, side, v))

  function choose(base) {
    update({ base })
    const next = [...new Set([base, ...recent])].slice(0, 6)
    remember(next)
    try { writeStore('recent', next) } catch {}
  }

  function toggleFav(name, e) {
    e.stopPropagation()
    const next = favs.includes(name) ? favs.filter(x => x !== name) : [...favs, name]
    setFavs(next)
    try { writeStore('pattern-favs', next) } catch {}
  }

  function recordPattern(name) {
    const next = [...new Set([name, ...recentPat])].slice(0, 12)
    setRecentPat(next)
    try { writeStore('pattern-recent', next) } catch {}
  }

  useEffect(() => {
    if (tab === 'Patterns') {
      let active = true
      api('/patterns')
        .then(x => { if (active) load(x.filter(t => !t.family || t.family === product.family)) })
        .catch(() => {})
      return () => { active = false }
    }
  }, [tab, product.family])

  function copy(all, mirror) {
    const targets = all ? areas.filter(k => k !== side) : [peer]
    const patch = applyStyle(d, targets, side, part)
    if (mirror) patch.zones[peer].flipX = !z.flipX
    if (!all && art) {
      const logos = d.logos.filter(l => l.side === side).map(l => ({ ...l, side: peer, x: mirror ? 1 - l.x : l.x }))
      if (logos.length + d.logos.length > 5) return setMessage('This copy would exceed five logos.')
      patch.logos = [...d.logos, ...logos]
    }
    set(patch)
    setMessage(all ? 'Applied to all areas.' : (mirror ? 'Mirrored to ' : 'Copied to ') + label(peer) + '.')
  }

  function chips(list) {
    return (
      <div className="kfchips">
        {list.map(c => {
          const name = names[palette.indexOf(c)] || c
          const chosen = z.base.toLowerCase() === c.toLowerCase()
          return (
            <button key={c} title={name + ' ' + c} aria-label={name} aria-pressed={chosen} onClick={() => choose(c)} style={{ '--chip': c }}>
              {chosen && <Check strokeWidth={3} size={19} />}
            </button>
          )
        })}
      </div>
    )
  }

  function range(key, name, min, max, step = 1) {
    return (
      <label>
        {t(name)} &middot; {z[key]}
        <input type="range" {...{ min, max, step }} value={z[key]} onChange={e => update({ [key]: +e.target.value })} />
      </label>
    )
  }

  function colour(k, name) {
    return (
      <label className="kfrow">
        {t(name)}
        <input type="color" value={z[k]} onChange={e => update({ [k]: e.target.value })} />
      </label>
    )
  }

  const body = ['front', 'back'].includes(side)
  const baseList = group === 'Favourites'
    ? favs
    : group === 'Recent'
      ? recentPat
      : group === 'All'
        ? [...new Set([...Object.values(categories).flat(), ...(body ? uploads.map(x => x.name) : [])])]
        : [...new Set([...(categories[group] || []), ...(body ? uploads.filter(x => x.category === group).map(x => x.name) : [])])]
  const q = search.trim().toLowerCase()
  const options = q ? baseList.filter(p => p.toLowerCase().includes(q)) : baseList

  return (
    <div className="kfstack">
      <strong>{t('Editing')}</strong>
      <div className="kfarea">
        <svg viewBox="0 0 60 60">
          <g stroke="currentColor" strokeWidth="1.7">
            <path fill={body ? 'var(--lime)' : 'white'} d="M18 7Q30 20 42 7L46 25V55H14V25Z" />
            {[1, -1].map((n, i) => (
              <path key={n} transform={i ? 'translate(60 0) scale(-1 1)' : ''} fill={side.startsWith(i ? 'right' : 'left') ? 'var(--lime)' : 'white'} d="M18 7L7 12 1 26 13 31Z" />
            ))}
            <path fill={side.includes('collar') ? 'var(--lime)' : 'white'} d="M18 7Q30 11 42 7Q30 23 18 7" />
          </g>
        </svg>
        <select
          aria-label={t('Garment area')}
          value={side}
          onChange={e => {
            const k = e.target.value
            select(k)
            setView(k.endsWith(' shoulder') ? { angle: k.startsWith('left') ? -.62 : .62 } : { name: cameraForPanel[k] || (k.startsWith('left') ? 'Left' : k.startsWith('right') ? 'Right' : 'Front') })
          }}
        >
          {areas.map(k => <option key={k} value={k}>{t(label(k))}</option>)}
        </select>
      </div>
      {pair && (
        <button className="kfrow kflink" role="switch" aria-checked={!!linked} onClick={() => set(linkPair(d, side))}>
          <Link2 size={19} />
          {side.includes('sleeve') ? t('Link both sleeves') : t('Link with')+' '+t(label(peer)).toLowerCase()}
          <i />
        </button>
      )}
      <hr />
      {d.artwork?.[side] && <PhotoLayer key={side} layer={d.artwork[side]} setMessage={setMessage}
        update={patch => set({ artwork: { ...d.artwork, [side]: { ...d.artwork[side], ...patch } } })}
        remove={() => {
          const { [side]: removed, ...artwork } = d.artwork
          set({ artwork })
        }}/>}
      {tab === 'Colours' ? (
        <>
          <div className="kfseg">
            {['Solid', 'Gradient'].map(v => <button key={v} aria-pressed={v === mode} onClick={() => toggle(v)}>{t(v)}</button>)}
          </div>
          {mode === 'Solid' ? (
            <>
              <strong>{t(side.includes('sleeve')?'Sleeve':label(side))} {t('Colour').toLowerCase()}</strong>
              {chips(palette)}
              <Hex value={z.base} set={choose} />
            </>
          ) : (
            <>
              <div className="kfseg">
                {[['#121836', '#126eff'], ['#ed3247', '#ffbe00'], ['#006760', '#c6ff00']].map(([base, fade]) => (
                  <button key={base} aria-label={'Gradient ' + base} style={{ background: 'linear-gradient(120deg,' + base + ',' + fade + ')' }} onClick={() => update({ base, fade, gradient: 1 })} />
                ))}
              </div>
              {colour('base', 'Start colour')}
              {colour('fade', 'End colour')}
              {range('gradient', 'Strength', 0, 1, 0.01)}
              {range('direction', 'Direction', 0, 360)}
              <button onClick={() => update({ direction: (z.direction + 180) % 360 })}>{t('Reverse gradient')}</button>
              <button onClick={() => update({ gradient: 0, direction: 90, fade: '#151b22' })}>{t('Reset gradient')}</button>
            </>
          )}
        </>
      ) : (
        <>
          <div className="kfpat-search">
            <Search size={16} aria-hidden="true" />
            <input
              type="search"
              aria-label={t('Search patterns')}
              placeholder={`Search ${Object.values(categories).flat().length} patterns`}
              value={search}
              onChange={e => setSearch(e.target.value)}
            />
          </div>
          <label>
            {t('Collection')}
            <select value={group} onChange={e => filter(e.target.value)}>
              {['All', 'Favourites', 'Recent', ...Object.keys(categories)].map(k => (
                <option key={k} value={k}>
                  {k === 'Favourites' ? `Favourites (${favs.length})` : k === 'Recent' ? `Recent (${recentPat.length})` : k}
                </option>
              ))}
            </select>
          </label>
          <details>
            <summary>Edit &middot; {z.pattern}</summary>
            {colour('base', 'Base colour')}
            {colour('ink', 'Pattern colour')}
            {colour('accent', 'Accent')}
            {colour('panel', 'Panel ink')}
            <label><input type="checkbox" checked={z.enabled} onChange={() => update({ enabled: !z.enabled })} /> {t('Show pattern')}</label>
            {range('scale', 'Size', 0.25, 3, 0.05)}
            {range('angle', 'Rotation', -180, 180)}
            {range('offsetX', 'Horizontal', -0.5, 0.5, 0.01)}
            {range('offsetY', 'Vertical', -0.5, 0.5, 0.01)}
            {range('opacity', 'Opacity', 0, 1, 0.01)}
            {['flipX', 'flipY'].map(k => (
              <button key={k} aria-pressed={z[k]} onClick={() => update({ [k]: !z[k] })}>
                {k === 'flipX' ? 'Flip horizontally' : 'Flip vertically'}
              </button>
            ))}
            <button onClick={() => update({ pattern: 'Solid', angle: 0, scale: 1, offsetX: 0, offsetY: 0, flipX: false, flipY: false, opacity: 1, enabled: false, ink: d.secondary, accent: d.accent, panel: d.panel })}>
              {t('Reset pattern')}
            </button>
          </details>
          {options.length === 0 ? (
            <small className="kfempty">
              {group === 'Favourites' ? 'Tap the heart on any pattern to save favourites.' : group === 'Recent' ? 'Recently applied patterns will appear here.' : 'No patterns match your search.'}
            </small>
          ) : (
            <div className="kfgrid">
              {options.map(pattern => {
                const tile = body && uploads.find(t => t.name === pattern)
                const isFav = favs.includes(pattern)
                return (
                  <div className="kfpat-card" key={pattern}>
                    <button
                      aria-pressed={z.pattern === pattern}
                      onClick={() => {
                        const patch = change(d, side, { pattern, enabled: pattern !== 'Solid' })
                        if (tile) { patch[side + 'Tile'] = tile.tile; if (linked) patch[peer + 'Tile'] = tile.tile }
                        recordPattern(pattern)
                        set(patch)
                      }}
                    >
                      {tile ? <img src={tile.thumbnail || tile.tile} alt="" /> : <Tile {...{ side, d, z: { ...z, pattern, enabled: true } }} />}
                      <span>{pattern}</span>
                    </button>
                    <button
                      type="button"
                      className="kfpat-fav"
                      aria-label={`${isFav ? 'Remove' : 'Add'} ${pattern} favourite`}
                      aria-pressed={isFav}
                      onClick={e => toggleFav(pattern, e)}
                    >
                      <Heart size={14} fill={isFav ? 'currentColor' : 'none'} />
                    </button>
                  </div>
                )
              })}
            </div>
          )}
        </>
      )}
      {pair && !linked && (
        <button className="kfcopy" onClick={() => copy(false, false)}>
          <Copy size={18} /> {t('Copy to')} {t(label(peer)).toLowerCase()}
        </button>
      )}
      <button
        className="kfreset"
        onClick={() => {
          const zones = { ...d.zones }
          delete zones[side]
          const patch = { zones }
          if (body) patch[side + 'Tile'] = ''
          if (linked) Object.assign(patch, applyStyle({ ...d, ...patch }, [peer], side))
          set(patch)
        }}
      >
        <RotateCcw size={16} /> {t('Reset')} {t(side.includes('sleeve')?'Sleeve':label(side)).toLowerCase()}
      </button>
      {tab === 'Colours' && (
        <details>
          <summary>{t('More colours')}</summary>
          {chips(more)}
          Recent{chips(recent)}
          In this design{chips([...new Set(areas.flatMap(k => { const a = styleOf(d, k); return [a.base, a.ink, a.accent, a.fade] }).filter(Boolean))])}
        </details>
      )}
      <details>
        <summary>Copy &amp; mirror &middot; {part}</summary>
        <select aria-label="Copy settings" value={part} onChange={e => pick(e.target.value)}>
          {Object.keys(parts).map(k => <option key={k}>{k}</option>)}
        </select>
        {pair && !linked && (
          <>
            {(body || side.includes('sleeve')) && (
              <label>
                <input type="checkbox" checked={art} onChange={() => include(!art)} /> Include logos in paired copy
              </label>
            )}
            <button onClick={() => copy(false, true)}>Mirror to {label(peer)}</button>
          </>
        )}
        <button onClick={() => copy(true, false)}>{t('Apply styling to all areas')}</button>
      </details>
      {tab === 'Colours' && (
        <div className="kfcta-group">
          {onOpenPhoto && (
            <button type="button" className="kfcta-photo" onClick={onOpenPhoto}>
              <ImagePlus size={19} />
              <span>{t('Photo to Jersey')}</span>
              <ArrowRight size={17} />
            </button>
          )}
          {onOpenSuggest && (
            <button type="button" className="kfcta-suggest" onClick={onOpenSuggest}>
              <Sparkles size={18} />
              <span>{t('Design ideas')}</span>
              <ArrowRight size={16} />
            </button>
          )}
        </div>
      )}
    </div>
  )
}
