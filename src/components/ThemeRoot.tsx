import { useEffect, useState, type ReactNode } from 'react'
import { FestiveDecor } from './FestiveDecor'
import { loadSettings, type UiTheme } from '../lib/settingsStore'

type Props = {
  children: ReactNode
}

export function ThemeRoot({ children }: Props) {
  const [theme, setTheme] = useState<UiTheme>(() => loadSettings().theme || 'christmas')

  useEffect(() => {
    const sync = () => setTheme(loadSettings().theme || 'christmas')
    window.addEventListener('steven-atoms-settings', sync)
    window.addEventListener('storage', sync)
    return () => {
      window.removeEventListener('steven-atoms-settings', sync)
      window.removeEventListener('storage', sync)
    }
  }, [])

  useEffect(() => {
    document.body.classList.toggle('theme-christmas', theme === 'christmas')
    document.body.classList.toggle('theme-classic', theme === 'classic-dark')
  }, [theme])

  return (
    <>
      <FestiveDecor enabled={theme === 'christmas'} />
      {children}
    </>
  )
}

export function notifySettingsChanged() {
  window.dispatchEvent(new Event('steven-atoms-settings'))
}
