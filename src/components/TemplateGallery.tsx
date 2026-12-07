import { getTemplates, type TemplateItem } from '../lib/templatesCatalog'
import { useI18n } from '../lib/i18n'

type Props = {
  onPick: (item: TemplateItem) => void
  busy?: boolean
  title?: string
  subtitle?: string
}

export function TemplateGallery({ onPick, busy, title, subtitle }: Props) {
  const { t } = useI18n()
  const items = getTemplates(t)

  return (
    <div className="template-gallery">
      <div className="template-gallery-head">
        <div>
          <h2 className="panel-title">{title || t('gallery.defaultTitle')}</h2>
          <p className="panel-sub">{subtitle || t('gallery.defaultSub')}</p>
        </div>
      </div>
      <div className="template-grid">
        {items.map((item) => (
          <button
            key={item.id}
            type="button"
            className={`template-card ${item.featured ? 'featured' : ''}`}
            disabled={busy}
            onClick={() => onPick(item)}
          >
            <div className="template-cover" style={{ backgroundImage: `url(${item.cover})` }}>
              <span className="template-cover-shade" aria-hidden />
              {item.featured ? <span className="template-badge">{t('gallery.featured')}</span> : null}
            </div>
            <div className="template-body">
              <div className="template-meta">
                <strong>{item.label}</strong>
                <span>{item.tag}</span>
              </div>
              <p>{item.blurb}</p>
            </div>
          </button>
        ))}
      </div>
    </div>
  )
}
