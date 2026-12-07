export type LlmProviderPreset = {
  id: string
  name: string
  apiBase: string
  models: string[]
  keyHint: string
}

/**
 * OpenAI-compatible presets. Bases and model ids follow each vendor's
 * public docs as of 2026-12. Generation in this demo stays Mock.
 * Kimi is split because a China key and a global key are not interchangeable.
 */
export const LLM_PROVIDERS: LlmProviderPreset[] = [
  {
    id: 'deepseek',
    name: 'DeepSeek',
    apiBase: 'https://api.deepseek.com',
    models: ['deepseek-flash', 'deepseek-v4-pro'],
    keyHint: 'sk-...',
  },
  {
    id: 'openai',
    name: 'OpenAI',
    apiBase: 'https://api.openai.com/v1',
    models: ['gpt-6.2-sol', 'gpt-6.1-terra', 'gpt-6-luna'],
    keyHint: 'sk-...',
  },
  {
    id: 'moonshot-cn',
    name: '月之暗面 Kimi',
    apiBase: 'https://api.moonshot.cn/v1',
    models: ['kimi-k3.1-pro', 'kimi-k3'],
    keyHint: 'sk-...',
  },
  {
    id: 'moonshot-global',
    name: 'Kimi (Global)',
    apiBase: 'https://api.moonshot.ai/v1',
    models: ['kimi-k3.1-pro', 'kimi-k3'],
    keyHint: 'sk-...',
  },
  {
    id: 'zhipu',
    name: '智谱 GLM',
    apiBase: 'https://open.bigmodel.cn/api/paas/v4',
    models: ['glm-5.4', 'glm-4-flash-250414'],
    keyHint: 'id.secret',
  },
  {
    id: 'qwen',
    name: '阿里云百炼',
    apiBase: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
    models: ['qwen-plus', 'qwen4-max'],
    keyHint: 'sk-...',
  },
  {
    id: 'siliconflow',
    name: '硅基流动',
    apiBase: 'https://api.siliconflow.cn/v1',
    models: ['deepseek-ai/DeepSeek-V3.2', 'Qwen/Qwen3.6-27B'],
    keyHint: 'sk-...',
  },
  {
    id: 'openrouter',
    name: 'OpenRouter',
    apiBase: 'https://openrouter.ai/api/v1',
    models: ['deepseek/deepseek-v3.2', 'openai/gpt-6.2-sol'],
    keyHint: 'sk-or-...',
  },
  {
    id: 'custom',
    name: '自定义兼容端点',
    apiBase: 'https://your-endpoint.example/v1',
    models: ['your-model'],
    keyHint: 'your-key',
  },
]

export function matchProvider(provider: string, apiBase: string) {
  return (
    LLM_PROVIDERS.find((p) => p.name === provider) ||
    LLM_PROVIDERS.find((p) => p.apiBase === apiBase) ||
    LLM_PROVIDERS[0]
  )
}
