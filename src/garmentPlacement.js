export const textFields = [
  ['team', 'Team name', 36],
  ['custom', 'Custom text', 36],
  ['sponsor','Sponsor text',36],
  ['name', 'Player name', 32],
  ['number', 'Player number', 6],
]

export function lettering(config){
  const order=Array.isArray(config.textOrder)?config.textOrder:[]
  const keys=textFields.map(([key])=>key)
  return [...new Set([...order.filter(k=>keys.includes(k)),...keys])]
}

export const cameraForPanel = {
  front: 'Front', back: 'Back',
  'left sleeve': 'Left', 'right sleeve': 'Right',
  'bottom front': 'Front', 'bottom back': 'Back',
}

export function printablePanels(family, cut) {
  const panels = ['front', 'back']
  if (cut !== 'tank' && (family !== 'sleeveless' || cut) && !['singlet', 'trousers', 'shorts', 'skirt'].includes(family)) {
    panels.push('left sleeve', 'right sleeve')
  }
  if (['kit', 'cricket-kit', 'tracksuit'].includes(family)) {
    panels.push('bottom front', 'bottom back')
  }
  return panels
}

export function textPlacement(config, key) {
  return config.textPositions?.[key] ?? {
    x: config.textX ?? .5,
    y: Math.min(.9, (config.textY ?? .38) + ({ sponsor:.34, custom: .12, number: .23 }[key] ?? 0)),
    side: ['name', 'number'].includes(key) ? 'back' : 'front',
  }
}

export function textMetrics(context, config, key, placement, textureSize) {
  const size = Math.round(({ number: 115, custom: 29 }[key] ?? 42) * (config.typeStyles?.[key]?.size ?? config.textSize))
  const font = `bold ${size}px ${config.typeStyles?.[key]?.font ?? config.font}`
  context.save()
  context.font = font
  context.letterSpacing = (config.typeStyles?.[key]?.spacing || 0) + "px"
  const maxWidth = textureSize * Math.min(.7, Math.min(placement.x, 1 - placement.x) * 1.85)
  const measurement = context.measureText(config[key])
  context.restore()
  return { font, maxWidth, width: Math.min(measurement.width, maxWidth), size }
}
