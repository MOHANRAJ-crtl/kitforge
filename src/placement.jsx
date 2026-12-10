import {useRef,useState} from 'react'
export function Placement({logo,product,preview,commit}){
 const drag=useRef(false)
 const [pos,setPos]=useState(null)
 const bottom=['trousers','shorts','skirt'].includes(product.family)
 function move(e,done=false){
   if(!drag.current)return
   const r=e.currentTarget.getBoundingClientRect()
   const pad=Math.min(.48,logo.size*.6)
   const clamp=n=>Math.max(pad,Math.min(1-pad,n))
   const point={x:clamp((e.clientX-r.left)/r.width),y:clamp((e.clientY-r.top)/r.height)}
   if(done){drag.current=false;commit(point);preview(null);setPos(null)}
   else{setPos(point);preview(point)}
 }
 const point=pos||logo
 return <div className="placement-box" role="group" aria-label={'Drag logo on '+logo.side+' print panel'} onPointerDown={e=>{drag.current=true;e.currentTarget.setPointerCapture(e.pointerId);move(e)}} onPointerMove={e=>move(e)} onPointerUp={e=>move(e,true)} onPointerCancel={()=>{drag.current=false;preview(null);setPos(null)}}>
   <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><path fill="#d2dcd6" d={product.family === 'skirt' ? 'M27 5H73L91 91Q50 100 9 91Z' : bottom?'M3 3H97L89 99H52L50 49 47 99H10Z':'M12 7L30 2Q50 15 70 2L88 7 98 25 91 98H9L2 25Z'}/></svg>
   <img alt="" draggable="false" src={logo.src} style={{left:point.x*100+'%',top:point.y*100+'%',width:logo.size*100+'%',transform:'translate(-50%,-50%) rotate('+logo.rotation+'deg)'}}/>
 </div>
}
