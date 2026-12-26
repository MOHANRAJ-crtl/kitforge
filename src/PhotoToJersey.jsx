import {useDialogFocus} from './useDialogFocus'
import {t} from './language'
import { useState, useRef } from 'react'
import { ArrowLeft, ArrowRight, Check, Crop, ImagePlus, RefreshCw, RotateCw, ShieldAlert, Sparkles, Upload, X } from 'lucide-react'
import { GarmentViewport } from './garment'
import { allPatterns } from './designLibrary'
import { api } from './shared'
import { analyzeJerseyPhoto, buildConfigFromAnalysis, sanitizeImageFile } from './photoToJersey.js'

const STEPS = ['Upload', 'Prepare', 'Review', 'Customise']

export function PhotoToJersey({ product, currentConfig, session, onApply, onClose }) {
  const dialog = useDialogFocus(onClose)
  const [step, setStep] = useState(0) // 0=Upload, 1=Prepare, 2=Review
  const [frontRaw, setFrontRaw] = useState(null)
  const [backRaw, setBackRaw] = useState(null)
  const [consent, setConsent] = useState(false)
  const [crop, setCrop] = useState({ x: 0.05, y: 0.05, w: 0.9, h: 0.9 })
  const [rotate, setRotate] = useState(0)
  const [flipX, setFlipX] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [frontResult, setFrontResult] = useState(null)
  const [backResult, setBackResult] = useState(null)
  const [backMode, setBackMode] = useState('copy-front')
  const [includeLogo, setIncludeLogo] = useState(false)
  const [view, setView] = useState({ name: 'Front' })
  const [overridePattern, setOverridePattern] = useState('')
  const [overridePalette, setOverridePalette] = useState({})
  const frontInput = useRef(null)
  const backInput = useRef(null)

  async function handleFile(file, side) {
    setError('')
    try {
      const clean = await sanitizeImageFile(file)
      if (side === 'front') {
        setFrontRaw(clean)
        setFrontResult(null)
        setStep(1)
      } else {
        setBackRaw(clean)
        setBackResult(null)
        if (step === 2 && frontResult) {
          setBusy(true)
          const res = await analyzeJerseyPhoto(clean.dataUrl, { side: 'back' })
          setBackResult(res)
          setBusy(false)
        }
      }
    } catch (err) {
      setBusy(false)
      setError(err.message)
    }
  }

  async function runAnalysis() {
    if (!frontRaw) return setError('Upload a front jersey photograph first.')
    if (!consent) return setError('Please confirm you have permission to use this design.')
    setBusy(true)
    setError('')
    try {
      const f = await analyzeJerseyPhoto(frontRaw.dataUrl, { crop, rotate, flipX, side: 'front' })
      const b = backRaw ? await analyzeJerseyPhoto(backRaw.dataUrl, { side: 'back' }) : null
      setFrontResult(f)
      setBackResult(b)
      setOverridePattern(f.pattern)
      setOverridePalette({ primary: f.primary, secondary: f.secondary, accent: f.accent, collar: f.collar })
      setStep(2)
      // Record non-PII analysis metadata if backend is available (never uploads the photo!)
      api('/photo-requests', {
        method: 'POST',
        body: {
          product: product.id,
          confidence: f.confidence,
          detectedPattern: f.pattern,
          hasBackPhoto: !!b,
          palette: f.palette.slice(0, 5).map(c => c.hex),
        },
      }, session).catch(() => {})
    } catch (err) {
      setError(err.message || 'Analysis failed. Try a clearer image.')
    } finally {
      setBusy(false)
    }
  }

  const mergedFront = frontResult ? {
    ...frontResult,
    primary: overridePalette.primary || frontResult.primary,
    secondary: overridePalette.secondary || frontResult.secondary,
    accent: overridePalette.accent || frontResult.accent,
    collar: overridePalette.collar || frontResult.collar,
    pattern: overridePattern || frontResult.pattern,
  } : null

  const previewConfig = mergedFront ? buildConfigFromAnalysis(currentConfig, mergedFront, backResult, backMode, includeLogo) : currentConfig

  return (
    <div className="p2j-overlay" ref={dialog} tabIndex={-1} role="dialog" aria-modal="true" aria-label={t('Photo to Jersey')}>
      <header className="p2j-head">
        <button type="button" className="p2j-back" onClick={onClose} aria-label="Back to designer">
          <ArrowLeft size={20} />
        </button>
        <h2>{t('Photo to Jersey')}</h2>
        <ol className="p2j-steps">
          {STEPS.map((name, i) => (
            <li key={name} className={i < step ? 'done' : i === step ? 'active' : ''}>
              <span>{i < step ? <Check size={14} strokeWidth={3} /> : i + 1}</span>
              {t(name)}
            </li>
          ))}
        </ol>
        <button type="button" className="p2j-close" onClick={onClose} aria-label={t('Close')}><X size={20} /></button>
      </header>

      <input ref={frontInput} hidden type="file" accept="image/jpeg,image/png,image/webp" onChange={e => { handleFile(e.target.files?.[0], 'front'); e.target.value = '' }} />
      <input ref={backInput} hidden type="file" accept="image/jpeg,image/png,image/webp" onChange={e => { handleFile(e.target.files?.[0], 'back'); e.target.value = '' }} />

      {error && <p role="alert" className="p2j-error"><ShieldAlert size={16} /> {error}</p>}

      {step === 0 && (
        <div className="p2j-upload">
          <div
            className="p2j-drop"
            onDragOver={e => e.preventDefault()}
            onDrop={e => { e.preventDefault(); handleFile(e.dataTransfer.files?.[0], 'front') }}
          >
            <ImagePlus size={44} strokeWidth={1.6} />
            <h3>{t('Upload a jersey photograph')}</h3>
            <p>{t("Analysed locally in your browser. Photos are never uploaded to external servers and EXIF metadata is stripped automatically.")}</p>
            <div className="p2j-upload-btns">
              <button type="button" className="button lime" onClick={() => frontInput.current.click()}>
                <Upload size={17} /> {t('Choose front photo')}
              </button>
              <button type="button" className="button outline" onClick={() => backInput.current.click()}>
                {backRaw ? 'Back photo ready ✓' : t('Optional: Add back photo')}
              </button>
            </div>
            <small>{t("JPEG, PNG or WebP \u00b7 max 10 MB")}</small>
          </div>
          <div className="p2j-tips">
            <strong>{t("For the most accurate reconstruction")}</strong>
            <ul>
              <li>{t("Even lighting without heavy shadows")}</li>
              <li>{t("Full jersey visible, flat or on a hanger")}</li>
              <li>{t("Contrasting plain background")}</li>
              <li>{t("Straight-on camera angle")}</li>
            </ul>
            <label className="p2j-consent">
              <input type="checkbox" checked={consent} onChange={e => setConsent(e.target.checked)} />
              <span>{t("I confirm I have permission to use this jersey design for customization.")}</span>
            </label>
          </div>
        </div>
      )}

      {step === 1 && frontRaw && (
        <div className="p2j-prepare">
          <div className="p2j-prepare-preview">
            <img
              src={frontRaw.dataUrl}
              alt="Uploaded jersey"
              style={{ transform: `rotate(${rotate}deg) scaleX(${flipX ? -1 : 1})` }}
            />
            <div
              className="p2j-crop-box"
              style={{ left: `${crop.x * 100}%`, top: `${crop.y * 100}%`, width: `${crop.w * 100}%`, height: `${crop.h * 100}%` }}
            />
          </div>
          <div className="p2j-prepare-controls">
            <h3>{t('Prepare image')}</h3>
            <p>{t("Adjust crop tightly around the jersey so background pixels don\u2019t skew colour extraction.")}</p>
            <label>Crop horizontal margin ({Math.round(crop.x * 100)}%)
              <input type="range" min="0" max="0.25" step="0.01" value={crop.x} onChange={e => { const x = +e.target.value; setCrop(c => ({ ...c, x, w: Math.max(0.4, 1 - x * 2) })) }} />
            </label>
            <label>Crop vertical margin ({Math.round(crop.y * 100)}%)
              <input type="range" min="0" max="0.25" step="0.01" value={crop.y} onChange={e => { const y = +e.target.value; setCrop(c => ({ ...c, y, h: Math.max(0.4, 1 - y * 2) })) }} />
            </label>
            <div className="p2j-row-btns">
              <button type="button" onClick={() => setRotate(r => (r + 90) % 360)}><RotateCw size={16} /> {t("Rotate 90\u00b0")}</button>
              <button type="button" onClick={() => setFlipX(v => !v)}><Crop size={16} /> {t("Flip")}</button>
              <button type="button" onClick={() => frontInput.current.click()}><RefreshCw size={16} /> {t('Replace')}</button>
            </div>
            <label className="p2j-consent">
              <input type="checkbox" checked={consent} onChange={e => setConsent(e.target.checked)} />
              <span>{t("I confirm I have permission to use this design.")}</span>
            </label>
            <button type="button" className="button lime" disabled={busy} onClick={runAnalysis}>
              <Sparkles size={17} /> {busy ? t('Analysing image\u2026') : t('Analyse & reconstruct')}
            </button>
          </div>
        </div>
      )}

      {step === 2 && frontResult && (
        <div className="p2j-review">
          <div className="p2j-compare">
            <section className="p2j-card">
              <div className="p2j-card-head">
                <strong>{t('Your photo')}</strong>
                <div>
                  <button type="button" onClick={() => setStep(1)}><Crop size={15} /> {t('Crop')}</button>
                  <button type="button" onClick={() => frontInput.current.click()}><RefreshCw size={15} /> {t('Replace')}</button>
                </div>
              </div>
              <div className="p2j-card-body">
                <img src={frontResult.overlayUrl} alt="Analysed garment photo" />
                <span className="p2j-badge">Confidence {Math.round(frontResult.confidence * 100)}%</span>
              </div>
            </section>
            <section className="p2j-card">
              <div className="p2j-card-head">
                <strong>{t('Editable 3D preview')}</strong>
                <div className="p2j-view-switch">
                  {['Front', 'Back'].map(v => (
                    <button key={v} type="button" aria-pressed={view.name === v} onClick={() => setView({ name: v })}>{v}</button>
                  ))}
                </div>
              </div>
              <div className="p2j-card-body p2j-stage">
                <GarmentViewport product={product} config={previewConfig} view={view} interactive={true} />
              </div>
            </section>
          </div>

          <div className="p2j-summary">
            <div className="p2j-palette">
              <strong>{t('Detected colours')}</strong>
              {['primary', 'secondary', 'accent', 'collar'].map(key => (
                <label key={key} title={`Edit ${key} colour`}>
                  <input
                    type="color"
                    value={overridePalette[key] || frontResult[key]}
                    onChange={e => setOverridePalette(prev => ({ ...prev, [key]: e.target.value }))}
                  />
                  <span>{key}</span>
                </label>
              ))}
            </div>
            <label className="p2j-pattern-pick">
              <span>{t('Pattern')}</span>
              <select value={overridePattern} onChange={e => setOverridePattern(e.target.value)}>
                {allPatterns.map(p => <option key={p} value={p}>{p}</option>)}
              </select>
            </label>
            {!backResult ? (
              <div className="p2j-back-warn">
                <ShieldAlert size={16} />
                <span>{t('Back not visible in photo')}</span>
                <button type="button" onClick={() => backInput.current.click()}>{t('Add back photo')}</button>
                <select aria-label="Back panel strategy" value={backMode} onChange={e => setBackMode(e.target.value)}>
                  <option value="copy-front">{t('Copy front styling')}</option>
                  <option value="plain">{t('Plain back')}</option>
                </select>
              </div>
            ) : (
              <span className="p2j-ok">{t("Back photo analysed \u2713")}</span>
            )}
            {frontResult.logoCandidate && (
              <label className="p2j-logo-opt">
                <input type="checkbox" checked={includeLogo} onChange={e => setIncludeLogo(e.target.checked)} />
                <img src={frontResult.logoCandidate.src} alt="" />
                <span>Include detected crest ({frontResult.logoCandidate.name})</span>
              </label>
            )}
          </div>

          {frontResult.warnings.length > 0 && (
            <ul className="p2j-warnings">
              {frontResult.warnings.map((w, i) => <li key={i}>{w}</li>)}
              {frontResult.patternReasons.map((r, i) => <li key={'r' + i}>Signal: {r}</li>)}
            </ul>
          )}

          <footer className="p2j-foot">
            <small>{t("Every reconstructed colour, pattern and panel stays editable. Undo reverts to your previous design.")}</small>
            <button
              type="button"
              className="button lime"
              onClick={() => onApply(previewConfig)}
            >
              {t('Continue to designer')} <ArrowRight size={18} />
            </button>
          </footer>
        </div>
      )}
    </div>
  )
}
