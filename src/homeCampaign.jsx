import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, ArrowUpRight, Pause, Play } from 'lucide-react'
import { useReducedMotion } from 'motion/react'
import './homeCampaign.css'

const media = '/media/home'
const featured = ['cricket', 'football', 'basketball', 'badminton']

export function CampaignHero() {
  const video = useRef(null)
  const [playing, setPlaying] = useState(false)
  const [loading, setLoading] = useState(false)
  const [failed, setFailed] = useState(false)
  const reduced = useReducedMotion()

  useEffect(() => {
    if (reduced === false && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      video.current.play().catch(() => setLoading(false))
    }
  }, [reduced])

  function toggleVideo() {
    if (playing) video.current.pause()
    else video.current.play().catch(() => setLoading(false))
  }

  return (
    <section className="live-campaign">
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
      <div className="live-campaign-copy">
        <p className="eyebrow">Custom teamwear</p>
        <h1>Wear your<br /><em>team colours.</em></h1>
        <p>Design custom jerseys in 3D. Add your club crest, choose your colours and build a kit for the whole squad.</p>
        <div className="actions">
          <Link className="button lime" to="/studio">Design your kit <ArrowUpRight size={19} /></Link>
          <Link className="button outline" to="/shop">Browse teamwear <ArrowRight size={19} /></Link>
        </div>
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
