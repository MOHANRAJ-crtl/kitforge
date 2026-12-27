import { JerseyLoading } from './Loading'
import { lettering, textFields, textMetrics, textPlacement } from './garmentPlacement'
import {lowerBody} from './looks'
import {productArt} from './shared'
import { Component, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Canvas, useFrame, useThree, useLoader } from '@react-three/fiber'
import { OrbitControls, useGLTF } from '@react-three/drei'
import {
  Box3, Spherical, Vector3, CanvasTexture,
  TextureLoader, RepeatWrapping, Vector2,
  DoubleSide,
  MeshPhysicalMaterial, LinearFilter, LinearMipmapLinearFilter,
  SRGBColorSpace,
} from 'three'

import { categories, extraPattern } from './designLibrary'
import { artworkPanels } from './photoArtwork'
export const patterns = Object.values(categories).flat()
// Keep saved placement, thumbnails and pattern generators in 512 design units.
// Allocate pixels by panel coverage. Narrow bindings never need a full torso map.
const weaveURLs = ['/art/fabric/interlock-normal.png', '/art/fabric/interlock-roughness.png']
function panelSpec(side, compact, family) {
  const main = /^(bottom )?(front|back)$/.test(side)
  const lower = lowerBody(family) || side.startsWith('bottom ')
  if (main) {
    if (lower) return compact ? [1024,1024,18,16] : [1536,1536,18,16]
    return compact ? [1024,1536,19,25] : [1536,2048,19,25]
  }
  if (side.includes('sleeve')) {
    const long = ['long','hoodie','tracksuit'].includes(family) || family.startsWith('long-')
    if (long) return compact ? [512,1024,13,19] : [768,1536,13,19]
    return compact ? [768,512,14,7] : [1024,768,14,7]
  }
  if (side==='hood') return [1024,768,21,11]
  if (/lapel|placket|drawcord/.test(side)) return [256,256,3,4]
  return [compact ? 512 : 1024,128,13,1]
}
function finishMap(source, u, v, anisotropy) {
  // Shared image source, independent UV transform. Linear data, not artwork.
  const map = source.clone()
  map.wrapS = map.wrapT = RepeatWrapping
  map.repeat.set(u,v)
  map.anisotropy = Math.min(anisotropy,2)
  map.needsUpdate = true
  return map
}
function aspectFor(side, {family, cut}) {
  if (side.includes('sleeve')) return (cut ? cut==='long' : ['long','hoodie','tracksuit'].includes(family)) ? .61 : 1.48
  if (side==='front'||side==='back') return lowerBody(family) ? 1 : .59
  return 1
}
export function initialDesign(product) {
  const [primary, secondary, accent] = product.colors
  return {
    family:product.family,
    artwork:{},
    primary,
    secondary,
    accent,
    ...(product.family === 'shorts' ? { drawcord: accent } : {}),
    collar: secondary,
    cuff: secondary,
    frontInk: secondary, backInk: secondary,
    sleeve: primary,
    panel: secondary,
    ink: '#ffffff',
    front: product.family === 'skirt' ? 'Diagonal stripes' : product.family === 'shorts' ? 'Breakaway' : lowerBody(product.family) ? 'Side panels' : 'Performance panels',
    back: lowerBody(product.family)?'Side panels':'Minimal',
    name: '',
    number: '',
    team: '',
    custom: '',
    font: 'Arial',
    textSize: 1,
    textX: 0.5,
    textY: 0.38,
    collarStyle: 'Classic',
    sleeveStyle: 'Standard',
    logos: [],
  }
}
const N = 512
function polygon(ctx, color, points) {
  ctx.fillStyle = color
  ctx.beginPath()
  points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)))
  ctx.closePath()
  ctx.fill()
}
export function drawPattern(ctx, pattern, d) {
  if (pattern === 'Solid' || !pattern) return
  if (pattern === 'Breakaway') {
    polygon(ctx, d.secondary, [[0,0],[297,0],[246,113],[271,97],[195,230],[205,200],[102,348],[118,287],[0,435]])
    return
  }
  extraPattern(ctx,pattern,d)
  const { secondary: s, accent: a, panel: p } = d
  if (pattern === 'Gradient') {
    const gradient = ctx.createLinearGradient(0, 0, N, N)
    gradient.addColorStop(0, d.primary)
    gradient.addColorStop(1, s)
    ctx.fillStyle = gradient
    ctx.fillRect(0, 0, N, N)
  }
  for (let i = 0; i < 7; i++) {
    const v = i * 87
    ctx.fillStyle = i % 2 ? s : a
    if (pattern === 'Vertical stripes') ctx.fillRect(v, 0, 28, N)
    if (pattern === 'Horizontal stripes') ctx.fillRect(0, v, N, 28)
    if (pattern === 'Diagonal stripes')
      polygon(ctx, i % 2 ? s : a, [
        [v - 300, 0],
        [v - 270, 0],
        [v + 100, N],
        [v + 70, N],
      ])
    if (pattern === 'Chevron')
      polygon(ctx, s, [
        [0, v - 80],
        [256, v],
        [512, v - 80],
        [512, v - 55],
        [256, v + 25],
        [0, v - 55],
      ])
    if (pattern === 'Geometric')
      polygon(ctx, i % 2 ? s : a, [
        [v, 125],
        [v + 86, 210],
        [v + 41, 345],
        [v - 36, 253],
      ])
    if (pattern === 'Camouflage') {
      for (let j = 0; j < 4; j++) {
        ctx.beginPath()
        ctx.ellipse(
          (v + 91 * j) % 512,
          35 + 132 * j,
          75,
          25,
          i + j,
          0,
          Math.PI * 2,
        )
        ctx.fill()
      }
    }
    if (pattern === 'Wave' || pattern === 'Abstract') {
      ctx.beginPath()
      ctx.moveTo(0, v)
      ctx.bezierCurveTo(158, v - 100, 310, v + 100, 512, v - 30)
      ctx.strokeStyle = i % 2 ? s : a
      ctx.lineWidth = pattern === 'Wave' ? 15 : 3 + i * 4
      ctx.stroke()
    }
  }
  if (pattern === 'Lightning')
    polygon(ctx, s, [
      [310, 0],
      [454, 0],
      [320, 212],
      [416, 212],
      [155, 512],
      [265, 278],
      [170, 278],
    ])
  if (pattern === 'Minimal')
    polygon(ctx, s, [
      [0, 485],
      [512, 457],
      [512, 473],
      [0, 504],
    ])
  if (pattern === 'Performance panels') {
    polygon(ctx, p, [
      [0, 115],
      [90, 512],
      [0, 512],
    ])
    polygon(ctx, s, [
      [512, 99],
      [512, 512],
      [269, 512],
    ])
    polygon(ctx, a, [
      [194, 150],
      [512, 44],
      [512, 66],
    ])
    polygon(ctx, d.primary, [
      [317, 512],
      [512, 320],
      [512, 380],
      [375, 512],
    ])
  }
}
function printPattern(ctx, pattern, design, aspect) {
  if (pattern !== 'Honeycomb' && pattern !== 'Hexagonal') {
    drawPattern(ctx,pattern,design)
    return
  }
  const radius = pattern==='Hexagonal' ? 43 : 19
  const half = radius*Math.sqrt(3)/2
  ctx.save()
  ctx.scale(1,aspect)
  ctx.strokeStyle = design.accent
  ctx.lineWidth = 1.3
  ctx.lineCap = 'round'
  ctx.beginPath()
  for(let row=-1;row<=Math.ceil(N/(aspect*1.5*radius))+1;row++){
    const y = row*1.5*radius
    for(let col=-1;col<=Math.ceil(N/(2*half))+1;col++){
      const x = (2*col + (row&1))*half
      ctx.moveTo(x-half,y-radius/2)
      ctx.lineTo(x,y-radius)
      ctx.lineTo(x+half,y-radius/2)
      ctx.lineTo(x+half,y+radius/2)
    }
  }
  ctx.stroke()
  ctx.restore()
}

