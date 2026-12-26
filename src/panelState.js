// Historic UV keys are camera-left in front view. Only translate at the UI boundary.
export const label=k=>k.replace(/^left |^right /,s=>s==='left '?'right ':'left ').replace(/^./,s=>s.toUpperCase())
export const opposite=k=>({front:'back',back:'front','bottom front':'bottom back','bottom back':'bottom front'}[k]||(/^(left|right) /.test(k)?label(k).toLowerCase():null))
export function styleOf(d,k){
 const parent=k.replace(/^bottom /,'')
 const body=['front','back'].includes(parent)
 const cuff=k.endsWith('cuff')
 const base=cuff||parent==='hem'?(d.sleeveStyle==='Contrast cuff'?d.accent:d.cuff):parent==='collar'||['placket','lapel','inner collar'].includes(k)?(d.collarStyle==='Contrast'?d.accent:d.collarStyle==='Minimal'?d.primary:d.collar):k.endsWith('sleeve')?d.sleeve:parent==='drawcord'?d.drawcord||d.accent:d.primary
 const z=d.zones?.[k]||(cuff?d.zones?.cuff:null)
 const ink=d[parent+'Ink']||d.secondary
 return {base:base||d.primary,ink,accent:z?.ink||d.accent,panel:z?.ink||d.panel,pattern:body?d[parent]:'Solid',scale:1,angle:0,enabled:true,gradient:body?d.gradientStrength||0:0,fade:d.gradientColor||'#151b22',direction:d.gradientReverse?270:90,opacity:1,offsetX:0,offsetY:0,flipX:false,flipY:false,...z}
}
export const parts={'Complete styling':null,'Base colour':['base'],Pattern:['pattern','scale','angle','offsetX','offsetY','flipX','flipY','opacity','enabled'],'Pattern colours':['ink','accent','panel'],Gradient:['gradient','fade','direction']}
export function applyStyle(d,keys,source,part='Complete styling'){
 const zones={...d.zones}, patch={zones}
 for(const k of keys){
  const from=styleOf(d,source)
  zones[k]=parts[part]?{...styleOf(d,k),...Object.fromEntries(parts[part].map(f=>[f,from[f]]))}:{...from}
  if(['Pattern','Complete styling'].includes(part)&&['front','back'].includes(k))patch[k+'Tile']=d[source+'Tile']||''
 }
 return patch
}
export function change(d,k,values){
 const other=opposite(k)
 const patch={zones:{...d.zones,[k]:{...styleOf(d,k),...values}}}
 if('pattern' in values&&['front','back'].includes(k))patch[k+'Tile']=''
 if(other&&d.links?.[k])return {...patch,...applyStyle({...d,...patch},[other],k)}
 return patch
}
export function linkPair(d,k){
 const other=opposite(k), on=!d.links?.[k]
 return {...(on?applyStyle(d,[other],k):{}),links:{...d.links,[k]:on,[other]:on}}
}
