export const categories = {
  Minimal:['Solid','Minimal','Pinstripes'],
  Classic:['Classic stripes','Vertical stripes','Horizontal stripes','Retro'],
  Modern:['Half split','Colour block','Pixel','Digital camouflage','Camouflage'],
  Geometric:['Geometric','Honeycomb','Hexagonal','Diamond','Angular'],
  Dynamic:['Diagonal stripes','Chevron','Lightning','Wave','Abstract','Brushstroke','Splatter','Dynamic curves'],
  Gradient:['Gradient'],
  Performance:['Performance panels','Racing','Side panels','Shoulder panels'],
}
export function extraPattern(ctx, name, d){
  const {secondary,accent}=d
  ctx.save()
  ctx.fillStyle=secondary
  ctx.strokeStyle=accent
  const rect=(x,y,w,h)=>ctx.fillRect(x,y,w,h)
  if(name==='Half split')rect(256,0,256,512)
  if(name==='Colour block'){rect(0,160,512,210);ctx.fillStyle=accent;rect(0,370,512,36)}
  if(name==='Shoulder panels'){rect(0,0,512,104);ctx.fillStyle=accent;rect(0,105,512,8)}
  if(name==='Side panels'){ctx.fillStyle=d.panel||secondary;rect(0,0,65,512);rect(448,0,64,512)}
  if(name==='Racing'){rect(334,0,44,512);ctx.fillStyle=accent;rect(386,0,13,512)}
  if(name==='Classic stripes'||name==='Pinstripes')for(let x=0;x<512;x+=52)rect(x,0,name==='Pinstripes'?4:25,512)
  if(name==='Retro'){for(let i=0;i<4;i++){ctx.fillStyle=i%2?accent:secondary;rect(0,160+i*25,512,16)}}
  if(['Diamond','Hexagonal','Honeycomb','Angular'].includes(name)){
    const count=name==='Diamond'?4:name==='Angular'?3:6
    const radius=name==='Hexagonal'?43:19
    for(let j=-1;j<512/radius;j++)for(let i=-1;i<512/radius;i++){
      const x=i*radius*1.72+(j%2)*radius*.86,y=j*radius*1.5
      ctx.beginPath()
      for(let k=0;k<count;k++){const theta=(k/count)*Math.PI*2-Math.PI/2;ctx.lineTo(x+radius*Math.cos(theta),y+radius*Math.sin(theta))}
      ctx.closePath();ctx.stroke()
    }
  }
  let seed=116
  const rand=()=>{seed=(1664525*seed+1013904223)>>>0;return seed/4294967296}
  if(['Splatter','Pixel','Digital camouflage','Brushstroke'].includes(name)){
    for(let i=0;i<175;i++){
      const x=rand()*512,y=rand()*512,r=rand()*15+2
      ctx.fillStyle=i%3?secondary:accent
      if(name==='Splatter'){ctx.beginPath();ctx.arc(x,y,r*.5,0,Math.PI*2);ctx.fill()}
      else if(name==='Brushstroke'){ctx.save();ctx.translate(x,y);ctx.rotate(-.45);rect(0,0,r*5,2);ctx.restore()}
      else{const size=name==='Pixel'?12:23;rect(Math.floor(x/size)*size,Math.floor(y/size)*size,size*(name==='Pixel'?1:2),size)}
    }
  }
  if(name==='Dynamic curves'){for(let i=0;i<4;i++){ctx.beginPath();ctx.moveTo(360+i*16,0);ctx.bezierCurveTo(-30,200,550,240,130+i*22,512);ctx.lineWidth=8+i*2;ctx.stroke()}}
  ctx.restore()
}