export function swatch(canvas,side,config,style){
  paint(canvas,side,{...config,zones:{[side]:style},logos:[],team:'',custom:'',name:'',number:'',sponsor:'',noMark:true},[])
}
function paint(canvas, side, config, images) {
  const ctx = canvas.getContext('2d')
  ctx.setTransform(canvas.width/N,0,0,canvas.height/N,0,0)
  ctx.imageSmoothingEnabled = true
  ctx.imageSmoothingQuality = 'high'
  ctx.globalAlpha = 1
  ctx.lineWidth = 1
  const aspect = aspectFor(side,config)
  ctx.fillStyle =
    side === 'drawcord' ? (config.drawcord || config.accent)
      : side === 'hem' ? (config.sleeveStyle === 'Contrast cuff' ? config.accent : (config.cuff || config.secondary))
      : side === 'collar'
      ? config.collarStyle === 'Minimal'
        ? config.primary
        : config.collarStyle === 'Contrast'
          ? config.accent
          : config.collar
      : side === 'cuff'
        ? config.sleeveStyle === 'Contrast cuff'
          ? config.accent
          : (config.cuff || config.secondary)
        : side.includes('sleeve')
          ? config.sleeve
          : config.primary
  const zone = config.zones?.[side]
  if (zone) ctx.fillStyle = zone.base
  ctx.fillRect(0, 0, N, N)
  if (zone) {
    ctx.save()
    ctx.translate(N/2+(zone.offsetX||0)*N,N/2+(zone.offsetY||0)*N)
    ctx.rotate(zone.angle*Math.PI/180)
    ctx.scale(zone.scale*(zone.flipX?-1:1),zone.scale*(zone.flipY?-1:1))
    ctx.globalAlpha=zone.opacity??1
    ctx.translate(-N/2,-N/2)
    if (zone.enabled !== false) printPattern(ctx, zone.pattern, {...config, primary: zone.base, secondary: zone.ink, accent: zone.accent||zone.ink, panel: zone.panel||zone.ink},aspect)
    ctx.restore()
    if (zone.gradient) {
      const angle = (zone.direction ?? 90) * Math.PI / 180
      const dx = Math.cos(angle) * N / 2
      const dy = Math.sin(angle) * N / 2
      const fade=ctx.createLinearGradient(N/2-dx,N/2-dy,N/2+dx,N/2+dy)
      fade.addColorStop(0,'transparent')
      fade.addColorStop(1,zone.fade)
      ctx.save()
      ctx.globalAlpha=zone.gradient
      ctx.fillStyle=fade
      ctx.fillRect(0,0,N,N)
      ctx.restore()
    }
  }
  const panel = side.replace(/^bottom /, '')
  if (!zone && panel === 'collar' && side !== panel) {
    const trim = config.collarStyle === 'Minimal' ? config.primary : config.collarStyle === 'Contrast' ? config.accent : config.collar
    ctx.fillStyle = trim
    ctx.fillRect(0, 0, N, N)
  }
  if (!zone && ['front', 'back'].includes(panel)) printPattern(ctx, config[panel], {...config,secondary:config[panel+"Ink"]||config.secondary},aspect)
  const tile = images[config.logos.length + (panel==='back'?1:0)]
  if(tile && ['front','back'].includes(panel) && (!zone || zone.enabled !== false)){
    const unit=128, row=lowerBody(config.family)?unit:unit*.59
    for(let x=0;x<N;x+=unit)for(let y=0;y<N;y+=row)ctx.drawImage(tile,x,y,unit,row)
  }
  if(!zone && config.gradientStrength>0 && ['front','back'].includes(panel)){
    const gradient=ctx.createLinearGradient(0,config.gradientReverse?N:0,0,config.gradientReverse?0:N)
    gradient.addColorStop(0,'transparent')
    gradient.addColorStop(1,config.gradientColor||'#151b22')
    ctx.save();ctx.globalAlpha=config.gradientStrength;ctx.fillStyle=gradient;ctx.fillRect(0,0,N,N);ctx.restore()
  }
  const photo = config.artwork?.[side]
  const photoImage = photo && images[config.logos.length + 2 + artworkPanels.indexOf(side)]
  if (photoImage) {
    ctx.save()
    ctx.translate((.5 + photo.offsetX) * N, (.5 + photo.offsetY) * N)
    ctx.scale(1, aspect)
    ctx.rotate(photo.angle * Math.PI / 180)
    ctx.scale(photo.scale * (photo.flipX ? -1 : 1), photo.scale / aspect * (photo.flipY ? -1 : 1))
    ctx.drawImage(photoImage, -N/2, -N/2, N, N)
    ctx.restore()
  }
  ctx.textAlign = 'center'  
  ctx.fillStyle = config.ink
  if (side === 'front'&&!config.noMark && !photo) {
    ctx.save()
    const lower = lowerBody(config.family)
    const diagonal = !lower && (zone?.pattern ?? config.front)==='Diagonal stripes' &&
      (!zone || (zone.enabled !== false && zone.angle===0 && zone.scale===1 && !zone.offsetX && !zone.offsetY))
    // Match the clear band between the two standard diagonal paths.
    ctx.translate(lower ? 95 : diagonal ? 169 : 115, lower ? 135 : 104)
    const mark = diagonal ? .435 : .54
    ctx.scale(mark,mark*aspect)
    ctx.fillStyle = diagonal ? config.ink : config.secondary
    ctx.fill(
      new Path2D(
        'M0 0H15V66H0Z M18 32L46 0H64L37 32L65 66H46Z M50 0H88L78 14H50Z M49 24H77L67 38H49Z',
      ),
    )
    ctx.restore()
  }
  for (const key of lettering(config)) {
    if (!config[key]) continue
    const placement = textPlacement(config, key)
    if (placement.side !== side) continue
    const { font, maxWidth } = textMetrics(ctx, config, key, placement, N)
    ctx.font = font
    ctx.save()
    ctx.translate(N*placement.x,N*placement.y)
    ctx.scale(1,Math.sqrt(aspect))
    const type=config.typeStyles?.[key]||{}
    ctx.fillStyle=type.color??config.ink
    ctx.rotate((type.rotation||0)*Math.PI/180)
    ctx.letterSpacing=(type.spacing||0)+'px'
    ctx.textAlign=type.align||'center'
    const factor=Math.min(1,maxWidth/Math.max(1,ctx.measureText(config[key]).width))
    ctx.scale(factor,factor)
    if(type.weight){
      ctx.lineJoin='round'
      ctx.lineWidth=type.weight*2
      ctx.strokeStyle=type.outline||'#000000'
      ctx.strokeText(config[key],0,0)
    }
    ctx.fillText(config[key],0,0)
    ctx.restore()
  }
  config.logos.forEach((logo, i) => {
    const img = images[i]
    if (logo.side !== side || !img) return
    const width = logo.size * N
    const height = width * img.naturalHeight / img.naturalWidth
    ctx.save()
    ctx.translate(logo.x * N, logo.y * N)
    ctx.scale(1,aspect)
    ctx.rotate((logo.rotation * Math.PI) / 180)
    ctx.drawImage(img, -width / 2, -height / 2, width, height)
    ctx.restore()
  })
}
const panelName = mesh => mesh.name.replaceAll('_', ' ').replace(/[. ]?\d+$/, '').trim()

