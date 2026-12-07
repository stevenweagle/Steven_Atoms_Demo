import path from 'node:path'
import { fileURLToPath } from 'node:url'

/**
 * Directory of the current module.
 * Netlify's esbuild emits CJS for a `.js` function and replaces `import.meta`
 * with an empty object, which makes `fileURLToPath` throw while the function
 * is loading. Callers pass `import.meta.url` and fall back to cwd.
 */
export function moduleDir(metaUrl) {
  if (typeof metaUrl === 'string' && metaUrl.length > 0) {
    try {
      return path.dirname(fileURLToPath(metaUrl))
    } catch {
      /* bundled without a usable import.meta.url */
    }
  }
  return process.cwd()
}
