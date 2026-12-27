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
 {list.map(o=><Link className="order-row" key={o.id} to={'/tracking/'+o.id}><span><strong>{o.id}</strong><small>{new Date(o.created).toLocaleDateString(document.documentElement.lang+'-IN')} · {t(o.payment)}</small></span><span className="pill">{t(o.status)}</span><strong>{money(o.total)}</strong></Link>)}
 {!list.length&&<p>{t('No matching orders')}</p>}</>
}

export function FulfillmentTimeline({ order }) {
  const history = [{ status: 'Placed', at: order.created }, ...(order.events || [])]
  const completed = new Map(history.map(event => [event.status, event]))
  const stages = order.stages || []
  const exception = !stages.includes(order.status)
  const current = completed.get(order.status)
  const formatDate = at => new Date(at).toLocaleString(document.documentElement.lang + '-IN')
  return <section className="tracking-progress">
    <p className="eyebrow">{t(order.payment === 'Demo order' ? 'Simulated fulfillment' : 'Order tracking')}</p>
    <h2>{t(order.status === 'Placed' ? 'Order placed' : order.status)}</h2>
    {exception && <div className="tracking-exception">
      {current?.at && <time dateTime={current.at}>{formatDate(current.at)}</time>}
      {current?.note && <p>{current.note}</p>}
    </div>}
    {order.refundedPaise > 0 && <p>{t(order.payment)} · {money(order.refundedPaise / 100, 2)}</p>}
    <ol>
      {stages.map(stage => {
        const event = completed.get(stage)
        const active = order.status === stage
        const state = active ? 'Current' : event ? 'Completed' : order.status === 'Cancelled' ? 'Not reached' : 'Upcoming'
        return <li key={stage} data-state={state} aria-current={active ? 'step' : undefined}>
          <strong>{t(stage === 'Placed' ? 'Order placed' : stage)}</strong>
          <small>{t(state)}</small>
          {event?.at && <time dateTime={event.at}>{formatDate(event.at)}</time>}
          {event?.note && <p>{event.note}</p>}
        </li>
      })}
    </ol>
  </section>
}
