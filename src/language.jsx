import {Globe} from 'lucide-react'
import ta from './ta.json'
import hi from './hi.json'
const resources={ta,hi,en:{}}
const key='kitforge:language'
export function language(){
 try{const code=localStorage.getItem(key);return Object.hasOwn(resources,code)?code:'en'}catch{return 'en'}
}
document.documentElement.lang=language()
export function t(text){
 const table=resources[document.documentElement.lang]
 return table&&Object.hasOwn(table,text)?table[text]:text
}
export function Language(){
 return <label className="kf-language" title="English · தமிழ் · हिन्दी">
 <Globe size={17} aria-hidden="true"/><select aria-label="Language / மொழி / भाषा" value={document.documentElement.lang} onChange={e=>{
  const code=e.target.value
  document.documentElement.lang=code
  try{localStorage.setItem(key,code)}catch{}
  window.dispatchEvent(new Event('kitforge-language'))
 }}><option value="en">English</option><option value="ta" lang="ta">தமிழ் — Tamil</option><option value="hi" lang="hi">हिन्दी — Hindi</option></select>
 </label>
}
