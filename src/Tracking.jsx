import {t} from './language'
import {useState} from 'react'
import {Link} from 'react-router-dom'
import {money} from './shared'
import './tracking.css'

export function EventLog({order}){
 const events=[{status:'Placed',at:order.created},...(order.events||[])]
 const idx=order.stages?.indexOf(order.status)??-1
 return <section className="progress-log">
  <h3>{t(order.payment==='Demo order'?'Simulated fulfillment':'Tracking \u00b7 Manual updates')}</h3>
  <p>{t(order.payment)} &middot; {t(order.productionStatus||order.status)} {order.shipmentStatus&&' / '+t(order.shipmentStatus)}</p>
  {order.refundedPaise>0&&<p>{t(order.payment)} &middot; {money(order.refundedPaise / 100, 2)}</p>}
  {order.courier&&<p>{order.courier} · {order.tracking} {order.eta&&' · Estimated '+order.eta}</p>}
  {order.payment!=='Demo order'&&order.trackingUrl?.startsWith('https://')&&<a href={order.trackingUrl} target="_blank" rel="noreferrer">{t('Track with courier')} &#8599;</a>}
  <ol>{events.map((e,i)=><li key={i}><b>{t(e.status)}</b><time>{new Date(e.at).toLocaleString(document.documentElement.lang+'-IN')}</time>
  {e.admin&&<small>{e.previous} → {t(e.status)} · {e.admin}</small>}{e.note&&<p>{e.note}</p>}</li>)}</ol>
  {idx>=0&&idx<order.stages.length-1&&<small>Next · {order.stages.slice(idx+1).map(t).join(' → ')}</small>}
 </section>
}
export function Orders({orders}){
 const [term,search]=useState(''),[status,filter]=useState('')
 const list=orders.filter(o=>o.id.includes(term.trim().toLowerCase())&&(!status||o.status===status))
 return <><div className="order-search">
 <input aria-label={t('Order ID')} placeholder={t('Search order ID')} value={term} onChange={e=>search(e.target.value)}/>
 <select aria-label={t('Filter status')} value={status} onChange={e=>filter(e.target.value)}><option value="">{t('All statuses')}</option>{[...new Set(orders.map(o=>o.status))].map(s=><option key={s} value={s}>{t(s)}</option>)}</select></div>
 {list.map(o=><Link className="order-row" key={o.id} to={'/orders/'+o.id}><span><strong>{o.id}</strong><small>{new Date(o.created).toLocaleDateString(document.documentElement.lang+'-IN')} · {t(o.payment)}</small></span><span className="pill">{t(o.status)}</span><strong>{money(o.total)}</strong></Link>)}
 {!list.length&&<p>{t('No matching orders')}</p>}</>
}
