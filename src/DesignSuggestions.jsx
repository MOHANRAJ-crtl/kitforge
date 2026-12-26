import {useDialogFocus} from './useDialogFocus'
import {t} from './language'
import { useState, useMemo } from 'react'
import { Heart, RefreshCw, Sparkles, X } from 'lucide-react'
import { generateSuggestions } from './designSuggestions.js'
import { Tile } from './StudioPaint'
import { readStore, writeStore } from './shared'

const MOODS = ['modern', 'dynamic', 'classic', 'minimal', 'geometric', 'bold']

export function DesignSuggestions({ product, currentConfig, onApply, onClose }) {
  const dialog = useDialogFocus(onClose)
  const [prompt, setPrompt] = useState('')
  const [style, setStyle] = useState('modern')
  const [primary, setPrimary] = useState('')
  const [accent, setAccent] = useState('')
  const [team, setTeam] = useState(currentConfig.team || '')
  const [seed, setSeed] = useState(0)
  const [favs, setFavs] = useState(() => readStore('suggestion-favs', []))

  const suggestions = useMemo(
    () =>
      generateSuggestions({
        prompt,
        sport: product.sport,
        style,
        primary,
        accent,
        team,
        seed,
        baseConfig: currentConfig,
      }),
    [prompt, product.sport, style, primary, accent, team, seed, currentConfig],
  )

  function toggleFav(item) {
    const exists = favs.some(f => f.id === item.id)
    const next = exists ? favs.filter(f => f.id !== item.id) : [{ ...item, savedAt: Date.now(), product: product.id }, ...favs].slice(0, 12)
    setFavs(next)
    try { writeStore('suggestion-favs', next) } catch {}
  }

  return (
    <div className="p2j-overlay kf-sug-overlay" ref={dialog} tabIndex={-1} role="dialog" aria-modal="true" aria-label="Design suggestions">
      <header className="p2j-head">
        <Sparkles size={22} />
        <h2>{t('Design ideas')}</h2>
        <span className="kf-rule-badge">Rule-based suggestions &middot; Local engine</span>
        <button type="button" className="p2j-close" onClick={onClose} aria-label={t('Close')}><X size={20} /></button>
      </header>
      <div className="kf-sug-body">
        <form className="kf-sug-form" onSubmit={e => { e.preventDefault(); setSeed(s => s + 1) }}>
          <label>
            Describe your kit
            <input
              type="text"
              placeholder="e.g. Blue cricket jersey with gold lightning"
              value={prompt}
              onChange={e => setPrompt(e.target.value)}
            />
          </label>
          <div className="kf-sug-row">
            <label>
              Style mood
              <select value={style} onChange={e => setStyle(e.target.value)}>
                {MOODS.map(m => <option key={m} value={m}>{m[0].toUpperCase() + m.slice(1)}</option>)}
              </select>
            </label>
            <label>
              {t('Team name')}
              <input type="text" maxLength={36} value={team} onChange={e => setTeam(e.target.value)} placeholder="Optional" />
            </label>
          </div>
          <div className="kf-sug-row">
            <label className="kfrow">
              Base colour (optional)
              <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                <input type="color" value={primary || '#101d39'} onChange={e => setPrimary(e.target.value)} />
                {primary && <button type="button" onClick={() => setPrimary('')}>{t("Auto")}</button>}
              </div>
            </label>
            <label className="kfrow">
              Accent colour (optional)
              <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                <input type="color" value={accent || '#ffc600'} onChange={e => setAccent(e.target.value)} />
                {accent && <button type="button" onClick={() => setAccent('')}>{t("Auto")}</button>}
              </div>
            </label>
          </div>
          <button type="submit" className="button outline">
            <RefreshCw size={16} /> Regenerate alternatives
          </button>
          <small>{t("Suggestions are computed locally from KITFORGE\u2019s colour-harmony rules and pattern library. No external AI API is called.")}</small>
        </form>

        <div className="kf-sug-grid">
          {suggestions.map(item => {
            const isFav = favs.some(f => f.id === item.id)
            return (
              <article className="kf-sug-card" key={item.id}>
                <Tile
                  side="front"
                  d={item.config}
                  z={{ base: item.primary, ink: item.secondary, accent: item.accent, panel: item.secondary, pattern: item.pattern, enabled: true, scale: 1, angle: 0, gradient: item.gradientStrength, fade: '#101418', direction: 90 }}
                />
                <div className="kf-sug-copy">
                  <div className="kf-sug-head">
                    <strong>{item.title}</strong>
                    <button type="button" aria-label="Save favourite" aria-pressed={isFav} onClick={() => toggleFav(item)}>
                      <Heart size={16} fill={isFav ? 'currentColor' : 'none'} />
                    </button>
                  </div>
                  <p>{item.rationale}</p>
                  <div className="kf-sug-swatches">
                    {[item.primary, item.secondary, item.accent].map((c, i) => (
                      <span key={i} title={c} style={{ background: c }} />
                    ))}
                    <small>{item.pattern}</small>
                  </div>
                  <button type="button" className="button lime" onClick={() => onApply(item.config)}>
                    Apply &amp; customize
                  </button>
                </div>
              </article>
            )
          })}
        </div>
      </div>
    </div>
  )
}
