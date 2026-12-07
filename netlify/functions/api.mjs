import { handleApi } from '../../server/blob-repo.mjs'
import { requestPath } from '../../server/netlify-api-path.mjs'

async function readBody(req) {
  if (req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS') return {}
  try {
    return await req.json()
  } catch {
    return {}
  }
}

function json(status, data) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json',
      'Access-Control-Allow-Origin': '*',
    },
  })
}

/**
 * Functions 2.0 — default export + Request/Response.
 * Blobs credentials are auto-injected only in this mode (not Lambda `handler`).
 *
 * `config.path` registers `/api/*` directly so we do not depend on a redirect
 * rewrite that can hide the original path.
 */
export default async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('', {
      status: 204,
      headers: {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'GET,POST,PUT,PATCH,DELETE,OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type',
      },
    })
  }

  try {
    process.env.STEVEN_ATOMS_STORAGE = 'online'
    const url = new URL(req.url)
    const result = await handleApi({
      method: req.method,
      pathname: requestPath(req),
      query: url.searchParams,
      body: await readBody(req),
    })
    return json(result.status, result.data)
  } catch (err) {
    console.error('[netlify-api]', err)
    return json(500, { error: 'server_error', message: String(err?.message || err) })
  }
}

export const config = {
  path: ['/api/*'],
}
