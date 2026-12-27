import {useState} from 'react'
import {ArrowUpRight} from 'lucide-react'
import {money} from './shared'

export const pendingReview = order => ['Placed', 'Design review', 'Design revision required'].includes(order.status)
export const lowStock = product => product.stock > 0 && product.stock <= 10

export function OrderTable({ orders, onOpen }) {
  return <div className="kfa-table-wrap">
    <table className="kfa-table">
      <thead><tr><th>Order</th><th>Customer</th><th>Placed</th><th>Status</th><th>Total</th></tr></thead>
      <tbody>{orders.map(order => <tr key={order.id}>
        <td><button type="button" className="kfa-link" onClick={() => onOpen(order)}><strong>{order.id}</strong></button></td>
        <td>{order.owner}</td>
        <td><time dateTime={order.created}>{new Date(order.created).toLocaleDateString()}</time></td>
        <td><span className="kfa-pill" data-status={order.status}>{order.status}</span></td>
        <td>{money(order.total)}</td>
      </tr>)}</tbody>
    </table>
  </div>
}

function Distribution({orders}) {
  const entries = Object.entries(orders.reduce((counts, order) => {
    counts[order.status] = (counts[order.status] ?? 0) + 1
    return counts
  }, {})).sort((a,b) => b[1] - a[1])
  return <section className="kfa-card">
    <h2>Fulfillment breakdown</h2>
    {entries.length ? <ul className="kfa-distribution">{entries.map(([status,count]) => <li key={status}>
      <span>{status}</span><meter min="0" max={orders.length} value={count} aria-label={status} /><strong>{count}</strong>
    </li>)}</ul> : <p className="kfa-empty">Order statuses will appear here as demo orders are placed.</p>}
  </section>
}

export default function AdminOverview({data, onOpen, onNavigate}) {
  const [days, setDays] = useState('all')
  const cutoff = Date.now() - Number(days) * 86400000
  const orders = data.orders.filter(order => days === 'all' || Date.parse(order.created) >= cutoff)
    .sort((a,b) => b.created.localeCompare(a.created))
  const pending = orders.filter(pendingReview)
  const inProduction = orders.filter(order => ['In production', 'Quality inspection', 'Packed'].includes(order.status))
  const delivered = orders.filter(order => order.status === 'Delivered')
  const demoValue = orders.filter(order => order.payment === 'Demo order' && order.status !== 'Cancelled')
    .reduce((total, order) => total + order.total, 0)
  const low = data.products.filter(lowStock).length
  const metrics = [
    ['Orders', orders.length],
    ['Demo order value', money(demoValue)],
    ['Pending design reviews', pending.length],
    ['In production', inProduction.length],
    ['Delivered', delivered.length],
    ['Published products', data.products.filter(product => product.available).length],
  ]
  return <>
    <div className="kfa-toolbar">
      <label>Order period<select value={days} onChange={e => setDays(e.target.value)}><option value="all">All time</option><option value="7">Last 7 days</option><option value="30">Last 30 days</option></select></label>
      <button type="button" className="button outline" onClick={() => onNavigate('Products')}>Manage products <ArrowUpRight size={16} /></button>
    </div>
    <div className="kfa-kpis">{metrics.map(([label,value]) => <div className="kfa-kpi" key={label}><small>{label}</small><strong>{value}</strong>{label === 'Demo order value' && <small>Simulated order totals</small>}</div>)}</div>
    <div className="kfa-overview-layout">
      <section className="kfa-card kfa-work-queue">
        <h2>Work queue</h2>
        <button type="button" onClick={() => onNavigate('Orders','review')}><span>Designs awaiting review</span><strong>{pending.length}</strong><ArrowUpRight size={17} /></button>
        <button type="button" onClick={() => onNavigate('Inventory','Low stock')}><span>Low-stock products</span><strong>{low}</strong><ArrowUpRight size={17} /></button>
      </section>
      <Distribution orders={orders}/>
    </div>
    <section className="kfa-card">
      <h2>Recent orders</h2>
      {orders.length ? <OrderTable orders={orders.slice(0,8)} onOpen={onOpen} /> :
        <p className="kfa-empty">No orders in this period.</p>}
    </section>
  </>
}
