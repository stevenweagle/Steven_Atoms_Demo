import { Link } from 'react-router-dom'
import { loadSettings, saveSettings, type UiTheme } from '../lib/settingsStore'
import { useEffect, useState } from 'react'
import { ApiKeyModal } from './ApiKeyModal'
import { useI18n } from '../lib/i18n'

type Props = {
  variant?: 'landing' | 'dashboard'
}

export function Topbar({ variant = 'landing' }: Props) {
  const { t, locale, setLocale } = useI18n()
  const [theme, setTheme] = useState<UiTheme>(() => loadSettings().theme || 'christmas')
  const [keyOpen, setKeyOpen] = useState(false)
  const [hasKey, setHasKey] = useState(() => !!loadSettings().llm.apiKey)

  useEffect(() => {
    const sync = () => {
      const s = loadSettings()
      setTheme(s.theme || 'christmas')
      setHasKey(!!s.llm.apiKey)
    }
    window.addEventListener('steven-atoms-settings', sync)
    return () => window.removeEventListener('steven-atoms-settings', sync)
  }, [])

  function toggleTheme() {
    const next: UiTheme = theme === 'christmas' ? 'classic-dark' : 'christmas'
    const settings = loadSettings()
    saveSettings({ ...settings, theme: next })
    setTheme(next)
  }

  function toggleLocale() {
    setLocale(locale === 'zh-CN' ? 'en' : 'zh-CN')
  }

  return (
    <>
      <header className="topbar">
        <Link to="/" className="brand" aria-label={t('brand.homeAria')}>
          <img src="/brand/atoms-logo.png" alt="Atoms" />
          <span className="brand-title">Steven Atoms Demo</span>
          <span className="brand-badge">
            {theme === 'christmas' ? t('topbar.badgeXmas') : t('topbar.badgeClassic')}
          </span>
        </Link>
        <div className="topbar-actions">
          <button type="button" className="btn btn-ghost lang-toggle-btn" onClick={toggleLocale}>
            {t('topbar.langSwitch')}
          </button>
          <button type="button" className="btn btn-ghost theme-toggle-btn" onClick={toggleTheme}>
            {theme === 'christmas' ? t('topbar.themeXmas') : t('topbar.themeClassic')}
          </button>
          <button type="button" className="btn btn-secondary" onClick={() => setKeyOpen(true)}>
            {hasKey ? t('topbar.manageKey') : t('topbar.configKey')}
          </button>
          <button
            type="button"
            className="btn btn-ghost"
            onClick={() => {
              window.alert(t('topbar.noLoginAlert'))
            }}
          >
            {t('topbar.noLogin')}
          </button>
          {variant === 'landing' ? (
            <Link className="btn btn-primary" to="/dashboard?example=snake">
              {t('topbar.playSnake')}
            </Link>
          ) : (
            <Link className="btn btn-primary" to="/">
              {t('topbar.home')}
            </Link>
          )}
        </div>
      </header>
      <ApiKeyModal open={keyOpen} onClose={() => setKeyOpen(false)} />
    </>
  )
}
