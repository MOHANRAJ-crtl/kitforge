import {RotateCw,Maximize2} from 'lucide-react'
import {useRef,useState} from 'react'
export function Placement({logo,product,preview,commit}){
 const drag=useRef(false)
 const [pos,setPos]=useState(null)
 const bottom=['trousers','shorts','skirt'].includes(product.family)
 function move(e,done=false){
   if(!drag.current)return
   const r=e.currentTarget.getBoundingClientRect()
   if(drag.current.mode){
     const {mode,start}=drag.current
     const delta=(e.clientX-start.x)-(e.clientY-start.y)
     const patch=mode==='size'?{size:Math.min(.8,Math.max(.05,logo.size+delta/r.width))}:{rotation:Math.min(180,Math.max(-180,logo.rotation+delta))}
     if(done){drag.current=false;commit(patch);preview(null);setPos(null)}
     else{setPos({...logo,...patch});preview(patch)}
     return
   }
   const pad=Math.min(.48,logo.size*.6)
   const clamp=n=>Math.max(pad,Math.min(1-pad,n))
   const point={x:clamp((e.clientX-r.left)/r.width),y:clamp((e.clientY-r.top)/r.height)}
   if(done){drag.current=false;commit(point);preview(null);setPos(null)}
   else{setPos(point);preview(point)}
 }
 const point=pos||logo
 return <div className="placement-box" role="group" aria-label={'Drag logo on '+logo.side+' print panel'} onPointerDown={e=>{drag.current={mode:e.target.closest('button')?.dataset.mode,start:{x:e.clientX,y:e.clientY}};e.currentTarget.setPointerCapture(e.pointerId);move(e)}} onPointerMove={e=>move(e)} onPointerUp={e=>move(e,true)} onPointerCancel={()=>{drag.current=false;preview(null);setPos(null)}}>
   <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><path fill="#d2dcd6" d={product.family === 'skirt' ? 'M27 5H73L91 91Q50 100 9 91Z' : bottom?'M3 3H97L89 99H52L50 49 47 99H10Z':'M12 7L30 2Q50 15 70 2L88 7 98 25 91 98H9L2 25Z'}/></svg>
   <img alt="" draggable="false" src={logo.src} style={{left:point.x*100+'%',top:point.y*100+'%',width:(point.size??logo.size)*100+'%',transform:'translate(-50%,-50%) rotate('+(point.rotation??logo.rotation)+'deg)'}}/>
 <div className="kfhandles">{[['size',Maximize2],['rotation',RotateCw]].map(([k,Icon])=><button key={k} type="button" title={'Drag to adjust '+k} aria-label={'Logo '+k} data-mode={k} onKeyDown={e=>{
   if(!['ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.key))return
   e.preventDefault()
   const sign=['ArrowUp','ArrowRight'].includes(e.key)?1:-1
   commit(k==='size'?{size:Math.max(.05,Math.min(.8,logo.size+sign*.02))}:{rotation:Math.max(-180,Math.min(180,logo.rotation+sign*5))})
 }}><Icon size={18}/></button>)}</div>
 </div>
}
