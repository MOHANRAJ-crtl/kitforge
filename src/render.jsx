import {looks,lookSettings} from './looks'
import { useEffect, useState } from 'react'
import { GarmentViewport, initialDesign } from './garment'

export default function Render() {
  const [angle,setAngle]=useState(null)
  const [query, setQuery] = useState(() => new URLSearchParams(location.search))
  useEffect(() => {
    window.setTurntableAngle=setAngle
    window.renderGarment = (family, primary, secondary, accent, side,look) => {
      setQuery(
        new URLSearchParams({ family, primary, secondary, accent, side,look:look||'' }),
      )
    }
    return () => {
      delete window.renderGarment
    }
  }, [])
  const product = {
    family: query.get('family') || 'jersey',
    colors: ['primary', 'secondary', 'accent'].map(
      (k, i) => query.get(k) || ['#171b19', '#c6ff00', '#a2ada8'][i],
    ),
  }
  return (
    <div style={{ width: 420, height: 420 }}>
      <GarmentViewport
        product={product}
        config={{...initialDesign(product),...(looks.some(x=>x.id===query.get('look'))?lookSettings(looks.find(x=>x.id===query.get('look'))):{})}}
        view={{ name: query.get('side') || 'Front',angle }}
        interactive={false}
      />
    </div>
  )
}