// Additional print zones live in the parent panel's UV space. Keep legacy artwork continuous.
function printRegion(side, x, y) {
  if (!['front','back'].includes(side)) return side
  const u = side === 'back' ? 1-x : x
  if (y >= .969) return 'hem'
  if (y < .115 && (u < .35 || u > .65)) return u < .5 ? 'left shoulder' : 'right shoulder'
  if (u < .083 || u > .917) return u < .5 ? 'left side' : 'right side'
  return side
}
function finishPanel(canvas, side, config, images) {
  const trim = side.endsWith('cuff') || side.endsWith('facing')
  const binding = ['binding','inner collar','lapel','placket'].includes(side)
  const parent = trim ? 'cuff' : binding ? 'collar' : side
  const direct = k => config.zones?.[k] || config.logos.some(l=>l.side===k) ||
    textFields.some(([key])=>config[key] && textPlacement(config,key).side===k)
  paint(canvas, direct(side) ? side : parent, config, images)
  const ctx = canvas.getContext('2d')
  if (side==='inner collar' && !direct(side)) {
    ctx.fillStyle='rgba(235,238,240,.82)'
    ctx.fillRect(0,0,N,N)
  }
  if (trim || side==='collar') {
    ctx.fillStyle='rgba(0,0,0,.09)'
    for(let i=0;i<N;i+=3) ctx.fillRect(i,0,1,N)
  }
  if (!['front','back'].includes(side) || lowerBody(config.family)) return
  for(const [x,y,w,h] of [[0,.969,1,.031],[0,0,.35,.115],[.65,0,.35,.115],[0,.115,.083,.854],[.917,.115,.083,.854]]){
    const region=printRegion(side,x+w/2,y+h/2)
    if(!direct(region))continue
    const overlay=document.createElement('canvas')
    overlay.width=Math.max(128,Math.round(canvas.width*w))
    overlay.height=Math.max(128,Math.round(canvas.height*h))
    paint(overlay, region, config, images)
    ctx.drawImage(overlay,x*N,y*N,w*N,h*N)
  }
}
const clamp = (value, min, max) => Math.min(max, Math.max(min, value))

