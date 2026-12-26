// Accept a small, static SVG subset. No references, CSS, event handlers or external content.
export async function raster(file){
 if(file.size>512000)throw Error()
 const doc=new DOMParser().parseFromString(await file.text(),'image/svg+xml')
 const root=doc.documentElement
 if(root.localName!=='svg'||doc.doctype||doc.querySelector('parsererror'))throw Error()
 for(const node of doc.querySelectorAll('*')){
  if(!/^(svg|g|path|rect|circle|ellipse|polygon|polyline|line|title|desc)$/.test(node.localName))throw Error()
  for(const {name,value} of node.attributes){
   if(!/^(viewBox|xmlns|width|height|d|fill|fill-rule|stroke|stroke-width|stroke-linecap|stroke-linejoin|x|y|x1|y1|x2|y2|r|rx|ry|cx|cy|points|opacity|transform)$/.test(name)||/url|[\\@]/i.test(value))throw Error()
  }
 }
 const image=new Image()
 image.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(new XMLSerializer().serializeToString(root))
 await image.decode()
 const canvas=document.createElement('canvas'), scale=1200/Math.max(image.width,image.height)
 canvas.width=image.width*scale;canvas.height=image.height*scale
 canvas.getContext('2d').drawImage(image,0,0,canvas.width,canvas.height)
 return new Promise((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject()))
}
