import {useDialogFocus} from './useDialogFocus'
import {t} from './language'
import { useMemo, useState, useRef } from 'react'
import { ArrowLeft, ArrowRight, Check, Crop, ImagePlus, RefreshCw, RotateCw, ShieldAlert, Sparkles, Upload, X } from 'lucide-react'
import { GarmentViewport } from './garment'
import { allPatterns } from './designLibrary'
import { api } from './shared'
import { analyzeJerseyPhoto, buildConfigFromAnalysis, sanitizeImageFile } from './photoToJersey.js'
import { extractPhotoPanel, photoBaseColours, prepareArtworkPhoto } from './photoArtwork.js'
import { ArtworkAlignment } from './ArtworkAlignment.jsx'
import { printablePanels } from './garmentPlacement.js'
import { label as panelLabel } from './panelState.js'

const DEFAULT_CROP = { x: 0, y: 0, w: 1, h: 1 }
const STEPS = ['Upload', 'Prepare', 'Review', 'Customise']

export function PhotoToJersey({ product, currentConfig, session, onApply, onClose }) {
  const dialog = useDialogFocus(onClose)
  const [step, setStep] = useState(0) // 0=Upload, 1=Prepare, 2=Review
  const [frontRaw, setFrontRaw] = useState(null)
  const [backRaw, setBackRaw] = useState(null)
  const [consent, setConsent] = useState(false)
  const [crop, setCrop] = useState(DEFAULT_CROP)
  const [rotate, setRotate] = useState(0)
  const [flipX, setFlipX] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [frontResult, setFrontResult] = useState(null)
  const [backResult, setBackResult] = useState(null)
  const [backMode, setBackMode] = useState(null)
  const [includeLogo, setIncludeLogo] = useState(false)
  const [view, setView] = useState({ name: 'Front' })
  const [overridePattern, setOverridePattern] = useState('')
  const [overridePalette, setOverridePalette] = useState({})
  const [artPalette, setArtPalette] = useState({})
  const [construction, setConstruction] = useState({})
  const [mode, setMode] = useState('artwork')
  const [frontPhoto, setFrontPhoto] = useState(null)
  const [backPhoto, setBackPhoto] = useState(null)
  const [placement, setPlacement] = useState({})
  const [activePanel, setActivePanel] = useState('front')
  const [liftShadows, setLiftShadows] = useState(false)
  const canChangeShape = ['jersey', 'polo', 'long', 'sleeveless'].includes(product.family)
  const familyCut = { long: 'long', sleeveless: 'tank' }[product.family] || 'short'
  const familyNeck = product.family === 'polo' ? 'polo' : 'crew'
  const sleevePrint = currentConfig.logos.some(l => l.side.includes('sleeve'))
    || Object.values(currentConfig.textPositions || {}).some(p => p.side.includes('sleeve'))
  const pending = useRef(false)
  const frontInput = useRef(null)
  const backInput = useRef(null)
  const artworkMode = mode === 'artwork'
  const rearStyle = backMode ?? (artworkMode ? 'plain' : 'copy-front')
  const modelPanels = printablePanels(product.family, construction.cut || currentConfig.cut)

  function align(panel, patch) {
    setPlacement(previous => ({ ...previous, [panel]: { ...previous[panel], ...patch } }))
  }

  function focusPanel(panel) {
    setActivePanel(panel)
    setView({ name: panel === 'back' ? 'Back' : 'Front' })
  }

  function installFront(photo) {
    setFrontPhoto(photo)
    setPlacement(previous => ({
      ...previous,
      front: { points: photo.body, enabled: true },
      'left sleeve': { points: photo.sleeves['left sleeve'], enabled: false },
      'right sleeve': { points: photo.sleeves['right sleeve'], enabled: false },
    }))
    focusPanel('front')
  }

  function installBack(photo) {
    setBackPhoto(photo)
    align('back', { points: photo?.body, enabled: !!photo, manual: false })
  }

  async function handleFile(file, side) {
    if (!file || pending.current) return
    pending.current = true
    setBusy(true)
    setError('')
    try {
      const clean = await sanitizeImageFile(file)
      if (side === 'front') {
        setFrontRaw(clean)
        setFrontResult(null)
        setBackResult(null)
        setFrontPhoto(null)
        setBackPhoto(null)
        setPlacement({})
        setCrop(DEFAULT_CROP)
        setRotate(0)
        setFlipX(false)
        setIncludeLogo(false)
        setConstruction({})
        setView({ name: 'Front' })
        setStep(1)
      } else {
        const result = step === 2 ? await analyzeJerseyPhoto(clean.dataUrl, { side: 'back' }) : null
        const photo = result ? await prepareArtworkPhoto(clean.dataUrl, {}) : null
        setBackRaw(clean)
        setBackResult(result)
        installBack(photo)
        if (photo && artworkMode) focusPanel('back')
      }
    } catch (err) {
      setError(err.message)
    } finally {
      pending.current = false
      setBusy(false)
    }
  }

  async function runAnalysis() {
    if (pending.current) return
    if (!frontRaw) return setError('Upload a front jersey photograph first.')
    if (!consent) return setError('Please confirm you have permission to use this design.')
    pending.current = true
    setBusy(true)
    setError('')
    try {
      const f = await analyzeJerseyPhoto(frontRaw.dataUrl, { crop, rotate, flipX, side: 'front' })
      const b = backRaw ? await analyzeJerseyPhoto(backRaw.dataUrl, { side: 'back' }) : null
      const fPhoto = await prepareArtworkPhoto(frontRaw.dataUrl, { crop, rotate, flipX })
      const bPhoto = backRaw ? await prepareArtworkPhoto(backRaw.dataUrl, {}) : null
      installFront(fPhoto)
      installBack(bPhoto)
      setFrontResult(f)
      setBackResult(b)
      setIncludeLogo(false)
      setOverridePattern(f.pattern)
      setOverridePalette({})
      setArtPalette({})
      setStep(2)
      // Record non-PII analysis metadata if backend is available (never uploads the photo!)
      api('/photo-requests', {
        method: 'POST',
        body: {
          product: product.id,
          detectedPattern: artworkMode ? 'Photo artwork transfer' : f.pattern,
          hasBackPhoto: !!b,
          palette: f.palette.slice(0, 5).map(c => c.hex),
        },
      }, session).catch(() => {})
    } catch (err) {
      setError(err.message || 'Analysis failed. Try a clearer image.')
    } finally {
      pending.current = false
      setBusy(false)
    }
  }

  const baseColours = useMemo(() => frontPhoto && frontResult ? photoBaseColours(frontPhoto, frontResult) : {}, [frontPhoto, frontResult])
  const backColours = useMemo(() => backPhoto && backResult ? photoBaseColours(backPhoto, backResult) : {}, [backPhoto, backResult])
  const mergedFront = frontResult ? {
    ...frontResult,
    primary: overridePalette.primary || frontResult.primary,
    secondary: overridePalette.secondary || frontResult.secondary,
    accent: overridePalette.accent || frontResult.accent,
    collar: overridePalette.collar || frontResult.collar,
    leftSleeve: overridePalette.leftSleeve || frontResult.leftSleeve,
    rightSleeve: overridePalette.rightSleeve || frontResult.rightSleeve,
    pattern: overridePattern || frontResult.pattern,
    ...(overridePattern !== frontResult.pattern ? { gradient: null, angle: 0, scale: 1, offsetX: 0, offsetY: 0 }
      : frontResult.gradient ? { gradient: { ...frontResult.gradient, fade: overridePalette.secondary } } : {}),
  } : null

  const hasSleeves = modelPanels.includes('left sleeve')
  const extracted = useMemo(() => {
    if (!artworkMode || !frontPhoto) return { layers: {}, errors: [] }
    const layers = {}, errors = []
    for (const [panel, detail] of Object.entries(placement)) {
      if (!detail.enabled || (!hasSleeves && panel.endsWith('sleeve'))) continue
      const photo = panel === 'back' ? backPhoto : frontPhoto
      if (!photo) continue
      try {
        layers[panel] = extractPhotoPanel(photo, detail.points, panel, { manual: detail.manual, liftShadows })
      } catch (error) {
        errors.push(`${panelLabel(panel)} · ${error.message}`)
      }
    }
    return { layers, errors }
  }, [artworkMode, frontPhoto, backPhoto, placement, hasSleeves, liftShadows])

  const plain = result => result && { ...result, pattern: 'Solid', gradient: null }
  let previewConfig = currentConfig
  if (mergedFront) {
    if (artworkMode) {
      const frontColours = { ...frontResult, ...baseColours, ...artPalette }
      const rearColours = backResult && { ...backResult, ...backColours }
      const config = buildConfigFromAnalysis({ ...currentConfig, ...construction }, plain(frontColours), plain(rearColours), rearStyle)
      const zones = { ...config.zones }
      for (const key of ['left shoulder', 'right shoulder', 'left side', 'right side', 'hem']) delete zones[key]
      const artwork = { ...extracted.layers }
      if (!backPhoto && rearStyle === 'copy-front' && artwork.front) artwork.back = artwork.front
      previewConfig = { ...config, zones, artwork, meta: { ...config.meta, source: 'photo-artwork' } }
    } else {
      previewConfig = { ...buildConfigFromAnalysis({ ...currentConfig, ...construction }, mergedFront, backResult, rearStyle, includeLogo), artwork: {} }
    }
  }
  const activePhoto = activePanel === 'back' ? backPhoto : frontPhoto
  const selection = placement[activePanel]
  const modePicker = <fieldset className="p2j-modes">
    <legend>{t('Transfer mode')}</legend>
    <label><input type="radio" name="p2j-mode" checked={artworkMode} onChange={() => setMode('artwork')}/>{t('Photo Artwork Transfer')}</label>
    <label><input type="radio" name="p2j-mode" checked={!artworkMode} onChange={() => setMode('similar')}/>{t('Similar Pattern')}</label>
  </fieldset>
  const sideways = rotate % 180 !== 0
  const preparedWidth = frontRaw && (sideways ? frontRaw.height : frontRaw.width)
  const preparedHeight = frontRaw && (sideways ? frontRaw.width : frontRaw.height)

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
            <p>{t('Original photos are processed in this browser. Account saves store the extracted panel artwork. Photo metadata is stripped.')}</p>
            <div className="p2j-upload-btns">
              <button type="button" className="button lime" disabled={busy} onClick={() => frontInput.current.click()}>
                <Upload size={17} /> {t('Choose front photo')}
              </button>
              <button type="button" className="button outline" disabled={busy} onClick={() => backInput.current.click()}>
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
            <svg role="img" aria-label={t('Uploaded jersey')} viewBox={`0 0 ${preparedWidth} ${preparedHeight}`}>
              <g transform={`translate(${preparedWidth / 2} ${preparedHeight / 2}) rotate(${rotate}) scale(${flipX ? -1 : 1} 1) translate(${-frontRaw.width / 2} ${-frontRaw.height / 2})`}>
                <image href={frontRaw.dataUrl} width={frontRaw.width} height={frontRaw.height}/>
                <svg width={frontRaw.width} height={frontRaw.height} viewBox="0 0 1 1" preserveAspectRatio="none">
                  <path fill="#0006" fillRule="evenodd" d={`M0 0H1V1H0Z M${crop.x} ${crop.y}h${crop.w}v${crop.h}h${-crop.w}Z`}/>
                  <rect x={crop.x} y={crop.y} width={crop.w} height={crop.h} fill="none"
                    stroke="#c6ff00" strokeWidth="2" strokeDasharray="6 4" vectorEffect="non-scaling-stroke"/>
                </svg>
              </g>
            </svg>
          </div>
          <div className="p2j-prepare-controls">
            <h3>{t('Prepare image')}</h3>
            {modePicker}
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
              <button type="button" disabled={busy} onClick={() => frontInput.current.click()}><RefreshCw size={16} /> {t('Replace')}</button>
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
                  <button type="button" disabled={busy} onClick={() => setStep(1)}><Crop size={15} /> {t('Crop')}</button>
                  <button type="button" disabled={busy} onClick={() => frontInput.current.click()}><RefreshCw size={15} /> {t('Replace')}</button>
                </div>
              </div>
              <div className="p2j-card-body">
                {artworkMode && activePhoto && selection?.points
                  ? <ArtworkAlignment photo={activePhoto} points={selection.points} onChange={points => align(activePanel, { points })}/>
                  : <img src={frontResult.overlayUrl} alt="Analysed garment photo" />}
                {!artworkMode && <span className="p2j-badge">{t('Editable approximation')}</span>}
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
            {modePicker}
            {artworkMode && activePhoto && selection && <fieldset className="p2j-construction p2j-art-options">
              <legend>{t('Artwork alignment')}</legend>
              <label>{t('Photo panel')}
                <select aria-label="Photo panel" value={activePanel} onChange={e => focusPanel(e.target.value)}>
                  {modelPanels.filter(panel => placement[panel]?.points).map(panel =>
                    <option key={panel} value={panel}>{panelLabel(panel)}</option>)}
                </select>
              </label>
              {activePanel.endsWith('sleeve') && <label className="p2j-check">
                <input type="checkbox" checked={selection.enabled} onChange={e => align(activePanel, { enabled: e.target.checked })}/>
                {t('Transfer this sleeve')}
              </label>}
              <label className="p2j-check"><input type="checkbox" checked={!!selection.manual}
                onChange={e => align(activePanel, { manual: e.target.checked })}/>
                {t('My outline is entirely inside the fabric')}
              </label>
              <label className="p2j-check"><input type="checkbox" checked={liftShadows}
                onChange={e => setLiftShadows(e.target.checked)}/>{t('Lift shadows')}</label>
              <small>{t('Drag the corners or use the arrow keys to align the print surface. Use the manual checkbox only when all four corners and the area between them are on fabric.')}</small>
            </fieldset>}
            <div className="p2j-palette">
              <strong>{t('Detected colours')}</strong>
              {['primary', 'secondary', 'accent', 'collar', 'leftSleeve', 'rightSleeve'].map(key => (
                <label key={key} title={`Edit ${key} colour`}>
                  <input
                    type="color"
                    value={artworkMode ? artPalette[key] || baseColours[key] || frontResult[key] : overridePalette[key] || frontResult[key]}
                    onChange={e => {
                      const colour = e.target.value
                      const setPalette = artworkMode ? setArtPalette : setOverridePalette
                      setPalette(prev => ({ ...prev, [key]: colour }))
                    }}
                  />
                  <span>{({ leftSleeve: 'Right sleeve', rightSleeve: 'Left sleeve' })[key] || key}</span>
                </label>
              ))}
            </div>
            {!artworkMode && <label className="p2j-pattern-pick">
              <span>{t('Pattern')}</span>
              <select aria-label={t("Pattern")} value={overridePattern} onChange={e => setOverridePattern(e.target.value)}>
                {allPatterns.map(p => <option key={p} value={p}>{p}</option>)}
              </select>
            </label>}
            {canChangeShape && <fieldset className="p2j-construction">
              <legend>{t('Confirm garment shape')}</legend>
              <label>{t('Sleeve length')}
                <select aria-label={t("Sleeve length")} value={construction.cut || currentConfig.cut || familyCut}
                  onChange={e => {
                    const cut = e.target.value
                    setConstruction(prev => ({ ...prev, cut }))
                    if (cut === 'tank' && activePanel.endsWith('sleeve')) focusPanel('front')
                  }}>
                  <option value="short">{t('Short sleeves')}</option>
                  <option value="long">{t('Long sleeves')}</option>
                  <option value="tank" disabled={sleevePrint}>{t('Sleeveless')}</option>
                </select>
              </label>
              <label>{t('Neckline')}
                <select aria-label={t("Neckline")} value={construction.neck || currentConfig.neck || familyNeck}
                  onChange={e => setConstruction(prev => ({ ...prev, neck: e.target.value }))}>
                  <option value="crew">{t('Crew neck')}</option>
                  <option value="v">{t('V-neck')}</option>
                  <option value="polo">{t('Polo collar')}</option>
                  <option value="mandarin">{t('Mandarin collar')}</option>
                </select>
              </label>
            </fieldset>}
            {!backResult ? (
              <div className="p2j-back-warn">
                <ShieldAlert size={16} />
                <span>{t('Back not visible in photo')}</span>
                <button type="button" disabled={busy} onClick={() => backInput.current.click()}>{t('Add back photo')}</button>
                <select aria-label="Back panel strategy" value={rearStyle} onChange={e => setBackMode(e.target.value)}>
                  <option value="copy-front">{t('Copy front styling')}</option>
                  <option value="plain">{t('Plain back')}</option>
                </select>
              </div>
            ) : (
              <div className="p2j-back-warn"><span>{t("Back photo analysed \u2713")}</span>
                <button type="button" disabled={busy} onClick={() => backInput.current.click()}>{t('Replace back photo')}</button>
              </div>
            )}
            {!artworkMode && frontResult.logoCandidate && (
              <label className="p2j-logo-opt">
                <input type="checkbox" checked={includeLogo} onChange={e => setIncludeLogo(e.target.checked)} />
                <img src={frontResult.logoCandidate.src} alt="" />
                <span>Include detected crest ({frontResult.logoCandidate.name})</span>
              </label>
            )}
          </div>

          {artworkMode && extracted.errors.length > 0 && (
            <ul className="p2j-warnings" role="status">{extracted.errors.map(message => <li key={message}>{message}</li>)}</ul>
          )}
          {!artworkMode && frontResult.warnings.length > 0 && (
            <ul className="p2j-warnings">
              {frontResult.warnings.map((w, i) => <li key={i}>{w}</li>)}
            </ul>
          )}

          <footer className="p2j-foot">
            <small>{t(artworkMode
              ? 'The transferred artwork is one image per panel. You can align it and add text or logos in Studio. Folds, shadows and unseen surfaces can affect the result.'
              : 'Every reconstructed colour, pattern and panel stays editable. Undo reverts to your previous design.')}</small>
            <button
              type="button"
              className="button lime"
              disabled={busy || (artworkMode && (!extracted.layers.front || extracted.errors.length > 0))}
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
