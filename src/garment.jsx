import { textFields, textMetrics, textPlacement } from './garmentPlacement'
import {lowerBody} from './looks'
import { Suspense, useEffect, useMemo, useRef, useState } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { OrbitControls, useGLTF } from '@react-three/drei'
import {
  Spherical, Vector3, CanvasTexture,
  TextureLoader, RepeatWrapping, Vector2,
  DoubleSide,
  MeshStandardMaterial,
  SRGBColorSpace,
} from 'three'

import { categories, extraPattern } from './designLibrary'
export const patterns = Object.values(categories).flat()
function textileMap(name){
  const map = new TextureLoader().load('/art/fabric/'+name+'.png')
  map.wrapS=map.wrapT=RepeatWrapping
  map.repeat.set(6,8)
  return map
}
const knitNormal=textileMap('knit-normal'), knitRoughness=textileMap('knit-roughness')
export function initialDesign(product) {
  const [primary, secondary, accent] = product.colors
  return {
    family:product.family,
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
function paint(canvas, side, config, images) {
  const ctx = canvas.getContext('2d')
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
    ctx.translate(N/2,N/2)
    ctx.rotate(zone.angle*Math.PI/180)
    ctx.scale(zone.scale,zone.scale)
    ctx.translate(-N/2,-N/2)
    if (zone.enabled !== false) drawPattern(ctx, zone.pattern, {...config, primary: zone.base, secondary: zone.ink, accent: zone.ink, panel: zone.ink})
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
  if (panel === 'collar' && side !== panel) {
    const trim = config.collarStyle === 'Minimal' ? config.primary : config.collarStyle === 'Contrast' ? config.accent : config.collar
    ctx.fillStyle = trim
    ctx.fillRect(0, 0, N, N)
  }
  if (!zone && ['front', 'back'].includes(panel)) drawPattern(ctx, config[panel], {...config,secondary:config[panel+"Ink"]||config.secondary})
  ctx.fillStyle = 'rgba(255,255,255,.075)'
  for (let y = 0; y < N; y += 5)
    for (let x = (y % 2) * 2; x < N; x += 5) ctx.fillRect(x, y, 1, 1)
  const tile = images[config.logos.length + (panel==='back'?1:0)]
  if(tile && ['front','back'].includes(panel) && (!zone || zone.enabled !== false)){
    const unit=128
    for(let x=0;x<N;x+=unit)for(let y=0;y<N;y+=unit)ctx.drawImage(tile,x,y,unit,unit)
  }
  if(!zone && config.gradientStrength>0 && ['front','back'].includes(panel)){
    const gradient=ctx.createLinearGradient(0,config.gradientReverse?N:0,0,config.gradientReverse?0:N)
    gradient.addColorStop(0,'transparent')
    gradient.addColorStop(1,config.gradientColor||'#151b22')
    ctx.save();ctx.globalAlpha=config.gradientStrength;ctx.fillStyle=gradient;ctx.fillRect(0,0,N,N);ctx.restore()
  }
  ctx.textAlign = 'center'  
  ctx.fillStyle = config.ink
  if (side === 'front') {
    ctx.save()
    ctx.translate(lowerBody(config.family)?95:115, lowerBody(config.family)?135:104)
    ctx.scale(0.54, 0.54)
    ctx.fillStyle = config.secondary
    ctx.fill(
      new Path2D(
        'M0 0H15V66H0Z M18 32L46 0H64L37 32L65 66H46Z M50 0H88L78 14H50Z M49 24H77L67 38H49Z',
      ),
    )
    ctx.restore()
  }
  for (const [key] of textFields) {
    if (!config[key]) continue
    const placement = textPlacement(config, key)
    if (placement.side !== side) continue
    const { font, maxWidth } = textMetrics(ctx, config, key, placement, N)
    ctx.font = font
    ctx.fillText(config[key], N * placement.x, N * placement.y, maxWidth)
  }
  config.logos.forEach((logo, i) => {
    const img = images[i]
    if (logo.side !== side || !img) return
    const width = logo.size * N
    const height = (width * img.height) / img.width
    ctx.save()
    ctx.translate(logo.x * N, logo.y * N)
    ctx.rotate((logo.rotation * Math.PI) / 180)
    ctx.drawImage(img, -width / 2, -height / 2, width, height)
    ctx.restore()
  })
}
const panelName = mesh => mesh.name.replaceAll('_', ' ').replace(/_?\d+$/, '').trim()
const clamp = (value, min, max) => Math.min(max, Math.max(min, value))

function Garment({ family, config, onPlacement }) {
  const customizable=['polo','jersey','long','sleeveless'].includes(family)
  const cut=config.cut || (family==='long'?'long':family==='sleeveless'?'tank':'short')
  const neck=config.neck || (family==='polo'?'polo':'crew')
  const modelId=customizable && (config.cut||config.neck)?cut+'-'+neck:family
  const {scene}=useGLTF('/models/'+modelId+'.glb?fit=2')
  const [images, setImages] = useState([])
  const logoSources = JSON.stringify([...config.logos.map((logo) => logo.src),config.frontTile||'',config.backTile||''])
  useEffect(() => {
    let live = true
    Promise.all(
      JSON.parse(logoSources).map(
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
      if (live) setImages(result)
    })
    return () => {
      live = false
    }
  }, [logoSources])
  const model = useMemo(() => {
    const obj = scene.clone(true)
    const materials = {}
    obj.traverse((mesh) => {
      if (!mesh.isMesh) return
      const side = panelName(mesh)
      if (!materials[side]) {
        const canvas = document.createElement('canvas')
        canvas.width = canvas.height = N
        const texture = new CanvasTexture(canvas)
        texture.colorSpace = SRGBColorSpace
        texture.flipY = false
        materials[side] = new MeshStandardMaterial({
          map: texture,
          side: DoubleSide,
          roughness: 0.94, roughnessMap:knitRoughness, normalMap:knitNormal, normalScale:new Vector2(.13,.13),
          polygonOffset: side === 'cuff',
          polygonOffsetFactor: -2,
        })
      }
      mesh.material = materials[side]
    })
    return { obj, materials }
  }, [scene])
  const { invalidate, controls, gl, raycaster } = useThree()
  const drag = useRef(null)

  function hit(side, uv) {
    if (!uv) return null
    for (let index = config.logos.length - 1; index >= 0; index--) {
      const logo = config.logos[index]
      const image = images[index]
      if (logo.side !== side || !image) continue
      const dx = uv.x - logo.x
      const dy = uv.y - logo.y
      const angle = logo.rotation * Math.PI / 180
      const horizontal = dx * Math.cos(angle) + dy * Math.sin(angle)
      const vertical = -dx * Math.sin(angle) + dy * Math.cos(angle)
      if (Math.abs(horizontal) <= logo.size / 2 && Math.abs(vertical) <= logo.size * image.height / image.width / 2) {
        return { key: index, x: logo.x, y: logo.y }
      }
    }
    const ctx = model.materials[side]?.map.image.getContext('2d')
    if (!ctx) return null
    for (const [key] of [...textFields].reverse()) {
      const { x, y, side: textSide } = textPlacement(config, key)
      if (!config[key] || textSide !== side) continue
      const { width, size } = textMetrics(ctx, config, key, { x, y }, N)
      if (Math.abs(uv.x - x) <= width / N / 2 + .02 && uv.y >= y - size / N && uv.y <= y + .025) {
        return { key, x, y }
      }
    }
    return null
  }

  function startDrag(event) {
    if (event.button !== 0 || drag.current) return
    event.stopPropagation()
    const side = panelName(event.object)
    const target = hit(side, event.uv)
    if (!target) return
    event.target.setPointerCapture(event.pointerId)
    if (controls) controls.enabled = false
    gl.domElement.style.cursor = 'grabbing'
    drag.current = {
      ...target, side, pointer: event.pointerId,
      offsetX: target.x - event.uv.x, offsetY: target.y - event.uv.y,
    }
  }

  function moveDrag(event) {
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

  function finishDrag(event, cancelled = false) {
    const active = drag.current
    if (!active || active.pointer !== event.pointerId) return
    event.stopPropagation()
    drag.current = null
    if (controls) controls.enabled = true
    gl.domElement.style.cursor = ''
    if (event.target.hasPointerCapture(event.pointerId)) event.target.releasePointerCapture(event.pointerId)
    onPlacement(active.key, cancelled ? null : active.point, true)
  }

  useEffect(() => () => {
    if (drag.current && controls) controls.enabled = true
    gl.domElement.style.cursor = ''
  }, [controls, gl])
  useEffect(() => {
    Object.entries(model.materials).forEach(([side, mat]) => {
      paint(mat.map.image, side, config, images)
      mat.map.needsUpdate = true
    })
    invalidate()
  }, [model, config, images, invalidate])
  useEffect(
    () => () =>
      Object.values(model.materials).forEach((mat) => {
        mat.map.dispose()
        mat.dispose()
      }),
    [model],
  )
  const events = onPlacement ? {
    onPointerDown: startDrag, onPointerMove: moveDrag, onPointerUp: finishDrag,
    onPointerCancel: event => finishDrag(event, true),
    onPointerOut: () => { if (!drag.current) gl.domElement.style.cursor = '' },
  } : {}
  return <primitive object={model.obj} dispose={null} {...events} />
}
const views = {
  Front: [0, 0.12, 3.65],
  Back: [0, 0.12, -3.65],
  Left: [-3.65, 0.12, 0],
  Right: [3.65, 0.12, 0],
  Reset: [0.35, 0.38, 3.65],
}
function Camera({ view, interactive }) {
  const { camera, invalidate } = useThree()
  const motion = useRef(null)
  useEffect(() => {
    if(view.name==='Zoom in'||view.name==='Zoom out'){
      camera.position.setLength(Math.max(1.7,Math.min(7,camera.position.length()*(view.name==='Zoom in'?.8:1.25))))
      invalidate()
      return
    }
    const dest = Number.isFinite(view.angle)?new Vector3(Math.sin(view.angle)*3.65,.12,Math.cos(view.angle)*3.65):new Vector3(...(views[view.name] || views.Reset))
    if(!interactive || window.matchMedia('(prefers-reduced-motion: reduce)').matches){
      camera.position.copy(dest);camera.lookAt(0,0,0);invalidate();return
    }
    const from=new Spherical().setFromVector3(camera.position)
    const to=new Spherical().setFromVector3(dest)
    const arc=Math.atan2(Math.sin(to.theta-from.theta),Math.cos(to.theta-from.theta))
    motion.current={from,to,arc,start:performance.now()}
    invalidate()
  }, [view,camera,invalidate,interactive])
  useFrame(()=>{
    const move=motion.current
    if(!move)return
    const t=Math.min(1,(performance.now()-move.start)/320), k=t*t*(3-2*t)
    camera.position.setFromSphericalCoords(move.from.radius+(move.to.radius-move.from.radius)*k,move.from.phi+(move.to.phi-move.from.phi)*k,move.from.theta+move.arc*k)
    camera.lookAt(0,0,0)
    if(t<1)invalidate();else motion.current=null
  })
  return interactive && <OrbitControls makeDefault onStart={()=>{motion.current=null}} enablePan={false} minDistance={1.7} maxDistance={7}/>
}
export function GarmentViewport({
  product,
  config,
  view,
  interactive = true,
  canvasRef,
  onPlacement,
}) {
  return (
    <Canvas
      dpr={[1, 1.7]}
      frameloop="demand"
      camera={{ position: [0.35, 0.38, 3.65], fov: 39 }}
      gl={{ antialias: true, preserveDrawingBuffer: true }}
      onCreated={({ gl }) => {
        if (canvasRef) canvasRef.current = gl.domElement
      }}
      fallback={
        <p className="webgl-message">Enable WebGL to use the 3D preview.</p>
      }
    >
      <hemisphereLight args={['#f8f8ff','#747777',1.35]}/>
      <directionalLight intensity={2.6} position={[-3, 5, 4]} />
      <directionalLight intensity={2.2} position={[3, 3, -3]} />
      <Suspense fallback={null}>
        <Garment family={config.family||product.family} config={config} onPlacement={interactive ? onPlacement : undefined} />
      </Suspense>
      <Camera view={view} interactive={interactive} />
    </Canvas>
  )
}
