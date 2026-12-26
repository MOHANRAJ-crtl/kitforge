import assert from 'node:assert/strict'
import {change,styleOf,linkPair,applyStyle,opposite,label} from '../src/panelState.js'
for(const k of ['front','back','left sleeve','right sleeve','left cuff','left shoulder','left side','bottom front']){
 const peer=opposite(k)
 assert.equal(opposite(peer),k)
 let d={primary:'#000000',secondary:'#ffffff',accent:'#aabbcc',logos:[{side:k}]}
 const edit=v=>d={...d,...v}
 edit(change(d,k,{base:'#112233',pattern:'Vertical stripes',gradient:.4,accent:'#776655'}))
 assert.notEqual(styleOf(d,peer).base,styleOf(d,k).base)
 edit(applyStyle(d,[peer],k))
 assert.deepEqual(styleOf(d,k),styleOf(d,peer))
 edit(change(d,k,{ink:'#abcdef'}))
 assert.equal(styleOf(d,k).accent,'#776655')
 assert.notEqual(styleOf(d,k).ink,styleOf(d,peer).ink)
 edit(linkPair(d,k))
 edit(change(d,peer,{gradient:.87,flipX:true}))
 assert.deepEqual(styleOf(d,k),styleOf(d,peer))
 edit(linkPair(d,peer))
 assert.equal(styleOf(d,k).gradient,.87)
 edit(change(d,peer,{gradient:.01}))
 assert.equal(styleOf(d,k).gradient,.87)
 assert.deepEqual(d.logos,[{side:k}])
}
assert.equal(label('right sleeve'),'Left sleeve')
console.log('Passed panel copy, channels, pairing, sync, unlink, independence, labels and logo isolation')
