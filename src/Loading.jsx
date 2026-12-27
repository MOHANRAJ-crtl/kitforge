import {t} from './language'

export function JerseyLoading() {
  return <div className="kf-jersey-loading" role="status">
    <svg viewBox="0 0 120 120" aria-hidden="true">
      <path d="M42 16 16 29 4 53l23 13 8-13v53h50V53l8 13 23-13-12-24-26-13Q60 36 42 16Z" />
      <path d="M42 16q18 13 36 0M35 46l-8-22m58 22 8-22M35 95h50M60 32v63" />
    </svg>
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
