import { useEffect, useState } from 'react'
import { api } from './shared'
import { categories } from './designLibrary'

async function readImage(file){
  if(!file?.size)return ''
  if(file.size>180000||!['image/png','image/webp','image/jpeg'].includes(file.type))throw Error('Choose a PNG, WebP or JPEG under 180 KB.')
  return new Promise((resolve,reject)=>{
    const reader=new FileReader()
    reader.onload=()=>resolve(reader.result)
    reader.onerror=()=>reject(Error('Could not read the image.'))
    reader.readAsDataURL(file)
  })
}
export default function PatternAdmin({data,session,reload}){
  const [message,notify]=useState(''),[busy,working]=useState(false)
  const [image, setImage] = useState(null)
  const [preview, setPreview] = useState('')
  useEffect(() => {
    if (!image) { setPreview(''); return }
    const url = URL.createObjectURL(image)
    setPreview(url)
    return () => URL.revokeObjectURL(url)
  }, [image])
  async function save(e){
    e.preventDefault()
    const form=e.currentTarget, values=new FormData(form)
    working(true)
    try{
      const body={name:values.get('name').trim(),category:values.get('category'),family:values.get('family'),tile:await readImage(values.get('tile')),thumbnail:await readImage(values.get('thumbnail'))}
      await api('/admin/patterns',{method:'POST',body},session);form.reset();setImage(null);notify('Pattern published.');reload()
    }catch(err){notify(err.message)}finally{working(false)}
  }
  return <div className="kfa-pattern-editor"><h2>Pattern artwork</h2><form className="stack" onSubmit={save}><label>Design name<input name="name" required maxLength="35"/></label><label>Collection<select name="category">{Object.keys(categories).map(x=><option key={x}>{x}</option>)}</select></label><label>Supported garment<select name="family"><option value="">All garments</option>{[...new Set(data.products.map(p=>p.family))].map(x=><option key={x}>{x}</option>)}</select></label><label>Repeating artwork<input type="file" name="tile" onChange={e => setImage(e.target.files?.[0] ?? null)} accept="image/png,image/webp,image/jpeg" required/></label>{preview && <img className="kfa-upload-preview" src={preview} alt="Repeating artwork preview" />}<label>Optional thumbnail<input type="file" name="thumbnail" accept="image/png,image/webp,image/jpeg"/></label><button disabled={busy} className="button lime">{busy?'Publishing…':'Publish pattern'}</button></form><p role="status">{message}</p></div>
}
