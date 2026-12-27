import {t, Language} from './language'
import './studio.css'
import {raster} from './raster'
import {Paint, Tile} from './StudioPaint'
import {PhotoToJersey} from './PhotoToJersey.jsx'
import {DesignSuggestions} from './DesignSuggestions.jsx'
import {label as panelLabel} from './panelState'
import {Users,Bookmark,Layers,Shield,LayoutGrid,Minus,Plus,Maximize2,Sparkles,Vote} from 'lucide-react'
import { lettering, cameraForPanel, printablePanels, textFields, textPlacement } from './garmentPlacement'
import {Placement} from './placement'
import { artworkPanels } from './photoArtwork'
import {looks,lookSettings,lowerBody} from './looks'
import { Colours, Construction } from './visualTools'
import { useEffect, useReducer, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  ArrowLeft, ArrowDownToLine,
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

  ['Patterns', LayoutGrid],
  ['Style', Layers],
  ['Logos', Shield],
  ['Text', Type],
  ['Team', Users],['Saved', Bookmark],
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
      past: action.merge?state.past:[...state.past.slice(-24), state.present],
      present: action.value.family?{order:state.present.order,...action.value}:{ ...state.present, ...action.value },
      future: [],
    }
  return state
}
function Slider({ label, value, min, max, step, onChange }) {
  return (
    <label>
      {t(label)}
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
  setColor, show,
}) {
  return (
    <div className="stack">
      <label>
        {t('Fit')}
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
            {t('Size')}
            <select value={size} onChange={(e) => setSize(e.target.value)}>
              {product.sizes.map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
          </label>
          <label>
            {t('Quantity')}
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
            <strong>Player {i+1}</strong>
            <label>{t('Fit')}<select value={row.fit||fit} onChange={e=>update('fit',e.target.value)}>{product.fits.map(v=><option key={v}>{v}</option>)}</select></label>
            {(!row.name||!row.number)&&<small>Check missing name or number.</small>}
            {row.number&&players.some((p,j)=>i!==j&&p.number===row.number)&&<small>Number used twice</small>}
            <button type="button" onClick={()=>show(i)}>Preview player</button>
            <button type="button" disabled={players.length>=100} onClick={()=>setPlayers([...players,{...row,key:crypto.randomUUID()}])}>Duplicate player</button>
            <label>
              {t('Player name')}
              <input
                maxLength="32"
                value={row.name}
                onChange={(e) => update('name', e.target.value)}
              />
            </label>
            <label>
              {t('Number')}
              <input
                maxLength="6"
                value={row.number}
                onChange={(e) => update('number', e.target.value)}
              />
            </label>
            <label>
              {t('Size')}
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
              {t('Quantity')}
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
              {t('Remove player')}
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
              fit,name: '',
              number: '',
              size,
              quantity: 1,
            },
          ])
        }
      >
        {t('Add player')}
      </button>
    </div>
  )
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
    const all=drafts();all[product.id]=data.present
    if(!all[id]){const target=products.find(p=>p.id===id);all[id]={...initialDesign(target),...Object.fromEntries(['primary','secondary','accent','collar','cuff','sleeve','panel','frontInk','backInk','team','ink'].map(k=>[k,d[k]])),logos:d.logos.filter(x=>x.side==='front').map(x=>({...x,x:.27,y:.25,size:.16}))}}
    try{sessionStorage.setItem(draftsKey,JSON.stringify(all));navigate('/studio/'+id+'?kit=1')}catch{setMessage('This kit exceeds the available browser storage.')}
  }
  const defaults={size:product.sizes.includes(params.get('size'))?params.get('size'):product.sizes.includes('M')?'M':product.sizes[0],fit:product.fits.includes(params.get('fit'))?params.get('fit'):product.fits[0],quantity:params.get('quantity')||1,color:product.colors.includes(chosenColor)?chosenColor:product.colors[0],players:[]}
  const [data, dispatch] = useReducer(history, product, (p) => ({
    present: {order:defaults,...initialDesign({
      ...p,
      colors: p.colors.includes(chosenColor)
        ? [chosenColor, ...p.colors.filter((c) => c !== chosenColor)]
        : p.colors,
    }),...startingSettings(p)},
    past: [],
    future: [],
  }))
  const [hover, setHover] = useState(null)
  const [tab, setTab] = useState('Colours')
  const [activeText, setActiveText] = useState('name')
  const [title, setTitle] = useState(product.name)
  const [message, setMessage] = useState('')
  const [saved, setSaved] = useState([])
  const [view, setView] = useState({ name: 'Front' })
  const [step, setStep] = useState(false)
  const [areas,setAreas]=useState(['front','back'])
  const [selected,select]=useState('front')
  const [expanded,expand]=useState(false)
  const [row,previewRow]=useState(-1)
  const [template,previewTemplate]=useState(null)
  const [showPhoto,setShowPhoto]=useState(() => params.get('tool') === 'photo')
  const [showSuggest,setShowSuggest]=useState(() => params.get('tool') === 'suggestions')
  const group=useRef(null)
  const [busy, setBusy] = useState(false)
  const canvas = useRef(null)
  const fileRef = useRef(null)
  const loaded = useRef(false)
  const navigate = useNavigate()
  const {order,...d}=data.present
  const {fit,size,quantity,color,players}=order
  const set=value=>{
    const el=document.activeElement
    const input=el?.tagName==='INPUT'&&['text','range','number','color'].includes(el.type)
    dispatch({type:'set',value,merge:input&&el===group.current})
    group.current=input?el:null
  }
  const [setFit,setSize,setQuantity,setColor,setPlayers]=['fit','size','quantity','color','players'].map(k=>v=>set({order:{...order,[k]:v}}))
  const recovery=draftsKey+':recovery:'+product.id
  useEffect(()=>{
    if(params.get('winner')==='1'){
      const winner=readStore('poll-winner',null)
      if(winner&&winner.product===product.id){
        dispatch({type:'set',value:{...restoreConfiguration(winner.config,product),order}})
        setTitle(winner.title||product.name)
        setMessage('Loaded poll winning design.')
        try{localStorage.removeItem('kitforge:poll-winner')}catch{}
        return
      }
    }
    let interrupted=false
    try {
      interrupted=sessionStorage.getItem(recovery+':interrupted')===location.search
      sessionStorage.removeItem(recovery+':interrupted')
    } catch {}
    if(interrupted||(!designId&&!params.has('kit')&&!params.has('look'))){
      const last=readStore(recovery,null)
      if(last&&confirm('Resume your last local edit for '+product.name+'? Cancel starts from the product selection.')){
        loaded.current=true
        dispatch({type:'set',value:last})
      }
    }
  },[recovery])
  useEffect(()=>{
    if(!data.past.length&&!data.future.length)return
    const persist=()=>{try{writeStore(recovery,data.present)}catch(e){setMessage(e.message)}}
    const timer=setTimeout(persist,400)
    const interrupted=()=>{
      persist()
      try{sessionStorage.setItem(recovery+':interrupted',location.search)}catch{}
    }
    window.addEventListener('kitforge-save-draft',interrupted)
    window.addEventListener('pagehide',persist)
    return()=>{clearTimeout(timer);window.removeEventListener('kitforge-save-draft',interrupted);window.removeEventListener('pagehide',persist)}
  },[data,recovery])
  useEffect(()=>{if(message){const id=setTimeout(()=>setMessage(''),4400);return()=>clearTimeout(id)}},[message])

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
    if (patch && typeof key === 'string') {
      setActiveText(key)
      setTab('Text')
    }
    if (patch) set(patch)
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
    const local = session ? [] : readStore('designs', [])
    if (!session) setSaved(local)
    else
      api('/designs', {}, session)
        .then((list) => {
          if (current) setSaved([...readStore(draftsKey+':saved',[]),...list, ...local])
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
    dispatch({ type: 'set', value: {...restoreConfiguration(match.config,product),order:match.order||order} })
    setTitle(match.title)
  }, [designId, saved, product.id])
  async function rename(item){
    const name=prompt('Design name',item.title)?.trim()
    if(!name||name===item.title)return
    if(name.length>80)return setMessage('Maximum 80 characters.')
    const next={...item,title:name}
    try{
      if(item.owner)await api('/designs/'+item.id,{method:'PUT',body:next},session)
      else {
        const key=readStore('designs',[]).some(x=>x.id===item.id)?'designs':draftsKey+':saved'
        writeStore(key,readStore(key,[]).map(x=>x.id===item.id?next:x))
      }
      setSaved(rows=>rows.map(x=>x.id===item.id?next:x))
      setMessage('Renamed '+name)
    }catch(error){setMessage(error.message)}
  }
  async function save(name = title) {
    if (!name.trim()) {
      setMessage('Enter a design name.')
      return
    }
    setBusy(true)
    try {
      const versionedConfig = { ...d, schemaVersion: 2 }
      const previewImg = orderPreview()
      const body={title:name.trim(),product:product.id,config:versionedConfig,order,preview:previewImg}
      const cloud=!!session
      const design=cloud?{...body,...await api('/designs',{method:'POST',body:{title:body.title,product:body.product,config:versionedConfig,order:{...order,quantity:Number(order.quantity)||1},preview:previewImg}},session),config:versionedConfig,order}:{...body,id:crypto.randomUUID()}
      if(!cloud)writeStore('designs',[design,...readStore('designs',[])])
      setSaved(items=>[design,...items])
      setMessage('Saved '+design.title+(cloud?' to account.':' on this device.'))
    } catch (e) {
      setMessage(e.message)
    } finally {
      setBusy(false)
    }
  }
  async function upload(e) {
    let file = e.target.files?.[0]
    if(d.logos.length>=5)return setMessage('Maximum five logos.')
    if(file?.type==='image/svg+xml'){try{file=await raster(file)}catch{return setMessage('Use a simple SVG with paths or export as PNG.')}}
    if (!file) return
    e.target.value = ''
    if (
      !['image/png', 'image/jpeg', 'image/webp'].includes(file.type) ||
      file.size > 512000
    ) {
      setMessage('Choose a SVG, PNG, JPEG or WebP file up to 500 KB.')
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
              side: panels.includes(side)?side:'front',
              x: side.includes('sleeve')?.5:.67,
              y: side.includes('sleeve')?.5:.28,
              size: 0.2,
              rotation: 0,
            },
          ],
        })
        setMessage(sample.naturalWidth<300?'Small artwork may look soft.':'Logo added.')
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
      const versionedConfig = { ...d, schemaVersion: 2 }
      const fits=players.length?[...new Set(players.map(p=>p.fit||fit))]:[fit]
      add(fits.map(fitValue=>{
        const entries=players.filter(p=>(p.fit||fit)===fitValue)
        return {
        preview:orderPreview(),
        product: product.id,
        size,
        fit:fitValue,
        color,
        quantity: entries.length?entries.reduce((n,p)=>n+Number(p.quantity),0):total,
        design: versionedConfig,
        players: entries.map(({ name, number, size, quantity }) => ({
          name,
          number,
          size,
          quantity: Number(quantity),
        })),
      }}))
      navigate('/cart')
    } catch (err) {
      setMessage(err.message)
    }
  }
  const editing=!step&&['Colours','Patterns'].includes(tab)
  const side=areas.includes(selected)?selected:'front'
  function pick(k){select(k);if(!editing)setTab('Colours')}
  const type=d.typeStyles?.[activeText]||{}
  const layers=lettering(d)
  const otherLayers=layers.filter(k=>k!==activeText)
  function format(patch){set({typeStyles:{...d.typeStyles,[activeText]:{...type,...patch}}})}
  const roster={product,fit,setFit,size,setSize,quantity,setQuantity,players,setPlayers,color,setColor,show:i=>{previewRow(i);setView({name:'Back'})}}
  return <main className="kfdesk" onBlur={()=>group.current=null} onPointerUp={()=>group.current=null} onKeyDown={e=>{
    if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='z'&&!['INPUT','TEXTAREA'].includes(e.target.tagName)){e.preventDefault();dispatch({type:e.shiftKey?'redo':'undo'})}
    if(!template&&(e.ctrlKey||e.metaKey)&&e.key==='s'){e.preventDefault();save()}
  }}>
    <header>
      <Link className="brand" to="/" aria-label="KITFORGE home"><img src="/art/kf.svg" alt=""/><span>KITFORGE</span></Link>
      <b>3D Designer</b><Language/>
      <button aria-label={t('Undo')} disabled={!data.past.length} onClick={()=>dispatch({type:'undo'})}><Undo2/></button>
      <button aria-label={t('Redo')} disabled={!data.future.length} onClick={()=>dispatch({type:'redo'})}><Redo2/></button>
      <button className="kfsave" aria-label={t('Save design')} disabled={busy||!!template} onClick={()=>save()}><Bookmark/><span>{busy ? t('Saving…') : t('Save')}</span></button>
      <button className="kfreview" onClick={()=>{previewTemplate(null);setStep(!step);setMessage('')}}>{t(step?'Edit':'Review kit')}<ArrowRight size={19}/></button>
    </header>
    <nav aria-label="Customization tools">{tabs.map(([name,Icon])=><button key={name} aria-pressed={!step&&name===tab} onClick={()=>{
      if(tab===name&&!step)expand(!expanded);else expand(false)
      previewTemplate(null);setStep(false);setHover(null);setTab(name);setMessage('')
    }}><Icon size={26}/>{t(name)}</button>)}</nav>
    <div className="viewport">
      <GarmentViewport product={product} config={template&&!step&&tab==='Designs'?{...d,...lookSettings(template)}:hover?{...d,...hover}:tab==='Team'&&!step&&players[row]?{...d,name:players[row].name,number:players[row].number}:d} view={view} canvasRef={canvas} placementMode={tab} onPlacement={step||template?undefined:movePlacement} selection={editing?side:null} onSelect={k=>{previewTemplate(null);pick(k)}} onAreas={setAreas}/>
      <Link className="kfproduct" to={'/product/'+product.id}>{product.name}<small>{product.sport}</small></Link>
      <button className="kfmax" aria-label="Fullscreen" onClick={e=>{const el=e.currentTarget.parentElement;if(document.fullscreenElement)document.exitFullscreen();else el.requestFullscreen?.().catch(()=>setMessage('Fullscreen is unavailable.'))}}><Maximize2/></button>
      <div className="camera">{[['Front'],['Back'],['Left',ArrowLeft],['Right',ArrowRight],['Reset',RotateCcw],['Zoom out',Minus],['Zoom in',Plus]].map(([name,Icon])=><button aria-label={t(name)} key={name} aria-pressed={view.name===(name==='Left'?'Right':name==='Right'?'Left':name)} onClick={()=>setView({name:name==='Left'?'Right':name==='Right'?'Left':name})}>{['Left','Right'].includes(name)?(name==='Left'?<ArrowLeft size={17}/>:<ArrowRight size={17}/>):Icon?<Icon size={20}/>:t(name)}</button>)}</div>
      <p>Drag to rotate &middot; Click a panel to edit</p>
    </div>
    <aside key={step?'Review':tab} className={expanded?'kfexpanded':''}>
      <button className="kfhandle" onClick={()=>expand(!expanded)}>{t(expanded?'Collapse':'Expand')}</button>
      <h2>{t(step?'Review kit':tab)}</h2>
      {step?<form id="roster-form" onSubmit={cart}>
      <h3>{product.name}</h3><p>{fit} &middot; {size} &middot; {total} &middot; {money(product.price)}</p><strong>{d.name} {d.number}</strong>
      <p>Subtotal &middot; {money(product.price*total)}</p>
      <button className="kfreview" disabled={!valid}>{t('Add to Cart')} <ArrowRight size={18}/></button>
      <Roster {...roster}/></form>:<>
      {editing&&<Paint {...{d,set,side,select,areas,setView,tab,product,setMessage}} onOpenPhoto={()=>setShowPhoto(true)} onOpenSuggest={()=>setShowSuggest(true)}/>}
      {tab==='Team'&&<><p>{total} items &middot; {money(product.price*total)}</p><Roster {...roster}/></>}
      {tab==='Style'&&<><label>Kit garment<select value={product.id} onChange={e=>switchProduct(e.target.value)}>{products.filter(p=>p.sport===product.sport).map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></label><label>{t('Fit')}<select value={fit} onChange={e=>setFit(e.target.value)}>{product.fits.map(x=><option key={x}>{x}</option>)}</select></label></>}
              {tab==='Designs'&&<div className="kfcta-group"><button type="button" className="kfcta-photo" onClick={()=>setShowPhoto(true)}><ImagePlus size={18}/><span>{t('Photo to Jersey')}</span><ArrowRight size={16}/></button><button type="button" className="kfcta-suggest" onClick={()=>setShowSuggest(true)}><Sparkles size={18}/><span>{t('Design ideas')}</span><ArrowRight size={16}/></button></div>}
              {tab==='Designs'&&template&&<div className="kfstack"><strong>Preview &middot; {template.name}</strong><small>Applying replaces panel styles and links. Text and artwork stay.</small><button className="kfreview" onClick={()=>{set({...lookSettings(template),links:{}});previewTemplate(null)}}>{t('Apply design')}</button><button onClick={()=>previewTemplate(null)}>Cancel preview</button></div>}
              {tab==='Designs'&&<div className="template-grid"><button onClick={()=>previewTemplate({name:'Blank',colors:[d.primary,d.secondary,d.accent],pattern:'Solid'})}>{t('Blank jersey')}</button>{looks.map(l=><button key={l.id} aria-pressed={template?template.id===l.id:d.front===l.pattern&&d.primary===l.colors[0]} onClick={()=>previewTemplate(l)}>{l.hasImage?<img src={'/art/looks/'+product.family+'-'+l.id+'.webp?fit=2'} alt=""/>:<Tile side="front" d={{...d,...lookSettings(l)}} z={{base:l.colors[0],ink:l.colors[1],accent:l.colors[2],panel:l.colors[1],pattern:l.pattern,enabled:true,scale:1,angle:0,gradient:0,fade:'#151b22',direction:90}}/>}{l.name}</button>)}</div>}
              {tab==='Colours' && <details><summary>{t('Global colours')}</summary><Colours {...{d,set,product}} fields={availableColours}/></details>}
              {tab==='Style'&&<Construction d={d} product={product} set={patch=>{
        if(patch.cut==='tank'&&(d.logos.some(l=>l.side.includes('sleeve'))||Object.values(d.textPositions||{}).some(v=>v.side.includes('sleeve'))))return setMessage('Move sleeve prints before choosing a sleeveless style.')
        set(patch)
      }}/>}
              {tab === 'Text' && (
                <div className="stack">
                  {textFields.map(([key, label, max]) => (
                    <label key={key}>
                      {t(label)}
                      <input
                        value={d[key]||''}
                        maxLength={max}
                        onFocus={() => {
                          setActiveText(key)
                          setView({ name: cameraForPanel[textPlacement(d, key).side] })
                        }}
                        onChange={(e) => set({ [key]: e.target.value })}
                      />
                    </label>
                  ))}
                  <label>
                    {t('Text element')}
                    <select value={activeText} onChange={(event) => {
                      const key = event.target.value
                      setActiveText(key)
                      setView({ name: cameraForPanel[textPlacement(d, key).side] })
                    }}>
                      {textFields.map(([key, label]) => <option key={key} value={key}>{t(label)}</option>)}
                    </select>
                  </label>
                  <fieldset><legend>Font</legend><div className="v2-grid">{['Arial','Georgia','Impact','Verdana'].map(font=><button key={font} style={{fontFamily:font}} aria-pressed={font===(type.font??d.font)} onClick={()=>format({font})}>{font}<br/>Aa 18</button>)}</div></fieldset>
                  <label className="color-row">
                    {t("Text colour")} <output>{(type.color??d.ink).toUpperCase()}</output>
                    <input
                      type="color"
                      aria-label={t("Text colour")}
                      value={type.color??d.ink}
                      onChange={(e) => format({ color: e.target.value })}
                    />
                  </label>
                  <Slider
                    label="Text size"
                    value={type.size??d.textSize}
                    min=".4"
                    max="1.5"
                    step=".02"
                    onChange={(textSize) => format({ size:textSize })}
                  />
                  <div className="kfgrid">
                    <button disabled={layers[0]===activeText} onClick={()=>set({textOrder:[activeText,...otherLayers]})}>{t('Behind other text')}</button>
                    <button disabled={layers.at(-1)===activeText} onClick={()=>set({textOrder:[...otherLayers,activeText]})}>{t('Above other text')}</button>
                  </div>
                  <details><summary>{t("Typography")}</summary>
                  <label className="color-row">{t("Outline colour")} <output>{(type.outline||"#000000").toUpperCase()}</output><input aria-label={t("Outline colour")} type="color" value={type.outline||'#000000'} onChange={e=>format({outline:e.target.value})}/></label>
                  {[['weight','Outline thickness',0,6],['spacing','Letter spacing',0,10],['rotation','Rotation',-180,180]].map(([k,label,min,max])=><Slider key={k} {...{label,min,max}} step={1} value={type[k]||0} onChange={v=>format({[k]:v})}/>)}
                  <select aria-label="Alignment" value={type.align||'center'} onChange={e=>format({align:e.target.value})}>{['left','center','right'].map(a=><option key={a}>{a}</option>)}</select>
                  </details>
                  <label>
                    {t("Print panel")}
                    <select value={textPoint.side} onChange={event => adjustText({ side: event.target.value })}>
                      {panels.map(side => <option key={side} value={side}>{panelLabel(side)}</option>)}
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
                    accept="image/png,image/jpeg,image/webp,image/svg+xml"
                    onChange={upload}
                  />
                  <button
                    className="button outline"
                    disabled={d.logos.length >= 5}
                    onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();upload({target:{files:e.dataTransfer.files}})}}
                    onClick={() => fileRef.current.click()}
                  >
                    Upload logo or drop here
                  </button>
                  <small>SVG, PNG, JPEG or WebP · 500 KB each · up to five</small>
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
                        <div className="kfgrid">
                        <button disabled={d.logos.length>=5} onClick={()=>set({logos:[...d.logos,{...logo,y:Math.min(.9,logo.y+.08)}]})}>{t('Duplicate')}</button>
                        {[-1,1].map(n=><button key={n} disabled={!d.logos[i+n]} onClick={()=>{const logos=d.logos.slice();logos.splice(i,1);logos.splice(i+n,0,logo);set({logos})}}>{n<0?'Send backward':'Bring forward'}</button>)}</div>
                        {Math.min(logo.x,1-logo.x,logo.y,1-logo.y)<logo.size/2&&<small>Artwork may cross the panel edge.</small>}
                        <Placement {...{logo,product}} preview={point=>setHover(point?{logos:d.logos.map((l,j)=>j===i?{...l,...point}:l)}:null)} commit={point=>set({logos:d.logos.map((l,j)=>j===i?{...l,...point}:l)})}/>
                        <div className="v2-grid">{[
                          ...(product.family === 'skirt' ? [['Left front','front',.3,.42],['Right front','front',.7,.42],['Back','back',.5,.42]] : lowerBody(product.family)?[['Left thigh','front',.25,.30],['Right thigh','front',.75,.30],['Back pocket','back',.28,.23]]:[['Left chest','front',.68,.3],['Right chest','front',.32,.3],['Centre chest','front',.5,.38],['Upper back','back',.5,.25],['Lower back','back',.5,.73]]),
                          ...(panels.includes('left sleeve')?[['Right sleeve','left sleeve',.5,.5],['Left sleeve','right sleeve',.5,.5]]:[])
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
                              <option key={side} value={side}>{panelLabel(side)}</option>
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
                          {t('Remove')}
                        </button>
                      </div>
                    )
                  })}
                </div>
              )}
              {tab === 'Saved' && (
                <div className="stack">
                  <label>{t('Design name')}<input value={title} maxLength={80} onChange={e=>setTitle(e.target.value)}/></label>
                  <button onClick={preview}>Download preview</button>
                  <Link className="kfcopy" style={{display:'inline-flex',alignItems:'center',justifyContent:'center',gap:8,minHeight:44,border:'1px solid #171b19',borderRadius:9,textDecoration:'none',color:'#171b19',fontWeight:650}} to="/polls"><Vote size={17}/> {t('Team polls')}</Link>
                  <button onClick={()=>{if(confirm('Reset this design?'))set(initialDesign(product))}}>{t('Reset design')}</button>
                  <button
                    className="button outline"
                    disabled={busy}
                    onClick={() => save(`${title.slice(0, 74)} copy`)}
                  >
                    {t('Save as new design')}
                  </button>
                  <button className="button outline" onClick={()=>{
                    const file=new File([JSON.stringify({title,product:product.id,config:{...d,schemaVersion:2},order})], 'kitforge-design.json', {type:'application/json'})
                    if(navigator.canShare?.({files:[file]})){
                      navigator.share({files:[file]}).catch(error=>{if(error.name!=='AbortError')setMessage(error.message)})
                      return
                    }
                    const url=URL.createObjectURL(file)
                    Object.assign(document.createElement('a'),{href:url,download:file.name}).click()
                    setTimeout(()=>URL.revokeObjectURL(url),1000)
                  }}>{t('Share design file')}</button>
                  <label>{t('Open design file')}<input type="file" accept=".json,application/json" onChange={async e=>{
                    const file=e.target.files?.[0]
                    e.target.value=''
                    if(!file)return
                    try{
                      if(file.size>4000000)throw Error('Design file is too large.')
                      const design=JSON.parse(await file.text())
                      if(design.product!==product.id || !design.config || !Array.isArray(design.config.logos))throw Error('Open this file in its original product.')
                      if(design.config.family&&design.config.family!==product.family||design.config.logos.some(l=>!/^data:image\/(png|webp|jpeg);base64,/.test(l.src))||design.config.logos.length>5)throw Error('Incompatible design or artwork.')
                      const cfg=design.config
                      const image=/^data:image\/(png|webp|jpeg);base64,[a-z0-9+/=]+$/i
                      if([cfg.frontTile,cfg.backTile,...cfg.logos.map(l=>l.src)].some(src=>src&&!image.test(src)))throw Error('Only embedded raster images are supported.')
                      if(cfg.artwork && (typeof cfg.artwork !== 'object' || Object.entries(cfg.artwork).some(([key, layer]) =>
                        !artworkPanels.includes(key) || !layer || typeof layer.src !== 'string' || layer.src.length > 160000 || !image.test(layer.src)
                        || [['scale',.25,3],['angle',-180,180],['offsetX',-.5,.5],['offsetY',-.5,.5]].some(([field,min,max]) =>
                          !Number.isFinite(layer[field]) || layer[field] < min || layer[field] > max)
                        || ['flipX','flipY'].some(field => typeof layer[field] !== 'boolean')))) throw Error('Invalid photo artwork.')
                      if((cfg.neck&&!['v','crew','mandarin','polo'].includes(cfg.neck))||(cfg.cut&&!['long','short','tank'].includes(cfg.cut)))throw Error('Unknown garment construction.')
                      if(textFields.some(([k])=>cfg[k]!=null&&typeof cfg[k]!=='string')||Object.values(cfg.zones||{}).some(z=>!z||!/^#[0-9a-f]{6}$/i.test(z.base)||(z.gradient&&!/^#[0-9a-f]{6}$/i.test(z.fade))))throw Error('Invalid panel or lettering settings.')
                      if(design.order&&(!product.fits.includes(design.order.fit)||!product.sizes.includes(design.order.size)||!Array.isArray(design.order.players)))throw Error('Incompatible order.')
                      set({...restoreConfiguration(design.config,product),order:design.order||order})
                      if(typeof design.title==='string')setTitle(design.title.slice(0,80))
                    }catch(error){setMessage(error.message)}
                  }}/></label>
                  {saved
                    .filter((x) => x.product === product.id)
                    .map((x) => (
                      <div key={x.id}><button
                        className="button outline"
                        onClick={() => {
                          set({...restoreConfiguration(x.config,product),order:x.order||order})
                          setTitle(x.title)
                          setMessage(`Loaded “${x.title}”.`)
                        }}
                      >
                        {x.title}
                      </button><button onClick={()=>rename(x)}>{t('Rename')}</button></div>
                    ))}
                  {!saved.some((x) => x.product === product.id) && (
                    <p>No saved designs for this product.</p>
                  )}
                </div>
              )}

      </>}
    </aside>
    {showPhoto&&<PhotoToJersey product={product} currentConfig={d} session={session} onClose={()=>setShowPhoto(false)} onApply={next=>{
      set(next);setShowPhoto(false);setTab('Colours');select('front');setView({name:'Front'})
      setMessage(next.artwork?.front ? 'Photo artwork applied. Adjust it in Colours or Patterns.' : 'Photo approximation applied. Use Undo to revert.')
    }}/>}
    {showSuggest&&<DesignSuggestions product={product} currentConfig={d} onClose={()=>setShowSuggest(false)} onApply={next=>{set(next);setShowSuggest(false);setTab('Colours');setMessage('Suggested design applied. Use Undo to revert.')}}/>}
    {message&&<button role="status" className={message.startsWith('Saved ') ? "kfnotice kfnotice-saved" : "kfnotice"} onClick={()=>setMessage('')}>{message} &times;</button>}
  </main>
}
