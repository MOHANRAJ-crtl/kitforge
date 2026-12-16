export const looks=[
 {id:'atlas',name:'Atlas',pattern:'Shoulder panels',colors:['#17365e','#467bb0','#ece8d9'],ground:'#427fea'},
 {id:'relay',name:'Relay',pattern:'Racing',colors:['#d95b32','#432a43','#ffcf53'],ground:'#ffb000'},
 {id:'court',name:'Court',pattern:'Colour block',colors:['#f2e6c8','#174940','#ca6036'],ground:'#087566'},
 {id:'frequency',name:'Frequency',pattern:'Wave',colors:['#413360','#ae83be','#f3c6af'],ground:'#b75bea'},
 {id:'club',name:'Club stripe',pattern:'Vertical stripes',colors:['#184742','#479679','#dfdcc2'],ground:'#16364f'},
 {id:'sprint',name:'Sprint',pattern:'Chevron',colors:['#7c2330','#d76250','#f3c67e'],ground:'#ff636b'}
]
export function lookSettings(look){const [primary,secondary,accent]=look.colors;return {zones:{},primary,secondary,accent,collar:secondary,cuff:secondary,panel:secondary,sleeve:primary,frontInk:secondary,backInk:secondary,front:look.pattern,back:look.pattern,frontTile:'',backTile:'',gradientStrength:0}}
export const lowerBody=f=>['trousers','shorts','skirt'].includes(f)
