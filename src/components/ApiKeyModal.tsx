import { useEffect, useState } from 'react'
import { LLM_PROVIDERS, matchProvider } from '../lib/llmProviders'
import { loadSettings, saveSettings } from '../lib/settingsStore'
import { useI18n } from '../lib/i18n'

type Props = {
  open: boolean
  onClose: () => void
}

export function ApiKeyModal({ open, onClose }: Props) {
  const { t } = useI18n()
  const [providerId, setProviderId] = useState('deepseek')
  const [apiKey, setApiKey] = useState('')
  const [apiBase, setApiBase] = useState(LLM_PROVIDERS[0].apiBase)
  const [model, setModel] = useState(LLM_PROVIDERS[0].models[0])
  const [enabled, setEnabled] = useState(false)

  useEffect(() => {
    if (!open) return
    const initial = loadSettings()
    const hit = matchProvider(initial.llm.provider, initial.llm.apiBase)
    setProviderId(hit.id)
    setApiKey(initial.llm.apiKey)
    setApiBase(initial.llm.apiBase)
    setModel(initial.llm.model)
    setEnabled(initial.llm.enabled)
  }, [open])

  if (!open) return null

  const preset = LLM_PROVIDERS.find((p) => p.id === providerId) || LLM_PROVIDERS[0]

  function applyProvider(id: string) {
    const next = LLM_PROVIDERS.find((p) => p.id === id) || LLM_PROVIDERS[0]
    setProviderId(next.id)
    setApiBase(next.apiBase)
    setModel(next.models[0])
  }

  function save() {
    const settings = loadSettings()
    saveSettings({
      ...settings,
      llm: {
        provider: preset.name,
        apiBase,
        apiKey,
        model,
        enabled,
      },
    })
    onClose()
  }

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label={t('modal.title')}>
      <div className="modal-card api-key-modal">
        <div className="modal-head">
          <div>
            <h2>{t('modal.title')}</h2>
            <p>{t('modal.desc')}</p>
          </div>
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            {t('modal.close')}
          </button>
        </div>

        <div className="provider-grid">
          {LLM_PROVIDERS.map((p) => (
            <button
              key={p.id}
              type="button"
              className={`provider-chip ${providerId === p.id ? 'active' : ''}`}
              onClick={() => applyProvider(p.id)}
            >
              {p.name}
            </button>
          ))}
        </div>

        <div className="form-grid">
          <label>
            {t('modal.apiKey')}
            <input
              type="password"
              value={apiKey}
              placeholder={preset.keyHint}
              onChange={(e) => setApiKey(e.target.value)}
            />
          </label>
          <label>
            {t('modal.apiBase')}
            <input value={apiBase} onChange={(e) => setApiBase(e.target.value)} />
          </label>
        </div>

        <div className="model-row">
          <span>{t('modal.model')}</span>
          <div className="examples">
            {preset.models.map((m) => (
              <button
                key={m}
                type="button"
                className={`example ${model === m ? 'active' : ''}`}
                onClick={() => setModel(m)}
              >
                {m}
              </button>
            ))}
          </div>
        </div>

        <label className="check-line">
          <input type="checkbox" checked={enabled} onChange={(e) => setEnabled(e.target.checked)} />
          {t('modal.enable')}
        </label>

        <div className="modal-actions">
          <button type="button" className="btn btn-secondary" onClick={onClose}>
            {t('modal.cancel')}
          </button>
          <button type="button" className="btn btn-primary" onClick={save}>
            {t('modal.save')}
          </button>
        </div>
      </div>
    </div>
  )
}
