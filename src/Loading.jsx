import {t} from './language'

export function JerseyLoading() {
  return <div className="kf-jersey-loading" role="status">
    <svg viewBox="0 0 220 180" aria-hidden="true">
      <path className="forge-guides" d="M110 5v170M12 49h196M12 131h196M25 21h17m-17 0v17m170-17h-17m17 0v17M25 158h17m-17 0v-17m170 17h-17m17 0v-17" />
      <path className="forge-outline" d="M86 32 43 44 19 83l33 18 15-22v66h86V79l15 22 33-18-24-39-43-12q-24 23-48 0Z" />
      <path className="forge-part forge-front" d="M86 32q24 23 48 0l19 7v106H67V39Z" />
      <path className="forge-part forge-left" d="m67 39-24 5-24 39 33 18 15-22Z" />
      <path className="forge-part forge-right" d="m153 39 24 5 24 39-33 18-15-22Z" />
      <path className="forge-trim" d="M86 32q24 23 48 0M85 36q25 29 50 0M68 137h84M23 81l29 16m145-16-29 16" />
      <g className="forge-emblem" transform="translate(90 73) scale(.45)">
        <path d="M0 0H15V66H0Z M18 32L46 0H64L37 32L65 66H46Z M50 0H88L78 14H50Z M49 24H77L67 38H49Z" />
      </g>
      <path className="forge-scan" d="M33 54h154" />
    </svg>
    <strong>FORGE ASSEMBLY</strong>
    <span>{t('Loading garment')}</span>
  </div>
}

export function RouteLoading({ studio = false }) {
  return <main className="kf-route-loading">{studio ? <JerseyLoading /> :
    <div role="status" className="kf-loading-status"><span aria-hidden="true" />{t('Loading KITFORGE…')}</div>}</main>
}

export function CatalogueSkeleton({ embedded = false }) {
  const Element = embedded ? "section" : "main"
  return <Element className="section interior kf-catalogue-loading" aria-busy="true" aria-label={t('Loading catalogue')}>
    <h1>{t('Teamwear')}</h1>
    <div className="product-grid" aria-hidden="true">
      {Array.from({length: 4}, (_, i) => <div className="kf-skeleton-card" key={i}><div /><span /><span /></div>)}
    </div>
  </Element>
}
