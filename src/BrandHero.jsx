import {t} from './language'
import { useEffect, useRef, useState } from 'react'
import { ArrowUpRight, Pause, Play } from 'lucide-react'
import { Link } from 'react-router-dom'
import './brandHero.css'

const media = '/media/brand-hero'

export default function BrandHero() {
  const film = useRef(null)
  const [playing, setPlaying] = useState(false)
  const [buffering, setBuffering] = useState(false)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    const video = film.current
    const preference = window.matchMedia('(prefers-reduced-motion: reduce)')

    function applyPreference() {
      if (preference.matches) video.pause()
      else video.play().catch(() => setBuffering(false))
    }

    applyPreference()
    preference.addEventListener('change', applyPreference)
    return () => preference.removeEventListener('change', applyPreference)
  }, [])

  function toggleFilm() {
    const video = film.current
    if (video.paused) video.play().catch(() => setBuffering(false))
    else video.pause()
  }

  return (
    <section className="brand-hero" aria-label="KitForge campaign">
      <video
        ref={film}
        className="brand-hero__film"
        aria-label="KitForge sports and jersey campaign"
        poster={`${media}/poster.webp`}
        muted
        loop
        playsInline
        preload="none"
        onWaiting={() => setBuffering(true)}
        onPlaying={() => { setPlaying(true); setBuffering(false) }}
        onPause={() => { setPlaying(false); setBuffering(false) }}
        onError={() => { setFailed(true); setBuffering(false) }}
      >
        <source src={`${media}/campaign.webm`} type="video/webm" />
        <source src={`${media}/campaign.mp4`} type="video/mp4" onError={() => { setFailed(true); setBuffering(false) }} />
      </video>
      <div className="brand-hero__copy">
        <p className="eyebrow">Custom teamwear</p>
        <h1>{t('Built for your game.')}<br />{t('Designed by you.')}</h1>
        <div className="brand-hero__actions">
          <Link className="button lime" to="/studio">Design your kit <ArrowUpRight size={18} /></Link>
          <Link className="button outline" to="/shop">Shop teamwear</Link>
        </div>
      </div>
      {!failed && (
        <button
          className="brand-hero__control"
          type="button"
          onClick={toggleFilm}
          aria-label={playing || buffering ? 'Pause campaign video' : 'Play campaign video'}
        >
          {buffering ? <span className="brand-hero__spinner" aria-hidden="true" /> : playing ? <Pause size={18} /> : <Play size={18} />}
        </button>
      )}
    </section>
  )
}
