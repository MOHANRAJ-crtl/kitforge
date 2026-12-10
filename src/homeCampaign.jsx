import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, ArrowUpRight, Pause, Play } from 'lucide-react'
import { looks } from './looks'
import './homeCampaign.css'

const media = '/media/home'
const featured = ['cricket', 'football', 'basketball', 'badminton']

export function CampaignHero() {
  const video = useRef(null)
  const [playing, setPlaying] = useState(false)
  const [available, setAvailable] = useState(true)

  useEffect(() => {
    const clip = video.current
    const preference = window.matchMedia('(prefers-reduced-motion: reduce)')
    function updatePlayback() {
      if (preference.matches) clip.pause()
      else clip.play().catch(() => setPlaying(false))
    }
    updatePlayback()
    preference.addEventListener('change', updatePlayback)
    return () => preference.removeEventListener('change', updatePlayback)
  }, [])

  function togglePlayback() {
    if (playing) video.current.pause()
    else video.current.play().catch(() => setPlaying(false))
  }

  return (
    <section className="live-campaign">
      <video
        ref={video}
        className="brand-film"
        aria-label="KitForge campaign film"
        poster={`${media}/kitforge-ad.webp`}
        muted loop playsInline preload="none"
        onPlaying={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
      >
        <source src={`${media}/kitforge-ad.webm`} type="video/webm" />
        <source src={`${media}/kitforge-ad.mp4`} type="video/mp4" onError={() => setAvailable(false)} />
      </video>
      <div className="live-campaign-copy">
        <h1>Your team.<br /><em>Your colours.</em></h1>
        <p>Design custom jerseys in 3D.</p>
        <Link className="button lime" to="/studio">Design your kit <ArrowUpRight size={19} /></Link>
      </div>
      {available && (
        <button className="film-control" type="button" onClick={togglePlayback} aria-label={playing ? 'Pause KitForge ad' : 'Play KitForge ad'}>
          {playing ? <Pause size={19} /> : <Play size={19} />}
        </button>
      )}
    </section>
  )
}

export function KitLookPreview({ product }) {
  const [selected, setSelected] = useState(looks[0])
  if (!product) return null

  const art = look => `/art/looks/${product.family}-${look.id}.webp`

  return (
    <section className="section kit-look-preview">
      <div className="kit-look-stage" style={{ backgroundColor: selected.ground }}>
        <img key={selected.id} src={art(selected)} alt={`${selected.name} jersey design`} loading="lazy" />
      </div>
      <div className="kit-look-copy">
        <h2>Start with a design.</h2>
        <p>Pick a jersey style, then make it yours in the 3D studio.</p>
        <div className="kit-look-options" role="group" aria-label="Jersey designs">
          {looks.map(look => (
            <button type="button" key={look.id} aria-pressed={selected.id === look.id} onClick={() => setSelected(look)}>
              <img src={art(look)} alt="" style={{ backgroundColor: look.ground }} loading="lazy" />
              <span>{look.name}</span>
            </button>
          ))}
        </div>
        <Link className="button lime" to={`/studio/${product.id}?look=${selected.id}`}>
          Customize {selected.name} <ArrowUpRight size={18} />
        </Link>
      </div>
    </section>
  )
}

export function TrainingFilm() {
  const video = useRef(null)
  const [playing, setPlaying] = useState(false)
  const [loading, setLoading] = useState(false)
  const [failed, setFailed] = useState(false)

  function toggleVideo() {
    if (playing) video.current.pause()
    else video.current.play().catch(() => setLoading(false))
  }

  return (
    <section className="section training-film">
      <div className="live-campaign-media">
        <video
          ref={video}
          aria-label="Football team training film"
          poster={`${media}/training.webp`}
          muted loop playsInline preload="none"
          onWaiting={() => setLoading(true)}
          onPlaying={() => { setPlaying(true); setLoading(false) }}
          onPause={() => { setPlaying(false); setLoading(false) }}
        >
          <source src={`${media}/training.webm`} type="video/webm" />
          <source src={`${media}/training.mp4`} type="video/mp4" onError={() => { setFailed(true); setLoading(false) }} />
        </video>
        {loading && <span className="campaign-loader" role="status"><i />Loading film</span>}
        {!failed && (
          <button className="film-control" type="button" onClick={toggleVideo}>
            {playing ? <Pause size={16} /> : <Play size={16} />}
            {playing ? 'Pause film' : 'Play film'}
          </button>
        )}
      </div>
      <div className="training-film-copy">
        <h2>From practice to match day.</h2>
        <p>Explore custom football jerseys and kits for your whole squad.</p>
        <Link className="button outline" to="/sports/football">Explore football <ArrowUpRight size={18} /></Link>
      </div>
    </section>
  )
}

export function SportPhotoGrid({ sports }) {
  const photoSports = featured.map(id => sports.find(sport => sport.id === id)).filter(Boolean)
  const quickLinks = ['kabaddi', 'volleyball', 'tennis', 'field-hockey'].map(id => sports.find(sport => sport.id === id)).filter(Boolean)
  return (
    <section className="section photo-sports">
      <div className="photo-sports-header">
        <h2>Find your sport.</h2>
        <Link to="/sports" className="button outline">View all sports <ArrowRight size={18} /></Link>
      </div>
      <div className="field-grid">
        {photoSports.map(sport => (
          <Link className="field-photo" to={`/sports/${sport.id}`} key={sport.id}>
            <img src={`${media}/${sport.id}.webp`} alt="" loading="lazy" decoding="async" />
            <span>{sport.name}<ArrowUpRight size={19} /></span>
          </Link>
        ))}
      </div>
      <div className="field-links" aria-label="More sports">
        {quickLinks.map(sport => <Link to={`/sports/${sport.id}`} key={sport.id}>{sport.name}<ArrowUpRight size={15} /></Link>)}
      </div>
    </section>
  )
}

export function TeamOrderPanel() {
  return (
    <section className="section team-order-panel">
      <div>
        <h2>One kit. Every player.</h2>
        <p>Ordering for a school, club or tournament? Tell us how many players you need to kit out and request a team quote.</p>
        <Link className="button lime" to="/bulk">Request a team quote <ArrowRight size={18} /></Link>
      </div>
      <figure className="team-demo-qr">
        <img src={`${media}/demo-qr.png`} alt="QR code containing the text KITFORGE DEMO — no payment" width="112" height="112" loading="lazy" />
        <figcaption><strong>Demo QR</strong><small>Sample only · no payment</small></figcaption>
      </figure>
    </section>
  )
}
