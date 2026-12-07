/**
 * Which board this process is allowed to touch.
 *
 * local  — Vite middleware, data/*.json
 * online — Netlify Function, Blobs store "steven-atoms"
 *
 * The entry point decides. A Vite process stays on files even when
 * `netlify dev` exports NETLIFY=true. A Function stays on Blobs even
 * if the disk is writable. Calling the other store is what throws.
 */
export function resolveStorage(entry) {
  if (entry === 'local' || entry === 'online') return entry
  if (process.env.STEVEN_ATOMS_STORAGE === 'local' || process.env.STEVEN_ATOMS_STORAGE === 'online') {
    return process.env.STEVEN_ATOMS_STORAGE
  }
  const onLambda = Boolean(process.env.AWS_LAMBDA_FUNCTION_NAME || process.env.LAMBDA_TASK_ROOT)
  return onLambda ? 'online' : 'local'
}

export function assertStorage(expected) {
  const current = resolveStorage()
  if (current === expected) return current
  const error = new Error(expected === 'online' ? 'blob_store_unavailable' : 'local_store_unavailable')
  error.code = error.message
  throw error
}
