import {t} from './language'
import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ArrowRight, Check, Copy, Lock, Trash2, Trophy, Vote } from 'lucide-react'
import { api, readStore, writeStore } from './shared'

function getVoterToken() {
  let token = readStore('voter-token', '')
  if (!token) {
    token = crypto.randomUUID()
    try { writeStore('voter-token', token) } catch {}
  }
  return token
}

export function PollList({ session }) {
  const [polls, setPolls] = useState([])
  const [designs, setDesigns] = useState([])
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [closesAt, setClosesAt] = useState('')
  const [selected, setSelected] = useState([])
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const navigate = useNavigate()

  useEffect(() => {
    if (!session) return
    api('/polls', {}, session).then(setPolls).catch(e => setMessage(e.message))
    api('/designs', {}, session).then(setDesigns).catch(() => {})
  }, [session])

  if (!session) {
    return (
      <main className="section interior">
        <h1>{t('Team polls.')}</h1>
        <p className="section-intro">{t("Sign in to create polls from your saved designs and share a voting link with your team.")}</p>
        <Link className="button lime" to="/signin?next=/polls">{t('Sign in to continue')} <ArrowRight size={17} /></Link>
      </main>
    )
  }

  async function create(e) {
    e.preventDefault()
    if (selected.length < 2) return setMessage('Select at least two saved designs to compare.')
    setBusy(true)
    setMessage('')
    try {
      const chosen = designs.filter(d => selected.includes(d.id))
      const created = await api('/polls', {
        method: 'POST',
        body: {
          title: title.trim(),
          description: description.trim(),
          closesAt: closesAt ? new Date(closesAt).toISOString() : null,
          options: chosen.map(d => ({
            id: d.id,
            title: d.title,
            product: d.product,
            config: d.config,
            preview: d.preview || null,
          })),
        },
      }, session)
      setPolls(p => [created, ...p])
      setTitle('')
      setDescription('')
      setClosesAt('')
      setSelected([])
      navigate(`/poll/${created.id}`)
    } catch (err) {
      setMessage(err.message)
    } finally {
      setBusy(false)
    }
  }

  async function remove(id) {
    if (!confirm('Delete this poll and all votes?')) return
    try {
      await api(`/polls/${id}`, { method: 'DELETE' }, session)
      setPolls(p => p.filter(x => x.id !== id))
    } catch (err) {
      setMessage(err.message)
    }
  }

  return (
    <main className="section interior">
      <h1><Vote /> {t('Team polls.')}</h1>
      <p className="section-intro">{t("Compare saved kit designs and let your squad vote before ordering.")}</p>
      {message && <p role="alert" className="error">{message}</p>}

      <section className="poll-create form-card">
        <h2>{t('Create a new poll')}</h2>
        {designs.length < 2 ? (
          <p>Save at least two designs to your account in the <Link to="/studio">3D Designer</Link> to start a team poll.</p>
        ) : (
          <form className="stack" onSubmit={create}>
            <label>{t('Poll title')}<input required minLength={2} maxLength={90} value={title} onChange={e => setTitle(e.target.value)} placeholder="e.g. 2027 Home Kit Vote" /></label>
            <label>{t('Description (optional)')}<textarea maxLength={320} value={description} onChange={e => setDescription(e.target.value)} placeholder="Pick your favourite design before Friday." /></label>
            <label>{t('Closing date (optional)')}<input type="datetime-local" value={closesAt} onChange={e => setClosesAt(e.target.value)} /></label>
            <fieldset>
              <legend>Select designs ({selected.length}/8)</legend>
              <div className="poll-pick-grid">
                {designs.map(d => {
                  const active = selected.includes(d.id)
                  return (
                    <button
                      key={d.id}
                      type="button"
                      className={active ? 'poll-pick active' : 'poll-pick'}
                      aria-pressed={active}
                      onClick={() => setSelected(prev => prev.includes(d.id) ? prev.filter(x => x !== d.id) : prev.length < 8 ? [...prev, d.id] : prev)}
                    >
                      {d.preview ? <img src={d.preview} alt="" /> : <div className="poll-swatch" style={{ background: d.config.primary, borderColor: d.config.accent }} />}
                      <strong>{d.title}</strong>
                      {active && <Check size={16} />}
                    </button>
                  )
                })}
              </div>
            </fieldset>
            <button className="button lime" disabled={busy || selected.length < 2}>{t('Create poll & get link')} <ArrowRight size={17} /></button>
          </form>
        )}
      </section>

      <section className="directory-group">
        <h2>{t('Your polls')}</h2>
        {polls.length === 0 ? (
          <p className="empty">{t("You haven\u2019t created any team polls yet.")}</p>
        ) : (
          <div className="admin-list">
            {polls.map(p => (
              <div className="admin-row" key={p.id}>
                <div>
                  <Link to={`/poll/${p.id}`}><strong>{p.title}</strong></Link>
                  <small>{p.totalVotes} votes &middot; {p.closed ? 'Closed' : 'Open'}</small>
                </div>
                <Link className="button outline" to={`/poll/${p.id}`}>{t("View results")}</Link>
                <button type="button" className="icon-btn" aria-label={t("Delete poll")} onClick={() => remove(p.id)}><Trash2 size={18} /></button>
              </div>
            ))}
          </div>
        )}
      </section>
    </main>
  )
}

