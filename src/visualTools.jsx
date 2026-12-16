import { lowerBody } from './looks'
import { api } from './shared'
import { useEffect,useRef,useState } from 'react'
import { categories } from './designLibrary'
import { drawPattern, initialDesign } from './garment'
function Thumbnail({name,d,family,side}){
  const ref=useRef(null)
  useEffect(()=>{
    const ctx=ref.current.getContext('2d')
    ctx.resetTransform();ctx.clearRect(0,0,140,140);ctx.save()
    ctx.scale(140/512,140/512)
    const lower=lowerBody(family)
    const shape=new Path2D(lower?(family==='skirt'?'M135 70H377L461 381Q255 416 51 381Z':family==='shorts'?'M99 65Q256 76 413 65L438 355 271 355 256 245 242 355 74 355Z':'M96 26Q256 38 416 26L393 475 274 475 256 209 240 475 116 475Z'):'M174 32 Q205 77 256 77 Q307 77 338 32 L408 66 496 166 427 221 378 164 382 466 Q255 489 130 466 L133 164 85 221 16 166 105 66 Z')
    ctx.clip(shape)
    ctx.fillStyle=d.primary
    ctx.fillRect(0,0,512,512)
    if (side?.includes('sleeve') && !lower) {
      const left = side === 'right sleeve'
      const sleeve = new Path2D(left ? 'M105 66L16 166 85 221 133 164Z' : 'M408 66L496 166 427 221 378 164Z')
      ctx.save()
      ctx.clip(sleeve)
      ctx.fillStyle=d.previewBase
      ctx.fillRect(0,0,512,512)
      ctx.translate(left ? 14 : 376,60)
      ctx.scale(0.24,0.32)
      drawPattern(ctx,name,{...d,primary:d.previewBase,secondary:d.previewInk,accent:d.previewInk,panel:d.previewInk})
      ctx.restore()
    } else {
      ctx.fillStyle=d.previewBase
      ctx.fillRect(0,0,512,512)
      drawPattern(ctx,name,{...d,primary:d.previewBase,secondary:d.previewInk,accent:d.previewInk,panel:d.previewInk})
    }
    const light=ctx.createLinearGradient(75,0,440,0);light.addColorStop(0,'#0006');light.addColorStop(.32,'#fff2');light.addColorStop(.58,'#0001');light.addColorStop(1,'#0005');ctx.fillStyle=light;ctx.fillRect(0,0,512,512);ctx.restore()
  },[name,d,family,side])
  return <canvas ref={ref} width="140" height="140" aria-hidden="true"/>
}
export function PanelEditor({ d, set, setView, product, panels, mode }) {
  const [selected, select] = useState('front')
  const [group, setGroup] = useState('All designs')
  const [custom, load] = useState([])
  useEffect(() => {
    let active = true
    api('/patterns').then(rows => {
      if (active) load(rows.filter(row => !row.family || row.family === product.family))
    }).catch(() => {})
    return () => { active = false }
  }, [product.family])
  const lower = lowerBody(product.family)
  const keys = [...panels, 'collar', ...(lower ? ['hem'] : panels.includes('left sleeve') ? ['cuff'] : []), ...(product.family === 'shorts' ? ['drawcord'] : [])]
  const side = keys.includes(selected) ? selected : 'front'
  const label = {collar: lower ? 'Waistband' : 'Collar', cuff:'Cuffs', hem:'Hem', drawcord:'Drawcord'}
  const trim = label[side]
  const implicitBase = trim ? (d[side === 'hem' ? 'cuff' : side] || d.primary) : (side.includes('sleeve') ? d.sleeve : d.primary)
  const zone = { base:implicitBase, ink:d[side + 'Ink'] || d.secondary, pattern:trim ? 'Solid' : d[side] || 'Solid',
    scale:1, angle:0, enabled:true, gradient:0, fade:d.gradientColor || '#151b22', direction:90, ...d.zones?.[side] }
  function update(patch, extra = {}) {
    set({ ...extra, zones:{ ...d.zones, [side]:{...zone, ...patch} } })
  }
  const patterns = group === 'All designs' ? Object.values(categories).flat() : categories[group]
  const uploads = custom.filter(row => group === 'All designs' || group === row.category)
  const names = [...new Set(['Solid','Breakaway', ...patterns, ...uploads.map(row => row.name)])]
  function range(label, key, min, max, step) {
    return <label>{label} ({zone[key]})<input type="range" min={min} max={max} step={step} value={zone[key]} onChange={e=>update({[key]:Number(e.target.value)})}/></label>
  }
  return <div className="stack">
    <label>Garment area<select value={side} onChange={e=>{
      const value=e.target.value
      select(value)
      const name={front:'Front',back:'Back','left sleeve':'Left','right sleeve':'Right'}[value]
      if(name)setView({name})
    }}>{keys.map(key=><option key={key} value={key}>{label[key] || key[0].toUpperCase()+key.slice(1)}</option>)}</select></label>
    {mode!=='Gradient' && <label>Base colour<input type="color" value={zone.base} onChange={e=>update({base:e.target.value})}/></label>}
    {mode==='Patterns' && <>
      <label className="v2-check"><input type="checkbox" checked={zone.enabled} onChange={e=>update({enabled:e.target.checked})}/> Show pattern</label>
      <label>Pattern colour<input type="color" value={zone.ink} onChange={e=>update({ink:e.target.value})}/></label>
      {range('Pattern size','scale',.25,3,.05)}
      {range('Pattern angle','angle',-180,180,1)}
      <label>Collection<select value={group} onChange={e=>setGroup(e.target.value)}>{['All designs',...Object.keys(categories)].map(key=><option key={key}>{key}</option>)}</select></label>
      <div className="v2-grid">{names.map(name=>{
        const upload=uploads.find(row=>row.name===name)
        return <button key={name} aria-pressed={zone.pattern===name} onClick={()=>update({pattern:name,enabled:name!=='Solid'}, ['front','back'].includes(side)?{[side+'Tile']:upload?.tile||''}:{})}>
          {upload?.tile && ['front','back'].includes(side)?<img src={upload.thumbnail || upload.tile} alt=""/>:<Thumbnail name={name} family={product.family} side={side} d={{...d,previewBase:zone.base,previewInk:zone.ink}}/>}
          <span>{name}</span>
        </button>
      })}</div>
    </>}
    {mode==='Gradient' && <>
      <label>End colour<input type="color" value={zone.fade} onChange={e=>update({fade:e.target.value})}/></label>
      {range('Strength','gradient',0,1,.01)}
      {range('Direction','direction',0,360,1)}
    </>}
    <button className="button outline" onClick={()=>{
      const zones={...d.zones}
      delete zones[side]
      set({zones})
    }}>Reset this area</button>
  </div>
}
export function Colours({d,set,product,fields}){
  const [zone,zoneTo]=useState('primary'),[recent,remember]=useState([]),[hex,type]=useState(d.primary)
  useEffect(()=>type(d[zone]),[zone,d])
  function apply(c){const values={[zone]:c};if(zone==='secondary'){for(const k of ['frontInk','backInk','cuff'])if(!d[k]||d[k]===d.secondary)values[k]=c}set(values);remember(old=>[c,...old.filter(x=>x!==c)].slice(0,5))}
  return <div className="stack"><div className="v2-zones">{fields.map(([key,label])=><button key={key} aria-pressed={zone===key} onClick={()=>zoneTo(key)}><i style={{background:d[key]}}/>{label}</button>)}</div><div className="v2-swatches">{[...new Set([...recent,'#171b19','#c6ff00','#ffffff','#204890','#bc253b','#69379a','#008e79','#f17a34','#b3b8ba'])].map(c=><button key={c} aria-label={c} aria-pressed={d[zone]===c} style={{background:c}} onClick={()=>apply(c)}/>)}</div><label>Custom colour<input type="color" value={d[zone]} onChange={e=>apply(e.target.value)}/></label><label>HEX<input value={hex} onChange={e=>{type(e.target.value);if(/^#[a-f\d]{6}$/i.test(e.target.value)) apply(e.target.value)}}/></label><button className="button outline" onClick={()=>{const base=initialDesign(product);set(Object.fromEntries(fields.map(([key])=>[key,base[key]])))}}>Reset colours</button></div>
}
export function Construction({d,set,product}){
  const sleeves=!lowerBody(product.family)&&!['sleeveless','singlet'].includes(product.family)&&d.cut!=='tank'
  const upper=['jersey','polo','long','sleeveless'].includes(product.family)
  return <div className="stack">{upper&&[['neck','Neckline',['crew','v','polo','mandarin']],['cut','Sleeve length',['short','long','tank']]].map(([key,label,choices])=><fieldset key={key}><legend>{label}</legend><div className="v2-grid">{choices.map(choice=><button key={choice} aria-pressed={(d[key]||(key==='neck'?(product.family==='polo'?'polo':'crew'):(product.family==='long'?'long':product.family==='sleeveless'?'tank':'short')))===choice} onClick={()=>set({[key]:choice})}><svg viewBox="0 0 90 58" aria-hidden="true"><path fill={d.primary} d={choice==='tank'?'M28 5Q45 19 62 5L65 25 69 53H21L25 25Z':choice==='long'?'M29 6L16 13 1 49 12 54 23 31 22 54H68L67 31 78 54 89 49 74 13 61 6Z':'M29 6L15 13 5 29 17 37 25 25 22 54H68L65 25 73 37 85 29 75 13 61 6Z'}/><path fill="none" stroke={d.collar} strokeWidth="4" d={choice==='v'?'M30 6L45 21 60 6':choice==='polo'?'M29 5L33 15 43 10 45 17 47 10 57 15 61 5':choice==='mandarin'?'M30 5L30 10Q45 18 60 10L60 5':'M30 6Q45 22 60 6'}/></svg>{{crew:'Crew neck',v:'V-neck',polo:'Polo collar',mandarin:'Mandarin collar',short:'Short sleeves',long:'Long sleeves',tank:'Sleeveless'}[choice]}</button>)}</div></fieldset>)}{[['collarStyle',(lowerBody(product.family)?'Waistband finish':'Collar finish'),['Classic','Contrast','Minimal']],...(sleeves||lowerBody(product.family)?[['sleeveStyle',lowerBody(product.family)?'Hem finish':'Sleeve finish',['Standard','Contrast cuff']]]:[])].map(([key,label,choices])=><fieldset key={key}><legend>{label}</legend><div className="v2-grid">{choices.map((choice,i)=><button key={choice} aria-pressed={d[key]===choice} onClick={()=>set({[key]:choice})}><svg viewBox="0 0 84 52" aria-hidden="true"><path fill={d.primary} d={key==='collarStyle'?'M5 51L8 20 26 10Q42 23 58 10L76 20 80 51Z':'M12 39L35 8 65 15 79 37 55 50Z'}/><path stroke={key==='collarStyle'?[d.collar,d.accent,d.primary][i]:[d.secondary,d.accent][i]} strokeWidth="6" fill="none" d={key==='collarStyle'?'M26 10Q42 36 58 10':'M55 47L77 35'}/></svg>{choice==='Contrast cuff'&&lowerBody(product.family)?'Contrast hem':choice}</button>)}</div></fieldset>)}</div>
}
