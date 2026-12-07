import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Topbar } from '../components/Topbar'
import { TemplateGallery } from '../components/TemplateGallery'
import { TEMPLATE_META, getTemplates } from '../lib/templatesCatalog'
import { useI18n } from '../lib/i18n'

export function Landing() {
  const navigate = useNavigate()
  const { t } = useI18n()
  const [draft, setDraft] = useState('')
  const templates = getTemplates(t)

  function goStudio(prompt?: string, exampleId?: string) {
    const q = new URLSearchParams()
    if (exampleId) q.set('example', exampleId)
    if (prompt?.trim()) q.set('prompt', prompt.trim())
    navigate(`/dashboard?${q.toString()}`)
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault()
    goStudio(draft || undefined)
  }

  return (
    <div className="app-shell">
      <Topbar variant="landing" />
      <main className="page landing landing-v2">
        <section className="landing-hero">
          <div className="landing-kicker">
            <img src="/brand/atoms-logo.png" alt="" width={16} height={16} />
            {t('landing.kicker')}
          </div>
          <div className="xmas-hero-stickers" aria-hidden>
            <img src="/assets/christmas/stickers/sticker-star-glow.jpg" alt="" />
            <img src="/assets/christmas/stickers/sticker-tree.jpg" alt="" />
            <img src="/assets/christmas/stickers/sticker-wreath.jpg" alt="" />
            <img src="/assets/christmas/stickers/sticker-candy.jpg" alt="" />
          </div>
          <h1>
            {t('landing.title1')}
            <br />
            <span>{t('landing.title2')}</span>
          </h1>

          <form className="landing-composer" onSubmit={onSubmit}>
            <textarea
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder={t('landing.composerPlaceholder')}
              rows={3}
            />
            <div className="landing-composer-bar">
              <span>{t('landing.composerHint')}</span>
              <button type="submit" className="btn btn-primary">
                {t('landing.start')}
              </button>
            </div>
          </form>

          <div className="landing-chips">
            {templates.map((ex) => (
              <button
                key={ex.id}
                type="button"
                className={`example ${ex.featured ? 'featured' : ''}`}
                onClick={() => goStudio(ex.prompt, ex.id)}
              >
                {ex.label}
              </button>
            ))}
          </div>

          <div className="landing-cta">
            <Link className="btn btn-primary" to="/dashboard?example=snake">
              {t('landing.openSnake')}
            </Link>
            <Link className="btn btn-secondary" to="/dashboard">
              {t('landing.openDashboard')}
            </Link>
          </div>
        </section>

        <TemplateGallery
          title={t('landing.galleryTitle', { n: TEMPLATE_META.length })}
          subtitle={t('landing.gallerySub')}
          onPick={(item) => goStudio(item.prompt, item.id)}
        />
      </main>
    </div>
  )
}