export function PollView({ session }) {
  const { id } = useParams()
  const [poll, setPoll] = useState(null)
  const [error, setError] = useState('')
  const [voted, setVoted] = useState(() => readStore(`poll-voted:${id}`, ''))
  const [copied, setCopied] = useState(false)
  const [busy, setBusy] = useState(false)
  const navigate = useNavigate()

  useEffect(() => {
    api(`/polls/${id}`,{},session).then(setPoll).catch(e => setError(e.message))
  }, [id])

  async function cast(optionId) {
    setBusy(true)
    setError('')
    try {
      const updated = await api(`/polls/${id}/vote`, {
        method: 'POST',
        body: { optionId, voterToken: getVoterToken() },
      })
      setPoll(old=>({...updated,canClose:old?.canClose}))
      setVoted(optionId)
      try { writeStore(`poll-voted:${id}`, optionId) } catch {}
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  async function close() {
    try {
      setPoll(await api(`/polls/${id}/close`, { method: 'POST' }, session))
    } catch (err) {
      setError(err.message)
    }
  }

  function openWinner(opt) {
    try {
      writeStore('poll-winner', { product: opt.product, config: opt.config, title: opt.title })
    } catch {}
    navigate(`/studio/${opt.product}?winner=1`)
  }

  if (error && !poll) return <main className="section interior"><h1>{t("Poll unavailable.")}</h1><p className="error">{error}</p><Link className="button lime" to="/polls">{t("Go to polls")}</Link></main>
  if (!poll) return <main className="section interior"><p>{t("Loading poll\u2026")}</p></main>

  const shareUrl = `${window.location.origin}/poll/${poll.id}`

  return (
    <main className="section interior poll-page">
      <div className="row-title">
        <div>
          <p className="eyebrow">{poll.closed ? 'Poll closed' : 'Live team vote'}</p>
          <h1>{poll.title}</h1>
          {poll.description && <p className="section-intro">{poll.description}</p>}
          <small>{poll.totalVotes} total votes &middot; Organised by {poll.ownerName}{poll.closesAt ? ` · Closes ${new Date(poll.closesAt).toLocaleString('en-IN')}` : ''}</small>
        </div>
        <div className="poll-actions">
          <button
            type="button"
            className="button outline"
            onClick={() => {
              navigator.clipboard?.writeText(shareUrl).then(() => { setCopied(true); setTimeout(() => setCopied(false), 2000) }).catch(() => {})
            }}
          >
            <Copy size={16} /> {copied ? t('Link copied') : t('Copy link')}
          </button>
          {poll.canClose && !poll.closed && (
            <button type="button" className="button outline" onClick={close}>
              <Lock size={16} /> {t('Close poll')}
            </button>
          )}
        </div>
      </div>

      <p className="poll-disclaimer">{t("Votes use an anonymous browser token to reduce duplicate voting. This is not verified identity voting.")}</p>
      {error && <p role="alert" className="error">{error}</p>}

      <div className="poll-grid">
        {poll.options.map(opt => {
          const isWinner = poll.winners.includes(opt.id) && poll.totalVotes > 0
          const isMine = voted === opt.id
          return (
            <article className={`poll-card ${isWinner ? 'winner' : ''}`} key={opt.id}>
              {isWinner && <span className="poll-winner-badge"><Trophy size={14} /> {poll.closed ? 'Winner' : 'Leading'}</span>}
              {opt.preview ? (
                <img src={opt.preview} alt={opt.title} />
              ) : (
                <div className="poll-preview-fallback" style={{ background: `linear-gradient(135deg, ${opt.config.primary} 55%, ${opt.config.secondary} 100%)` }}>
                  <span style={{ background: opt.config.accent }} />
                </div>
              )}
              <div className="poll-card-copy">
                <strong>{opt.title}</strong>
                <small>{opt.config.front} &middot; {opt.product}</small>
                <div className="poll-bar" aria-hidden="true">
                  <div style={{ width: `${opt.percent}%` }} />
                </div>
                <div className="poll-stats">
                  <span>{opt.votes} {opt.votes === 1 ? 'vote' : 'votes'}</span>
                  <strong>{opt.percent}%</strong>
                </div>
                <div className="poll-card-btns">
                  <button
                    type="button"
                    className={isMine ? 'button outline' : 'button lime'}
                    disabled={busy || poll.closed || !!voted}
                    onClick={() => cast(opt.id)}
                  >
                    {isMine ? <><Check size={16} /> {t('Voted')}</> : poll.closed ? t('Voting closed') : t('Vote')}
                  </button>
                  <button type="button" className="button outline" onClick={() => openWinner(opt)}>
                    Open in Designer
                  </button>
                </div>
              </div>
            </article>
          )
        })}
      </div>
    </main>
  )
}
