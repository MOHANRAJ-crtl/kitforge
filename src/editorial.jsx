import {useRef} from 'react'
import {Link} from 'react-router-dom'
import {ArrowLeft,ArrowRight,ArrowUpRight} from 'lucide-react'
import {looks} from './looks'
export const campaigns={
 cricket:['The long game.','Match polos and whites for a full day at the crease.','#e4c480'],
 football:['Under the floodlights.','Match shirts, shorts and coordinated strips for your starting eleven.','#afd7ef'],
 basketball:['Above the rim.','Court-ready singlets and shorts in your team colours.','#f4ad76'],
 volleyball:['Side out.','A coordinated kit for every rotation.','#cfc0e2'],
 running:['Set your pace.','Lightweight singlets for race day and training.','#b7d8c7'],
 cycling:['Ride together.','Fitted jerseys for your next club ride.','#f9bcab'],
 badminton:['Own the rally.','Court polos in your club colours.','#bdd2c0'],
 tennis:['Serve for the set.','Personalized apparel for singles and doubles.','#dbe29b']
}
export function Inspiration({product}){
 const rail=useRef(null)
 if(!product)return null
 return <section className="inspire"><header><div><p className="eyebrow">Design inspiration</p><h2>Choose your starting kit.</h2></div><div>{[-1,1].map(dir=><button key={dir} aria-label={dir===1?'Next designs':'Previous designs'} onClick={()=>rail.current.scrollBy({left:dir*rail.current.clientWidth*.7,behavior:'smooth'})}>{dir===1?<ArrowRight/>:<ArrowLeft/>}</button>)}</div></header><div className="look-rail" ref={rail}>{looks.filter(look=>look.hasImage).map(look=><Link key={look.id} to={'/studio/'+product.id+'?look='+look.id} style={{"--look-colour":look.ground}}><img loading="lazy" alt={look.name+' '+product.kind} src={'/art/looks/'+product.family+'-'+look.id+'.webp?fit=2'}/><span>{look.name}<ArrowUpRight size={18}/></span></Link>)}</div></section>
}