const masks=['hem','left shoulder','right shoulder','left side','right side']
const areaKey=s=>s.replace('facing','cuff').replace('inner hem','hem').replace(/^binding$/,'collar')
// Match printRegion in the shader so hovering never repaints HD canvas maps.
function outline(material,side,top){
 const kfHover={value:-1}
 const body=top&&['front','back'].includes(side)
 const code=k=>k===areaKey(side)?0:body&&masks.includes(k)?1+masks.indexOf(k):-1
 material.userData.mark=hover=>{kfHover.value=code(hover)}
 material.customProgramCacheKey=()=>body?side:'trim'
 material.onBeforeCompile=shader=>{
   Object.assign(shader.uniforms,{kfHover})
   shader.fragmentShader='uniform float kfHover;\n'+shader.fragmentShader.replace('#include <map_fragment>',`
   #include <map_fragment>
   vec2 p=vMapUv;
   float region=0.;
   ${body?`
   ${side==='back'?'p.x=1.-p.x;':''}
   if(p.y>=.969)region=1.;
   else if(p.y<.115&&(p.x<.35||p.x>.65))region=p.x<.5?2.:3.;
   else if(p.x<.083||p.x>.917)region=p.x<.5?4.:5.;`:''}
   if(region==kfHover)diffuseColor.rgb=mix(diffuseColor.rgb,vec3(1.),.09);
   `)
 }
}
function garmentModel(family, config) {
  const customizable=['polo','jersey','long','sleeveless'].includes(family)
  const cut=config.cut || (family==='long'?'long':family==='sleeveless'?'tank':'short')
  const neck=config.neck || (family==='polo'?'polo':'crew')
  return customizable && (config.cut||config.neck) ? cut+'-'+neck : family
}
const modelURL = modelId => '/models/'+modelId+'.glb?fit=3'
const noImages = []
function Garment({ family, modelId, config, compact: lowQuality, onPlacement, placementMode, onBounds, selection, onSelect, onAreas }) {
  const {scene}=useGLTF(modelURL(modelId))
  const [normal, roughness] = useLoader(TextureLoader, weaveURLs)
  const { invalidate, controls, gl, raycaster } = useThree()
  const smallStage = useThree(s=>s.size.width<620 || s.gl.capabilities.maxTextureSize<2048)
  const compact = smallStage || lowQuality
  const [loadedImages, setImages] = useState(null)
  const imageSources = JSON.stringify([...config.logos.map(logo => logo.src), config.frontTile || '', config.backTile || '',
    ...artworkPanels.map(side => config.artwork?.[side]?.src || '')])
  const images = loadedImages?.sources === imageSources ? loadedImages.images : noImages
  useEffect(() => {
    let live = true
    Promise.all(
      JSON.parse(imageSources).map(
        (src) =>
          new Promise((resolve) => {
            if(!src){resolve(null);return}
            const img = new Image()
            img.onload = () => resolve(img)
            img.onerror = () => resolve(null)
            img.src = src
          }),
      ),
    ).then((result) => {
      if (live) setImages({ sources: imageSources, images: result })
    })
    return () => {
      live = false
    }
  }, [imageSources])
  const model = useMemo(() => {
    const obj = scene.clone(true)
    const materials = {}
    const anisotropy = Math.max(1, Math.min(compact ? 4 : 8, gl.capabilities.getMaxAnisotropy()))
    obj.traverse((mesh) => {
      if (!mesh.isMesh) return
      const side = panelName(mesh)
      if (side.startsWith('welt ')) {
        // Non-print geometry must never intercept placement hits.
        mesh.raycast = () => {}
        return
      }
      if (!materials[side]) {
        const canvas = document.createElement('canvas')
        const [width,height,u,v] = panelSpec(side,compact, modelId)
        canvas.width = width
        canvas.height = height
        const texture = new CanvasTexture(canvas)
        texture.colorSpace = SRGBColorSpace
        texture.flipY = false
        texture.anisotropy = anisotropy
        texture.magFilter = LinearFilter
        texture.minFilter = LinearMipmapLinearFilter
        texture.generateMipmaps = true
        materials[side] = new MeshPhysicalMaterial({
          map: texture,
          side: DoubleSide,
          roughness: .94, metalness: 0, specularIntensity: .078,
          sheen: .1, sheenColor: '#616161', sheenRoughness: .88,
          roughnessMap:finishMap(roughness,u,v,anisotropy),
          normalMap:finishMap(normal,u,v,anisotropy), normalScale:new Vector2(.54,.54),
          polygonOffset: side === 'cuff',
          polygonOffsetFactor: -2,
        })
      }
      outline(materials[side],side,!lowerBody(family))
      mesh.material = materials[side]
    })
    const box = new Box3().setFromObject(obj, true)
    const center = box.getCenter(new Vector3())
    obj.position.sub(center)
    obj.updateMatrixWorld(true)
    let radius=0
    const vertex=new Vector3()
    obj.traverse(mesh=>{
      if(!mesh.isMesh)return
      const pos=mesh.geometry.attributes.position
      for(let i=0;i<pos.count;i++){
        vertex.fromBufferAttribute(pos,i).applyMatrix4(mesh.matrixWorld)
        radius=Math.max(radius,Math.hypot(vertex.x,vertex.z))
      }
    })
    return { obj, materials, stamps: new Map(), bounds:{height:(box.max.y-box.min.y)/2, radius, depth:(box.max.z-box.min.z)/2} }
  }, [scene,normal,roughness,compact,gl,modelId])
  useEffect(()=>onBounds(model.bounds),[model,onBounds])
  const drag = useRef(null)
  const placement = useRef(onPlacement)
  useEffect(() => { placement.current = onPlacement }, [onPlacement])

  function hit(side, uv) {
    if (!uv) return null
    if (placementMode !== 'Logos' && placementMode !== 'Text') return null
    for (let index = placementMode === 'Logos' ? config.logos.length - 1 : -1; index >= 0; index--) {
      const logo = config.logos[index]
      const image = images[index]
      if (logo.side !== side || !image) continue
      const dx = uv.x - logo.x
      const dy = (uv.y - logo.y) / aspectFor(side,config)
      const angle = logo.rotation * Math.PI / 180
      const horizontal = dx * Math.cos(angle) + dy * Math.sin(angle)
      const vertical = -dx * Math.sin(angle) + dy * Math.cos(angle)
      if (Math.abs(horizontal) <= logo.size / 2 && Math.abs(vertical) <= logo.size * image.height / image.width / 2) {
        return { key: index, x: logo.x, y: logo.y }
      }
    }
    if (placementMode !== 'Text') return null
    const ctx = model.materials[side]?.map.image.getContext('2d')
    if (!ctx) return null
    for (const key of lettering(config).reverse()) {
      const { x, y, side: textSide } = textPlacement(config, key)
      if (!config[key] || textSide !== side) continue
      const { width, size } = textMetrics(ctx, config, key, { x, y }, N)
      const type = config.typeStyles?.[key] || {}
      const aspect = aspectFor(side, config)
      const dx = uv.x - x
      const dy = (uv.y - y) / Math.sqrt(aspect)
      const angle = (type.rotation || 0) * Math.PI / 180
      const lx = dx * Math.cos(angle) + dy * Math.sin(angle)
      const ly = -dx * Math.sin(angle) + dy * Math.cos(angle)
      const halfW = width / N / 2 + 0.025
      const minX = type.align === 'left' ? -0.02 : type.align === 'right' ? -halfW * 2 : -halfW
      const maxX = type.align === 'left' ? halfW * 2 : type.align === 'right' ? 0.02 : halfW
      if (lx >= minX && lx <= maxX && ly >= -size / N - 0.015 && ly <= 0.03) {
        return { key, x, y }
      }
    }
    return null
  }

  const down=useRef(null)
  const hot=useRef(null)
  useEffect(()=>{
    const areas=[...Object.keys(model.materials).map(areaKey),...lowerBody(family)?[]:masks]
    onAreas?.([...new Set(areas)])
  },[model,onAreas,family])
  function mark(k){
    hot.current=k
    for(const mat of Object.values(model.materials))mat.userData.mark(k)
    invalidate()
  }
  useEffect(()=>{mark(null)},[selection,model])
  function area(e){
    const side=areaKey(panelName(e.object))
    return lowerBody(family)?side:printRegion(side,e.uv.x,e.uv.y)
  }
  function startDrag(event) {
    if (!event.isPrimary || event.button !== 0 || drag.current) return
    down.current=[event.clientX,event.clientY]
    event.stopPropagation()
    const side = panelName(event.object)
    const target = hit(side, event.uv)
    if (!target) return
    down.current=null
    event.target.setPointerCapture(event.pointerId)
    if (controls) controls.enabled = false
    gl.domElement.style.cursor = 'grabbing'
    drag.current = {
      ...target, side, pointer: event.pointerId, capture: event.target,
      offsetX: target.x - event.uv.x, offsetY: target.y - event.uv.y,
    }
  }

  function moveDrag(event) {
    if(down.current&&Math.hypot(event.clientX-down.current[0],event.clientY-down.current[1])>5)down.current=null
    if(!event.buttons&&event.pointerType!=='touch'&&hot.current!==area(event))mark(area(event))
    const active = drag.current
    if (!active) {
      event.stopPropagation()
      gl.domElement.style.cursor = hit(panelName(event.object), event.uv) ? 'grab' : ''
      return
    }
    if (active.pointer !== event.pointerId) return
    event.stopPropagation()
    const intersection = raycaster.intersectObject(model.obj, true)[0]
    if (!intersection?.uv || panelName(intersection.object) !== active.side) return
    const point = {
      x: clamp(intersection.uv.x + active.offsetX, .08, .92),
      y: clamp(intersection.uv.y + active.offsetY, .10, .90),
      side: active.side,
    }
    const previous = active.point || active
    if (point.x === previous.x && point.y === previous.y) return
    active.point = point
    onPlacement(active.key, point, false)
  }

  const releaseDrag = useCallback((pointer, commit) => {
    const active = drag.current
    if (!active || (pointer != null && active.pointer !== pointer)) return false
    drag.current = null
    down.current = null
    if (controls) controls.enabled = true
    gl.domElement.style.cursor = ''
    if (active.capture.hasPointerCapture(active.pointer)) active.capture.releasePointerCapture(active.pointer)
    placement.current?.(active.key, commit ? active.point : null, true)
    return true
  }, [controls, gl])

  useEffect(() => {
    // Fiber clears its captures for these events without dispatching them to meshes.
    const cancel = event => releaseDrag(event.pointerId, false)
    const blur = () => releaseDrag(null, false)
    window.addEventListener('pointercancel', cancel, true)
    window.addEventListener('lostpointercapture', cancel, true)
    window.addEventListener('pointerup', cancel)
    window.addEventListener('blur', blur)
    return () => {
      window.removeEventListener('pointercancel', cancel, true)
      window.removeEventListener('lostpointercapture', cancel, true)
      window.removeEventListener('pointerup', cancel)
      window.removeEventListener('blur', blur)
      blur()
    }
  }, [releaseDrag, model, placementMode])
  useEffect(() => {
    // Compare small print descriptors, never stringify an uploaded image per panel.
    const { logos, zones, artwork: photos, textPositions, typeStyles, textOrder, frontTile, backTile, front, back, frontInk, backInk, ...shared } = config
    for (const [field] of textFields) delete shared[field]
    const common = JSON.stringify(shared)
    Object.entries(model.materials).forEach(([side, mat]) => {
      const regions = [side]
      if (side.endsWith('cuff') || side.endsWith('facing')) regions.push('cuff')
      if (['binding','inner collar','lapel','placket'].includes(side)) regions.push('collar')
      if (['front','back'].includes(side)) regions.push('left shoulder','right shoulder','left side','right side','hem')
      const artwork = logos.flatMap(({src,...logo},index)=>regions.includes(logo.side) ? [[index,logo]] : [])
      const letters = lettering(config).flatMap(field=>{
        const place = textPlacement(config,field)
        return regions.includes(place.side) ? [[field,config[field],place,typeStyles?.[field]]] : []
      })
      const print = side.endsWith('front') ? [front,frontInk] : side.endsWith('back') ? [back,backInk] : null
      const { src, ...photoPlacement } = photos?.[side] || {}
      const stamp = common + JSON.stringify([print, regions.map(key=>zones?.[key]), artwork, letters, Boolean(src), photoPlacement])
      const prev = model.stamps.get(side)
      if (prev?.stamp===stamp && prev.images===images) return
      model.stamps.set(side,{stamp,images})
      finishPanel(mat.map.image, side, config, images)
      mat.map.needsUpdate = true
    })
    invalidate()
  }, [model, config, images, invalidate])
  useEffect(
    () => () =>
      Object.values(model.materials).forEach((mat) => {
        mat.normalMap.dispose()
        mat.roughnessMap.dispose()
        mat.map.dispose()
        mat.dispose()
      }),
    [model],
  )
  const events = onPlacement ? {
    onClick:e=>{e.stopPropagation();if(down.current&&e.delta<5)onSelect?.(area(e));down.current=null},
    onPointerDown: startDrag, onPointerMove: moveDrag,
    onPointerUp: event => { if (releaseDrag(event.pointerId, true)) event.stopPropagation() },
    onPointerOut: () => { if(hot.current)mark(null); if (!drag.current) gl.domElement.style.cursor = '' },
  } : {}
  return <primitive object={model.obj} dispose={null} {...events} />
}
const views = {
  Front: [0, 0.68, 3.65],
  Back: [0, 0.27, -3.65],
  Left: [-3.65, 0.12, 0],
  Right: [3.65, 0.12, 0],
  Reset: [0.35, 0.38, 3.65],
}
function Camera({ view, interactive, bounds, compact }) {
  const { camera, invalidate, size, gl } = useThree()
  const [reserved, setReserved] = useState(0)
  // Reserve the exact height of the existing overlay, including a wrapped button row.
  useEffect(() => {
    const canvas = gl.domElement
    const tools = canvas.closest('.viewport')?.querySelector('.camera')
    if (!tools || !interactive) return
    const measure = () => {
      const pixels = canvas.getBoundingClientRect().bottom - tools.getBoundingClientRect().top
      setReserved(Math.max(0, Math.min(size.height * .45, pixels + 4)))
    }
    const observer = new ResizeObserver(measure)
    observer.observe(tools)
    measure()
    return () => observer.disconnect()
  }, [gl, interactive, size.width, size.height])
  useEffect(() => {
    if (reserved && size.width && size.height) {
      camera.setViewOffset(size.width, size.height, 0, reserved / 2, size.width, size.height)
    } else camera.clearViewOffset()
    invalidate()
  }, [reserved, size.width, size.height, camera, invalidate])
  const lastView = useRef(null)
  const tan = Math.tan(camera.fov*Math.PI/360)
  const aspect = size.width / Math.max(size.height,1)
  const distance = bounds ? Math.max(bounds.height*1.09/tan * size.height/Math.max(1,size.height-reserved)+bounds.depth,
    bounds.radius*Math.hypot(1,1.09/(aspect*tan))) : 3.65
  const maxDistance = Math.max(7,distance*1.7)
  const motion = useRef(null)
  useEffect(() => {
    if(!bounds)return
    const zoom = view.name==='Zoom in'||view.name==='Zoom out'
    const requested = lastView.current !== view
    lastView.current = view
    if (zoom && requested) {
      motion.current=null
      camera.position.setLength(Math.max(1.7,Math.min(maxDistance,camera.position.length()*(view.name==='Zoom in'?.8:1.25))))
      invalidate()
      return
    }
    const dest = Number.isFinite(view.angle)?new Vector3(Math.sin(view.angle)*3.65,.12,Math.cos(view.angle)*3.65):new Vector3(...(views[view.name] || views.Reset))
    if (zoom) dest.copy(camera.position)
    dest.setLength(distance)
    if(!interactive || window.matchMedia('(prefers-reduced-motion: reduce)').matches){
      camera.position.copy(dest);camera.lookAt(0,0,0);invalidate();return
    }
    const from=new Spherical().setFromVector3(camera.position)
    const to=new Spherical().setFromVector3(dest)
    const arc=Math.atan2(Math.sin(to.theta-from.theta),Math.cos(to.theta-from.theta))
    motion.current={from,to,arc,start:performance.now()}
    invalidate()
  }, [view,camera,invalidate,interactive,bounds,distance,maxDistance])
  useFrame(()=>{
    const move=motion.current
    if(!move)return
    const t=Math.min(1,(performance.now()-move.start)/320), k=t*t*(3-2*t)
    camera.position.setFromSphericalCoords(move.from.radius+(move.to.radius-move.from.radius)*k,move.from.phi+(move.to.phi-move.from.phi)*k,move.from.theta+move.arc*k)
    camera.lookAt(0,0,0)
    if(t<1)invalidate();else motion.current=null
  })
  return interactive && <OrbitControls makeDefault enableDamping={!compact} onStart={()=>{motion.current=null}} enablePan={false} minDistance={1.7} maxDistance={maxDistance}/>
}
class PreviewBoundary extends Component {
  state = { failed: false, model: null }
  static getDerivedStateFromProps({ model }, state) {
    return state.model === model ? null : { failed: false, model }
  }
  static getDerivedStateFromError() { return { failed: true } }
  render() { return this.state.failed ? this.props.fallback : this.props.children }
}

