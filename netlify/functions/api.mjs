import { connectLambda } from '@netlify/blobs'
import { handleApi } from '../../server/blob-repo.mjs'

function pathnameOf(value) {
  if (!value) return ''
  try {
    return new URL(value, 'http://local').pathname
  } catch {
    return String(value).split('?')[0]
  }
}

function requestPath(event) {
  const headers = event.headers || {}
  const candidates = [
    pathnameOf(event.rawUrl),
    pathnameOf(headers['x-nf-request-uri']),
    pathnameOf(headers['x-forwarded-uri']),
    pathnameOf(event.path),
  ]
  for (const pathname of candidates) {
    const idx = pathname.indexOf('/api/')
    if (idx >= 0) return pathname.slice(idx)
  }
  return event.path || '/'
}

function queryFrom(event) {
  const params = new URLSearchParams()
  const raw = event.rawUrl || ''
  if (raw) {
    try {
      new URL(raw).searchParams.forEach((value, key) => params.set(key, value))
    } catch {
      /* ignore */
    }
  }
  const bag = event.queryStringParameters || {}
  for (const [key, value] of Object.entries(bag)) {
    if (value != null) params.set(key, value)
  }
  return params
}

function readBody(event) {
  if (!event.body) return {}
  const text = event.isBase64Encoded ? Buffer.from(event.body, 'base64').toString('utf8') : event.body
  try {
    return JSON.parse(text)
  } catch {
    return {}
  }
}

export async function handler(event) {
  if (event.httpMethod === 'OPTIONS') {
    return {
      statusCode: 204,
      headers: {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'GET,POST,PUT,PATCH,DELETE,OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type',
      },
      body: '',
    }
  }

  try {
    // Functions v1 (export handler) does not auto-inject Blobs credentials.
    // connectLambda loads siteID/token from the Lambda event before getStore.
    connectLambda(event)
    process.env.STEVEN_ATOMS_STORAGE = 'online'
    const result = await handleApi({
      method: event.httpMethod,
      pathname: requestPath(event),
      query: queryFrom(event),
      body: readBody(event),
    })
    return {
      statusCode: result.status,
      headers: {
        'Content-Type': 'application/json',
        'Access-Control-Allow-Origin': '*',
      },
      body: JSON.stringify(result.data),
    }
  } catch (err) {
    console.error('[netlify-api]', err)
    return {
      statusCode: 500,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ error: 'server_error', message: String(err?.message || err) }),
    }
  }
}
