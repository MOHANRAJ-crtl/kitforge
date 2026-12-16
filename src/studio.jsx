import { cameraForPanel, printablePanels, textFields, textPlacement } from './garmentPlacement'
import {Placement} from './placement'
import {looks,lookSettings,lowerBody} from './looks'
import { PanelEditor, Colours, Construction } from './visualTools'
import { Component, useEffect, useReducer, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  ArrowDownToLine,
  ArrowRight,
  ImagePlus,
  Palette,
  Redo2,
  RotateCcw,
  Save,
  Shirt,
  Type,
  Undo2,
} from 'lucide-react'
import { GarmentViewport, initialDesign, patterns } from './garment'
import { api, money, readStore, writeStore } from './shared'

const fields = [
  ['primary', 'Primary'],
  ['secondary', 'Secondary'],
  ['accent', 'Accent'],
  ['collar', 'Collar / waistband'],
  ['sleeve', 'Sleeves'],
  ['panel', 'Side panels'],
  ['cuff','Sleeve cuffs'], ['frontInk','Front pattern'], ['backInk','Back pattern'],
]
const tabs = [
  ['Designs', Shirt],
  ['Colours', Palette],
  ['Gradient', Palette],
  ['Patterns', Shirt],
  ['Construction', Shirt],
  ['Logos', ImagePlus],
  ['Text', Type],
  ['Saved', Save],
]
function restoreConfiguration(config,product){
  const defaults=initialDesign(product)
  const stored=Object.fromEntries(Object.entries(config).filter(([,value])=>value!=null))
  return {...defaults,frontInk:config.secondary,backInk:config.secondary,cuff:config.secondary,...stored}
}
function history(state, action) {
  if (action.type === 'undo' && state.past.length)
    return {
      past: state.past.slice(0, -1),
      present: state.past.at(-1),
      future: [state.present, ...state.future],
    }
  if (action.type === 'redo' && state.future.length)
    return {
      past: [...state.past, state.present],
      present: state.future[0],
      future: state.future.slice(1),
    }
  if (action.type === 'set')
    return {
      past: [...state.past.slice(-24), state.present],
      present: { ...state.present, ...action.value },
      future: [],
    }
  return state
}
function Slider({ label, value, min, max, step, onChange }) {
  return (
    <label>
      {label}
      <input
        type="range"
        value={value}
        min={min}
        max={max}
        step={step}
        onChange={(e) => onChange(Number(e.target.value))}
      />
    </label>
  )
}
function Roster({
  product,
  fit,
  setFit,
  size,
  setSize,
  quantity,
  setQuantity,
  players,
  setPlayers,
  color,
  setColor,
}) {
  return (
    <div className="stack">
      <label>
        Fit
        <select value={fit} onChange={(e) => setFit(e.target.value)}>
          {product.fits.map((x) => (
            <option key={x}>{x}</option>
          ))}
        </select>
      </label>
      <label>
        Colour variant
        <select value={color} onChange={(e) => setColor(e.target.value)}>
          {product.colors.map((x) => (
            <option key={x}>{x}</option>
          ))}
        </select>
      </label>
      {players.length === 0 && (
        <>
          <label>
            Size
            <select value={size} onChange={(e) => setSize(e.target.value)}>
              {product.sizes.map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
          </label>
          <label>
            Quantity
            <input
              type="number"
              min="1"
              max="200"
              value={quantity}
              onChange={(e) => setQuantity(e.target.value)}
            />
          </label>
        </>
      )}
      {players.map((row, i) => {
        const update = (k, v) =>
          setPlayers(
            players.map((item, j) => (i === j ? { ...item, [k]: v } : item)),
          )
        return (
          <div className="roster" key={row.key}>
            <label>
              Player name
              <input
                maxLength="32"
                value={row.name}
                onChange={(e) => update('name', e.target.value)}
              />
            </label>
            <label>
              Number
              <input
                maxLength="6"
                value={row.number}
                onChange={(e) => update('number', e.target.value)}
              />
            </label>
            <label>
              Size
              <select
                value={row.size}
                onChange={(e) => update('size', e.target.value)}
              >
                {product.sizes.map((x) => (
                  <option key={x}>{x}</option>
                ))}
              </select>
            </label>
            <label>
              Quantity
              <input
                type="number"
                min="1"
                max="200"
                value={row.quantity}
                onChange={(e) => update('quantity', e.target.value)}
              />
            </label>
            <button
              type="button"
              className="button outline"
              onClick={() =>
                setPlayers(players.filter((item) => item.key !== row.key))
              }
            >
              Remove player
            </button>
          </div>
        )
      })}
      <button
        type="button"
        className="button outline"
        disabled={players.length >= 100}
        onClick={() =>
          setPlayers([
            ...players,
            {
              key: crypto.randomUUID(),
              name: '',
              number: '',
              size,
              quantity: 1,
            },
          ])
        }
      >
        Add player
      </button>
    </div>
  )
}
class ViewerBoundary extends Component {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  render() {
    return this.state.failed ? (
      <p className="webgl-message">
        The 3D model could not load. Check WebGL support, then reload the page.
      </p>
    ) : (
      this.props.children
    )
  }
}

export default function Studio({
  product,
  session,
  add,
  products, chosenColor,
  designId,
}) {
  const params=new URLSearchParams(location.search)
  const draftsKey='kitforge:kit:'+ (session?.user.email||'guest')
  function drafts(){try{return JSON.parse(sessionStorage.getItem(draftsKey)||'{}')}catch{return {}}}
  function startingSettings(p){
    const look=looks.find(x=>x.id===params.get('look'))
    return look?lookSettings(look):params.has('kit')?drafts()[p.id]||{}:{}
  }
  function switchProduct(id){
    const all=drafts();all[product.id]=d
    if(!all[id]){const target=products.find(p=>p.id===id);all[id]={...initialDesign(target),...Object.fromEntries(['primary','secondary','accent','collar','cuff','sleeve','panel','frontInk','backInk','team','ink'].map(k=>[k,d[k]])),logos:d.logos.filter(x=>x.side==='front').map(x=>({...x,x:.27,y:.25,size:.16}))}}
    try{sessionStorage.setItem(draftsKey,JSON.stringify(all));navigate('/studio/'+id+'?kit=1')}catch{setMessage('This kit exceeds the available browser storage.')}
  }
  const [data, dispatch] = useReducer(history, product, (p) => ({
    present: {...initialDesign({
      ...p,
      colors: p.colors.includes(chosenColor)
        ? [chosenColor, ...p.colors.filter((c) => c !== chosenColor)]
        : p.colors,
    }),...startingSettings(p)},
    past: [],
    future: [],
  }))
  const [hover, setHover] = useState(null)
  const [tab, setTab] = useState('Designs')
  const [activeText, setActiveText] = useState('name')
  const [title, setTitle] = useState(product.name)
  const [message, setMessage] = useState('')
  const [saved, setSaved] = useState([])
  const [view, setView] = useState({ name: 'Front' })
  const [step, setStep] = useState(false)
  const [size, setSize] = useState('M')
  const [fit, setFit] = useState(product.fits[0])
  const [color, setColor] = useState(
    product.colors.includes(chosenColor) ? chosenColor : product.colors[0],
  )
  const [quantity, setQuantity] = useState(1)
  const [players, setPlayers] = useState([])
  const [busy, setBusy] = useState(false)
  const canvas = useRef(null)
  const fileRef = useRef(null)
  const loaded = useRef(false)
  const navigate = useNavigate()
  const d = data.present
  const set = (value) => dispatch({ type: 'set', value })
  const panels = printablePanels(product.family, d.cut)
  const textPoint = textPlacement(d, activeText)
  const availableColours = fields
    .filter(([key]) => key !== 'sleeve' || panels.includes('left sleeve'))
    .filter(([key]) => key !== 'cuff' || lowerBody(product.family) || panels.includes('left sleeve'))
    .map(([key, label]) => [
      key,
      lowerBody(product.family) && key === 'collar' ? 'Waistband'
        : lowerBody(product.family) && key === 'cuff' ? 'Hem' : label,
    ])
  if (product.family === 'shorts') availableColours.push(['drawcord', 'Drawcord'])
  function movePlacement(key, point, commit) {
    const patch = !point ? null : typeof key === 'number'
      ? { logos: d.logos.map((logo, i) => i === key ? { ...logo, ...point } : logo) }
      : { textPositions: { ...d.textPositions, [key]: point } }
    if (!commit) {
      setHover(patch)
      return
    }
    setHover(null)
    if (patch) {
      if (typeof key === 'string') setActiveText(key)
      set(patch)
    }
  }

  function adjustText(point) {
    movePlacement(activeText, { ...textPoint, ...point }, true)
    if (point.side) setView({ name: cameraForPanel[point.side] })
  }

  const total = players.length
    ? players.reduce((sum, p) => sum + Number(p.quantity), 0)
    : Number(quantity)
  const valid =
    total >= 1 &&
    total <= 200 &&
    Number.isInteger(total) &&
    players.every(
      (p) => Number(p.quantity) >= 1 && Number.isInteger(Number(p.quantity)),
    )
  useEffect(() => {
    let current = true
    const local = readStore('designs', [])
    if (!session) setSaved(local)
    else
      api('/designs', {}, session)
        .then((list) => {
          if (current) setSaved([...list, ...local])
        })
        .catch((e) => {
          if (current) {
            setSaved(local)
            setMessage(e.message)
          }
        })
    return () => {
      current = false
    }
  }, [session])
  useEffect(() => {
    if (!designId || loaded.current) return
    const match = saved.find(
      (x) => x.id === designId && x.product === product.id,
    )
    if (!match) return
    loaded.current = true
    dispatch({ type: 'set', value: restoreConfiguration(match.config,product) })
    setTitle(match.title)
  }, [designId, saved, product.id])
  async function save(name = title) {
    if (!name.trim()) {
      setMessage('Enter a design name.')
      return
    }
    setBusy(true)
    try {
      const body = { title: name.trim(), product: product.id, config: d }
      const design = session
        ? await api('/designs', { method: 'POST', body }, session)
        : { ...body, id: crypto.randomUUID() }
      if (!session) writeStore('designs', [design, ...readStore('designs', [])])
      setSaved((items) => [design, ...items])
      setMessage(`Saved “${design.title}”. ID ${design.id}`)
    } catch (e) {
      setMessage(e.message)
    } finally {
      setBusy(false)
    }
  }
  function upload(e) {
    const file = e.target.files?.[0]
    if (!file) return
    e.target.value = ''
    if (
      !['image/png', 'image/jpeg', 'image/webp'].includes(file.type) ||
      file.size > 512000
    ) {
      setMessage('Choose a PNG, JPEG or WebP file up to 500 KB.')
      return
    }
    const reader = new FileReader()
    reader.onload = () => {
      const sample = new Image()
      sample.onerror = () =>
        setMessage('The uploaded image could not be decoded.')
      sample.onload = () => {
        set({
          logos: [
            ...d.logos,
            {
              src: reader.result,
              side: 'front',
              x: 0.67,
              y: 0.28,
              size: 0.2,
              rotation: 0,
            },
          ],
        })
        setMessage('Logo added.')
      }
      sample.src = reader.result
    }
    reader.readAsDataURL(file)
  }
  function preview() {
    if (!canvas.current) {
      setMessage('The 3D preview is still loading.')
      return
    }
    canvas.current.toBlob((blob) => {
      if (!blob) return
      const href = URL.createObjectURL(blob)
      Object.assign(document.createElement('a'), {
        href,
        download: 'kitforge-design.png',
      }).click()
      setTimeout(() => URL.revokeObjectURL(href), 1000)
    })
  }
  function orderPreview(){
    if(!canvas.current)return undefined
    const source=canvas.current
    const edge=Math.min(source.width,source.height)
    const thumbnail=document.createElement('canvas')
    thumbnail.width=thumbnail.height=384
    thumbnail.getContext('2d').drawImage(source,(source.width-edge)/2,(source.height-edge)/2,edge,edge,0,0,384,384)
    return thumbnail.toDataURL('image/webp',.79)
  }
  function cart(e) {
    e.preventDefault()
    if (!valid) return
    try {
      add({
        preview:orderPreview(),
        product: product.id,
        size,
        fit,
        color,
        quantity: total,
        design: d,
        players: players.map(({ name, number, size, quantity }) => ({
          name,
          number,
          size,
          quantity: Number(quantity),
        })),
      })
      navigate('/cart')
    } catch (err) {
      setMessage(err.message)
    }
  }
  return (
    <main className="studio">
      <div className="studio-title">
        <Link to={`/product/${product.id}`}>← Product</Link>
        <label>
          Design name
          <input
            value={title}
            maxLength="80"
            onChange={(e) => setTitle(e.target.value)}
          />
        </label>
        <select aria-label="Kit garment" value={product.id} onChange={e=>switchProduct(e.target.value)}>{products.filter(p=>p.sport===product.sport).map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select>
        <div className="studio-actions">
          <button
            aria-label="Undo"
            disabled={!data.past.length}
            onClick={() => dispatch({ type: 'undo' })}
          >
            <Undo2 />
          </button>
          <button
            aria-label="Redo"
            disabled={!data.future.length}
            onClick={() => dispatch({ type: 'redo' })}
          >
            <Redo2 />
          </button>
          <button
            aria-label="Reset design"
            onClick={() => set(initialDesign(product))}
          >
            <RotateCcw />
          </button>
          <button aria-label="Download preview" onClick={preview}>
            <ArrowDownToLine />
          </button>
        </div>
      </div>
      <div className="studio-body">
        <nav className="studio-tabs" aria-label="Customization tools">
          {tabs.map(([name, Icon]) => (
            <button
              key={name}
              className={tab === name && !step ? 'active' : ''}
              onClick={() => {
                setStep(false)
                setHover(null)
                setTab(name)
              }}
            >
              <Icon size={20} />
              {name}
            </button>
          ))}
        </nav>
        <div className="viewport">
          <ViewerBoundary>
            <GarmentViewport
              {...{ product, config: hover?{...d,...hover}:d, view, canvasRef: canvas }}
              onPlacement={step ? undefined : movePlacement}
            />
          </ViewerBoundary>
          <button className="fullview" onClick={e=>{const el=e.currentTarget.parentElement;if(document.fullscreenElement)document.exitFullscreen();else el.requestFullscreen?.().catch(()=>setMessage('Fullscreen is unavailable.'))}}>Fullscreen</button>
          <div className="camera">
            {['Front', 'Back', 'Left', 'Right', 'Zoom in','Zoom out','Reset'].map((name) => (
              <button
                key={name}
                className={view.name === name ? 'active' : ''}
                onClick={() => setView({ name })}
              >
                {name}
              </button>
            ))}
          </div>
          <p>Drag artwork to move it · Drag elsewhere to rotate · Scroll or pinch to zoom</p>
        </div>
        <aside className="studio-panel">
          <h2>{step ? 'Sizes & quantities' : tab}</h2>
          {step ? (
            <form id="roster-form" onSubmit={cart}>
              <Roster
                {...{
                  product,
                  fit,
                  setFit,
                  size,
                  setSize,
                  quantity,
                  setQuantity,
                  players,
                  setPlayers,
                  color,
                  setColor,
                }}
              />
            </form>
          ) : (
            <>
              {tab==='Designs'&&<div className="template-grid">{looks.map(l=><button key={l.id} aria-pressed={d.front===l.pattern&&d.primary===l.colors[0]} onClick={()=>set(lookSettings(l))}><img src={'/art/looks/'+product.family+'-'+l.id+'.webp?fit=2'} alt=""/>{l.name}</button>)}</div>}
              {['Patterns','Colours','Gradient'].includes(tab) && <PanelEditor {...{d,set,setView,product,panels}} mode={tab}/>}
              {tab==='Colours' && <details><summary>Global colours</summary><Colours {...{d,set,product}} fields={availableColours}/></details>}
              {tab==='Construction'&&<Construction {...{d,set,product}}/>}
              {tab === 'Text' && (
                <div className="stack">
                  {textFields.map(([key, label, max]) => (
                    <label key={key}>
                      {label}
                      <input
                        value={d[key]}
                        maxLength={max}
                        onFocus={() => {
                          setActiveText(key)
                          setView({ name: cameraForPanel[textPlacement(d, key).side] })
                        }}
                        onChange={(e) => set({ [key]: e.target.value })}
                      />
                    </label>
                  ))}
                  <fieldset><legend>Font</legend><div className="v2-grid">{['Arial','Georgia','Impact','Verdana'].map(font=><button key={font} style={{fontFamily:font}} aria-pressed={font===d.font} onClick={()=>set({font})}>{font}<br/>Aa 18</button>)}</div></fieldset>
                  <label className="color-row">
                    Text colour
                    <input
                      type="color"
                      value={d.ink}
                      onChange={(e) => set({ ink: e.target.value })}
                    />
                  </label>
                  <Slider
                    label="Text size"
                    value={d.textSize}
                    min=".4"
                    max="1.5"
                    step=".02"
                    onChange={(textSize) => set({ textSize })}
                  />
                  <label>
                    Position for
                    <select value={activeText} onChange={(event) => {
                      const key = event.target.value
                      setActiveText(key)
                      setView({ name: cameraForPanel[textPlacement(d, key).side] })
                    }}>
                      {textFields.map(([key, label]) => <option key={key} value={key}>{label}</option>)}
                    </select>
                  </label>
                  <label>
                    Print panel
                    <select value={textPoint.side} onChange={event => adjustText({ side: event.target.value })}>
                      {panels.map(side => <option key={side}>{side}</option>)}
                    </select>
                  </label>
                  <Slider label="Horizontal position" value={textPoint.x} min=".08" max=".92" step=".01" onChange={x => adjustText({ x })} />
                  <Slider label="Vertical position" value={textPoint.y} min=".10" max=".90" step=".01" onChange={y => adjustText({ y })} />
                </div>
              )}
              {tab === 'Logos' && (
                <div className="stack">
                  <input
                    ref={fileRef}
                    hidden
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    onChange={upload}
                  />
                  <button
                    className="button outline"
                    disabled={d.logos.length >= 5}
                    onClick={() => fileRef.current.click()}
                  >
                    Upload logo
                  </button>
                  <small>PNG, JPEG or WebP · 500 KB each · up to five</small>
                  {d.logos.map((logo, i) => {
                    const update = (key, value) =>
                      set({
                        logos: d.logos.map((l, j) =>
                          i === j ? { ...l, [key]: value } : l,
                        ),
                      })
                    return (
                      <div className="roster" key={i}>
                        <img
                          className="logo-thumb"
                          src={logo.src}
                          alt={`Logo ${i + 1}`}
                        />
                        <Placement {...{logo,product}} preview={point=>setHover(point?{logos:d.logos.map((l,j)=>j===i?{...l,...point}:l)}:null)} commit={point=>set({logos:d.logos.map((l,j)=>j===i?{...l,...point}:l)})}/>
                        <div className="v2-grid">{[
                          ...(product.family === 'skirt' ? [['Left front','front',.3,.42],['Right front','front',.7,.42],['Back','back',.5,.42]] : lowerBody(product.family)?[['Left thigh','front',.25,.30],['Right thigh','front',.75,.30],['Back pocket','back',.28,.23]]:[['Left chest','front',.68,.3],['Right chest','front',.32,.3],['Centre chest','front',.5,.38],['Upper back','back',.5,.25],['Lower back','back',.5,.73]]),
                          ...(panels.includes('left sleeve')?[['Left sleeve','left sleeve',.5,.5],['Right sleeve','right sleeve',.5,.5]]:[])
                        ].map(([name,side,x,y])=><button key={name} onClick={()=>{set({logos:d.logos.map((l,j)=>j===i?{...l,side,x,y}:l)});setView({name:{front:'Front',back:'Back','left sleeve':'Left','right sleeve':'Right'}[side]})}}><svg viewBox="0 0 84 45" aria-hidden="true"><path fill="#78857b" d="M25 3L6 12 2 23 15 29 24 21 22 42H62L60 21 69 29 82 23 78 12 59 3Q42 13 25 3Z"/><circle cx={side.includes('sleeve')?(side==='left sleeve'?13:72):22+x*40} cy={7+y*34} r="4" fill="#c6ff00"/></svg>{name}</button>)}</div>
                        <label>
                          Placement
                          <select
                            value={logo.side}
                            onChange={(e) => {
                              const value = e.target.value
                              update('side', value)
                              setView({
                                name: cameraForPanel[value],
                              })
                            }}
                          >
                            {panels.map((side) => (
                              <option key={side}>{side}</option>
                            ))}
                          </select>
                        </label>
                        {[
                          ['x', 'Horizontal', 0, 1, 0.01],
                          ['y', 'Vertical', 0, 1, 0.01],
                          ['size', 'Size', 0.05, 0.8, 0.01],
                          ['rotation', 'Rotation', -180, 180, 1],
                        ].map(([key, label, min, max, step]) => (
                          <Slider
                            key={key}
                            {...{ label, min, max, step }}
                            value={logo[key]}
                            onChange={(v) => update(key, v)}
                          />
                        ))}
                        <button
                          className="button outline"
                          onClick={() =>
                            set({ logos: d.logos.filter((_, j) => j !== i) })
                          }
                        >
                          Remove
                        </button>
                      </div>
                    )
                  })}
                </div>
              )}
              {tab === 'Saved' && (
                <div className="stack">
                  <button
                    className="button outline"
                    disabled={busy}
                    onClick={() => save(`${title.slice(0, 74)} copy`)}
                  >
                    Duplicate current design
                  </button>
                  <button className="button outline" onClick={()=>{
                    const file=new File([JSON.stringify({title,product:product.id,config:d})], 'kitforge-design.json', {type:'application/json'})
                    if(navigator.canShare?.({files:[file]})){
                      navigator.share({files:[file]}).catch(error=>{if(error.name!=='AbortError')setMessage(error.message)})
                      return
                    }
                    const url=URL.createObjectURL(file)
                    Object.assign(document.createElement('a'),{href:url,download:file.name}).click()
                    setTimeout(()=>URL.revokeObjectURL(url),1000)
                  }}>Share design file</button>
                  <label>Open design file<input type="file" accept=".json,application/json" onChange={async e=>{
                    const file=e.target.files?.[0]
                    e.target.value=''
                    if(!file)return
                    try{
                      if(file.size>4000000)throw Error('Design file is too large.')
                      const design=JSON.parse(await file.text())
                      if(design.product!==product.id || !design.config || !Array.isArray(design.config.logos))throw Error('Open this file in its original product.')
                      set(restoreConfiguration(design.config,product))
                      if(typeof design.title==='string')setTitle(design.title.slice(0,80))
                    }catch(error){setMessage(error.message)}
                  }}/></label>
                  {saved
                    .filter((x) => x.product === product.id)
                    .map((x) => (
                      <button
                        key={x.id}
                        className="button outline"
                        onClick={() => {
                          set(restoreConfiguration(x.config,product))
                          setTitle(x.title)
                          setMessage(`Loaded “${x.title}”.`)
                        }}
                      >
                        {x.title}
                      </button>
                    ))}
                  {!saved.some((x) => x.product === product.id) && (
                    <p>No saved designs for this product.</p>
                  )}
                </div>
              )}
            </>
          )}
          <p className="notice" role="status">
            {message}
          </p>
        </aside>
      </div>
      <div className="studio-footer">
        <span>
          <small>{step ? 'Order subtotal' : 'Per item'}</small>
          <strong>{money(product.price * (step ? total : 1))}</strong>
        </span>
        <button
          className="button outline"
          disabled={busy}
          onClick={() => save()}
        >
          <Save size={17} /> Save Design
        </button>
        {step ? (
          <button
            key="cart"
            type="submit"
            form="roster-form"
            className="button lime"
            disabled={!valid}
          >
            Add to Cart <ArrowRight size={17} />
          </button>
        ) : (
          <button
            key="continue"
            type="button"
            className="button lime"
            onClick={() => {
              setStep(true)
              setMessage('')
            }}
          >
            Continue <ArrowRight size={17} />
          </button>
        )}
      </div>
    </main>
  )
}