function PreviewFallback({ product, view, message, retry }) {
  const back = view.name === 'Back'
  return <div className="kf-preview-fallback">
    <img src={productArt(product, back)} alt={product.name + (back ? ' back' : ' front') + ' catalogue image'}/>
    <div role="status">{message} Showing the catalogue image.</div>
    <button type="button" onClick={retry}>Retry 3D preview</button>
  </div>
}

export function GarmentViewport({
  product, config, view, interactive = true, canvasRef, onPlacement, placementMode, selection, onSelect, onAreas,
}) {
  const family = config.family || product.family
  const modelId = garmentModel(family, config)
  const [attempt, setAttempt] = useState(0)
  const key = modelId + '/' + attempt
  const [loaded, setLoaded] = useState(null)
  const [timedOut, setTimedOut] = useState(null)
  const [lost, setLost] = useState(false)
  const element = useRef(null)
  const [compact, setCompact] = useState(() =>
    window.matchMedia('(pointer: coarse)').matches || (navigator.deviceMemory ?? 8) <= 4)
  const onBounds = useCallback(bounds => setLoaded({ key, bounds }), [key])
  const ready = loaded?.key === key
  useEffect(() => {
    if (ready || lost) return
    const timer = setTimeout(() => setTimedOut(key), 25000)
    return () => clearTimeout(timer)
  }, [ready, key, lost])
  useEffect(() => {
    const wrapper = element.current
    const contextLost = event => {
      event.preventDefault()
      setLost(true)
      if (canvasRef) canvasRef.current = null
    }
    wrapper.addEventListener('webglcontextlost', contextLost, true)
    return () => {
      wrapper.removeEventListener('webglcontextlost', contextLost, true)
      if (canvasRef) canvasRef.current = null
    }
  }, [canvasRef])
  const retry = () => {
    if (canvasRef) canvasRef.current = null
    useGLTF.clear(modelURL(modelId))
    setLost(false)
    setCompact(true)
    setAttempt(n => n + 1)
  }
  const fallback = message => <PreviewFallback {...{product, view, message, retry}}/>
  return (
    <div ref={element} className={interactive ? "kf-viewport-canvas" : "kf-static-canvas"}>
      {lost || timedOut === key
        ? fallback(lost ? 'The graphics context was interrupted.' : 'The 3D preview took too long to load.')
        : <PreviewBoundary key={attempt} model={modelId} fallback={fallback('3D could not start. Check WebGL compatibility or your connection.')}>
          <Canvas
            flat
            dpr={compact ? [1, 1.25] : [1, 2]}
            frameloop="demand"
            camera={{ position: [0.35, 0.38, 3.65], fov: 39 }}
            gl={{ antialias: !compact, preserveDrawingBuffer: Boolean(canvasRef) || !interactive }}
            onCreated={({ gl }) => {
              if (canvasRef) canvasRef.current = gl.domElement
            }}
            fallback={fallback('This browser or device could not start WebGL.')}
          >
            <hemisphereLight args={['#ffffff','#c6c6c6',1.99]}/>
            <directionalLight intensity={1.84} position={[-4, 4, 4]} />
            <directionalLight intensity={2.08} position={[3, 3, -4]} />
            <directionalLight intensity={.49} position={[3, 1, 4]} />
            <Suspense fallback={null}>
              <Garment key={modelId} {...{family, modelId, config, compact, selection, onSelect, onAreas, placementMode}}
                onBounds={onBounds} onPlacement={interactive ? onPlacement : undefined} />
            </Suspense>
            <Camera bounds={ready ? loaded.bounds : null} {...{view, interactive, compact}} />
          </Canvas>
          {interactive && !ready && <JerseyLoading />}
        </PreviewBoundary>}
    </div>
  )
}
