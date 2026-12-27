import { useEffect, useRef, useState } from 'react'

const corners = ['top left', 'top right', 'bottom right', 'bottom left']
const bounded = value => Math.max(0, Math.min(1, value))

export function ArtworkAlignment({ photo, points, onChange }) {
  const [draft, setDraft] = useState(null)
  const drag = useRef(null)
  const svg = useRef(null)
  useEffect(() => {
    drag.current = null
    setDraft(null)
  }, [photo, points])

  function fromPointer(event) {
    const box = svg.current.getBoundingClientRect()
    return [bounded((event.clientX-box.left)/box.width), bounded((event.clientY-box.top)/box.height)]
  }

  function move(event) {
    if (drag.current?.pointer !== event.pointerId) return
    const value = fromPointer(event)
    setDraft(points.map((point, index) => index === drag.current.index ? value : point))
  }

  function finish(event, cancelled) {
    if (drag.current?.pointer !== event.pointerId) return
    const index = drag.current.index
    drag.current = null
    setDraft(null)
    if (!cancelled) {
      const value = fromPointer(event)
      onChange(points.map((point, i) => i === index ? value : point))
    }
  }

  function nudge(event, index) {
    const direction = { ArrowLeft: [-1,0], ArrowRight: [1,0], ArrowUp: [0,-1], ArrowDown: [0,1] }[event.key]
    if (!direction) return
    event.preventDefault()
    const step = event.shiftKey ? .025 : .006
    onChange(points.map((point, i) => i === index
      ? point.map((value, axis) => bounded(value + direction[axis] * step)) : point))
  }

  const { width, height } = photo.source
  const location = (x,y) => [x*width,y*height]
  const displayed = (draft || points).map(([x,y]) => location(x,y))
  return (
    <svg className="p2j-alignment" ref={svg} viewBox={`0 0 ${width} ${height}`}
      style={{ width: `min(100%, ${450 * width / height}px)`, aspectRatio: `${width}/${height}` }}
      aria-label="Photo artwork alignment"
      onPointerMove={move} onPointerUp={event => finish(event, false)}
      onPointerCancel={event => finish(event, true)} onLostPointerCapture={event => finish(event, true)}>
      <image href={photo.url} width={width} height={height}/>
      <polygon points={displayed.map(point => point.join(',')).join(' ')} fill="#c6ff0016"
        stroke="#c6ff00" strokeDasharray="5 4" strokeWidth="2" vectorEffect="non-scaling-stroke"/>
      {displayed.map(([x,y], index) => (
        <circle key={corners[index]} cx={x} cy={y} r={Math.max(width,height)*.025}
          tabIndex={0} role="button" aria-label={`Align ${corners[index]} corner`}
          stroke="#171b19" strokeWidth="2" vectorEffect="non-scaling-stroke"
          onKeyDown={event => nudge(event,index)}
          onPointerDown={event => {
            if (drag.current || event.button !== 0) return
            drag.current = { index, pointer: event.pointerId }
            event.currentTarget.setPointerCapture(event.pointerId)
          }}/>
      ))}
    </svg>
  )
}
